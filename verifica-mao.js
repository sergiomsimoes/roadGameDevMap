// Confere os exercícios com o mesmo motor da agenda: a solução passa em tudo, e o código inicial não passa.
const fs = require('fs'), path = require('path'), java = require('./java.js'), X = require('./mao-exercicios.js');
const apoio = {}, anda = (d, r = '') => fs.readdirSync(d, { withFileTypes: true }).forEach(e => e.isDirectory() ? anda(path.join(d, e.name), r + e.name + '/') : apoio[r + e.name] = fs.readFileSync(path.join(d, e.name), 'utf8'));
anda(path.join(__dirname, 'apoio-spring'));
(async () => {
  const j = await java.acha(); let falhas = 0; const F = [...X], erro = (e, m) => { falhas++; console.log('FALHA', e.id, m); };
  if (new Set(X.map(e => e.id)).size !== X.length) throw new Error('id repetido');
  await Promise.all([1, 2, 3, 4].map(async () => { for (let e; (e = F.shift());) {
    const s = await java.roda(e, e.sol, apoio, j); if (!s.ok) erro(e, 'solução: ' + JSON.stringify(s));
    const b = await java.roda(e, e.base, apoio, j); if (b.ok) erro(e, 'o código inicial já passa');
  } }));
  console.log(`${X.length} exercícios, ${X.flatMap(e => e.testes).length} testes, Java ${j.versao}, ${falhas} falhas`);
  if (falhas) process.exit(1);
  // O código dos testes fica no servidor; a página recebe só o que mostra.
  fs.writeFileSync(path.join(__dirname, 'exercicios.json'), JSON.stringify({ exercicios: X, apoio }));
})();
