// Mão na massa: compila e roda o código escrito na página, com o JDK deste computador, e compara o que apareceu na tela.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path'), { spawn } = require('node:child_process');
const WIN = process.platform === 'win32', EXE = WIN ? '.exe' : '', LIMITE = 10000, MINIMA = 17;
const lista = () => JSON.parse(fs.readFileSync(path.join(__dirname, 'exercicios.json'), 'utf8'));

function executa(cmd, args, cwd, limite) {
  return new Promise(ok => {
    let saida = '', tempo = false, p;
    try { p = spawn(cmd, args, { cwd, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] }); } catch (e) { return ok({ codigo: -1, saida: e.message }); }
    const junta = d => { if (saida.length < 2e6) saida += d; };
    p.stdout.setEncoding('utf8').on('data', junta); p.stderr.setEncoding('utf8').on('data', junta);
    const t = setTimeout(() => { tempo = true; if (WIN) spawn('taskkill', ['/pid', String(p.pid), '/T', '/F'], { windowsHide: true }).on('error', () => p.kill()); else p.kill('SIGKILL'); }, limite);
    p.on('error', e => { clearTimeout(t); ok({ codigo: -1, saida: e.message }); });
    p.on('close', codigo => { clearTimeout(t); ok({ codigo, saida, tempo }); });
  });
}

// Procura o JDK onde os instaladores costumam deixar. Assim, instalar um não exige reiniciar a agenda.
let jdk = null, procurando = null;
async function procura() {
  if (jdk && fs.existsSync(jdk.javac)) return jdk;
  const L = [], e = process.env, casa = os.homedir(), filhos = (d, sub = '') => { try { for (const n of fs.readdirSync(d)) L.push(path.join(d, n, sub)); } catch {} };
  if (e.JAVA_HOME) L.push(e.JAVA_HOME);
  for (const d of (e.PATH || e.Path || '').split(path.delimiter)) if (d) L.push(path.dirname(d));
  filhos(path.join(casa, '.jdks'));
  if (WIN) {
    const pf = e.ProgramFiles || 'C:\\Program Files', la = e.LOCALAPPDATA || path.join(casa, 'AppData', 'Local');
    for (const f of ['Eclipse Adoptium', 'Java', 'Microsoft', 'Amazon Corretto', 'Zulu', 'BellSoft']) filhos(path.join(pf, f));
    filhos(path.join(la, 'Programs', 'Eclipse Adoptium')); filhos(path.join(pf, 'JetBrains'), 'jbr'); filhos(path.join(la, 'Programs'), 'jbr');
  } else filhos('/usr/lib/jvm');
  let melhor = null;
  for (const d of new Set(L.map(x => path.resolve(x)))) {
    const javac = path.join(d, 'bin', 'javac' + EXE), java = path.join(d, 'bin', 'java' + EXE);
    if (!fs.existsSync(javac) || !fs.existsSync(java)) continue;
    const m = (await executa(javac, ['-version'], undefined, 8000)).saida.match(/javac (\d+)(?:\.(\d+))?/);
    const versao = m ? (m[1] === '1' ? +m[2] : +m[1]) : 0;
    if (versao && (!melhor || versao > melhor.versao)) melhor = { versao, javac, java };
  }
  return melhor && melhor.versao >= MINIMA ? (jdk = melhor) : melhor;
}
const acha = () => procurando ||= procura().finally(() => { procurando = null; });
async function info() { const j = await acha(), x = lista(); return { versao: j?.versao || 0, serve: !!j && j.versao >= MINIMA, exercicios: x.exercicios.map(({ testes, ...e }) => ({ ...e, testes: testes.map(t => t.rotulo) })) }; }
const exercicio = id => lista().exercicios.find(e => e.id === id);

