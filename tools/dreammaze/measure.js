// mede a densidade de baus e a fila de pinturas usando o mesmo stub dos testes
const fs = require('fs');
const vm = require('vm');

const registry = { 'minecraft:air': { air: true } };
for (const r of JSON.parse(fs.readFileSync(__dirname + '/rooms_data.json', 'utf8')))
  for (const id of r.palette) { const b = id.split('[')[0]; if (!registry[b]) registry[b] = { air: b === 'minecraft:air' }; }
for (const id of ['stone_bricks', 'cracked_stone_bricks', 'mossy_stone_bricks', 'stone_brick_slab', 'moss_block',
  'barrier', 'ladder', 'bookshelf', 'smooth_quartz', 'deepslate_bricks', 'cracked_deepslate_bricks',
  'oak_planks', 'spruce_planks', 'stone', 'andesite', 'calcite', 'tuff', 'gravel', 'coal_ore', 'iron_ore',
  'oak_log', 'oak_leaves', 'chest', 'lamp_on', 'lamp_off', 'torch'])
  if (!registry['minecraft:' + id]) registry['minecraft:' + id] = { air: false };

const states = {};
function mkState(id) {
  return { id, isAir: () => !!registry[id].air,
    getBlock: () => ({ id, builtInRegistryHolder: () => ({ key: () => ({ location: () => id }) }) }),
    defaultBlockState() { return this; } };
}
const S = (id) => states[id] || (states[id] = mkState(id));
class P { constructor(x, y, z) { this.x = x | 0; this.y = y | 0; this.z = z | 0 } }

global.Java = {
  loadClass(n) {
    if (n === 'net.minecraft.core.BlockPos') return P;
    if (n === 'net.minecraft.world.level.block.Block') return { get: (id) => { if (!registry[id]) throw new Error('?'); return { defaultBlockState: () => S(id) }; } };
    if (n === 'net.minecraft.resources.ResourceLocation') return { parse: (s) => ({ toString: () => s }) };
    if (n === 'net.minecraft.resources.ResourceKey') return { create: () => ({}) };
    if (n === 'net.minecraft.core.registries.Registries') return { LOOT_TABLE: 'lt' };
    return { BLOCK: { get: (id) => { if (!registry[id]) throw new Error('?'); return { defaultBlockState: () => S(id) }; } } };
  }
};
global.NativeEvents = { onEvent() { } };
global.ServerEvents = { loaded() { }, tick() { }, commandRegistry() { } };
global.Text = { literal: (s) => ({ text: s }) };
global.dreammaze = {};

vm.runInThisContext(fs.readFileSync(__dirname + '/dreammaze.js', 'utf8'));
const DMZ = global.dreammaze, A = DMZ.api;

function novoLevel() {
  return {
    dimension: 'dreammaze:dreammaze', blocos: new Map(), server: null,
    getBlockState(p) {
      const k = p.x + ',' + p.y + ',' + p.z;
      if (this.blocos.has(k)) return this.blocos.get(k);
      const f = Math.floor(p.y / 22);
      if (p.y <= f * 22 + 1) return S('minecraft:stone_bricks');
      return S('minecraft:air');
    },
    setBlock(p, st) { this.blocos.set(p.x + ',' + p.y + ',' + p.z, st); return true; },
    getBlockEntity() { return { setLootTable() { }, setLootTableSeed() { } }; },
    playSound() { }, sendParticles() { }, getServer() { return this.server; }
  };
}
const cmds = [];
function srv() {
  return { runCommandSilent(c) { cmds.push(c); return 1; }, getPlayerList: () => ({ getPlayers: () => ({ iterator() { let i = 0; return { hasNext: () => false, next: () => null }; } }) }) };
}

// ------------------------------------------------ baus: 128x128 = 64 chunks
const lv = novoLevel(); lv.server = srv();
for (let cx = 0; cx < 8; cx++) for (let cz = 0; cz < 8; cz++) A.buildFloor(lv, cx, cz, 0);
let baus = 0;
for (const [, v] of lv.blocos) if (v && v.id === 'minecraft:chest') baus++;
console.log('baus em 64 chunks (andar 1):', baus, '->', (64 / Math.max(baus, 1)).toFixed(1), 'chunks por bau');

// baus em andares com loot tematico
for (const f of [1, 2, 3, 5]) {
  const l2 = novoLevel(); l2.server = srv();
  for (let cx = 0; cx < 8; cx++) for (let cz = 0; cz < 8; cz++) A.buildFloor(l2, cx, cz, f);
  let n = 0; for (const [, v] of l2.blocos) if (v && v.id === 'minecraft:chest') n++;
  console.log('  andar indice ' + f + ': ' + n + ' baus');
}

// ------------------------------------------------------ pinturas do museu
let sala = null;
for (let rx = 0; rx < 600 && !sala; rx++) for (let rz = 0; rz < 60 && !sala; rz++) {
  const r = A.roomAt(rx, rz, 2);
  if (r) sala = r;
}
if (!sala) { console.log('pinturas: nenhuma sala de museu encontrada'); process.exit(0); }
console.log('\nmuseu em', sala.ox + ',' + sala.oz);
DMZ.paintQ.length = 0;
const l3 = novoLevel(); l3.server = srv();
for (let cx = Math.floor(sala.ox / 16); cx <= Math.floor((sala.ox + 23) / 16); cx++)
  for (let cz = Math.floor(sala.oz / 16); cz <= Math.floor((sala.oz + 23) / 16); cz++)
    A.buildFloor(l3, cx, cz, 2);
console.log('pinturas na fila:', DMZ.paintQ.length);
let criadas = 0, voltas = 0;
while (DMZ.paintQ.length && voltas < 40) { criadas += A.drainPaintings(l3.server); voltas++; }
const summons = cmds.filter((c) => c.indexOf('summon minecraft:painting') >= 0);
console.log('comandos de summon:', summons.length, '| voltas de tick:', voltas);
if (summons.length) {
  console.log('exemplo:', summons[0]);
  const semDim = summons.filter((c) => c.indexOf('execute in dreammaze:dreammaze') < 0).length;
  console.log('sem "execute in" (bug antigo):', semDim);
}
