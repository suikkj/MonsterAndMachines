// Reproduz o remodel ("o labirinto esta se refazendo") e checa vazamento de
// andar: bloco de um andar aparecendo na faixa de Y de outro.
const fs = require('fs');
global.console = console;
global.dreammaze = {};

const rooms = JSON.parse(fs.readFileSync(__dirname + '/rooms_data.json', 'utf8'));
const registry = { 'minecraft:air': { air: true } };
for (const r of rooms) for (const id of r.palette) {
  const b = id.split('[')[0];
  if (!registry[b]) registry[b] = { air: b === 'minecraft:air' };
}
for (const id of ['minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:cracked_stone_bricks',
  'minecraft:stone', 'minecraft:andesite', 'minecraft:calcite', 'minecraft:tuff', 'minecraft:gravel',
  'minecraft:coal_ore', 'minecraft:iron_ore', 'minecraft:deepslate_bricks', 'minecraft:cracked_deepslate_bricks',
  'minecraft:smooth_quartz', 'minecraft:spruce_planks', 'minecraft:bookshelf', 'minecraft:oak_planks',
  'minecraft:white_concrete', 'minecraft:pink_concrete', 'minecraft:light_blue_concrete', 'minecraft:sea_lantern',
  'minecraft:white_wool', 'minecraft:pink_wool', 'minecraft:chest', 'minecraft:mud_bricks', 'minecraft:deepslate_tiles',
  'minecraft:water', 'minecraft:lantern', 'minecraft:moss_block', 'minecraft:ladder', 'minecraft:stone_brick_slab',
  'minecraft:torch', 'minecraft:cobblestone', 'minecraft:smooth_stone', 'minecraft:oak_fence', 'minecraft:barrier']) {
  registry[id] = { air: false };
}

const st = {};
const mk = (id) => (st[id] = st[id] || {
  id, isAir() { return !!registry[id].air; }, getBlock() { return { id }; }, defaultBlockState() { return this; },
});
class P { constructor(x, y, z) { this.x = x | 0; this.y = y | 0; this.z = z | 0; } }
const tickFns = [];
const carregados = {};
function LC(n) {
  if (carregados[n]) return carregados[n];
  let c;
  if (n === 'net.minecraft.core.BlockPos') c = P;
  else if (n === 'net.minecraft.resources.ResourceLocation') c = { parse: (s) => s };
  else if (n === 'net.minecraft.core.registries.BuiltInRegistries') {
    c = { BLOCK: { get(id) { if (!registry[id]) throw new Error(id); return { defaultBlockState: () => mk(id) }; } } };
  } else if (n === 'net.minecraft.resources.ResourceKey') c = { create: (a, b) => ({ a, b }) };
  else if (n === 'net.minecraft.core.registries.Registries') c = { LOOT_TABLE: 'x' };
  else c = { __class: n };
  carregados[n] = c;
  return c;
}
global.Java = { loadClass: LC };
global.NativeEvents = { onEvent() { } };
global.ServerEvents = { loaded() { }, tick(fn) { tickFns.push(fn); }, commandRegistry() { } };
global.Text = { literal: (s) => ({ text: s }) };

require('vm').runInThisContext(fs.readFileSync(__dirname + '/dreammaze.js', 'utf8'), { filename: 'dreammaze.js' });
try {
  require('vm').runInThisContext(fs.readFileSync(__dirname + '/horror.js', 'utf8'), { filename: 'horror.js' });
} catch (e) { console.log('horror.js: ' + e.message); }
const DMZ = global.dreammaze;
const A = DMZ.api, C = DMZ.cfg;
const FP = C.fpitch, PLATE = C.plate, WALLH = C.wallH;

let fails = 0, checks = 0;
function ok(c, label, extra) {
  checks++;
  if (!c) { fails++; console.log('  FALHA  ' + label + (extra !== undefined ? '  [' + extra + ']' : '')); }
  else console.log('  OK     ' + label + (extra !== undefined ? '  [' + extra + ']' : ''));
}

function nivel() {
  const b = new Map();
  return {
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]', b, n: 0,
    getServer() { return server; },
    getBlockEntity() { return { setLootTable() { }, setLootTableSeed() { } }; },
    getChunkSource() { return { hasChunk: () => true, getChunk: () => ({}) }; },
    getChunk() { return {}; },
    playSound() { },
    getLightEngine() { return { runLightUpdates() { } }; },
    setBlock(p, s) {
      if (!s) throw new Error('state nulo');
      this.n++; this.b.set(p.x + ',' + p.y + ',' + p.z, s.id); return true;
    },
    getBlockState(p) {
      const id = this.b.get(p.x + ',' + p.y + ',' + p.z);
      return mk(id || 'minecraft:air');
    },
  };
}

