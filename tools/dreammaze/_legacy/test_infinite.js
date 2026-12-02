#!/usr/bin/env node
// Confirma que TODOS os 10 andares se repetem infinitamente em X/Z, inclusive
// em coordenadas negativas e a milhares de chunks da origem.
//
//   node test_infinite.js dreammaze.js
const fs = require('fs');
const vm = require('vm');

const jsPath = process.argv[2] || 'dreammaze.js';

const registry = { 'minecraft:air': { air: true }, 'minecraft:stone_bricks': {}, 'minecraft:cracked_stone_bricks': {}, 'minecraft:mossy_stone_bricks': {}, 'minecraft:ladder': {}, 'minecraft:moss_block': {}, 'minecraft:barrier': {} };
const sc = {};
const ms = (id) => ({ id, isAir() { return !!registry[id].air; }, getBlock() { return { id }; }, defaultBlockState() { return this; } });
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
const C = DMZ.api.cfg;

let fails = 0;
const check = (c, l) => { console.log((c ? '  OK    ' : '  FALHA ') + l); if (!c) fails++; };

function build(cx, cz) {
  const blocks = new Map();
  const level = {
    dimension: 'dreammaze:dreammaze',
    setBlock(p, s) { blocks.set(p.x + ',' + p.y + ',' + p.z, s.id); return true; },
    getBlockState(p) { const id = blocks.get(p.x + ',' + p.y + ',' + p.z); return id ? ms(id) : sc['minecraft:air']; },
  };
  DMZ.api.buildChunk(level, cx, cz);
  const local = new Set();
  for (const k of blocks.keys()) {
    const p = k.split(',').map(Number);
    local.add((p[0] - cx * 16) + ',' + p[1] + ',' + (p[2] - cz * 16));
  }
  return { blocks, local };
}

// fase do chunk dentro do tile (25 chunks = 400 blocos)
const phase = (c) => (((c * 16) % C.TILE) + C.TILE) % C.TILE / 16;

console.log('== pares de chunks com a mesma fase ==');
const pairs = [
  [1, 3, -999, -997],        // longe, negativo, mesma fase: -15984 % 400 = 16 ; -15952 % 400 = 48
  [0, 0, -40 * 25, -40 * 25],// tile -40 exato (x=-16000)
  [24, 24, -1, -1],          // ultimo chunk do tile 0 vs ultimo chunk do tile -1
];
for (const [ax, az, bx, bz] of pairs) {
  if (phase(ax) !== phase(bx) || phase(az) !== phase(bz)) {
    check(false, 'par invalido ' + ax + ',' + az + ' vs ' + bx + ',' + bz + ' (fases ' + phase(ax) + ',' + phase(az) + ' / ' + phase(bx) + ',' + phase(bz) + ')');
    continue;
  }
  const A = build(ax, az), B = build(bx, bz);
  const same = A.local.size === B.local.size && [...A.local].every((v) => B.local.has(v));
  check(same, 'chunk (' + ax + ',' + az + ') == (' + bx + ',' + bz + ')  [' + A.local.size + ' blocos]');
}

console.log('\n== 10 andares presentes em chunk distante (1000, -1000) ==');
const far = build(1000, -1000);
const perFloor = new Array(C.FLOORS).fill(0);
for (const k of far.blocks.keys()) {
  const y = Number(k.split(',')[1]);
  const f = Math.floor((y - C.PLATE) / C.PITCH);
  if (f >= 0 && f < C.FLOORS) perFloor[f]++;
}
check(far.blocks.size > 0, 'chunk distante tem blocos (' + far.blocks.size + ')');
check(perFloor.every((n) => n > 0), 'todos os 10 andares construidos: ' + JSON.stringify(perFloor));

console.log('\n== chunk negativo isolado nao fica vazio ==');
const neg = build(-1, -1);
check(neg.blocks.size > 0, 'chunk (-1,-1) tem ' + neg.blocks.size + ' blocos');

console.log(fails === 0 ? '\nRESULTADO: OK — todos os andares sao infinitos em X/Z' : '\nRESULTADO: ' + fails + ' FALHAS');
process.exit(fails === 0 ? 0 : 1);
