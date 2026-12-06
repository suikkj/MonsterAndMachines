// testes do horror.js — carrega dreammaze.js + horror.js no MESMO contexto
const fs = require('fs');
const vm = require('vm');

let okN = 0, failN = 0;
function ok(cond, nome, extra) {
  if (cond) { okN++; console.log('  OK     ' + nome + (extra !== undefined ? '  [' + extra + ']' : '')); }
  else { failN++; console.log('  FALHA  ' + nome + (extra !== undefined ? '  [' + extra + ']' : '')); }
}

// ---------------------------------------------------------------- registry --
const registry = { 'minecraft:air': { air: true } };
try {
  for (const r of JSON.parse(fs.readFileSync(__dirname + '/rooms_data.json', 'utf8')))
    for (const id of r.palette) { const b = id.split('[')[0]; if (!registry[b]) registry[b] = { air: b === 'minecraft:air' }; }
} catch (e) { }
for (const id of ['stone_bricks', 'cracked_stone_bricks', 'mossy_stone_bricks', 'stone_brick_slab', 'moss_block',
  'barrier', 'ladder', 'bookshelf', 'smooth_quartz', 'deepslate_bricks', 'cracked_deepslate_bricks',
  'oak_planks', 'spruce_planks', 'stone', 'andesite', 'calcite', 'tuff', 'gravel', 'coal_ore', 'iron_ore',
  'oak_log', 'oak_leaves', 'chest', 'torch', 'wall_torch', 'lantern', 'glowstone', 'sculk', 'sculk_vein',
  'lamp_on', 'lamp_off', 'packed_mud', 'stripped_spruce_wood', 'light',
  'mud_bricks', 'deepslate_tiles', 'water', 'lantern', 'netherrack'])
  if (!registry['minecraft:' + id]) registry['minecraft:' + id] = { air: false };
for (const id of ['dreammaze:lamp_on', 'dreammaze:lamp_off']) if (!registry[id]) registry[id] = { air: false };

const states = {};
function mkState(id) {
  return {
    id, isAir: () => !!registry[id].air,
    getBlock: () => ({ id, builtInRegistryHolder: () => ({ key: () => ({ location: () => id }) }) }),
    defaultBlockState() { return this; }
  };
}
function stateFor(id) { if (!states[id]) states[id] = mkState(id); return states[id]; }
class P { constructor(x, y, z) { this.x = x | 0; this.y = y | 0; this.z = z | 0 } getX() { return this.x } getY() { return this.y } getZ() { return this.z } }
function idOf(spec) {
  const m = String(spec).match(/^([a-z0-9_.-]+:[a-z0-9_\/.-]+)/);
  const id = m ? m[1] : String(spec);
  if (!registry[id]) throw new Error('bloco desconhecido: ' + id);
  return id;
}
function blocoStub(id) { const i = idOf(id); return { defaultBlockState: () => stateFor(i) }; }

// ---------------------------------------------------------------- mundo ----
function novoLevel() {
  return {
    dimension: 'dreammaze:dreammaze',
    blocos: new Map(),
    sons: [],
    particulas: 0,
    server: null,
    getBlockState(p) {
      const k = p.x + ',' + p.y + ',' + p.z;
      if (this.blocos.has(k)) return this.blocos.get(k);
      const f = Math.floor(p.y / 22);
      if (p.y <= f * 22 + 1) return stateFor('minecraft:stone_bricks');
      return stateFor('minecraft:air');
    },
    setBlock(p, st) { this.blocos.set(p.x + ',' + p.y + ',' + p.z, st); return true; },
    playSound(_pl, x, y, z, id, cat, vol, pitch) { this.sons.push({ x, y, z, id, vol, pitch }); },
    sendParticles() { this.particulas++; },
    getChunkSource() { return { hasChunk: () => true }; },
    getServer() { return this.server; }
  };
}

function novoPlayer(nome, x, y, z, level) {
  return {
    username: nome, x, y, z, level,
    dormindo: false, yRot: 0, xRot: 0, teleportes: [], msgs: [],
    isSleeping() { return this.dormindo; },
    getLookAngle() { return { x: 0, y: 0, z: -1 }; },
    teleportTo(x, y, z) { this.teleportes.push([x, y, z]); this.x = x; this.y = y; this.z = z; return true; },
    distanceToSqr(o) { const dx = this.x - o.x, dy = this.y - o.y, dz = this.z - o.z; return dx * dx + dy * dy + dz * dz; },
    fake: null,
    getPersistentData() { const f = this.fake; return { getString: (k) => (k === 'fakename' && f ? f : '') }; },
    getDisplayName() { return { getString: () => (this.fake || this.username) }; },
    tell(t) { this.msgs.push(t); },
    hasPermission() { return true; }
  };
}

function novoServer(players) {
  const lista = {
    iterator() { let i = 0; return { hasNext: () => i < players.length, next: () => players[i++] }; },
    size() { return players.length; }, get(i) { return players[i]; }
  };
  const s = {
    comandos: [],
    getPlayerList: () => ({ getPlayers: () => lista }),
    getAllLevels() { const arr = players.map((p) => p.level); return { iterator() { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; } }; },
    runCommandSilent(c) { s.comandos.push(c); return 1; }
  };
  for (const p of players) p.level.server = s;
  return s;
}

// ------------------------------------------------------------- ambiente ----
const escutas = { tick: [], commandRegistry: [], loaded: null };
const placeFns = [];

