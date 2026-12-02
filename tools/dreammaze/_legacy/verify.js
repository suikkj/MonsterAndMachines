#!/usr/bin/env node
// Verificacao do MUNDO REAL gerado pelo dreammaze.js:
//   constroi um tile inteiro (25x25 chunks = 400x400) e checa, a nivel de bloco,
//   - vao livre de 20 blocos em toda coluna de corredor
//   - todo corredor alcancavel a partir de uma celula (sem areas isoladas)
//   - os 4 pocos de escada ligam os 10 andares
//   - periodicidade exata (chunk 0,0 == 25,0 == 0,25)
//
//   node verify.js dreammaze.js
const fs = require('fs');
const vm = require('vm');

const jsPath = process.argv[2] || 'dreammaze.js';

// ---------------------------------------------------------------- stubs ---
const registry = {
  'minecraft:air': { air: true },
  'minecraft:stone_bricks': { air: false },
  'minecraft:cracked_stone_bricks': { air: false },
  'minecraft:mossy_stone_bricks': { air: false },
  'minecraft:ladder': { air: false, passable: true },
  'minecraft:moss_block': { air: false },
};
const stateCache = {};
function makeState(id) {
  return { id, isAir() { return !!registry[id].air; }, getBlock() { return { id }; }, defaultBlockState() { return this; } };
}
class FakePos { constructor(x, y, z) { this.x = x | 0; this.y = y | 0; this.z = z | 0; } }
const loaded = {};
function loadClass(name) {
  if (loaded[name]) return loaded[name];
  let cls;
  if (name === 'net.minecraft.core.BlockPos') cls = FakePos;
  else if (name === 'net.minecraft.resources.ResourceLocation') cls = { parse: (s) => s };
  else if (name === 'net.minecraft.core.registries.BuiltInRegistries') {
    cls = { BLOCK: { get(id) { if (!registry[id]) throw new Error('bloco ? ' + id); if (!stateCache[id]) stateCache[id] = makeState(id); return { defaultBlockState: () => stateCache[id] }; } } };
  } else cls = { __class: name };
  loaded[name] = cls;
  return cls;
}
global.Java = { loadClass };
global.NativeEvents = { onEvent() { } };
global.ServerEvents = { loaded() { }, tick() { }, commandRegistry() { } };
global.Text = { literal: (s) => ({ s }) };
global.dreammaze = {};

vm.runInThisContext(fs.readFileSync(jsPath, 'utf8'), { filename: jsPath });
const DMZ = global.dreammaze;
if (!DMZ.api) { console.error('API nao exposta'); process.exit(2); }
const C = DMZ.api.cfg;
const TILE = C.TILE, FL = C.FLOORS, PITCH = C.PITCH, PLATE = C.PLATE, WALLH = C.WALLH;
const NCH = TILE / 16;

// ---------------------------------------------------------------- level ---
const blocks = new Map();          // so paredes/escadas sao escritas
const level = {
  dimension: 'dreammaze:dreammaze',
  setBlock(pos, state) { blocks.set(pos.x + ',' + pos.y + ',' + pos.z, state.id); return true; },
  getBlockState(pos) {
    const id = blocks.get(pos.x + ',' + pos.y + ',' + pos.z);
    return id ? makeState(id) : stateCache['minecraft:air'];
  },
};
const passable = (x, y, z) => {
  const id = blocks.get(x + ',' + y + ',' + z);
  return id === undefined || id === 'minecraft:ladder';
};

const pillarCols = new Set(DMZ.api.shafts.map(s => s[0] + ',' + (s[1] - 1)));
const isPillar = (x, z) => pillarCols.has(x + ',' + z);

let fails = 0;
function check(cond, label) {
  console.log((cond ? '  OK    ' : '  FALHA ') + label);
  if (!cond) fails++;
}

const t0 = Date.now();
for (let cx = 0; cx < NCH; cx++) for (let cz = 0; cz < NCH; cz++) DMZ.api.buildChunk(level, cx, cz);
console.log('tile construido: ' + NCH * NCH + ' chunks, ' + blocks.size + ' blocos escritos em ' + (Date.now() - t0) + ' ms');

// ------------------------------------------------- 1. vao livre de 20 -----
for (let f = 0; f < FL; f++) {
  const y0 = f * PITCH + PLATE;
  const bits = DMZ.api.effBits(0, 0, f);
  let corridors = 0, bad = 0;
  for (let x = 0; x < TILE; x++) {
    for (let z = 0; z < TILE; z++) {
      if (DMZ.api.isWallBlock(x, z, bits)) continue;
      if (isPillar(x, z)) continue;              // pilar do poco: obstaculo proposital
      corridors++;
      for (let k = 0; k < WALLH; k++) {
        if (!passable(x, y0 + k, z)) { bad++; break; }
      }
    }
  }
  check(bad === 0, 'andar ' + (f + 1) + ': ' + corridors + ' colunas de corredor, ' + bad + ' com vao obstruido');
}

