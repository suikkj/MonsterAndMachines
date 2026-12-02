#!/usr/bin/env node
// Testa o evento de paredes movedicas: dispara N alteracoes aleatorias e
// verifica que o labirinto NUNCA perde conectividade e que as portas de
// emenda (entre tiles) nunca fecham.
//
//   node test_shifts.js dreammaze.js [iteracoes]
const fs = require('fs');
const vm = require('vm');

const jsPath = process.argv[2] || 'dreammaze.js';
const ITER = parseInt(process.argv[3] || '400', 10);

const registry = {
  'minecraft:air': { air: true }, 'minecraft:stone_bricks': {}, 'minecraft:cracked_stone_bricks': {},
  'minecraft:mossy_stone_bricks': {}, 'minecraft:ladder': {}, 'minecraft:moss_block': {},
};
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
    else if (n === 'net.minecraft.core.registries.BuiltInRegistries') c = { BLOCK: { get(id) { if (!sc[id]) sc[id] = ms(id); return { defaultBlockState: () => sc[id] }; } } };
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

const blocks = new Map();
const level = {
  dimension: 'dreammaze:dreammaze',
  setBlock(p, s) { blocks.set(p.x + ',' + p.y + ',' + p.z, s.id); return true; },
  getBlockState(p) { const id = blocks.get(p.x + ',' + p.y + ',' + p.z); return id ? ms(id) : sc['minecraft:air']; },
};
const server = { runCommandSilent() { return 1; } };

let fails = 0;
const fail = (s) => { console.log('  FALHA ' + s); fails++; };
const ok = (s) => console.log('  OK    ' + s);

// constroi a area ao redor do jogador
const cx0 = 6, cz0 = 6, N = 4;
for (let cx = cx0; cx < cx0 + N; cx++) for (let cz = cz0; cz < cz0 + N; cz++) DMZ.api.buildChunk(level, cx, cz);
const before = blocks.size;
console.log('area inicial: ' + before + ' blocos em ' + N * N + ' chunks');

const player = {
  x: 115.5, y: 2.0, z: 115.5,   // andar 1, celula (5,5) -> perto de um poco
  name: 'Teste',
  displayClientMessage() { },
};

let applied = 0, rejected = 0;
const t0 = Date.now();
for (let it = 0; it < ITER; it++) {
  const did = DMZ.api.shiftOneWall(server, level, player);
  if (did) applied++; else rejected++;
  // invariante: o tile inteiro continua conexo
  const f = Math.floor((player.y - C.PLATE) / C.PITCH);
  const bits = DMZ.api.effBits(Math.floor(player.x / C.TILE), Math.floor(player.z / C.TILE), f);
  if (!DMZ.api.tileConnected(bits)) fail('conectividade perdida na iteracao ' + it);
  // invariante: portas de emenda abertas
  for (let j = 0; j < 20; j++) {
    if ((bits[j * 20 + 0] & 1) === 0) {
      const base = DMZ.api.base[f % 4];
      if ((base[j * 20 + 0] & 1) !== 0) fail('porta de emenda oeste fechada (linha ' + j + ') na iteracao ' + it);
    }
  }
  for (let i = 0; i < 20; i++) {
    if ((bits[0 * 20 + i] & 2) === 0) {
      const base = DMZ.api.base[f % 4];
      if ((base[i] & 2) !== 0) fail('porta de emenda norte fechada (coluna ' + i + ') na iteracao ' + it);
    }
  }
  if (fails > 5) break;
}
const ms_el = Date.now() - t0;
console.log('iteracoes: ' + ITER + '  aplicadas: ' + applied + '  rejeitadas: ' + rejected +
  '  (' + (ms_el / ITER).toFixed(2) + ' ms/iteracao)');
console.log('overlay salvo: ' + Object.keys(DMZ.mods).length + ' arestas alteradas');
console.log('blocos escritos no total: ' + blocks.size);

// consistencia: cada mod aplicado tem de estar refletido no bits efetivo
const f = Math.floor((player.y - C.PLATE) / C.PITCH);
const bits = DMZ.api.effBits(Math.floor(player.x / C.TILE), Math.floor(player.z / C.TILE), f);
let mismatch = 0;
for (const k in DMZ.mods) {
  const p = k.split(',');
  if (+p[2] !== f) continue;
  const idx = (+p[5]) * 20 + (+p[4]);
  const bit = p[3] === 'W' ? 1 : 2;
  const eff = (bits[idx] & bit) !== 0;
  if (eff !== !!DMZ.mods[k]) mismatch++;
}
if (mismatch) fail(mismatch + ' mods nao refletidos no bits efetivo');
else ok('todos os mods refletidos no bits efetivo');

// integridade fisica: cada aresta fechada tem de estar MACICA e cada aberta VAZIA
const lvl = Math.floor(player.x / C.TILE), lvlz = Math.floor(player.z / C.TILE);
let solidBad = 0, checked = 0;
for (const k in DMZ.mods) {
  const p = k.split(',');
  if (+p[0] !== lvl || +p[1] !== lvlz || +p[2] !== f) continue;
  const axis = p[3], i = +p[4], j = +p[5];
  checked++;
  const x0 = axis === 'W' ? lvl * C.TILE + i * 20 : lvl * C.TILE + i * 20 + 10;
  const z0 = axis === 'W' ? lvlz * C.TILE + j * 20 + 10 : lvlz * C.TILE + j * 20;
  const y = f * C.PITCH + C.PLATE + 5;
  const wantSolid = !DMZ.mods[k];   // mods=1 significa ABERTA
  for (let dx = 0; dx < 10; dx += 3) {
    for (let dz = 0; dz < 10; dz += 3) {
      const id = blocks.get((x0 + dx) + ',' + y + ',' + (z0 + dz));
      const isSolid = id !== undefined && id !== 'minecraft:air';
      if (isSolid !== wantSolid) solidBad++;
    }
  }
}
if (checked === 0) ok('(sem mods no tile do jogador para checar fisicamente)');
else if (solidBad) fail(solidBad + ' blocos fisicos inconsistentes em ' + checked + ' arestas');
else ok(checked + ' arestas do tile conferem fisicamente (fechada = macica, aberta = vazia)');

console.log(fails === 0 ? '\nRESULTADO: OK' : '\nRESULTADO: ' + fails + ' FALHAS');
process.exit(fails === 0 ? 0 : 1);
