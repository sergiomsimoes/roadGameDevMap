// Compila e roda em Java cada exercício da trilha. Também confere que as opções erradas não dão o mesmo resultado.
// Uso: node verifica-trilha.js  (precisa de JDK 21 ou mais novo). Com 0 falhas, grava as lições no index.html.
const fs = require('fs'), os = require('os'), path = require('path'), { spawnSync } = require('child_process');
const F = require('./trilha-fases.js'), casos = [], ver = [];
const IMP = 'import java.util.*;import java.util.function.*;import java.util.stream.*;\n';
const monta = (c, cheio) => IMP + (cheio ? c : `public class Main { public static void main(String[] args) throws Exception {\n${c}\n} }`);
const roda = (c, cheio) => casos.push(monta(c, cheio)) - 1;
const enche = (c, r) => { let i = 0; return c.replace(/___/g, () => r[i++]); };
const perm = a => a.length < 2 ? [a] : a.flatMap((x, i) => perm([...a.slice(0, i), ...a.slice(i + 1)]).map(p => [x, ...p]));
let falhas = 0; const erro = (n, m) => { falhas++; console.log('FALHA', n, m); };
// Ritmo: começa com explicação e nunca passa de duas perguntas seguidas.
for (const f of F) { let n = 9; for (const q of f.passos) if ((n = q.t === 'ler' ? 0 : n + 1) > 2) erro(f.tema, 'mais de duas perguntas sem explicação antes de: ' + q.p); if (f.passos.at(-1).t === 'ler') erro(f.tema, 'termina sem pergunta'); }
F.forEach(f => f.passos.forEach((q, i) => {
  const n = `${f.tema}.${i + 1} ${q.t}`;
  if (q.t !== 'ler' && !q.e) erro(n, 'sem explicação');
  if (q.o && new Set(q.o).size !== q.o.length && q.t !== 'ordenar') erro(n, 'opção repetida');
  if (q.t === 'escolher' && !q.o.includes(q.r)) erro(n, 'resposta fora das opções');
  if (q.txt || !q.c && q.t !== 'ordenar') return; // sem código Java: conferido à mão
  if (q.t === 'ler') { const k = roda(q.c, q.cheio); ver.push(R => R[k][0] === 'NC' && erro(n, 'exemplo não compila: ' + R[k][1])); }
  if (q.t === 'saida') {
    if (!q.o.includes(q.r)) erro(n, 'resposta fora das opções');
    const k = roda(q.c, q.cheio);
    ver.push(R => { const [s, o] = R[k], real = s === 'NC' ? 'Não compila' : s === 'EX' ? 'Erro ao executar' : o; if (real !== q.r) erro(n, `esperava ${JSON.stringify(q.r)}, deu ${s} ${JSON.stringify(o)}`); });
  }
  if (q.t === 'completar' || q.t === 'escrever') {
    const vagas = q.c.split('___').length - 1, k = q.t === 'completar' ? [roda(enche(q.c, q.r), q.cheio)] : q.r.map(r => roda(enche(q.c, [r]), q.cheio));
    if (q.t === 'completar' && (vagas !== q.r.length || !q.r.every(r => q.o.includes(r)))) erro(n, 'lacunas e respostas não batem');
    for (const x of k) ver.push(R => (R[x][0] !== 'OK' || R[x][1] !== q.s) && erro(n, `certa deu ${R[x]}`));
    if (q.t === 'completar') {
      const usa = (a, k) => k ? q.o.flatMap((o, j) => a.includes(j) ? [] : usa([...a, j], k - 1)) : [a];
      for (const c of usa([], vagas)) { const r = c.map(j => q.o[j]); if (r.join('|') === q.r.join('|')) continue; const x = roda(enche(q.c, r), q.cheio); ver.push(R => R[x][0] === 'OK' && R[x][1] === q.s && erro(n, 'outra resposta também funciona: ' + r)); }
    }
  }
  if (q.t === 'ordenar') {
    const k = roda(q.o.join('\n'), q.cheio); ver.push(R => (R[k][0] !== 'OK' || R[k][1] !== q.s) && erro(n, `certa deu ${R[k]}`));
    const vistas = new Set([q.o.join('\n')]);
    for (const p of perm(q.o)) { const c = p.join('\n'); if (vistas.has(c)) continue; vistas.add(c); const x = roda(c, q.cheio); ver.push(R => R[x][0] === 'OK' && R[x][1] === q.s && erro(n, 'outra ordem também funciona:\n' + c)); }
  }
}));
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'trilha-'));
fs.writeFileSync(T + '/casos.txt', casos.map(c => Buffer.from(c).toString('base64')).join('\n'));
fs.writeFileSync(T + '/Roda.java', `import javax.tools.*;import java.io.*;import java.net.URI;import java.nio.file.*;import java.util.*;import java.nio.charset.StandardCharsets;
public class Roda { public static void main(String[] a) throws Exception {
 var jc = ToolProvider.getSystemJavaCompiler(); var out = new PrintStream(new FileOutputStream(a[1]), true, "UTF-8"); var tela = System.out;
 var std = jc.getStandardFileManager(null, null, StandardCharsets.UTF_8);
 for (String l : Files.readAllLines(Path.of(a[0]))) {
  String src = new String(Base64.getDecoder().decode(l), StandardCharsets.UTF_8); var bytes = new HashMap<String, ByteArrayOutputStream>(); var d = new DiagnosticCollector<JavaFileObject>();
  var fm = new ForwardingJavaFileManager<JavaFileManager>(std) { public JavaFileObject getJavaFileForOutput(Location x, String n, JavaFileObject.Kind k, FileObject s) { return new SimpleJavaFileObject(URI.create("mem:///" + n.replace('.', '/') + ".class"), k) { public OutputStream openOutputStream() { var b = new ByteArrayOutputStream(); bytes.put(n, b); return b; } }; } };
  var f = new SimpleJavaFileObject(URI.create("string:///Main.java"), JavaFileObject.Kind.SOURCE) { public CharSequence getCharContent(boolean i) { return src; } };
  String st, tx;
  if (!jc.getTask(null, fm, d, List.of("-proc:none"), null, List.of(f)).call()) { st = "NC"; tx = d.getDiagnostics().get(0).getMessage(null); }
  else { var b = new ByteArrayOutputStream(); System.setOut(new PrintStream(b, true, "UTF-8"));
   var cl = new ClassLoader() { protected Class<?> findClass(String n) throws ClassNotFoundException { var x = bytes.get(n); if (x == null) throw new ClassNotFoundException(n); return defineClass(n, x.toByteArray(), 0, x.size()); } };
   try { cl.loadClass("Main").getMethod("main", String[].class).invoke(null, (Object) new String[0]); st = "OK"; tx = b.toString("UTF-8").strip().replace("\\r", ""); }
   catch (Throwable t) { st = "EX"; tx = String.valueOf(t.getCause() == null ? t : t.getCause()); } System.setOut(tela); }
  out.println(st + " " + Base64.getEncoder().encodeToString(tx.getBytes(StandardCharsets.UTF_8))); } } }`);
const j = spawnSync('java', [T + '/Roda.java', T + '/casos.txt', T + '/r.txt'], { encoding: 'utf8' });
if (j.status) { console.log(j.stderr); process.exit(1); }
const R = fs.readFileSync(T + '/r.txt', 'utf8').trim().split('\n').map(l => { const [s, b] = l.split(' '); return [s, Buffer.from(b || '', 'base64').toString()]; });
fs.rmSync(T, { recursive: true });
ver.forEach(f => f(R));
console.log(`${F.length} fases, ${F.flatMap(f => f.passos).filter(q => q.t !== 'ler').length} exercícios, ${casos.length} programas compilados, ${falhas} falhas`);
if (falhas) process.exit(1);
const pg = __dirname + '/index.html', novo = JSON.stringify(F).replace(/</g, '\\u003c');
fs.writeFileSync(pg, fs.readFileSync(pg, 'utf8').replace(/(<script type="application\/json" id="fases">).*?(<\/script>)/s, (m, a, b) => a + novo + b));
