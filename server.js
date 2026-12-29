// Servidor da agenda. Só usa módulos do próprio Node: não precisa de npm install.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path');
const gemini = require('./gemini.js');
const PORTA = Number(process.env.PORT) || 3037;
const DADOS = path.join(__dirname, 'dados.json');

// Primeira execução: cria dados.json a partir do plano. Depois disso, nunca sobrescreve.
if (!fs.existsSync(DADOS)) {
  const plano = JSON.parse(fs.readFileSync(path.join(__dirname, 'plano.json'), 'utf8'));
  fs.writeFileSync(DADOS, JSON.stringify(Object.fromEntries(plano.map(o => [o.path, o.data])), null, 2));
}
const docs = JSON.parse(fs.readFileSync(DADOS, 'utf8'));

// Plano novo: acrescenta conceitos que faltam e atualiza os textos. Marcações, notas e nomes que você mudou ficam.
// Roda também ao abrir a página, então a próxima atualização do plano só pede F5.
function atualizaPlano() {
  const plano = JSON.parse(fs.readFileSync(path.join(__dirname, 'plano.json'), 'utf8'));
  const cfg = docs['config/plano'], novo = plano[0].data, de = cfg && (cfg.versao || 1);
  if (!cfg || de >= novo.versao) return;
  fs.copyFileSync(DADOS, path.join(__dirname, `dados-antes-da-versao-${novo.versao}.json`));
  const era = (o, v) => v === o.antes || (o.antigos || []).includes(v);
  for (const o of plano.slice(1)) {
    const atual = docs[o.path];
    if (!atual) { if ((o.v || 1) > de) docs[o.path] = o.data; continue; }
    const { titulo, oque, ponte, prova, link } = o.data;
    Object.assign(atual, { oque, ponte, prova, link }, era(o, atual.titulo) ? { titulo } : {});
  }
  if (era(plano[0], cfg.meta)) cfg.meta = novo.meta;
  cfg.etapas = novo.etapas; cfg.sobre = novo.sobre; cfg.versao = novo.versao;
  salva();
}

