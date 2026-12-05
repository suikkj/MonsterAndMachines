// Teste de ponta a ponta do CAMINHO REAL: ChunkEvent.Load -> enqueue -> tick
// (drainQueue) -> buildFloor. Os outros testes chamam buildFloor direto, entao
// nao pegariam a fila recusando o esgoto.
const fs = require('fs');
global.console = console;
global.dreammaze = {};

const registry = { 'minecraft:air': { air: true } };
const estados = [
  'minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:cracked_stone_bricks',
  'minecraft:stone', 'minecraft:andesite', 'minecraft:calcite', 'minecraft:tuff', 'minecraft:gravel',
  'minecraft:coal_ore', 'minecraft:iron_ore', 'minecraft:deepslate_bricks', 'minecraft:cracked_deepslate_bricks',
  'minecraft:smooth_quartz', 'minecraft:spruce_planks', 'minecraft:bookshelf', 'minecraft:oak_planks',
  'minecraft:white_concrete', 'minecraft:pink_concrete', 'minecraft:light_blue_concrete', 'minecraft:sea_lantern',
  'minecraft:white_wool', 'minecraft:pink_wool', 'minecraft:chest', 'minecraft:mud_bricks', 'minecraft:deepslate_tiles',
  'minecraft:water', 'minecraft:lantern', 'minecraft:netherrack',
];
for (const id of estados) registry[id] = { air: false };
for (const r of JSON.parse(fs.readFileSync(__dirname + '/rooms_data.json', 'utf8')))
  for (const id of r.palette) { const b = id.split('[')[0]; if (!registry[b]) registry[b] = { air: false }; }

const states = {};
const mkState = (id) => (states[id] = states[id] || {
  id, isAir() { return !!registry[id].air; },
  getBlock() { return { id }; }, defaultBlockState() { return this; },
});
class FakePos { constructor(x, y, z) { this.x = x | 0; this.y = y | 0; this.z = z | 0; } }

const handlers = {};
const tickFns = [];
const carregados = {};
function loadClass(nome) {
  if (carregados[nome]) return carregados[nome];
  let c;
  if (nome === 'net.minecraft.core.BlockPos') c = FakePos;
  else if (nome === 'net.minecraft.resources.ResourceLocation') c = { parse: (s) => s };
  else if (nome === 'net.minecraft.core.registries.BuiltInRegistries') c = {
    BLOCK: { get(id) { if (!registry[id]) throw new Error('bloco ' + id); return { defaultBlockState: () => mkState(id) }; } },
  };
  else if (nome === 'net.minecraft.resources.ResourceKey') c = { create: (reg, id) => ({ reg, id }) };
  else if (nome === 'net.minecraft.core.registries.Registries') c = { LOOT_TABLE: 'minecraft:loot_table' };
  else c = { __class: nome };
  carregados[nome] = c;
  return c;
}
global.Java = { loadClass };
global.NativeEvents = {
  onEvent(cls, fn) { handlers[cls && cls.__class || String(cls)] = fn; },
};
global.ServerEvents = {
  loaded(fn) { }, tick(fn) { tickFns.push(fn); }, commandRegistry(fn) { },
};
global.Text = { literal: (s) => ({ text: s }) };

require('vm').runInThisContext(fs.readFileSync(__dirname + '/dreammaze.js', 'utf8'), { filename: 'dreammaze.js' });
const DMZ = global.dreammaze;
if (!DMZ || !DMZ.api) { console.error('API nao exposta'); process.exit(2); }
const A = DMZ.api, C = DMZ.cfg;

let fails = 0, checks = 0;
function ok(cond, label, extra) {
  checks++;
  if (!cond) { fails++; console.log('  FALHA  ' + label + (extra !== undefined ? '  [' + extra + ']' : '')); }
  else console.log('  OK     ' + label + (extra !== undefined ? '  [' + extra + ']' : ''));
}

// ------------------------------------------------------------------ mundo ---
function novoLevel() {
  const blocos = new Map();
  const lvl = {
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
    blocos,
    getBlockState(p) { const id = blocos.get(p.x + ',' + p.y + ',' + p.z); return mkState(id || 'minecraft:air'); },
    setBlock(p, s) {
      if (!s) throw new Error('estado nulo em ' + p.x + ',' + p.y + ',' + p.z);
      blocos.set(p.x + ',' + p.y + ',' + p.z, s.id);
      return true;
    },
    getChunkSource() { return { hasChunk: () => true, getChunk: () => ({}) }; },
    getBlockEntity() { return { setLootTable() { }, setLootTableSeed() { } }; },
    getServer() { return server; },
    getChunk() { return {}; },
  };
  return lvl;
}

function novoPlayer(x, y, z, lvl) {
  return {
    x, y, z, level: lvl,
    getServer() { return server; },
    persistentData: { _m: {}, getString(k) { return this._m[k] || ''; }, putString(k, v) { this._m[k] = v; }, putInt() { }, getInt() { return 0; } },
    tell() { }, sendSystemMessage() { }, getName() { return { getString: () => 'P' }; },
    getLookAngle() { return { x: 0, y: 0, z: 1 }; },
  };
}

const lvl = novoLevel();
const player = novoPlayer(215.5, 2.5, 215.5, lvl);
const listaPlayers = { size: () => 1, get: () => player };
const listaLevels = { iterator: () => { let i = 0; return { hasNext: () => i < 1, next: () => (i++, lvl) }; } };
const server = {
  getPlayerList() { return { getPlayers: () => listaPlayers }; },
  getAllLevels() { return listaLevels; },
  getLevel() { return lvl; },
  runCommandSilent() { return 1; },
  tickCount: 0,
  persistentData: { _m: {}, getString() { return ''; }, putString() { }, putInt() { }, getInt() { return 0; } },
};

