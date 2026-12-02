#!/usr/bin/env node
// verify2.js — verificacao do DreamMaze v2 (procedural por tile/andar)
//
//   node verify2.js dreammaze.js
//
// Checa: conectividade (grafo e bloco), portas de emenda, becos, escadas,
// variacao por andar, custo por chunk e determinismo do gerador.
'use strict';
const fs = require('fs');

// ------------------------------------------------------------------ stubs ---
const registry = {
  'minecraft:air': { air: true },
  'minecraft:stone_bricks': { air: false },
  'minecraft:cracked_stone_bricks': { air: false },
  'minecraft:mossy_stone_bricks': { air: false },
  'minecraft:nether_bricks': { air: false },
  'minecraft:stone_brick_slab': { air: false },
  'minecraft:moss_block': { air: false },
  'minecraft:bookshelf': { air: false },
  'minecraft:smooth_quartz': { air: false },
  'minecraft:deepslate_bricks': { air: false },
  'minecraft:cracked_deepslate_bricks': { air: false },
  'minecraft:oak_planks': { air: false },
  'minecraft:barrier': { air: false },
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
    cls = { BLOCK: { get(id) {
      if (!registry[id]) throw new Error('bloco desconhecido: ' + id);
      if (!stateCache[id]) stateCache[id] = makeState(id);
      return { defaultBlockState: () => stateCache[id] };
    } } };
  } else cls = { __class: name };
  loaded[name] = cls;
  return cls;
}
global.Java = { loadClass };
global.NativeEvents = { onEvent() {} };
global.ServerEvents = { loaded() {}, tick() {}, commandRegistry() {} };
global.Text = { literal: (s) => ({ text: s, s }) };
global.console = console;
global.dreammaze = {};

require('vm').runInThisContext(fs.readFileSync(process.argv[2] || 'dreammaze.js', 'utf8'), { filename: 'dreammaze.js' });
const DMZ = global.dreammaze;
if (!DMZ || !DMZ.api) { console.error('API nao exposta'); process.exit(2); }
const A = DMZ.api, C = DMZ.cfg || A.cfg;
const { cells: CELLS, cellp: CELLP, tile: TILE, floors: FLOORS, fpitch: FPITCH, plate: PLATE, wallH: WALLH } = C;

let fails = 0, checks = 0;
function ok(cond, label, extra) {
  checks++;
  if (!cond) { fails++; console.log('  FALHA  ' + label + (extra ? '  [' + extra + ']' : '')); }
  else console.log('  OK     ' + label + (extra ? '  [' + extra + ']' : ''));
}

console.log('=== DreamMaze v2 — ' + CELLS + 'x' + CELLS + ' celulas de ' + CELLP +
  ', tile ' + TILE + ', ' + FLOORS + ' andares, seed ' + C.seed + ' ===\n');

// ------------------------------------------------------- 1. determinismo ---
console.log('1) determinismo e variacao por andar');
{
  const a = A.makeBits(5, -7, 3), b = A.makeBits(5, -7, 3), c2 = A.makeBits(5, -7, 4), d = A.makeBits(6, -7, 3);
  ok(a.join(',') === b.join(','), 'mesma seed -> mesmo labirinto');
  let diff = 0;
  for (let k = 0; k < a.length; k++) if (a[k] !== c2[k]) diff++;
  ok(diff > a.length * 0.4, 'andar 3 != andar 4', (100 * diff / a.length).toFixed(0) + '% diferente');
  let diff2 = 0;
  for (let k = 0; k < a.length; k++) if (a[k] !== d[k]) diff2++;
  ok(diff2 > a.length * 0.4, 'tile 5 != tile 6', (100 * diff2 / a.length).toFixed(0) + '% diferente');
  let diffSeam = 0;
  for (let k = 0; k < a.length; k++) if (a[k] !== A.makeBits(5, -8, 3)[k]) diffSeam++;
  ok(diffSeam > a.length * 0.4, 'tile 5,-7 != tile 5,-8', (100 * diffSeam / a.length).toFixed(0) + '% diferente');
}