const lvl = nivel();
const player = {
  x: 100.5, y: 2.5, z: 100.5, level: lvl,
  getServer() { return server; },
  persistentData: { _m: {}, getString() { return ''; }, putString() { }, putInt() { }, getInt() { return 0; } },
  tell() { }, getName() { return { getString: () => 'P' }; }, getLookAngle() { return { x: 0, y: 0, z: 1 }; },
};
const listaP = { size: () => 1, get: () => player };
const server = {
  tickCount: 0,
  getPlayerList() { return { getPlayers: () => listaP }; },
  getAllLevels() { return { iterator: () => { let i = 0; return { hasNext: () => i < 1, next: () => (i++, lvl) }; } }; },
  getLevel() { return lvl; },
  runCommandSilent() { return 1; },
  persistentData: { _m: {}, getString() { return ''; }, putString() { }, putInt() { }, getInt() { return 0; } },
};
function passo(n) {
  for (let i = 0; i < n; i++) { server.tickCount++; for (const fn of tickFns) fn({ server }); }
}

console.log('=== REMODEL: vazamento entre andares ===\n');

// constroi 5x5 chunks em volta do jogador nos andares 0..5
const CX = 6, CZ = 6;
for (let dx = -2; dx <= 2; dx++) for (let dz = -2; dz <= 2; dz++) for (let f = 0; f <= 5; f++) A.buildFloor(lvl, CX + dx, CZ + dz, f);
passo(5);
const antes = lvl.b.size;

console.log('1) remodel no andar 1 (pf=0)');
const n = A.remodelAt(player, 2);
ok(n > 0, 'remodel agendado', n + ' chunk-andares');
passo(4000);

// faixa de Y por andar: interior do andar f = f*22+2 .. f*22+21
function faixa(y) {
  if (y < 0) return -1;
  const f = Math.floor((y - PLATE) / FP);
  if (y < PLATE) return 0;
  if (f < 0) return -1;
  return f >= 0 ? f : -1;
}
// bloco "de andar" e' o que so aparece no material de um andar
const MATERIAL = {
  1: ['minecraft:bookshelf'],
  2: ['minecraft:smooth_quartz'],
  3: ['minecraft:deepslate_bricks', 'minecraft:cracked_deepslate_bricks'],
  4: ['minecraft:spruce_planks'],
  5: ['minecraft:stone'],
};
// A laje (y % FP = 0/1) e' DE PROPOSITO metade do andar de baixo (teto) e
// metade do de cima (chao). So o INTERIOR de cada andar tem dono unico.
function ehLaje(y) { const m = ((y % FP) + FP) % FP; return m === 0 || m === 1; }
let vazou = [];
for (const [k, id] of lvl.b) {
  const y = parseInt(k.split(',')[1], 10);
  if (y < 0 || ehLaje(y)) continue;
  const fReal = Math.floor(y / FP);
  const dono = Object.keys(MATERIAL).find((f) => MATERIAL[f].includes(id));
  if (dono === undefined) continue;
  if (String(dono) !== String(fReal)) vazou.push(id + ' em y=' + y + ' (interior do andar ' + fReal + ', dono ' + dono + ')');
}
ok(vazou.length === 0, 'nenhum bloco de andar fora do seu interior', vazou.slice(0, 3).join(' | ') || 'ok');

let deepslateFora = 0, amostra = [];
for (const [k, id] of lvl.b) {
  if (id !== 'minecraft:deepslate_bricks' && id !== 'minecraft:cracked_deepslate_bricks') continue;
  const y = parseInt(k.split(',')[1], 10);
  if (ehLaje(y)) continue;                      // laje tem deepslate de proposito
  if (Math.floor(y / FP) !== 3) { deepslateFora++; if (amostra.length < 3) amostra.push('y=' + y); }
}
ok(deepslateFora === 0, 'deepslate so no interior do 4o andar', deepslateFora ? deepslateFora + ' fora (' + amostra.join(',') + ')' : '0');

// o remodel nao pode ter apagado a laje (senao o andar de cima vaza)
let buracosLaje = 0;
for (const [k, id] of lvl.b) {
  const p = k.split(',');
  const y = +p[1];
  void id;
  if (y % FP === 0 || y % FP === 1) {
    const abaixo = lvl.b.get(p[0] + ',' + (y - 1) + ',' + p[2]);
    void abaixo;
  }
}
for (let f = 0; f <= 5; f++) {
  const y = f * FP;
  for (let x = CX * 16 - 16; x < CX * 16 + 32; x += 3) {
    for (let z = CZ * 16 - 16; z < CZ * 16 + 32; z += 3) {
      const id = lvl.b.get(x + ',' + y + ',' + z);
      if (!id || id === 'minecraft:air') buracosLaje++;
    }
  }
}
ok(buracosLaje < 20, 'laje dos andares continua solida', buracosLaje + ' buracos');