// ------------------------------------------------- 2. sem areas isoladas --
for (let f = 0; f < FL; f++) {
  const y0 = f * PITCH + PLATE;
  const bits = DMZ.api.effBits(0, 0, f);
  const expect = new Uint8Array(TILE * TILE);
  let total = 0;
  for (let x = 0; x < TILE; x++) {
    for (let z = 0; z < TILE; z++) {
      if (!DMZ.api.isWallBlock(x, z, bits) && !isPillar(x, z)) { expect[z * TILE + x] = 1; total++; }
    }
  }
  const seen = new Uint8Array(TILE * TILE);
  const stack = new Int32Array(TILE * TILE);
  let sp = 0;
  const start = 15 * TILE + 15;        // centro da celula (0,0)
  if (!expect[start]) { check(false, 'andar ' + (f + 1) + ': celula inicial nao e corredor'); continue; }
  stack[sp++] = start; seen[start] = 1;
  let reached = 0, hit = 0;
  while (sp > 0) {
    const p = stack[--sp];
    reached++;
    if (expect[p]) hit++;
    const z = (p / TILE) | 0, x = p % TILE;
    const nb = [
      (x === 0 ? TILE - 1 : x - 1) + z * TILE,
      (x === TILE - 1 ? 0 : x + 1) + z * TILE,
      x + (z === 0 ? TILE - 1 : z - 1) * TILE,
      x + (z === TILE - 1 ? 0 : z + 1) * TILE,
    ];
    for (let k = 0; k < 4; k++) {
      const q = nb[k];
      if (!seen[q] && passable(q % TILE, y0, (q / TILE) | 0)) { seen[q] = 1; stack[sp++] = q; }
    }
  }
  check(hit === total, 'andar ' + (f + 1) + ': ' + hit + '/' + total +
    ' colunas de corredor alcancadas a partir da celula (0,0) com wrap (' + reached + ' blocos varridos)');
}

// ------------------------------------------------- 3. pocos de escada -----
const topLadder = FL * PITCH - 1;      // 219
for (const [sx, sz] of DMZ.api.shafts) {
  let ladderOk = true, pillarOk = true, holeOk = true, firstBad = null;
  for (let y = PLATE; y <= topLadder; y++) {
    if (blocks.get(sx + ',' + y + ',' + sz) !== 'minecraft:ladder') {
      ladderOk = false; if (firstBad === null) firstBad = y;
    }
    if (blocks.get(sx + ',' + y + ',' + (sz - 1)) !== 'minecraft:stone_bricks') pillarOk = false;
  }
  for (let f = 1; f < FL; f++) {
    if (blocks.get(sx + ',' + (f * PITCH) + ',' + sz) !== 'minecraft:ladder') holeOk = false;
    if (blocks.get(sx + ',' + (f * PITCH + 1) + ',' + sz) !== 'minecraft:ladder') holeOk = false;
  }
  check(ladderOk, 'poco ' + sx + ',' + sz + ': escada de y=' + PLATE + ' a y=' + topLadder +
    ' (primeira falha: ' + firstBad + ')');
  check(pillarOk, 'poco ' + sx + ',' + sz + ': pilar de apoio continuo');
  check(holeOk, 'poco ' + sx + ',' + sz + ': 9 lajes furadas para passagem');
}

// ------------------------------------------------- 4. periodicidade -------
function buildOnly(cx, cz) {
  const save = new Map(blocks);
  blocks.clear();
  DMZ.api.buildChunk(level, cx, cz);
  const s = new Set();
  for (const [k, v] of blocks) {
    const p = k.split(',').map(Number);
    s.add((p[0] - cx * 16) + ',' + p[1] + ',' + (p[2] - cz * 16));
  }
  blocks.clear();
  for (const [k, v] of save) blocks.set(k, v);
  return s;
}
const c00 = buildOnly(0, 0);
const c250 = buildOnly(25, 0);
const c025 = buildOnly(0, 25);
check(c00.size === c250.size && [...c00].every(v => c250.has(v)), 'periodo em X: chunk (0,0) == (25,0) [' + c00.size + ' blocos]');
check(c00.size === c025.size && [...c00].every(v => c025.has(v)), 'periodo em Z: chunk (0,0) == (0,25) [' + c00.size + ' blocos]');

// ------------------------------------------------- 5. portas de emenda ----
const bits0 = DMZ.api.effBits(0, 0, 0);
let seam = 0;
for (let k = 0; k < TILE; k++) {
  // parede de emenda oeste/leste = unidade u=0 (x 0..9): amostra no meio (x=5)
  if (!DMZ.api.isWallBlock(5, k, bits0) && passable(5, PLATE, k)) seam++;
  // parede de emenda norte/sul = unidade v=0 (z 0..9): amostra no meio (z=5)
  if (!DMZ.api.isWallBlock(k, 5, bits0) && passable(k, PLATE, 5)) seam++;
}
check(seam >= 60, 'emendas: ' + seam + ' colunas de porta atravessando as paredes de borda');

console.log(fails === 0 ? '\nRESULTADO: TODAS AS VERIFICACOES PASSARAM' : '\nRESULTADO: ' + fails + ' FALHAS');
process.exit(fails === 0 ? 0 : 1);