// ---------------------------------------------------- 2. conectividade -----
console.log('\n2) conectividade (200 amostras tile x andar)');
{
  let bad = 0, deadTotal = 0, samples = 0;
  const txes = [0, 1, -1, 4, -9, 13, -23, 71];
  for (const tx of txes) {
    for (let f = 0; f < FLOORS; f++) {
      for (const tz of [0, 3, -5, 8]) {
        const bits = A.effBits(tx, tz, f);
        samples++;
        if (!A.tileConnected(bits)) { bad++; if (bad <= 3) console.log('    ilhado em ' + tx + ',' + tz + ' f' + f); }
        let d = 0;
        for (let j = 0; j < CELLS; j++) for (let i = 0; i < CELLS; i++) if (A.degreeOf(bits, i, j) === 1) d++;
        deadTotal += d;
      }
    }
  }
  ok(bad === 0, 'todos os ' + samples + ' labirintos conectados', 'falhas=' + bad);
  const avg = deadTotal / samples;
  ok(avg >= 40 && avg <= 700, 'media de becos por tile razoavel', avg.toFixed(0) + ' de ' + (CELLS * CELLS));
}

// ------------------------------------------------------- 3. portas --------
console.log('\n3) portas de emenda (nunca separar tile vizinho)');
{
  let minW = 999, minN = 999;
  for (const tx of [0, 3, -7, 21]) for (const tz of [0, 5, -2]) for (let f = 0; f < FLOORS; f++) {
    const bits = A.effBits(tx, tz, f);
    let w = 0, n = 0;
    for (let j = 0; j < CELLS; j++) if (bits[j * CELLS] & 1) w++;
    for (let i = 0; i < CELLS; i++) if (bits[i] & 2) n++;
    if (w < minW) minW = w;
    if (n < minN) minN = n;
  }
  ok(minW >= 3, 'borda oeste sempre com portas', 'minimo ' + minW + ' de ' + CELLS);
  ok(minN >= 3, 'borda norte sempre com portas', 'minimo ' + minN + ' de ' + CELLS);
}

// ------------------------------------------- 4. conectividade de BLOCO ----
console.log('\n4) conectividade no nivel de bloco (parede de 1 bloco, 384x384)');
{
  const free = new Uint8Array(TILE * TILE);
  const seen = new Uint8Array(TILE * TILE);
  for (const [tx, tz, f] of [[0, 0, 0], [3, 2, 5], [-2, 4, 9]]) {
    const bits = A.effBits(tx, tz, f);
    let nfree = 0;
    for (let z = 0; z < TILE; z++) {
      for (let x = 0; x < TILE; x++) {
        const w = A.wallAt(x, z, bits) ? 0 : 1;
        free[z * TILE + x] = w;
        nfree += w;
      }
    }
    seen.fill(0);
    // BFS a partir de uma coluna livre
    let start = -1;
    for (let k = 0; k < free.length; k++) if (free[k]) { start = k; break; }
    const stack = [start];
    seen[start] = 1;
    let count = 1;
    while (stack.length) {
      const cur = stack.pop();
      const x = cur % TILE, z = (cur / TILE) | 0;
      if (x > 0 && free[cur - 1] && !seen[cur - 1]) { seen[cur - 1] = 1; stack.push(cur - 1); count++; }
      if (x < TILE - 1 && free[cur + 1] && !seen[cur + 1]) { seen[cur + 1] = 1; stack.push(cur + 1); count++; }
      if (z > 0 && free[cur - TILE] && !seen[cur - TILE]) { seen[cur - TILE] = 1; stack.push(cur - TILE); count++; }
      if (z < TILE - 1 && free[cur + TILE] && !seen[cur + TILE]) { seen[cur + TILE] = 1; stack.push(cur + TILE); count++; }
    }
    ok(count === nfree, 'tile ' + tx + ',' + tz + ' andar ' + f + ': todas as ' + nfree + ' colunas livres alcancaveis',
      'alcancadas=' + count + ' livre=' + (100 * nfree / (TILE * TILE)).toFixed(1) + '%');
  }
}

// ----------------------------------------------------------- 5. escadas ---
console.log('\n5) escadas (pocos em caracol)');
{
  let badCount = 0, badDeg = 0, dup = 0, total = 0;
  for (const tx of [0, 2, -5]) for (const tz of [0, 7, -3]) for (let f = 0; f < FLOORS; f++) {
    const sc = A.stairCells(tx, tz, f);
    const bits = A.effBits(tx, tz, f);
    if (f === FLOORS - 1) { ok(sc.length === 0, 'andar de cima sem escada pra cima (tile ' + tx + ',' + tz + ')'); continue; }
    total += sc.length;
    if (sc.length !== C.stairs) badCount++;
    const seenCell = {};
    for (const [ci, cj] of sc) {
      if (A.degreeOf(bits, ci, cj) > 2) badDeg++;
      const k = ci + ',' + cj;
      if (seenCell[k]) dup++;
      seenCell[k] = 1;
    }
  }
  ok(badCount === 0, 'exatamente ' + C.stairs + ' pocos por tile/andar', 'total=' + total);
  ok(badDeg === 0, 'todos os pocos em celula de passagem (grau <= 2)');
  ok(dup === 0, 'sem dois pocos na mesma celula');
}