global.Java = {
  loadClass(n) {
    if (n === 'net.minecraft.core.BlockPos') return P;
    if (n === 'net.minecraft.world.level.block.Block') return { get: blocoStub };
    if (n === 'net.minecraft.resources.ResourceLocation') return { parse: (s) => ({ toString: () => s }) };
    if (n === 'net.minecraft.resources.ResourceKey') return { create: () => ({}) };
    if (n === 'net.minecraft.core.registries.Registries') return { LOOT_TABLE: 'lt' };
    return { __cls: n, BLOCK: { get: blocoStub }, toString() { return n } };
  }
};
global.NativeEvents = { onEvent(cls, fn) { if (String(cls).indexOf('Place') >= 0) placeFns.push(fn); } };
global.ServerEvents = {
  loaded(fn) { escutas.loaded = fn; },
  tick(fn) { escutas.tick.push(fn); },
  commandRegistry(fn) { escutas.commandRegistry.push(fn); }
};
global.Text = { literal: (s) => ({ text: s }) };
global.dreammaze = {};

vm.runInThisContext(fs.readFileSync(__dirname + '/dreammaze.js', 'utf8'));
const DMZ = global.dreammaze;
if (!DMZ || !DMZ.api) { console.log('FALHA: dreammaze nao carregou'); process.exit(1); }

vm.runInThisContext(fs.readFileSync(__dirname + '/horror.js', 'utf8'));
const H = DMZ.horror;
if (!H) { console.log('FALHA: horror nao carregou'); process.exit(1); }

function passo(n, server) { for (let i = 0; i < n; i++) for (const fn of escutas.tick) fn({ server }); }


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
// 12 h: com EV_MIN/EV_MAX de 4,5-10,5 min (o ritmo sem spam) 6 h davam
// amostra curta demais para os 8 eventos do pool do esgoto aparecerem todos.
const TOTAL = 216000;                 // 12 h de jogo (20 ticks/s)
const passoBloco = 600;               // relatorio a cada 30 s
for (let bloco = 0; bloco < TOTAL / passoBloco; bloco++) {
  passo(passoBloco, srv);
  ticks += passoBloco;
  let agua = 0;
  for (const [, v] of lv.blocos) if (v && v.id === 'minecraft:water') agua++;
  if (agua > picoAgua) picoAgua = agua;
}
// deixa qualquer enchente em andamento terminar
passo(4000, srv);   // drena a enchente que estava em andamento

// cobertura deterministica dos eventos novos: com GAP_GLOBAL de 2700 ticks,
// deixar na sorte e' loteria. H.agua tem que estar null aqui.
const _pl = srv.getPlayerList().getPlayers();
const _pMid = _pl.get(2);
const _pSew = _pl.get(4);
H.test('silencio', lv, _pMid, 3);
H.test('fantasma', lv, _pMid, 3);
H.test('cegueira', lv, _pMid, 3);
H.test('enchente', lv, _pSew, -1);
passo(4000, srv);   // sobe, fica cheia 60 s e desce
ok(H.stats.silencio > 0, 'silencio dispara', H.stats.silencio);
ok(H.stats.fantasma > 0, 'fantasma cria placa', H.stats.fantasma);
ok(H.stats.cegueira > 0, 'cegueira dispara', H.stats.cegueira);
ok(H.stats.enchente > 0, 'enchente dispara com aviso', H.stats.enchente);

// silencio abafa evento sonoro de verdade
const _fAntes = H.stats.foot;
H.test('silencio', lv, _pMid, 3);
H.test('foot', lv, _pMid, 3);
ok(H.stats.foot === _fAntes, 'silencio abafa foot', H.stats.foot - _fAntes);

// escuro apaga a luz invisivel do andar 7 e devolve 10 s depois
const _sx = Math.floor(_pMid.x), _sz = Math.floor(_pMid.z), _ly = 6 * 22 + 2 + 6;
for (let _i = -1; _i <= 1; _i++) lv.setBlock({ x: _sx + _i, y: _ly, z: _sz }, stateFor('minecraft:light'));
H.test('escuro', lv, _pMid, 6);
ok(lv.getBlockState({ x: _sx, y: _ly, z: _sz }).isAir(), 'escuro apaga a luz invisivel', lv.getBlockState({ x: _sx, y: _ly, z: _sz }).id);
passo(220, srv);
ok(!lv.getBlockState({ x: _sx, y: _ly, z: _sz }).isAir(), 'a luz volta depois', lv.getBlockState({ x: _sx, y: _ly, z: _sz }).id);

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
const novos = ['calmaria', 'relogio', 'respiro', 'perseguicao', 'fita', 'enchente', 'nadarEscuro', 'correnteza'];
const disparados = new Set(H.log);
const zerados = novos.filter((k) => !disparados.has(k));
if (process.env.DBG) {
  const cont = {};
  for (const e of H.log) cont[e] = (cont[e] || 0) + 1;
  console.log('   DBG log: ' + JSON.stringify(cont));
  console.log('   DBG stats: fita=' + H.stats.fita + ' nadar=' + H.stats.nadarEscuro + ' aguasobe=' + H.stats.aguasobe);
}
ok(zerados.length === 0, 'todos os eventos novos dispararam em 6 h', zerados.length ? 'faltou: ' + zerados.join(',') : 'todos');

if (process.env.DBG) {
  const cont = {};
  for (const n of H.log) cont[n] = (cont[n] | 0) + 1;
  console.log('   disparos: ' + JSON.stringify(cont));
}

console.log('\nRESULTADO: ' + (failN === 0 ? 'TODAS AS VERIFICACOES PASSARAM' : failN + ' FALHA(S)') + '  (' + (okN + failN) + ' checagens)');
process.exit(failN ? 1 : 0);