// As mensagens do javac mais comuns, em português. A original aparece junto, para você ir se acostumando.
const ERROS = [
  [/^'(.+)' expected/, (m) => m[1] === ';' ? 'Faltou um ponto e vírgula.' : `O Java esperava encontrar ${m[1]} aqui.`],
  [/reached end of file/, () => 'O código acabou antes da hora. Falta fechar uma chave }.'],
  [/class, interface, enum, or record expected/, () => 'Tem algo fora de uma classe. Talvez haja uma chave } sobrando.'],
  [/incompatible types: possible lossy conversion from (\w+) to (\w+)/, m => `Um ${m[1]} não cabe em ${m[2]} sem perder parte do valor.`],
  [/incompatible types: (.+) cannot be converted to (.+)/, m => `Os tipos não combinam: isto é ${m[1]}, e aqui o Java espera ${m[2]}.`],
  [/incompatible types/, () => 'O tipo do valor não combina com o que o Java espera aqui.'],
  [/missing return statement/, () => 'O método promete devolver um valor, mas existe um caminho sem return.'],
  [/variable (\w+) might not have been initialized/, m => `A variável ${m[1]} está sendo usada sem ter recebido um valor.`],
  [/variable (\w+) is already defined/, m => `Já existe uma variável chamada ${m[1]} aqui.`],
  [/cannot assign a value to final variable (\w+)/, m => `${m[1]} é final: não dá para trocar o valor depois.`],
  [/local variables referenced from a lambda/, () => 'A lambda só pode usar variáveis locais que nunca mudam.'],
  [/unreported exception (\w+)/, m => `${m[1]} precisa de um try/catch aqui ou de um throws na assinatura.`],
  [/does not override abstract method (.+) in (\w+)/, m => `Falta escrever o método ${m[1]}, combinado em ${m[2]}. Confira também se ele é public.`],
  [/attempting to assign weaker access/, () => 'O método que vem da interface precisa ser public.'],
  [/has private access/, () => 'Este membro é private: só a própria classe enxerga.'],
  [/non-static .+ cannot be referenced from a static context/, () => 'O main é static. Para usar isto direto nele, também precisa ser static.'],
  [/constructor (\w+) in .+ cannot be applied/, m => `Os valores passados não combinam com o construtor de ${m[1]}.`],
  [/method (\w+) in .+ cannot be applied/, m => `Os valores passados não combinam com os parâmetros de ${m[1]}.`],
  [/unclosed string literal/, () => 'Faltou fechar as aspas do texto.'],
  [/not a statement/, () => 'Esta linha não é uma instrução completa.'],
  [/unreachable statement/, () => 'Esta linha nunca seria executada.'],
  [/bad operand types/, () => 'Este operador não funciona com esses dois tipos.'],
  [/duplicate class/, () => 'Existem duas classes com o mesmo nome.']
];
const simbolo = t => { const m = t.match(/symbol:\s+(variable|class|method|constructor)?\s*(.+)/); return m && [{ variable: 'a variável', class: 'a classe', method: 'o método', constructor: 'o construtor' }[m[1]] || '', m[2].trim()].filter(Boolean).join(' '); };
function traduz(orig, bloco) {
  if (/cannot find symbol/.test(orig)) return `O Java não achou ${simbolo(bloco) || 'este nome'}. Confira se você criou e se escreveu igual, com as mesmas maiúsculas.`;
  if (/package .+ does not exist/.test(orig)) return 'O Java não achou este pacote. Confira o import.';
  for (const [re, f] of ERROS) { const m = orig.match(re); if (m) return f(m); }
  return '';
}
function leErros(txt) {
  const L = txt.replace(/\r/g, '').split('\n'), R = [];
  L.forEach((l, i) => { const m = l.match(/^(?:.*[\\/])?([\w$]+\.java):(\d+): error: (.*)$/); if (!m) return; let f = i + 1; while (f < L.length && !/\.java:\d+: |^\d+ errors?$/.test(L[f])) f++; R.push({ arquivo: m[1], linha: +m[2], orig: m[3], msg: traduz(m[3], L.slice(i, f).join('\n')), bloco: L.slice(i, f).join('\n') }); });
  return R;
}
const limpa = s => s.replace(/\r/g, '').split('\n').map(l => l.trimEnd()).join('\n').trim();
const J = JSON.stringify, de64 = s => Buffer.from(s || '', 'base64').toString('utf8');
const IMP = 'import java.math.*;import java.util.*;import java.util.function.*;import java.util.stream.*;';
const teste = T => `${IMP}
public class Teste__ {
  interface Acao { void faz() throws Exception; }
  static final java.io.PrintStream TELA = System.out;
  static String b(String s) { return Base64.getEncoder().encodeToString(String.valueOf(s).getBytes(java.nio.charset.StandardCharsets.UTF_8)); }
  static void t(int n, String arquivo, Acao a) {
    var m = new java.io.ByteArrayOutputStream() { public synchronized void write(int c) { if (count < 65536) super.write(c); } public synchronized void write(byte[] v, int i, int q) { if (count < 65536) super.write(v, i, q); } };
    String erro = ""; int linha = 0;
    System.setOut(new java.io.PrintStream(m, true, java.nio.charset.StandardCharsets.UTF_8));
    try { a.faz(); } catch (Throwable e) { erro = e.toString(); for (var q : e.getStackTrace()) if (arquivo.equals(q.getFileName())) { linha = q.getLineNumber(); break; } }
    System.out.flush(); System.setOut(TELA);
    TELA.println("@@" + n + " " + linha + " " + b(m.toString(java.nio.charset.StandardCharsets.UTF_8)) + " " + b(erro)); TELA.flush();
  }
  public static void main(String[] args) {
${T.map((x, i) => `    t(${i}, args[0], () -> {\n${x.codigo}\n    });`).join('\n')}
    System.exit(0);
  }
}
`;
async function roda(ex, codigo, apoio, j) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mao-na-massa-'));
  try {
    const sem = codigo.replace(/\/\*[\s\S]*?\*\/|\/\/.*|"(?:[^"\\\n]|\\.)*"/g, ' '), nome = (sem.match(/\bpublic\s+(?:(?:final|abstract|sealed)\s+)*(?:class|record|interface|enum)\s+(\w+)/) || [, 'Main'])[1];
    if (nome === 'Teste__') return { etapa: 'compila', erros: [{ linha: 1, msg: 'Use outro nome para a classe.' }] };
    const meu = nome + '.java', arq = [meu, 'Teste__.java'], grava = (n, t) => { const f = path.join(dir, n); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, t); };
    // Os imports do java.util entram sozinhos, sem mudar o número das linhas.
    const m = sem.match(/^\s*package\s+[\w.]+\s*;/); if (m) return { etapa: 'compila', erros: [{ linha: 1, msg: 'Aqui não precisa da linha package. Apague e rode de novo.' }] };
    grava(meu, IMP + codigo); grava('Teste__.java', teste(ex.testes));
    if (ex.spring) for (const n in apoio) { grava(n, apoio[n]); arq.push(n); }
    const utf = ['-Dfile.encoding=UTF-8', '-Dstdout.encoding=UTF-8', '-Dstderr.encoding=UTF-8', '-Dsun.stdout.encoding=UTF-8', '-Dsun.stderr.encoding=UTF-8', '-Duser.language=en', '-XX:TieredStopAtLevel=1'];
    const c = await executa(j.javac, [...utf.map(x => '-J' + x), '-encoding', 'UTF-8', '-parameters', '-proc:none', '-nowarn', '-Xdiags:compact', '-d', 'classes', ...arq], dir, 30000);
    if (c.codigo !== 0) {
      const E = leErros(c.saida), meus = E.filter(x => x.arquivo === meu);
      if (meus.length) return { etapa: 'compila', erros: meus.slice(0, 4).map(({ linha, orig, msg }) => ({ linha, orig, msg })) };
      const x = E.find(x => x.arquivo === 'Teste__.java');
      if (x) return { etapa: 'nomes', erros: [{ msg: /cannot find symbol/.test(x.orig) ? `Seu código compila, mas o teste procurou ${simbolo(x.bloco) || 'um nome'} e não achou. Confira os nomes e os parâmetros pedidos.` : 'Seu código compila, mas não combina com o jeito que o teste usa. Confira os tipos, os parâmetros e se falta static.', orig: x.orig }] };
      return { etapa: 'compila', erros: [{ msg: c.tempo ? 'O compilador demorou demais. Tente de novo.' : 'O compilador não terminou.', orig: c.saida.slice(0, 600) }] };
    }
    const r = await executa(j.java, ['-Xmx256m', '-Xshare:auto', ...utf, '-cp', 'classes', 'Teste__', meu], dir, LIMITE), R = {};
    for (const l of r.saida.split('\n')) { const m = l.match(/@@(\d+) (\d+) (\S*) ?(\S*)\s*$/); if (m) R[m[1]] = { linha: +m[2], veio: limpa(de64(m[3])), erro: de64(m[4]) }; }
    const testes = ex.testes.map((t, i) => { const v = R[i], espera = limpa(t.espera);
      if (!v) return { rotulo: t.rotulo, espera, veio: '', ok: false, erro: r.tempo ? 'Passou de 10 segundos. Talvez exista um laço que nunca termina.' : 'O programa terminou antes deste teste.' };
      const ok = !v.erro && v.veio === espera, junto = s => s.toLowerCase().replace(/\s+/g, '');
      return { rotulo: t.rotulo, espera, veio: v.veio.slice(0, 4000), ok, erro: v.erro.slice(0, 500), linha: v.linha, quase: !ok && !v.erro && junto(v.veio) === junto(espera) }; });
    return { etapa: 'teste', ok: testes.every(t => t.ok), testes };
  } finally { try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 3 }); } catch {} }
}
let rodando = false;
async function confere(id, codigo) {
  const falha = (status, c, m) => { throw Object.assign(new Error(m), { status, codigo: c }); };
  const x = lista(), ex = x.exercicios.find(e => e.id === id);
  if (!ex) falha(404, 'exercicio', 'Este exercício não existe mais. Aperte F5.');
  if (typeof codigo !== 'string' || !codigo.trim()) falha(400, 'vazio', 'Escreva o código primeiro.');
  if (codigo.length > 20000) falha(400, 'grande', 'O código passou de 20 mil letras.');
  if (rodando) falha(409, 'rodando', 'Ainda estou rodando o código anterior.');
  rodando = true;
  try { const j = await acha(); if (!j || j.versao < MINIMA) falha(503, 'sem-jdk', 'Falta instalar o JDK.'); return await roda(ex, codigo, x.apoio, j); } finally { rodando = false; }
}
module.exports = { info, exercicio, confere, roda, acha };
