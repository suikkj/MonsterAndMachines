"""Gera test_stress.js reaproveitando o harness do test_horror.js."""
import io

src = io.open('test_horror.js', encoding='utf-8').read()
corte = "console.log('1) registro');"
assert corte in src
harness = src[:src.index(corte)]

CORPO = r"""
// ============================================================================
//  STRESS: 6 horas simuladas, 5 jogadores, todos os andares + esgoto
// ============================================================================
console.log('STRESS 1) 6 h de diretor, 5 jogadores');

// Math.random deterministico: o stress tem que dar o mesmo resultado sempre
let _semente = 0x9e3779b9;
Math.random = function () {
  _semente |= 0; _semente = (_semente + 0x6D2B79F5) | 0;
  let t = Math.imul(_semente ^ (_semente >>> 15), 1 | _semente);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const erros = [];
const erroOriginal = console.error;
console.error = function (...args) {
  erros.push(args.map(String).join(' '));
  erroOriginal.apply(console, args);
};

const lv = novoLevel();
const jogadores = [
  novoPlayer('P0', 100.5, 2.5, 100.5, lv),        // andar 1
  novoPlayer('P1', 100.5, 24.5, 100.5, lv),       // andar 2
  novoPlayer('P2', 100.5, 68.5, 100.5, lv),       // andar 4
  novoPlayer('P3', 100.5, 112.5, 100.5, lv),      // andar 6
  novoPlayer('P4', 100.5, -18.5, 100.5, lv),      // esgoto
];
// lanternas no esgoto para o "nadar no escuro" ter o que apagar
for (let i = 0; i < 6; i++) lv.blocos.set((98 + i) + ',-18,' + (102 + i), stateFor('minecraft:lantern'));

const srv = novoServer(jogadores);
lv.server = srv;

// zera tudo antes da maratona
H.on = true;
H.cd = {};
H.proximo = {};
H.calmo = {};
H.pos = {};
H.parado = {};
H.corr = {};
H.perseguindo = {};
H.visitas = {};
H.agua = null;
for (const k of Object.keys(H.stats)) if (typeof H.stats[k] === 'number') H.stats[k] = 0;

let picoAgua = 0;
let ticks = 0;
const TOTAL = 108000;                 // 6 h de jogo (20 ticks/s)
const passoBloco = 600;               // relatorio a cada 30 s
for (let bloco = 0; bloco < TOTAL / passoBloco; bloco++) {
  passo(passoBloco, srv);
  ticks += passoBloco;
  let agua = 0;
  for (const [, v] of lv.blocos) if (v && v.id === 'minecraft:water') agua++;
  if (agua > picoAgua) picoAgua = agua;
}
// deixa qualquer enchente em andamento terminar
passo(4000, srv);
console.error = erroOriginal;

// o stub do harness nao implementa Component.getString(); o aviso vem do
// dreammaze no primeiro tick e nao existe em jogo.
const reais = erros.filter((e) => e.indexOf("reading 'getString'") < 0);

const s = H.stats;
console.log('   eventos: ' + s.eventos + ' | placas: ' + s.placa + ' | enchentes: ' + s.aguasobe +
  ' | perseguicoes: ' + s.perseguicao + ' | calmaria: ' + s.calmaria);

ok(reais.length === 0, 'nenhum erro de job/script em 6 h', reais.length ? reais[0].slice(0, 120) : 'zero');
ok(s.eventos > 0, 'algum evento disparou', s.eventos);
ok(s.eventos < 5 * 160, 'sem spam de eventos (max 160/jogador/6h)', s.eventos + ' eventos');
ok(s.eventos >= 8, 'eventos suficientes para a amostra', s.eventos);

// memoria
ok(H.jobs.length < 80, 'fila de jobs nao cresce sem limite', H.jobs.length + ' jobs');
ok(Object.keys(H.cd).length < 600, 'cooldowns nao vazam', Object.keys(H.cd).length + ' chaves');
ok(Object.keys(H.visitas).length <= 4000, 'visitas podadas', Object.keys(H.visitas).length);
ok(Object.keys(H.pos).length <= 5, 'rastreio de posicao so dos jogadores online', Object.keys(H.pos).length);

// agua
ok(picoAgua > 0, 'a enchente chegou a encher', picoAgua + ' blocos no pico');
let aguaFinal = 0;
for (const [, v] of lv.blocos) if (v && v.id === 'minecraft:water') aguaFinal++;
ok(aguaFinal === 0, 'nenhuma agua sobrou no fim', aguaFinal + ' blocos');
ok(H.agua === null, 'estado da enchente limpo', H.agua ? 'preso' : 'ok');

// cobertura de eventos novos
const novos = ['calmaria', 'relogio', 'respiro', 'perseguicao', 'fita', 'aguasobe', 'nadarEscuro', 'correnteza'];
const disparados = new Set(H.log);
const zerados = novos.filter((k) => !disparados.has(k));
ok(zerados.length === 0, 'todos os eventos novos dispararam em 6 h', zerados.length ? 'faltou: ' + zerados.join(',') : 'todos');

if (process.env.DBG) {
  const cont = {};
  for (const n of H.log) cont[n] = (cont[n] | 0) + 1;
  console.log('   disparos: ' + JSON.stringify(cont));
}

console.log('\nRESULTADO: ' + (failN === 0 ? 'TODAS AS VERIFICACOES PASSARAM' : failN + ' FALHA(S)') + '  (' + (okN + failN) + ' checagens)');
process.exit(failN ? 1 : 0);
"""

io.open('test_stress.js', 'w', encoding='utf-8', newline='\n').write(harness + CORPO)
print('test_stress.js gerado (%d linhas de harness)' % harness.count('\n'))
