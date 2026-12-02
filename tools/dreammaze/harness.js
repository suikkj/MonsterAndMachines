#!/usr/bin/env node
// Harness: roda o dreammaze.js REAL (com stubs de Java/NeoForge/KubeJS) e
// despeja os blocos que ele escreveria, para verificacao independente.
//
//   node harness.js <dreammaze.js> <saida.json> <cx0> <cz0> <nx> <nz>
//
// Stubs minimos: Java.loadClass, NativeEvents, ServerEvents, global, Text.

const fs = require('fs');
const path = require('path');

const jsPath = process.argv[2];
const outPath = process.argv[3];
const cx0 = parseInt(process.argv[4] || '0', 10);
const cz0 = parseInt(process.argv[5] || '0', 10);
const nx = parseInt(process.argv[6] || '1', 10);
const nz = parseInt(process.argv[7] || '1', 10);

// ---------------------------------------------------------------- stubs ---
const registry = {
  'minecraft:air': { air: true },
  'minecraft:stone_bricks': { air: false },
  'minecraft:cracked_stone_bricks': { air: false },
  'minecraft:mossy_stone_bricks': { air: false },
  'minecraft:ladder': { air: false },
  'minecraft:moss_block': { air: false },
  'minecraft:bookshelf': { air: false },
  'minecraft:smooth_quartz': { air: false },
  'minecraft:deepslate_bricks': { air: false },
  'minecraft:cracked_deepslate_bricks': { air: false },
  'minecraft:oak_planks': { air: false },
  'minecraft:nether_bricks': { air: false },
  'minecraft:stone_brick_slab': { air: false },
  'minecraft:barrier': { air: false },
};

function makeState(id) {
  return {
    id,
    isAir() { return !!registry[id].air; },
    getBlock() { return { id }; },
    defaultBlockState() { return this; },
  };
}

class FakePos {
  constructor(x, y, z) { this.x = x | 0; this.y = y | 0; this.z = z | 0; }
}

const stateCache = {};
const loadedClasses = {};

function loadClass(name) {
  if (loadedClasses[name]) return loadedClasses[name];
  let cls;
  if (name === 'net.minecraft.core.BlockPos') {
    cls = FakePos;
  } else if (name === 'net.minecraft.resources.ResourceLocation') {
    cls = { parse: (s) => s };
  } else if (name === 'net.minecraft.core.registries.BuiltInRegistries') {
    cls = {
      BLOCK: {
        get(id) {
          if (!registry[id]) throw new Error('bloco desconhecido: ' + id);
          if (!stateCache[id]) stateCache[id] = makeState(id);
          return { defaultBlockState: () => stateCache[id] };
        },
      },
    };
  } else {
    cls = { __class: name };
  }
  loadedClasses[name] = cls;
  return cls;
}

const events = { chunkLoad: [], tick: [], loaded: [], command: [] };

global.Java = { loadClass };
global.NativeEvents = {
  onEvent(cls, cb) {
    if (cls && cls.__class && cls.__class.indexOf('ChunkEvent') >= 0) events.chunkLoad.push(cb);
    else events.other = (events.other || []).concat([cb]);
  },
};
global.ServerEvents = {
  loaded(cb) { events.loaded.push(cb); },
  tick(cb) { events.tick.push(cb); },
  commandRegistry(cb) { events.command.push(cb); },
};
global.Text = { literal: (s) => ({ text: s, s }) };
global.console = console;
// no Node `global` e o proprio objeto global (nao da para reatribuir):
// basta criar a propriedade dreammaze que o script le como global.dreammaze
global.dreammaze = {};

// ------------------------------------------------------------------ run ---
const src = fs.readFileSync(jsPath, 'utf8');
// Seguro: o arquivo avaliado e o proprio dreammaze.js local deste repositorio
// (nunca entrada externa). Roda no escopo global do Node para que os stubs de
// Java/NativeEvents/ServerEvents instalados abaixo sejam vistos pelo script.
require('vm').runInThisContext(src, { filename: jsPath });

const DMZ = global.dreammaze;
if (!DMZ || !DMZ.api) { console.error('API nao exposta'); process.exit(2); }
console.log('[harness] eventos registrados: chunkLoad=' + events.chunkLoad.length +
  ' tick=' + events.tick.length + ' loaded=' + events.loaded.length +
  ' command=' + events.command.length);

// ---------------------------------------------------------------- level ---
const blocks = new Map();   // "x,y,z" -> stateId
const counts = {};

const level = {
  dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
  setBlock(pos, state, flags) {
    const k = pos.x + ',' + pos.y + ',' + pos.z;
    if (state == null) throw new Error('estado nulo em ' + k);
    blocks.set(k, state.id);
    counts[state.id] = (counts[state.id] || 0) + 1;
    return true;
  },
  getBlockState(pos) {
    const id = blocks.get(pos.x + ',' + pos.y + ',' + pos.z);
    return id ? makeState(id) : stateCache['minecraft:air'];
  },
};

const cfg = DMZ.api.cfg;
console.log('[harness] cfg', JSON.stringify(cfg));
if (DMZ.api.stairCells) console.log('[harness] escadas tile 0,0 andar 0: ' + JSON.stringify(DMZ.api.stairCells(0, 0, 0)));

const t0 = Date.now();
for (let cx = cx0; cx < cx0 + nx; cx++) {
  for (let cz = cz0; cz < cz0 + nz; cz++) {
    DMZ.api.buildChunk(level, cx, cz);
  }
}
const ms = Date.now() - t0;
const total = [...blocks.values()].length;
console.log('[harness] chunks=' + (nx * nz) + ' writes=' + total + ' em ' + ms + ' ms (' +
  (total / (nx * nz)).toFixed(0) + ' blocos/chunk, ' + (ms / (nx * nz)).toFixed(1) + ' ms/chunk)');
console.log('[harness] por bloco: ' + JSON.stringify(counts));

// conectividade de 8 tiles/andares aleatorios
for (let i = 0; i < 8; i++) {
  const tx = i * 7 - 11, tz = i * 13 - 5, f = i % 10;
  console.log('[harness] tile ' + tx + ',' + tz + ' f' + f + ' tileConnected=' +
    DMZ.api.tileConnected(DMZ.api.effBits(tx, tz, f)));
}

// ---------------------------------------------------------------- saída ---
const out = [];
for (const [k, v] of blocks) {
  const p = k.split(',');
  out.push([parseInt(p[0], 10), parseInt(p[1], 10), parseInt(p[2], 10), v]);
}
fs.writeFileSync(outPath, JSON.stringify({ cx0, cz0, nx, nz, cfg, blocks: out }));
console.log('[harness] escrito ' + outPath + ' (' + (fs.statSync(outPath).size / 1e6).toFixed(1) + ' MB)');