// Grava em arquivo temporário e renomeia, para não corromper os dados se a máquina desligar no meio.
let rev = Date.now(); // muda a cada gravação, para o PC e o celular saberem que há novidade
const salva = () => { rev++; fs.writeFileSync(DADOS + '.tmp', JSON.stringify(docs, null, 2)); fs.renameSync(DADOS + '.tmp', DADOS); };
atualizaPlano();
const json = (res, status, corpo) => { res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Rev': rev }); res.end(JSON.stringify(corpo)); };
const leCorpo = req => new Promise((ok, erro) => {
  let s = ''; req.setEncoding('utf8');
  req.on('data', p => { s += p; if (s.length > 256000) { erro(new Error('grande')); req.destroy(); } });
  req.on('end', () => { try { const v = JSON.parse(s); v && typeof v === 'object' && !Array.isArray(v) ? ok(v) : erro(new Error('json')); } catch (e) { erro(e); } });
  req.on('error', erro);
});

// Relê o java.js quando ele muda, para uma correção nele não pedir reinício.
let javaEm = 0;
function maoNaMassa() {
  const f = require.resolve('./java.js'), em = fs.statSync(f).mtimeMs;
  if (em !== javaEm) { delete require.cache[f]; javaEm = em; }
  return require(f);
}
// Só a própria página pode mandar código para rodar.
async function rodaJava(req, res) {
  try {
    if (req.method === 'GET') return json(res, 200, await maoNaMassa().info());
    if (req.method !== 'POST') return json(res, 405, { erro: 'método' });
    if (!req.headers.origin || !/^application\/json/.test(req.headers['content-type'] || '')) return json(res, 403, { erro: 'origem não permitida' });
    const { id, codigo, pista, resultado } = await leCorpo(req);
    if (pista) {
      const ex = maoNaMassa().exercicio(id);
      return ex && typeof codigo === 'string' ? json(res, 200, await gemini.pista(ex, codigo, resultado)) : json(res, 404, { codigo: 'exercicio', erro: 'Este exercício não existe mais. Aperte F5.' });
    }
    json(res, 200, await maoNaMassa().confere(id, codigo));
  } catch (e) {
    if (!e.codigo || !e.status) console.log('Mão na massa: ' + e.message);
    json(res, e.status || 500, { codigo: e.status ? e.codigo : 'interno', erro: e.status ? e.message : 'Não consegui rodar o código. Tente de novo.' });
  }
}

// Troca os cartões não guardados por novos. Se a IA falhar, os cartões antigos ficam onde estavam.
let gerando = false;
async function estudoRapido(req, res) {
  if (gerando) return json(res, 409, { codigo: 'gerando', erro: 'Já estou gerando cartões. Espere terminar.' });
  gerando = true;
  try {
    const { tema } = await leCorpo(req).catch(() => ({}));
    if (typeof tema !== 'string' || !tema.trim()) return json(res, 400, { erro: 'Escolha um assunto.' });
    const vistos = docs['config/rapido']?.vistos || [], assunto = tema.replace(/\s+/g, ' ').trim().slice(0, 120);
    const novos = await gemini.gera(assunto, vistos), lote = Date.now().toString(36);
    for (const c in docs) if (c.startsWith('cartoes/') && !docs[c].guardado) delete docs[c];
    novos.forEach((c, i) => { docs[`cartoes/${lote}-${i}`] = { ...c, tema: assunto, lote, guardado: false }; });
    docs['config/rapido'] = { vistos: [...vistos, ...novos.map(c => c.titulo)].slice(-60) };
    salva(); json(res, 200, { lote });
  } catch (e) {
    if (!e.codigo) console.log('Estudo rápido: ' + e.message);
    json(res, e.status || 500, { codigo: e.codigo || 'interno', erro: e.codigo ? e.message : 'Não consegui gerar os cartões. Tente de novo.' });
  } finally { gerando = false; }
}

// O que a agenda responde, depois de conferido quem está pedindo.
async function atende(req, res) {
  const url = req.url.split('?')[0];
  if (req.method === 'GET' && url === '/') {
    const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8').replace('</head>', '<script src="/local-db.js"></script></head>');
    res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }); return res.end(html);
  }
  if (req.method === 'GET' && url === '/local-db.js') { res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' }); return res.end(fs.readFileSync(path.join(__dirname, 'local-db.js'))); }
  if (req.method === 'GET' && url === '/api/docs') { try { atualizaPlano(); } catch (e) { console.log('Plano não atualizado: ' + e.message); } return json(res, 200, docs); }
  if (req.method === 'GET' && url === '/api/rev') return json(res, 200, {});
  if (url === '/api/rapido') {
    if (req.method === 'GET') return json(res, 200, { chave: gemini.temChave() });
    if (req.method !== 'POST') return json(res, 405, { erro: 'método' });
    return estudoRapido(req, res);
  }
  if (url === '/api/java') return rodaJava(req, res);
  const m = url.match(/^\/api\/((?:config|temas|dias|cartoes)\/[A-Za-z0-9-]{1,60})$/);
  if (!m) return json(res, 404, { erro: 'não encontrado' });
  try {
    if (req.method === 'DELETE') { delete docs[m[1]]; salva(); return json(res, 200, {}); }
    if (req.method !== 'PUT' && req.method !== 'PATCH') return json(res, 405, { erro: 'método' });
    const corpo = await leCorpo(req);
    if (req.method === 'PATCH' && !docs[m[1]]) return json(res, 404, { erro: 'não encontrado' });
    docs[m[1]] = req.method === 'PUT' ? corpo : { ...docs[m[1]], ...corpo };
    salva(); json(res, 200, docs[m[1]]);
  } catch (e) { json(res, 400, { erro: 'não foi possível salvar' }); }
}

const celular = require('./celular.js')({ porta: Number(process.env.PORT_CELULAR) || PORTA + 1, atende, json, leCorpo });
http.createServer(async (req, res) => {
  // Aceita só o próprio navegador nesta máquina, para outro site não mexer nos dados. O celular entra por outra porta, em celular.js.
  const locais = [`localhost:${PORTA}`, `127.0.0.1:${PORTA}`];
  if (!locais.includes(req.headers.host) || (req.headers.origin && !locais.includes(req.headers.origin.replace('http://', '')))) return json(res, 403, { erro: 'origem não permitida' });
  const url = req.url.split('?')[0];
  if (celular.publico(req, res, url)) return;
  if (url === '/api/celular') return celular.rota(req, res);
  return atende(req, res);
}).on('error', e => {
  console.log(e.code === 'EADDRINUSE' ? 'A agenda antiga ainda está aberta. Feche a outra janela preta e rode de novo.' : e.message);
  process.exit(1);
}).listen(PORTA, '127.0.0.1', () => console.log(`Agenda no ar: http://localhost:${PORTA}  (Ctrl+C para parar)`));
