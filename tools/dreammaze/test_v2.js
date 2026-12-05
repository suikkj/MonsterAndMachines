#!/usr/bin/env node
// test_v2.js — regras, comandos e paredes moveis do DreamMaze v2
//
//   node test_v2.js dreammaze.js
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
  'minecraft:chest': { air: false },
  'minecraft:lantern': { air: false },
  'minecraft:wheat': { air: false },
  'minecraft:smooth_quartz': { air: false },
  'minecraft:deepslate_bricks': { air: false },
  'minecraft:cracked_deepslate_bricks': { air: false },
  'minecraft:oak_planks': { air: false },
  'minecraft:barrier': { air: false },
  'minecraft:oak_planks': { air: false },
};
const cache = {};
function makeState(id) { return { id, isAir() { return !!registry[id].air; }, getBlock() { return { id }; }, defaultBlockState() { return this; } }; }
class P { constructor(x, y, z) { this.x = x | 0; this.y = y | 0; this.z = z | 0; } }
const L = {};
function loadClass(n) {
  if (L[n]) return L[n];
  let c;
  if (n === 'net.minecraft.core.BlockPos') c = P;
  else if (n === 'net.minecraft.resources.ResourceLocation') c = { parse: s => s };
  else if (n === 'net.minecraft.core.registries.BuiltInRegistries') {
    c = { BLOCK: { get(id) { if (!registry[id]) throw new Error(id); if (!cache[id]) cache[id] = makeState(id); return { defaultBlockState: () => cache[id] }; }, getKey(b) { return b.id; } } };
  } else c = { __class: n };
  L[n] = c; return c;
}
const events = { chunk: [], tick: [], loaded: [], cmd: [] };
global.Java = { loadClass };
global.NativeEvents = { onEvent(cls, cb) { if (cls && String(cls.__class).indexOf('ChunkEvent') >= 0) events.chunk.push(cb); } };
global.ServerEvents = {
  loaded(cb) { events.loaded.push(cb); },
  tick(cb) { events.tick.push(cb); },
  commandRegistry(cb) { events.cmd.push(cb); },
};
global.Text = { literal: s => ({ text: s, s }) };
global.dreammaze = {};
require('vm').runInThisContext(fs.readFileSync(process.argv[2] || 'dreammaze.js', 'utf8'), { filename: 'dreammaze.js' });
const DMZ = global.dreammaze, A = DMZ.api, C = DMZ.cfg;
const { cells: CELLS, cellp: CELLP, tile: TILE, fpitch: FPITCH, plate: PLATE, wallH: WALLH, floors: FLOORS } = C;

let fails = 0, checks = 0;
function ok(c, label, extra) { checks++; if (!c) { fails++; console.log('  FALHA  ' + label + (extra ? ' [' + extra + ']' : '')); } else console.log('  OK     ' + label + (extra ? ' [' + extra + ']' : '')); }
function near(a, b, eps) { return Math.abs(a - b) <= eps; }

console.log('=== DreamMaze v2 — regras, comandos e paredes moveis ===\n');

// ------------------------------------------------------------ 1. registro --
console.log('1) registro de eventos e comandos');
ok(events.chunk.length === 1, 'ChunkEvent$Load registrado 1x', events.chunk.length);
ok(events.tick.length === 1, 'tick registrado 1x', events.tick.length);
ok(events.cmd.length === 1, 'commandRegistry registrado 1x', events.cmd.length);
ok(DMZ.VERSION === 2, 'versao do script = 2', DMZ.VERSION);

// o handler de chunk NAO pode tocar no level (c2me trava a thread)
{
  let touched = 0;
  const fakeLevel = {
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
    getBlockState() { touched++; return makeState('minecraft:air'); },
    setBlock() { touched++; return true; },
    getServer() { return { getPlayerList: () => ({ getPlayers: () => ({ size: () => 0, get: () => null }) }) }; },
  };
  const ev = { getLevel: () => fakeLevel, getChunk: () => ({ getPos: () => ({ x: 3, z: 4 }) }) };
  events.chunk[0](ev);
  ok(touched === 0, 'handler de chunk nao toca no level', touched + ' acessos');
}