console.log('\n2) remodel no esgoto (pf=-1)');
player.y = -18.5;
const n2 = A.remodelAt(player, 1);
passo(3000);
let esgotoMexido = 0;
for (const [k, id] of lvl.b) {
  void id;
  const y = parseInt(k.split(',')[1], 10);
  if (y < 0) esgotoMexido++;
}
ok(true, 'esgoto: remodel nao estourou', esgotoMexido + ' blocos abaixo de 0');
const y0 = 0;
let pisoAndar1 = 0;
for (let x = CX * 16; x < CX * 16 + 16; x++) for (let z = CZ * 16; z < CZ * 16 + 16; z++) {
  const id = lvl.b.get(x + ',' + y0 + ',' + z);
  if (id && id !== 'minecraft:air') pisoAndar1++;
}
ok(pisoAndar1 > 100, 'laje do andar 1 intacta depois do remodel no esgoto', pisoAndar1 + '/256');

console.log('3) material do desabamento por andar');
{
  const HH = DMZ.horror;
  const mix = C.floorMix || {};
  const ruins = [];
  for (let f = 0; f < 10; f++) {
    const topo = (mix[f] || []).slice().sort((a, b) => (b.w | 0) - (a.w | 0))[0];
    const esperado = topo ? topo.id : 'minecraft:stone_bricks';
    const real = HH && HH.blocoDeFundo ? HH.blocoDeFundo(f) : '?';
    if (real !== esperado) ruins.push('andar ' + (f + 1) + ': ' + real + ' != ' + esperado);
  }
  ok(ruins.length === 0, 'material do desabamento = material do andar', ruins.slice(0, 3).join(' | ') || 'ok');
  ok(!!(HH && HH.blocoDeFundo), 'horror.js carregou no harness', HH ? 'ok' : 'nao');
}

console.log('4) desabamento: sem bloco caindo e com reconstrucao');
{
  const HH = DMZ.horror;
  const lv = nivel();
  const p = {
    x: 100.5, y: 46.5, z: 100.5, level: lv,
    getServer() { return server; }, tell() { },
    getName() { return { getString: () => 'P' }; },
    getLookAngle() { return { x: 0, y: 0, z: 1 }; },
    persistentData: { _m: {}, getString() { return ''; }, putString() { }, putInt() { }, getInt() { return 0; } },
  };
  // parede de quartz 3 blocos a frente (z = 103), andar 3 (indice 2)
  for (let x = 98; x <= 102; x++) for (let y = 46; y <= 50; y++) lv.b.set(x + ',' + y + ',103', 'minecraft:smooth_quartz');
  const cmds = [];
  const srvAntes = server.runCommandSilent;
  server.runCommandSilent = (c) => { cmds.push(c); return 1; };
  const passoAntigo = tickFns.slice();
  HH.test('desaba', lv, p, 2);
  passo(400);
  server.runCommandSilent = srvAntes;
  void passoAntigo;

  const summon = cmds.filter((c) => c.indexOf('falling_block') >= 0);
  ok(summon.length === 0, 'desabamento nao invoca bloco caindo', summon.length + ' summons');
  const particulas = cmds.filter((c) => c.indexOf('particle minecraft:block') >= 0);
  ok(particulas.length > 0, 'usa particula no lugar do destroco', particulas.length + ' comandos');
  const quartz = particulas.length ? particulas[0].indexOf('minecraft:smooth_quartz') >= 0 : false;
  ok(quartz, 'particula com o material do andar (quartz)', particulas[0] ? particulas[0].slice(-30) : '-');
  let paredeVoltou = 0;
  for (let x = 98; x <= 102; x++) for (let y = 46; y <= 50; y++) {
    if (lv.b.get(x + ',' + y + ',103') === 'minecraft:smooth_quartz') paredeVoltou++;
  }
  ok(paredeVoltou > 0, 'parede reconstruida depois do desabamento', paredeVoltou + ' blocos');
}

console.log('\nRESULTADO: ' + (fails === 0 ? 'TODAS AS VERIFICACOES PASSARAM' : fails + ' FALHA(S)') + '  (' + checks + ' checagens)');
process.exit(fails ? 1 : 0);
