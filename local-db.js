// Versão local do banco: mesma interface que a página usa, gravando pelo servidor Node em dados.json.
{
  let docs = {}, pronto = false, rev = 0; const ouvintes = [];
  const avisa = () => ouvintes.forEach(f => f());
  const api = async (metodo, caminho, corpo) => {
    const r = await fetch('/api/' + caminho, { method: metodo, headers: { 'Content-Type': 'application/json' }, body: corpo && JSON.stringify(corpo) });
    if (r.status === 401) location.reload(); // o acesso deste celular foi retirado
    if (!r.ok) throw new Error('Falha ao salvar: ' + r.status);
    const n = +r.headers.get('X-Rev');
    // Outro aparelho gravou no meio do caminho: busca tudo de novo.
    if (metodo !== 'GET') { if (n === rev + 1) rev = n; else if (n > rev) setTimeout(novidade, 300); }
    return caminho === 'docs' ? { n, d: await r.json() } : r.json();
  };
  const carrega = async (vez = 0) => { const { n, d } = await api('GET', 'docs'); if (n < rev && vez < 2) return carrega(vez + 1); docs = d; rev = n; pronto = true; avisa(); };
  // PC e celular usam os mesmos registros. Ao voltar para a tela, e a cada 15 segundos, confere se o outro mudou algo.
  let vendo = false;
  const novidade = async () => {
    if (!pronto || vendo || document.visibilityState !== 'visible') return; vendo = true;
    try { const r = await fetch('/api/rev'); if (r.status === 401) location.reload(); else if (r.ok && +r.headers.get('X-Rev') !== rev) await carrega(); } catch {} finally { vendo = false; }
  };
  setInterval(novidade, 15000); addEventListener('focus', novidade); document.addEventListener('visibilitychange', novidade);
  const foto = c => ({ id: c.split('/')[1], exists: c in docs, data: () => docs[c], metadata: { fromCache: false } });
  const escuta = (monta, cb) => { const f = () => pronto && cb(monta()); ouvintes.push(f); f(); };
  const doc = c => ({
    set: async d => { docs[c] = await api('PUT', c, d); avisa(); },
    update: async d => { docs[c] = await api('PATCH', c, d); avisa(); },
    delete: async () => { await api('DELETE', c); delete docs[c]; avisa(); },
    onSnapshot: cb => escuta(() => foto(c), cb)
  });
  const collection = n => ({
    limit: () => collection(n),
    onSnapshot: cb => escuta(() => ({ docs: Object.keys(docs).filter(k => k.startsWith(n + '/')).map(foto), metadata: { fromCache: false } }), cb)
  });
  // Estudo rápido: a página pede, o servidor fala com o Gemini.
  window.estudoIA = {
    temChave: async () => { const r = await fetch('/api/rapido'); if (!r.ok) throw new Error('reiniciar'); return (await r.json()).chave; },
    gera: async tema => {
      let r;
      try { r = await fetch('/api/rapido', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ tema }) }); }
      catch { throw Object.assign(new Error('A agenda não respondeu. Confira se ela ainda está no ar.'), { codigo: 'agenda' }); }
      const d = await r.json().catch(() => ({}));
      if (!r.ok) throw Object.assign(new Error(d.erro || 'Não consegui gerar os cartões.'), { codigo: d.codigo });
      await carrega(); return d.lote;
    }
  };
  // Mão na massa: o servidor compila e roda o código com o JDK deste computador.
  const java = async corpo => {
    let r;
    try { r = await fetch('/api/java', corpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : undefined); }
    catch { throw Object.assign(new Error('A agenda não respondeu. Confira se ela ainda está no ar.'), { codigo: 'agenda' }); }
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error(d.erro || 'Não consegui rodar o código.'), { codigo: r.status === 404 && !d.codigo ? 'reiniciar' : d.codigo });
    return d;
  };
  window.maoNaMassa = { info: () => java(), confere: (id, codigo) => java({ id, codigo }), pista: (id, codigo, resultado) => java({ id, codigo, resultado, pista: true }) };
  // Só no computador: liga o acesso e mostra o código para o celular.
  if (['localhost', '127.0.0.1'].includes(location.hostname)) window.celular = async corpo => {
    const r = await fetch('/api/celular', corpo ? { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corpo) } : undefined);
    if (!r.ok) throw new Error(r.status === 404 ? 'reiniciar' : 'falhou'); return r.json();
  };
  window.claude = { use: async nome => { if (nome !== 'db') return null; await carrega(); return { doc, collection }; } };
}