// --------------------------------------------------------------- 2. regras --
console.log('\n2) protecao da estrutura vs blocos do jogador');
{
  // acha uma coluna de parede e uma de corredor no andar 0, tile 0,0
  const bits = A.effBits(0, 0, 0);
  let wallPos = null, freePos = null;
  for (let x = 1; x < 60 && (!wallPos || !freePos); x++) {
    for (let z = 1; z < 60; z++) {
      const w = A.wallAt(x, z, bits);
      if (w && !wallPos) wallPos = [x, z];
      if (!w && !freePos) freePos = [x, z];
    }
  }
  const yWall = PLATE + 3;
  ok(A.isStructurePos(wallPos[0], yWall, wallPos[1]), 'parede do labirinto protegida', wallPos.join(','));
  ok(!A.isStructurePos(freePos[0], yWall, freePos[1]), 'corredor livre para construir/quebrar', freePos.join(','));
  ok(A.isStructurePos(freePos[0], PLATE - 1, freePos[1]), 'laje do piso protegida');
  ok(A.isStructurePos(freePos[0], FPITCH, freePos[1]), 'laje do teto protegida');
  ok(A.isStructurePos(freePos[0], FLOORS * FPITCH, freePos[1]), 'barreira invisivel protegida');
  ok(!A.isStructurePos(freePos[0], FLOORS * FPITCH + 1, freePos[1]), 'acima da barreira nao e estrutura');

  // escada (laje em caracol) protegida
  const sc = A.stairCells(0, 0, 0)[0];
  const sx = sc[0] * CELLP + 1, sz = sc[1] * CELLP + 1;
  ok(A.isStructurePos(sx, PLATE + 2, sz), 'laje da escada protegida', sx + ',' + sz);

  // BreakEvent cancela estrutura e deixa passar bloco do jogador
  let canceled = false;
  const evW = { getLevel: () => ({ dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]' }), getState: () => makeState('minecraft:stone_bricks'), getPos: () => new P(wallPos[0], yWall, wallPos[1]), setCanceled() { canceled = true; }, getPlayer: () => null };
  A.onBlockBreak(evW);
  ok(canceled, 'BreakEvent cancela quebra de parede');

  // bloco que o jogador POS: libera (mesmo sendo material da biblioteca)
  canceled = false;
  const madeira = new P(wallPos[0], yWall, wallPos[1]);
  A.onBlockPlace({ getLevel: () => ({ dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]' }), getPos: () => madeira });
  const evF = { getLevel: () => ({ dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]' }), getState: () => makeState('minecraft:oak_planks'), getPos: () => madeira, setCanceled() { canceled = true; }, getPlayer: () => null };
  A.onBlockBreak(evF);
  ok(!canceled, 'bloco posto pelo jogador pode ser quebrado de novo');

  // ---- regra nova: a CASCA da sala protege por posicao, o interior nao ----
  let salaT = null;
  for (let rx = -40; rx < 40 && !salaT; rx++) for (let rz = -40; rz < 40 && !salaT; rz++) {
    const r = A.roomAt(rx, rz, 1);
    if (r && r.id === 'biblioteca') salaT = r;
  }
  ok(!!salaT, 'biblioteca encontrada para o teste de sala', salaT ? salaT.ox + ',' + salaT.oz : '-');
  const quebra = (x, y, z, id) => {
    let c = false;
    A.onBlockBreak({ getLevel: () => ({ dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]' }),
      getState: () => makeState(id), getPos: () => new P(x, y, z), setCanceled() { c = true; }, getPlayer: () => null });
    return c;
  };
  if (salaT) {
    const y0 = 1 * FPITCH + 1;
    const ceu = y0 + (salaT.ceiling || 11);
    ok(quebra(salaT.ox, y0 + 2, salaT.oz + 5, 'minecraft:bookshelf'), 'parede da sala protegida');
    ok(quebra(salaT.ox + 5, y0, salaT.oz + 5, 'minecraft:bookshelf'), 'piso da sala protegido');
    ok(quebra(salaT.ox + 5, ceu, salaT.oz + 5, 'minecraft:lantern'), 'teto/lanterna da sala protegidos');
    ok(quebra(salaT.ox + 5, ceu + 3, salaT.oz + 5, 'minecraft:stone_bricks'), 'acima do teto da sala protegido (mesmo andar)');
    ok(!quebra(salaT.ox + 5, y0 + 1, salaT.oz + 5, 'minecraft:chest'), 'bau no interior e quebravel');
    ok(!!DMZ.lootGasto[(salaT.ox + 5) + ',' + (y0 + 1) + ',' + (salaT.oz + 5)], 'bau quebrado fica marcado');
    ok(!quebra(salaT.ox + 6, y0 + 1, salaT.oz + 6, 'minecraft:wheat'), 'cultivo no interior e quebravel');
    ok(!DMZ.lootGasto[(salaT.ox + 6) + ',' + (y0 + 1) + ',' + (salaT.oz + 6)], 'cultivo NAO fica marcado (rebrota)');
    ok(!quebra(salaT.ox + 7, y0 + 1, salaT.oz + 7, 'minecraft:oak_planks'), 'movel no interior e quebravel (regra nova)');
  }
  // parede do labirinto fora de sala continua protegida
  ok(quebra(wallPos[0], yWall, wallPos[1], 'minecraft:stone_bricks'), 'parede do labirinto protegida');

  // bloco de mod qualquer (nao e estrutura) continua quebravel
  canceled = false;
  const evF3 = { getLevel: () => ({ dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]' }), getState: () => makeState('minecraft:nether_bricks'), getPos: () => new P(0, 999, 0), setCanceled() { canceled = true; }, getPlayer: () => null };
  A.onBlockBreak(evF3);
  ok(!canceled, 'bloco fora da estrutura (acima do teto) passa');

  // explosao cancelada na dimensao
  let boom = false;
  A.onExplosionStart({ getLevel: () => ({ dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]' }), setCanceled() { boom = true; } });
  ok(boom, 'explosao cancelada na dimensao');
}

// ---------------------------------------------------------------- 3. mobs --
console.log('\n3) spawn de mobs');
{
  let c1 = false;
  A.onFinalizeSpawn({ getLevel: () => ({ dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]' }), getSpawnType: () => 'NATURAL', setCanceled() { c1 = true; } });
  ok(c1, 'spawn NATURAL bloqueado');
  let c2 = false;
  A.onFinalizeSpawn({ getLevel: () => ({ dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]' }), getSpawnType: () => 'SPAWN_EGG', setCanceled() { c2 = true; } });
  ok(!c2, 'spawn por ovo liberado');
  let c3 = false;
  A.onFinalizeSpawn({ getLevel: () => ({ dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]' }), getSpawnType: () => 'COMMAND', setCanceled() { c3 = true; } });
  ok(!c3, '/summon liberado');
  let c4 = false;
  A.onFinalizeSpawn({ getLevel: () => ({ dimension: 'ResourceKey[minecraft:dimension / minecraft:overworld]' }), getSpawnType: () => 'NATURAL', setCanceled() { c4 = true; } });
  ok(!c4, 'fora da dimensao nao mexe');
}

// ---------------------------------------------------------------- 4. voo ---
console.log('\n4) voo');
{
  const ab = { mayfly: true, flying: true };
  let upd = 0;
  const pl = { name: 'teste', abilities: ab, onUpdateAbilities() { upd++; }, isCreative: () => true, isSpectator: () => false };
  A.guardFlight(pl, true);
  ok(!ab.mayfly && !ab.flying && upd === 1, 'voo bloqueado dentro da dimensao');
  A.guardFlight(pl, false);
  ok(ab.mayfly && upd === 2, 'voo devolvido ao sair');
}

// ------------------------------------------------------- 5. paredes moveis -
console.log('\n5) paredes moveis (abrem e fecham sem isolar o labirinto)');
{
  const blocks = new Map();
  const level = {
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
    setBlock(pos, st) { blocks.set(pos.x + ',' + pos.y + ',' + pos.z, st.id); return true; },
    getBlockState(pos) { const id = blocks.get(pos.x + ',' + pos.y + ',' + pos.z); return id ? makeState(id) : cache['minecraft:air']; },
  };
  const cmds = [];
  const server = { runCommandSilent(c) { cmds.push(c); } };
  let msgc = 0;
  const player = { name: 'teste', x: 30.5, y: PLATE, z: 30.5, displayClientMessage() { msgc++; } };

  // estado inicial: quantas celulas tem parede fechada perto
  const before = A.effBits(0, 0, 0).slice(0);
  let changes = 0;
  for (let k = 0; k < 12; k++) {
    if (A.shiftOneWall(server, level, player)) changes++;
  }
  ok(changes > 0, 'shiftOneWall alterou paredes', changes + '/12 tentativas');
  const after = A.effBits(0, 0, 0);
  ok(A.tileConnected(after), 'labirinto continua totalmente conectado depois dos shifts');
  let diff = 0;
  for (let k = 0; k < before.length; k++) if (before[k] !== after[k]) diff++;
  ok(diff > 0, 'bits efetivos mudaram', diff + ' celulas');
  const nMods = Object.keys(DMZ.mods).length;
  // duas mudancas na mesma aresta colapsam numa chave so -> <= changes
  ok(nMods > 0 && nMods <= changes, 'overlay registrou as mudancas', nMods + ' paredes / ' + changes + ' mudancas');
  ok(msgc === changes, 'jogador avisado a cada mudanca', msgc);
  ok(cmds.length >= changes * 2, 'som/particula disparados', cmds.length);

  // e as emendas nunca fecham
  let seamClosed = 0;
  for (const k in DMZ.mods) {
    const p = k.split(',');
    if (p[3] === 'W' && +p[4] === 0 && DMZ.mods[k] === 0) seamClosed++;
    if (p[3] === 'N' && +p[5] === 0 && DMZ.mods[k] === 0) seamClosed++;
  }
  ok(seamClosed === 0, 'nenhuma porta de emenda foi fechada', seamClosed);
}

// ------------------------------------------------------------- 6. entrada --
console.log('\n6) ponto de entrada');
{
  const bits = A.effBits(0, 0, 0);
  ok(!A.wallAt(215, 215, bits), '215,215 e corredor no andar 1 (nao tem parede)');
  let freeAround = 0;
  for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (!A.wallAt(215 + dx, 215 + dz, bits)) freeAround++;
  ok(freeAround >= 2, 'ponto de entrada com espaco livre ao redor', freeAround + '/4 lados');
}

// --------------------------------------------------------- 7. dimensao -----
console.log('\n7) dimensao e camadas');
{
  ok(DMZ.cfg.floors === 10, '10 andares');
  ok(DMZ.cfg.fpitch === 22 && DMZ.cfg.plate === 2 && DMZ.cfg.wallH === 20, 'laje 2 + parede 20 = passo 22');
  ok(DMZ.cfg.floors * DMZ.cfg.fpitch === 220, 'topo do ultimo andar em y=220 (barreira)');
  ok(DMZ.cfg.tile === 384 && DMZ.cfg.cells === 32 && DMZ.cfg.cellp === 12, 'tile 384 = 32 celulas x 12 (corredor 11)');
}

console.log('\n' + (fails === 0 ? 'RESULTADO: TODAS AS VERIFICACOES PASSARAM' : 'RESULTADO: ' + fails + ' FALHA(S)') + '  (' + checks + ' checagens)');
process.exit(fails === 0 ? 0 : 1);