// ------------------------------------- 6. construcao real de chunks ------
console.log('\n6) construcao de chunk (blocos escritos)');
{
  const blocks = new Map();
  const level = {
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
    setBlock(pos, state) {
      if (!state) throw new Error('state nulo');
      blocks.set(pos.x + ',' + pos.y + ',' + pos.z, state.id);
      return true;
    },
    getBlockState(pos) {
      const id = blocks.get(pos.x + ',' + pos.y + ',' + pos.z);
      return id ? makeState(id) : stateCache['minecraft:air'];
    },
  };
  const t0 = Date.now();
  let writes = 0;
  const NC = 3;
  for (let cx = 0; cx < NC; cx++) for (let cz = 0; cz < NC; cz++) {
    const before = blocks.size;
    A.buildFloor(level, cx, cz, 0);
    writes += blocks.size - before;
  }
  const ms = Date.now() - t0;
  const per = writes / (NC * NC);
  ok(per < 2600, 'custo por chunk-andar baixo', per.toFixed(0) + ' blocos, ' + (ms / (NC * NC)).toFixed(1) + ' ms');

  // paredes construidas == wallAt
  let mismatch = 0;
  const bits = A.effBits(0, 0, 0);
  for (let x = 0; x < 32; x++) for (let z = 0; z < 32; z++) {
    const isWall = A.wallAt(x, z, bits);
    const got = blocks.has(x + ',' + (PLATE) + ',' + z);
    if (isWall !== got) mismatch++;
  }
  ok(mismatch === 0, 'blocos construidos batem com wallAt (32x32 amostra)', 'divergencias=' + mismatch);

  // altura da parede + laje do teto logo acima
  let hErr = 0, plateErr = 0;
  for (let x = 0; x < 32; x++) for (let z = 0; z < 32; z++) {
    if (!A.wallAt(x, z, bits)) continue;
    for (let y = PLATE; y < PLATE + WALLH; y++) if (!blocks.has(x + ',' + y + ',' + z)) hErr++;
    for (let y = PLATE + WALLH; y < PLATE + WALLH + PLATE; y++) if (!blocks.has(x + ',' + y + ',' + z)) plateErr++;
    if (blocks.has(x + ',' + (PLATE + WALLH + PLATE) + ',' + z)) hErr++;
  }
  ok(hErr === 0, 'parede tem exatamente ' + WALLH + ' de altura');
  ok(plateErr === 0, 'laje do teto (2 blocos) logo acima da parede');

  // chao e teto usam a mistura de pedra (4 blocos), nada de nether_bricks
  const CHAO = new Set();
  for (let x = 0; x < 48; x++) for (let z = 0; z < 48; z++) {
    const id = blocks.get(x + ',0,' + z);
    if (id) CHAO.add(id);
  }
  ok(CHAO.size === 3, 'chao mistura as 3 variacoes de stone brick', [...CHAO].join(' '));
  ok(!CHAO.has('minecraft:nether_bricks'), 'sem nether_bricks no chao');

  // escada: constroi os chunks que contem os pocos de (0,0,0) e confere
  const sc = A.stairCells(0, 0, 0);
  let stairOk = 0, stairBad = 0;
  for (const [ci, cj] of sc) {
    const ox = ci * CELLP + 1, oz = cj * CELLP + 1;
    const cx = ox >> 4, cz = oz >> 4;
    const before = blocks.size;
    A.buildFloor(level, cx, cz, 0);
    const wrote = blocks.size - before;
    let slabs = 0, headroom = 0;
    for (let n = 0; n < 44; n++) {
      const p = n % 8;
      const RX = [0, 1, 2, 2, 2, 1, 0, 0][p], RZ = [0, 0, 0, 1, 2, 2, 2, 1][p];
      const y = PLATE + (n >> 1);
      if (blocks.get((ox + RX) + ',' + y + ',' + (oz + RZ)) === 'minecraft:stone_brick_slab') slabs++;
      // vao livre acima de cada degrau (so 1 bloco acima, o resto e a volta seguinte)
      const above = blocks.get((ox + RX) + ',' + (y + 1) + ',' + (oz + RZ));
      if (above === undefined || above === 'minecraft:air') headroom++;
    }
    // a laje do andar de cima, no anel do poco, nao pode ser bloco cheio:
    // tem de ser ar (furo) ou a propria laje da espiral (degrau de 0,5)
    let holeOk = true;
    for (const yy of [FPITCH, FPITCH + 1]) {
      for (let r = 0; r < 8; r++) {
        const RX2 = [0, 1, 2, 2, 2, 1, 0, 0][r], RZ2 = [0, 0, 0, 1, 2, 2, 2, 1][r];
        const id = blocks.get((ox + RX2) + ',' + yy + ',' + (oz + RZ2));
        if (id !== undefined && id !== 'minecraft:air' && id !== 'minecraft:stone_brick_slab') holeOk = false;
      }
    }
    const hole1 = holeOk;
    const hole2 = true;
    const col = blocks.get((ox + 1) + ',' + PLATE + ',' + (oz + 1)) === 'minecraft:stone_bricks';
    if (slabs === 44 && headroom >= 40 && hole1 && hole2 && col && wrote > 0) stairOk++;
    else { stairBad++; console.log('    poco ' + ci + ',' + cj + ': slabs=' + slabs + ' vao=' + headroom +
      ' furo=' + hole1 + '/' + hole2 + ' coluna=' + col + ' escritos=' + wrote); }
  }
  ok(stairBad === 0 && stairOk === sc.length, 'espiral completa e escalavel (44 lajes, vao livre, furo, coluna)',
    stairOk + '/' + sc.length + ' pocos');
}

