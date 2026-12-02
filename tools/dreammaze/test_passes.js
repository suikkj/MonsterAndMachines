#!/usr/bin/env node
// Garante que a construcao em 2 passes (casca + interior) produz exatamente o
// mesmo mundo que a construcao completa — senao sobrariam buracos invisiveis.
//
//   node test_passes.js dreammaze.js
const fs = require('fs');
const vm = require('vm');

const jsPath = process.argv[2] || 'dreammaze.js';
const reg = {
  'minecraft:air': { air: true }, 'minecraft:stone_bricks': {}, 'minecraft:cracked_stone_bricks': {},
  'minecraft:mossy_stone_bricks': {}, 'minecraft:ladder': {}, 'minecraft:moss_block': {}, 'minecraft:barrier': {},
};
const sc = {};
const ms = (id) => ({ id, isAir() { return !!reg[id].air; }, getBlock() { return { id }; }, defaultBlockState() { return this; } });
class P { constructor(x, y, z) { this.x = x | 0; this.y = y | 0; this.z = z | 0; } }
const lc = {};
global.Java = {
  loadClass(n) {
    if (lc[n]) return lc[n];
    let c;
    if (n === 'net.minecraft.core.BlockPos') c = P;
    else if (n === 'net.minecraft.resources.ResourceLocation') c = { parse: (s) => s };
    else if (n === 'net.minecraft.core.registries.BuiltInRegistries') c = { BLOCK: { get(id) { if (!sc[id]) sc[id] = ms(id); return { defaultBlockState: () => sc[id] }; }, getKey(b) { return { toString: () => b.id }; } } };
    else c = { __class: n };
    lc[n] = c; return c;
  },
};
global.NativeEvents = { onEvent() { } };
global.ServerEvents = { loaded() { }, tick() { }, commandRegistry() { } };
global.Text = { literal: (s) => ({ s }) };
global.dreammaze = {};
vm.runInThisContext(fs.readFileSync(jsPath, 'utf8'), { filename: jsPath });
const DMZ = global.dreammaze;

function mk() {
  const b = new Map();
  const lvl = {
    dimension: 'dreammaze',
    setBlock(p, s) { b.set(p.x + ',' + p.y + ',' + p.z, s.id); return true; },
    getBlockState(p) { const i = b.get(p.x + ',' + p.y + ',' + p.z); return i ? ms(i) : sc['minecraft:air']; },
  };
  return { b, lvl };
}

let fails = 0;
const check = (c, l) => { console.log((c ? '  OK    ' : '  FALHA ') + l); if (!c) fails++; };

const chunks = [[0, 0], [7, 7], [13, 20], [-3, 5], [24, 24], [50, -50]];
for (const [cx, cz] of chunks) {
  const A = mk(); DMZ.api.buildChunk(A.lvl, cx, cz);            // tudo
  const B = mk();
  DMZ.api.buildChunk(B.lvl, cx, cz, 0);                          // casca
  const shell = B.b.size;
  DMZ.api.buildChunk(B.lvl, cx, cz, 1);                          // interior
  const same = A.b.size === B.b.size && [...A.b.keys()].every((k) => B.b.has(k));
  check(same, 'chunk ' + cx + ',' + cz + ': completo=' + A.b.size +
    ' (casca ' + shell + ' + interior ' + (B.b.size - shell) + ')');
}

console.log(fails === 0 ? '\nRESULTADO: OK — casca + interior == mundo completo' : '\nRESULTADO: ' + fails + ' FALHAS');
process.exit(fails === 0 ? 0 : 1);
