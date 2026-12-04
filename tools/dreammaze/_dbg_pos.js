// Diagnostico de uma posicao: o que existe no chunk e qual sala deveria estar la.
const fs = require('fs');
global.console = console;
global.dreammaze = {};

const roomsJson = JSON.parse(fs.readFileSync(__dirname + '/rooms_data.json', 'utf8'));
const registry = { 'minecraft:air': { air: true } };
for (const r of roomsJson) for (const id of r.palette) {
  const b = id.split('[')[0];
  if (!registry[b]) registry[b] = { air: b === 'minecraft:air' };
}
for (const id of ['minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:cracked_stone_bricks',
  'minecraft:stone', 'minecraft:andesite', 'minecraft:calcite', 'minecraft:tuff', 'minecraft:gravel',
  'minecraft:deepslate_bricks', 'minecraft:smooth_quartz', 'minecraft:spruce_planks', 'minecraft:bookshelf',
  'minecraft:oak_planks', 'minecraft:white_concrete', 'minecraft:pink_concrete', 'minecraft:white_wool',
  'minecraft:chest', 'minecraft:water', 'minecraft:lantern', 'minecraft:moss_block', 'minecraft:ladder',
  'minecraft:torch', 'minecraft:cobblestone', 'minecraft:smooth_stone', 'minecraft:dark_oak_planks',
  'minecraft:polished_andesite', 'minecraft:deepslate_tiles', 'minecraft:polished_deepslate']) {
  registry[id] = { air: false };
}
const stateCache = {};
function makeState(id) {
  return stateCache[id] || (stateCache[id] = {
    id, isAir() { return !!registry[id].air; }, getBlock() { return { id }; }, defaultBlockState() { return this; },
  });
}
class FakePos { constructor(x, y, z) { this.x = x | 0; this.y = y | 0; this.z = z | 0; } }
const loaded = {};
function loadClass(name) {
  if (loaded[name]) return loaded[name];
  let cls;
  if (name === 'net.minecraft.core.BlockPos') cls = FakePos;
  else if (name === 'net.minecraft.resources.ResourceLocation') cls = { parse: (s) => s };
  else if (name === 'net.minecraft.core.registries.BuiltInRegistries') {
    cls = { BLOCK: { get(id) { if (!registry[id]) throw new Error('bloco desconhecido: ' + id); return { defaultBlockState: () => makeState(id) }; } } };
  } else if (name === 'net.minecraft.resources.ResourceKey') cls = { create: (a, b) => ({ a, b }) };
  else if (name === 'net.minecraft.core.registries.Registries') cls = { LOOT_TABLE: 'minecraft:loot_table' };
  else cls = { __class: name };
  loaded[name] = cls;
  return cls;
}
global.Java = { loadClass };
global.NativeEvents = { onEvent() { } };
global.ServerEvents = { loaded() { }, tick() { }, commandRegistry() { } };
global.Text = { literal: (s) => ({ text: s }) };

require('vm').runInThisContext(fs.readFileSync(__dirname + '/dreammaze.js', 'utf8'), { filename: 'dreammaze.js' });
const A = global.dreammaze.api, C = global.dreammaze.cfg;

function novoLevel() {
  return {
    blocks: new Map(), bes: new Map(), n: 0,
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
    getServer() { return { runCommandSilent() { return 1; } }; },
    getBlockEntity(p) {
      const k = p.x + ',' + p.y + ',' + p.z;
      if (!this.bes.has(k)) this.bes.set(k, { loot: null, setLootTable(t) { this.loot = t; }, setLootTableSeed() { } });
      return this.bes.get(k);
    },
    setBlock(p, s) { if (!s) return false; this.n++; this.blocks.set(p.x + ',' + p.y + ',' + p.z, s.id || String(s)); return true; },
    getBlockState(p) { return makeState(this.blocks.get(p.x + ',' + p.y + ',' + p.z) || 'minecraft:air'); },
  };
}

const CX = -10, CZ = -12, PX = -160, PZ = -192;
for (const f of [2, 3]) {
  const lv = novoLevel();
  const t0 = Date.now();
  A.buildFloor(lv, CX, CZ, f);
  const ms = Date.now() - t0;
  const conta = {};
  for (const v of lv.blocks.values()) { const b = String(v).split('[')[0]; conta[b] = (conta[b] || 0) + 1; }
  console.log('== andar %d  chunk(%d,%d)  %d blocos  %d ms', f + 1, CX, CZ, lv.blocks.size, ms);
  console.log('   ' + Object.entries(conta).sort((a, b) => b[1] - a[1]).slice(0, 8).map(([k, v]) => k.replace('minecraft:', '') + '=' + v).join('  '));
  const y0 = f * C.fpitch;
  for (const y of [y0, y0 + 1, y0 + 2, y0 + 5]) {
    console.log('   y=%d  piso px:%s   meio:%s   canto:%s', y,
      lv.blocks.get(PX + ',' + y + ',' + PZ) || 'ar',
      lv.blocks.get(PX + ',' + y + ',' + (PZ + 6)) || 'ar',
      lv.blocks.get((CX * 16) + ',' + y + ',' + (CZ * 16)) || 'ar');
  }
}

const rx = Math.floor(PX / 24), rz = Math.floor(PZ / 24);
console.log('\nregiao (%d,%d) origem (%d,%d) -> jogador a %d,%d dentro da sala', rx, rz, rx * 24, rz * 24, PX - rx * 24, PZ - rz * 24);
for (let f = 0; f < 10; f++) {
  const r = A.roomAt(rx, rz, f);
  console.log('  andar %2d -> %s', f + 1, r ? r.id + ' (ox ' + r.ox + ' oz ' + r.oz + ')' : 'sem sala');
}