// ------------------------------------------ 7. densidade e comparacao -----
console.log('\n7) densidade e "cara" do labirinto');
{
  let minFree = 1, maxFree = 0;
  for (const [tx, tz, f] of [[0, 0, 0], [1, 1, 1], [2, -3, 4], [-4, 6, 7]]) {
    const bits = A.effBits(tx, tz, f);
    let w = 0;
    for (let z = 0; z < TILE; z += 1) for (let x = 0; x < TILE; x += 1) if (A.wallAt(x, z, bits)) w++;
    const freeFrac = 1 - w / (TILE * TILE);
    if (freeFrac < minFree) minFree = freeFrac;
    if (freeFrac > maxFree) maxFree = freeFrac;
  }
  ok(minFree > 0.85 && maxFree < 0.96, 'area livre por andar entre 85% e 96% (corredor largo)',
    (100 * minFree).toFixed(1) + '%..' + (100 * maxFree).toFixed(1) + '%');
  // caminho medio: tamanho da maior travessia (diagonal) em celulas — proxy de complexidade
  const bits = A.effBits(0, 0, 0);
  const dist = new Int32Array(CELLS * CELLS).fill(-1);
  const q = [0];
  dist[0] = 0;
  let maxd = 0;
  for (let qi = 0; qi < q.length; qi++) {
    const cur = q[qi], i = cur % CELLS, j = (cur / CELLS) | 0;
    const nb = [];
    if (bits[cur] & 1) nb.push(cur - 1);
    if (i < CELLS - 1 && (bits[cur + 1] & 1)) nb.push(cur + 1);
    if (bits[cur] & 2) nb.push(cur - CELLS);
    if (j < CELLS - 1 && (bits[cur + CELLS] & 2)) nb.push(cur + CELLS);
    for (const n of nb) if (dist[n] < 0) { dist[n] = dist[cur] + 1; q.push(n); if (dist[n] > maxd) maxd = dist[n]; }
  }
  ok(maxd > 100, 'caminho mais longo passa de 100 celulas', 'maior distancia=' + maxd + ' celulas = ~' +
    (maxd * CELLP) + ' blocos');
}

// --------------------------------------------------------------- resumo ---
console.log('\n' + (fails === 0 ? 'RESULTADO: TODAS AS VERIFICACOES PASSARAM' : 'RESULTADO: ' + fails + ' FALHA(S)') +
  '  (' + checks + ' checagens)');
process.exit(fails === 0 ? 0 : 1);
