// Acesso pelo celular, no Wi-Fi de casa ou fora dele, pelo Tailscale. Fica desligado até você ligar pela agenda, no computador.
// Só entra aparelho autorizado com um código de 6 números que aparece na tela do computador.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), os = require('node:os'), dgram = require('node:dgram'), crypto = require('node:crypto'), { execFile, spawn } = require('node:child_process');
const ARQ = path.join(__dirname, 'celular.json'), VALE = 10 * 60000, UM_ANO = 365 * 86400;

module.exports = ({ porta, atende, json, leCorpo }) => {
  let conf = { ligado: false, aparelhos: [], fora: null }, servidor = null, erro = '', codigo = null;
  const portaFora = porta + 1; let servFora = null, erroFora = '', pedido = null, ts = null, tsEm = 0;
  try { conf = { ...conf, ...JSON.parse(fs.readFileSync(ARQ, 'utf8')) }; } catch (e) { if (e.code !== 'ENOENT') console.log('celular.json não abriu: ' + e.message); }
  const guarda = () => { fs.writeFileSync(ARQ + '.tmp', JSON.stringify(conf, null, 2)); fs.renameSync(ARQ + '.tmp', ARQ); };
  const resumo = s => crypto.createHash('sha256').update(String(s)).digest('hex');
  const igual = (a, b) => crypto.timingSafeEqual(Buffer.from(resumo(a)), Buffer.from(resumo(b)));

  // Endereços deste computador na rede de casa. Redes de máquina virtual ficam por último.
  const privado = ip => /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(ip);
  const virtual = n => /vethernet|wsl|docker|virtualbox|vmware|hyper-v|br-|veth/i.test(n);
  const enderecos = () => Object.entries(os.networkInterfaces()).flatMap(([n, L]) => L.filter(x => x.family === 'IPv4' && !x.internal && privado(x.address)).map(x => ({ n, ip: x.address })))
    .sort((a, b) => virtual(a.n) - virtual(b.n)).map(x => x.ip);
  // Pergunta ao sistema qual placa sai para a internet. Nada é enviado.
  const principal = () => new Promise(ok => {
    const L = enderecos(), s = dgram.createSocket('udp4'), fim = ip => { try { s.close(); } catch {} ok(L.includes(ip) ? ip : L[0] || null); };
    s.on('error', () => fim()); s.connect(53, '1.1.1.1', () => fim(s.address().address));
  });

  const aparelho = req => {
    const m = /(?:^|;\s*)roadgame=([a-f0-9]{64})(?:;|$)/.exec(req.headers.cookie || ''); if (!m) return null;
    return conf.aparelhos.find(a => igual(a.chave, resumo(m[1]))) || null;
  };
  const cookie = (t, fora) => `roadgame=${t}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${UM_ANO}${fora ? '; Secure' : ''}`;
  const nome = ua => /iPhone/.test(ua) ? 'iPhone' : /iPad/.test(ua) ? 'iPad' : /Android/.test(ua) ? 'Android' : 'Aparelho';

  async function parear(req, res, fora) {
    if (!req.headers.origin || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { erro: 'origem não permitida' });
    const { codigo: dito } = await leCorpo(req).catch(() => ({}));
    if (!codigo || codigo.ate < Date.now()) { codigo = null; return json(res, 410, { erro: 'O código venceu. No computador, abra "Usar no celular" para ver outro.' }); }
    if (typeof dito !== 'string' || !igual(dito.replace(/\D/g, ''), codigo.valor)) {
      // Cinco erros derrubam o código, para ninguém descobrir por tentativa.
      if (++codigo.erros >= 5) codigo = null;
      return json(res, 401, { erro: codigo ? 'Código errado. Confira na tela do computador.' : 'Foram muitos erros. Gere outro código no computador.' });
    }
    const t = crypto.randomBytes(32).toString('hex'), em = new Date().toISOString();
    codigo = null; conf.aparelhos.push({ id: crypto.randomBytes(4).toString('hex'), nome: nome(req.headers['user-agent'] || ''), chave: resumo(t), em, ...(fora ? { fora: true } : {}) }); guarda();
    res.setHeader('Set-Cookie', cookie(t, fora)); json(res, 200, {});
  }

  async function doCelular(req, res, fora) {
    const host = (req.headers.host || '').toLowerCase(), de = (req.socket.remoteAddress || '').replace('::ffff:', '');
    // Fora de casa, quem bate aqui é o Tailscale deste computador, com o endereço da sua rede privada. Acesso público (Funnel) é recusado.
    const pode = fora ? de === '127.0.0.1' && !!conf.fora && host === conf.fora.host && !req.headers['tailscale-funnel-request']
      : privado(de) && [...enderecos(), os.hostname().toLowerCase() + '.local'].map(x => `${x}:${porta}`).includes(host);
    if (!pode || (req.headers.origin && req.headers.origin.toLowerCase() !== (fora ? 'https://' : 'http://') + host)) return json(res, 403, { erro: 'origem não permitida' });
    const url = req.url.split('?')[0];
    if (publico(req, res, url)) return;
    if (req.method === 'POST' && url === '/parear') return parear(req, res, fora);
    if (!aparelho(req)) {
      if (req.method === 'GET' && url === '/') { res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' }); return res.end(fs.readFileSync(path.join(__dirname, 'parear.html'))); }
      return json(res, 401, { erro: 'Este aparelho não está autorizado.' });
    }
    if (url === '/api/celular') return json(res, 404, { erro: 'não encontrado' });
    // Renova o prazo a cada abertura.
    if (url === '/') res.setHeader('Set-Cookie', cookie(/roadgame=([a-f0-9]{64})/.exec(req.headers.cookie)[1], fora));
    return atende(req, res);
  }

  // Ícone e nome do app na tela de início. Não têm nada seu.
  function publico(req, res, url) {
    if (req.method !== 'GET') return false;
    if (url === '/icone.png') { res.writeHead(200, { 'Content-Type': 'image/png', 'Cache-Control': 'max-age=86400' }); res.end(fs.readFileSync(path.join(__dirname, 'icone.png'))); return true; }
    if (url !== '/app.json') return false;
    res.writeHead(200, { 'Content-Type': 'application/manifest+json' });
    res.end(JSON.stringify({ name: 'Agenda de estudos Java', short_name: 'Agenda Java', lang: 'pt-BR', start_url: '/', scope: '/', display: 'standalone', background_color: '#ffcf33', theme_color: '#ffcf33', icons: [{ src: '/icone.png', sizes: '512x512', type: 'image/png' }] }));
    return true;
  }

  const cria = (fora, p, onde, falhou) => new Promise(ok => {
    const s = http.createServer((req, res) => doCelular(req, res, fora).catch(e => { console.log('Celular: ' + e.message); if (!res.headersSent) json(res, 500, { erro: 'Algo falhou. Tente de novo.' }); }));
    s.on('error', e => { const m = e.code === 'EADDRINUSE' ? `A porta ${p} já está em uso por outro programa.` : e.message; console.log('Celular: ' + m); falhou(m); ok(null); });
    s.listen(p, onde, () => { console.log(`Acesso pelo celular ligado na porta ${p}.`); ok(s); });
  });
  const abre = async () => { if (servidor) return; erro = ''; servidor = await cria(false, porta, '0.0.0.0', m => { erro = m; }); };
  const abreFora = async () => { if (servFora) return; servFora = await cria(true, portaFora, '127.0.0.1', m => { erroFora = m; }); };
  const fecha = s => { if (s) { s.close(); s.closeAllConnections?.(); } };

  // Tailscale: a agenda só usa o programa que você instalou. Ela não entra na sua conta.
  const TS = process.env.TAILSCALE || [path.join(process.env.ProgramFiles || 'C:\\Program Files', 'Tailscale', 'tailscale.exe')].find(f => fs.existsSync(f)) || 'tailscale';
  const roda = (...a) => new Promise(ok => execFile(TS, a, { timeout: 15000, windowsHide: true, maxBuffer: 4e6 }, (e, out, err) => ok({ e, out: String(out), err: String(err) })));
  const lePara = s => { try { return JSON.parse(s); } catch { return null; } };
  async function tailscale() {
    if (ts && Date.now() - tsEm < 4000) return ts;
    const r = await roda('status', '--json'), d = lePara(r.out); tsEm = Date.now();
    const host = d?.Self?.DNSName?.replace(/\.$/, '').toLowerCase() || '';
    return ts = r.e?.code === 'ENOENT' ? { app: false } : { app: true, entrou: d?.BackendState === 'Running' && /^[a-z0-9-]+(\.[a-z0-9-]+)*\.ts\.net$/.test(host), host };
  }
  const ALVO = `http://127.0.0.1:${portaFora}`;
  async function ligaFora() {
    if (pedido) return; erroFora = ''; ts = null; const t = await tailscale(); if (!t.app || !t.entrou) return;
    // Não passa por cima de outra coisa que você já publique nesse endereço.
    const atual = lePara((await roda('serve', 'status', '--json')).out)?.Web?.[t.host + ':443']?.Handlers?.['/'];
    if (atual && atual.Proxy !== ALVO) { erroFora = 'O Tailscale já usa esse endereço para outro programa seu, então não mexi.'; return; }
    await abreFora(); if (!servFora) return;
    conf.fora = { host: t.host }; guarda();
    // Na primeira vez, o Tailscale mostra um link para você aceitar o uso de HTTPS, e fica esperando.
    const p = spawn(TS, ['serve', '--bg', '--https=443', ALVO], { windowsHide: true }), eu = pedido = { link: null, p }; let tudo = '';
    const le = d => { tudo = (tudo + d).slice(-8000); eu.link ||= /https:\/\/login\.tailscale\.com\/[^\s"'<>]+/.exec(tudo)?.[0] || null; };
    p.stdout.on('data', le); p.stderr.on('data', le);
    const prazo = setTimeout(() => p.kill(), 10 * 60000);
    const fim = c => { clearTimeout(prazo); if (pedido !== eu) return; pedido = null; if (c === 0) { conf.fora = { host: t.host, ligado: true }; guarda(); novoCodigo(); return; }
      console.log('Tailscale: ' + tudo.trim()); erroFora = eu.link ? 'O tempo para aceitar no site do Tailscale acabou. Tente de novo.' : 'O Tailscale recusou: ' + (tudo.trim().split('\n').pop() || 'sem explicação').slice(0, 300); fecha(servFora); servFora = null; conf.fora = null; guarda(); };
    p.on('error', () => fim(1)); p.on('close', fim);
    await new Promise(r => setTimeout(r, 1500));
  }
  async function desligaFora() {
    const p = pedido; pedido = null; p?.p.kill(); erroFora = '';
    const ligou = conf.fora?.ligado; fecha(servFora); servFora = null; conf.fora = null; guarda();
    if (ligou) { const r = await roda('serve', '--https=443', 'off'); if (r.e) console.log('Tailscale: ' + r.err); }
  }

  const novoCodigo = () => { codigo = { valor: String(crypto.randomInt(1e6)).padStart(6, '0'), ate: Date.now() + VALE, erros: 0 }; };
  async function estado() {
    if (codigo && codigo.ate < Date.now()) codigo = null;
    const ip = await principal(), base = ip && `http://${ip}:${porta}/`, t = await tailscale(), foraOk = !!(servFora && conf.fora?.ligado);
    const baseFora = foraOk ? `https://${conf.fora.host}/` : null, vale = (servidor || foraOk) && codigo;
    return { ligado: !!servidor, erro, endereco: base, codigo: vale ? codigo.valor : null, qr: servidor && vale && base ? qr(base + '#' + codigo.valor) : null,
      fora: { app: t.app, entrou: !!t.entrou, mudou: foraOk && !!t.entrou && t.host !== conf.fora.host, ligando: !!pedido, link: pedido?.link || null, ligado: foraOk, endereco: baseFora, qr: vale && baseFora ? qr(baseFora + '#' + codigo.valor) : null, erro: erroFora },
      aparelhos: conf.aparelhos.map(({ id, nome, em, fora }) => ({ id, nome, em, fora: !!fora })) };
  }
  // Só o próprio computador chega aqui.
  async function rota(req, res) {
    if (req.method === 'GET') return json(res, 200, await estado());
    if (req.method !== 'POST') return json(res, 405, { erro: 'método' });
    if (!req.headers.origin || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { erro: 'origem não permitida' });
    const { acao, id } = await leCorpo(req).catch(() => ({}));
    if (acao === 'ligar') { await abre(); conf.ligado = !!servidor; guarda(); }
    else if (acao === 'desligar') { fecha(servidor); servidor = null; conf.ligado = false; guarda(); }
    else if (acao === 'ligar-fora') await ligaFora();
    else if (acao === 'desligar-fora') await desligaFora();
    else if (acao === 'remover') { conf.aparelhos = conf.aparelhos.filter(a => a.id !== id); guarda(); }
    else if (acao !== 'codigo') return json(res, 400, { erro: 'ação' });
    if ((acao === 'ligar' || acao === 'codigo') && (servidor || servFora)) novoCodigo();
    if (!servidor && !servFora) codigo = null;
    json(res, 200, await estado());
  }
  if (conf.fora?.ligado) abreFora(); else conf.fora = null;
  if (conf.ligado) abre();
  return { rota, publico };
};

// QR code versão 3 ou 5, correção L, até 106 letras. Devolve o tamanho da grade e o desenho pronto para um <path>.
function qr(texto) {
  const dados = [...Buffer.from(texto)], [N, CD, CE] = dados.length <= 53 ? [29, 55, 15] : [37, 108, 26]; if (dados.length > CD - 2) return null;
  let bits = '0100' + dados.length.toString(2).padStart(8, '0') + dados.map(b => b.toString(2).padStart(8, '0')).join('') + '0000';
  const D = bits.match(/.{8}/g).map(b => parseInt(b, 2)); for (let i = 0; D.length < CD; i++) D.push(i % 2 ? 17 : 236);
  const exp = [], log = []; for (let i = 0, x = 1; i < 255; i++) { exp[i] = x; log[x] = i; x <<= 1; if (x > 255) x ^= 285; }
  const vezes = (a, b) => a && b ? exp[(log[a] + log[b]) % 255] : 0;
  let g = [1]; for (let i = 0; i < CE; i++) { const n = [...g, 0]; g.forEach((c, j) => { n[j + 1] ^= vezes(c, exp[i]); }); g = n; }
  const r = [...D, ...Array(CE).fill(0)]; for (let i = 0; i < CD; i++) { const f = r[i]; g.forEach((c, j) => { r[i + j] ^= vezes(c, f); }); }
  bits = [...D, ...r.slice(CD)].map(b => b.toString(2).padStart(8, '0')).join('');
  const M = Array.from({ length: N }, () => Array(N).fill(null)), poe = (y, x, v) => { if (M[y]?.[x] !== undefined) M[y][x] = +v; };
  for (const [y, x] of [[0, 0], [0, N - 7], [N - 7, 0]]) for (let i = -1; i < 8; i++) for (let j = -1; j < 8; j++) { const d = Math.max(Math.abs(i - 3), Math.abs(j - 3)); poe(y + i, x + j, d !== 2 && d < 4); }
  for (let i = -2; i < 3; i++) for (let j = -2; j < 3; j++) poe(N - 7 + i, N - 7 + j, Math.max(Math.abs(i), Math.abs(j)) !== 1);
  for (let i = 8; i < N - 8; i++) { poe(6, i, i % 2 === 0); poe(i, 6, i % 2 === 0); }
  const F = 0b111011111000100; // formato: correção L, máscara 0
  for (let i = 0; i < 15; i++) {
    const v = F >> i & 1;
    if (i < 6) poe(i, 8, v); else if (i < 8) poe(i + 1, 8, v); else if (i === 8) poe(8, 7, v); else poe(8, 14 - i, v);
    if (i < 8) poe(8, N - 1 - i, v); else poe(N - 15 + i, 8, v);
  }
  poe(N - 8, 8, 1);
  let k = 0;
  for (let c = N - 1, sobe = true; c > 0; c -= 2, sobe = !sobe) { if (c === 6) c--; for (let i = 0; i < N; i++) { const y = sobe ? N - 1 - i : i; for (const x of [c, c - 1]) if (M[y][x] === null) M[y][x] = +(bits[k++] || 0) ^ +((y + x) % 2 === 0); } }
  return { n: N, d: M.flatMap((L, y) => L.map((v, x) => v ? `M${x} ${y}h1v1h-1z` : '')).join('') };
}
module.exports.qr = qr;