function passo(n) { for (let i = 0; i < n; i++) { server.tickCount = (server.tickCount | 0) + 1; for (const fn of tickFns) fn({ server }); } }
function carregaChunk(cx, cz) {
  const h = handlers['net.neoforged.neoforge.event.level.ChunkEvent$Load'];
  if (!h) throw new Error('handler de ChunkEvent.Load nao registrado');
  h({ getLevel: () => lvl, getChunk: () => ({ getPos: () => ({ x: cx, z: cz }) }) });
}

console.log('=== caminho real: ChunkEvent.Load -> fila -> buildFloor ===\n');

console.log('1) andar 1 (y=2)');
carregaChunk(Math.floor(215 / 16), Math.floor(215 / 16));
passo(80);
const yPiso = 0, yParede = 5;
let piso = 0, parede = 0;
for (const [k, id] of lvl.blocos) {
  const y = parseInt(k.split(',')[1], 10);
  if (y === yPiso && id !== 'minecraft:air') piso++;
  if (y === yParede && id !== 'minecraft:air') parede++;
}
ok(piso > 0, 'laje do andar 1 construida pela fila', piso + ' blocos');
ok(parede > 0, 'paredes do andar 1 construidas', parede + ' blocos');
ok(DMZ.stats && DMZ.stats.built > 0, 'contador de construcao andou', DMZ.stats && DMZ.stats.built);

console.log('\n2) esgoto (y=-18)');
const lvl2 = novoLevel();
const p2 = novoPlayer(35.5, -18.5, 35.5, lvl2);
const lista2 = { size: () => 1, get: () => p2 };
server.getPlayerList = () => ({ getPlayers: () => lista2 });
server.getLevel = () => lvl2;
// troca o level devolvido por dreamLevel
const listaLevels2 = { iterator: () => { let i = 0; return { hasNext: () => i < 1, next: () => (i++, lvl2) }; } };
server.getAllLevels = () => listaLevels2;
// o script cacheia o Level por servidor; aqui o teste troca de mundo no mesmo
// objeto de servidor, entao zera o cache (no servidor real ele e' estavel)
DMZ.lvl = null;
DMZ.lvlSrv = null;
// handler usa event.getLevel() — passa o lvl2
const h = handlers['net.neoforged.neoforge.event.level.ChunkEvent$Load'];
h({ getLevel: () => lvl2, getChunk: () => ({ getPos: () => ({ x: 2, z: 2 }) }) });
passo(120);
const temPiso = [...lvl2.blocos.keys()].some((k) => { const p = k.split(','); return +p[1] === -22; });
const temTeto = [...lvl2.blocos.keys()].some((k) => { const p = k.split(','); return +p[1] === -1; });
const temAgua = [...lvl2.blocos.values()].some((v) => v === 'minecraft:water');
ok(temPiso, 'piso do esgoto em y=-22', temPiso ? 'ok' : 'NAO');
ok(temTeto, 'teto do esgoto em y=-1', temTeto ? 'ok' : 'NAO');
ok(temAgua, 'canais de agua no esgoto', temAgua ? 'ok' : 'NAO');
const esgotoMarcado = DMZ.built['2,2,-1'];

console.log('\n3) construcao imediata do chunk do jogador');
{
  const lv3 = novoLevel();
  const p3 = novoPlayer(100.5, 46.5, 100.5, lv3);
  server.getPlayerList = () => ({ getPlayers: () => ({ size: () => 1, get: () => p3 }) });
  server.getAllLevels = () => ({ iterator: () => { let i = 0; return { hasNext: () => i < 1, next: () => (i++, lv3) }; } });
  server.getLevel = () => lv3;
  // o script cacheia o Level por servidor; o teste troca de mundo no mesmo
  // objeto de servidor, entao zera o cache e o que foi marcado no mundo anterior
  DMZ.lvl = null;
  DMZ.lvlSrv = null;
  DMZ.built = {};
  DMZ.plates = {};
  const urgenAntes = DMZ.stats.urgent | 0;
  passo(10);
  const y0 = 2 * 22 + 2;                     // primeiro bloco acima da laje do andar 3
  let parede = 0;
  for (const [k, id] of lv3.blocos) {
    const y = parseInt(k.split(',')[1], 10);
    if (y >= y0 && y <= y0 + 18 && id !== 'minecraft:air') parede++;
  }
  ok(parede > 0, 'chunk do jogador construido sem esperar a fila', parede + ' blocos');
  ok((DMZ.stats.urgent | 0) > urgenAntes, 'via caminho urgente', (DMZ.stats.urgent | 0) - urgenAntes + ' builds');
  ok(Object.keys(DMZ.plates).length > 0, 'lajes marcadas (nao reconstroi 2x)', Object.keys(DMZ.plates).length + ' lajes');
}

console.log('\n4) fila');
ok(DMZ.queueN === 0, 'fila drenada', DMZ.queueN + ' pendentes');
ok(!!esgotoMarcado, 'esgoto marcado como construido', String(esgotoMarcado));

console.log('\nRESULTADO: ' + (fails === 0 ? 'TODAS AS VERIFICACOES PASSARAM' : fails + ' FALHA(S)') + '  (' + checks + ' checagens)');
process.exit(fails ? 1 : 0);
