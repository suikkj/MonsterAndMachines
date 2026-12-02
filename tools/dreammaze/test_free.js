#!/usr/bin/env node
// test_free.js — passe livre de nicks (voo + quebrar) na dimensao DreamMaze
//
//   node test_free.js dreammaze.js
'use strict';
const fs = require('fs');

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
global.Java = { loadClass };
global.NativeEvents = { onEvent() {} };
global.ServerEvents = { loaded() {}, tick() {}, commandRegistry() {} };
global.Text = { literal: s => ({ text: s, s }) };
global.dreammaze = {};
require('vm').runInThisContext(fs.readFileSync(process.argv[2] || 'dreammaze.js', 'utf8'), { filename: 'dreammaze.js' });
const DMZ = global.dreammaze, A = DMZ.api;
const PLATE = DMZ.cfg.plate;

let fails = 0, checks = 0;
function ok(c, label, extra) { checks++; if (!c) { fails++; console.log('  FALHA  ' + label + (extra ? ' [' + extra + ']' : '')); } else console.log('  OK     ' + label + (extra ? ' [' + extra + ']' : '')); }

console.log('=== passe livre (OP) ===\n');

console.log('1) quem tem passe livre (OP nivel 2)');
const opPl = (nome, perm) => ({ name: nome, hasPermissions: (n) => n <= perm });
ok(A.isOp(opPl('suikkj', 4)) === true, 'OP nivel 4 (admin) tem passe livre');
ok(A.isOp(opPl('fulano', 2)) === true, 'OP nivel 2 tem passe livre');
ok(A.isOp(opPl('convidado', 0)) === false, 'jogador comum NAO tem');
ok(A.isOp(opPl('mod', 1)) === false, 'nivel 1 (mod) NAO tem: precisa de OP');
ok(A.isOp(null) === false, 'sem jogador nao quebra nada');
ok(A.isOp({ name: 'semMetodo' }) === false, 'objeto sem hasPermissions nao tem');
// fallback pela lista de OPs do servidor
const viaLista = { name: 'op2', level: { getServer: () => ({ getPlayerList: () => ({ isOp: () => true }) }) }, getGameProfile: () => ({}) };
ok(A.isOp(viaLista) === true, 'fallback: lista de OPs do servidor');

console.log('\n2) quebrar');
{
  const bits = A.effBits(0, 0, 0);
  let wallPos = null;
  for (let x = 1; x < 60 && !wallPos; x++) {
    for (let z = 1; z < 60; z++) { if (A.wallAt(x, z, bits)) { wallPos = [x, z]; break; } }
  }
  const yW = PLATE + 3;
  const mk = (who) => {
    let canceled = false;
    const ev = {
      getLevel: () => ({ dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]' }),
      getState: () => makeState('minecraft:stone_bricks'),
      getPos: () => new P(wallPos[0], yW, wallPos[1]),
      setCanceled() { canceled = true; },
      getPlayer: () => who,
    };
    A.onBlockBreak(ev);
    return canceled;
  };
  ok(mk(opPl('suikkj', 4)) === false, 'OP quebra parede do labirinto', wallPos.join(','));
  ok(mk(opPl('convidado', 0)) === true, 'jogador comum e bloqueado');
  ok(mk(null) === true, 'quebra sem jogador (fake player) e bloqueada');

  // laje e barreira tambem
  let c2 = false;
  A.onBlockBreak({ getLevel: () => ({ dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]' }),
    getState: () => makeState('minecraft:stone_bricks'), getPos: () => new P(3, 0, 3),
    setCanceled() { c2 = true; }, getPlayer: () => opPl('suikkj', 4) });
  ok(c2 === false, 'OP quebra a laje do piso');
}

console.log('\n3) voo');
{
  const ab = { mayfly: false, flying: false };
  let upd = 0;
  const pl = { name: 'suikkj', hasPermissions: (n) => n <= 4, abilities: ab, onUpdateAbilities() { upd++; }, isCreative: () => false, isSpectator: () => false };
  A.guardFlight(pl, true);
  ok(ab.mayfly === true, 'OP recebe voo dentro da dimensao');
  ok(upd === 1, 'onUpdateAbilities chamado 1x', upd);
  A.guardFlight(pl, true); A.guardFlight(pl, true);
  ok(upd === 1, 'nao spamma packet a cada tick', upd);
  ok(ab.flying === false, 'nao forca o jogador a estar voando (ele liga quando quiser)');

  A.guardFlight(pl, false);
  ok(ab.mayfly === false && ab.flying === false, 'voo revogado ao sair em survival');

  const ab2 = { mayfly: true, flying: true };
  const cre = { name: 'suikkj', hasPermissions: (n) => n <= 4, abilities: ab2, onUpdateAbilities() {}, isCreative: () => true, isSpectator: () => false };
  A.guardFlight(cre, true);
  A.guardFlight(cre, false);
  ok(ab2.mayfly === true, 'criativo nao perde o voo ao sair');

  const ab3 = { mayfly: true, flying: true };
  const other = { name: 'convidado', hasPermissions: () => false, abilities: ab3, onUpdateAbilities() {}, isCreative: () => true, isSpectator: () => false };
  A.guardFlight(other, true);
  ok(ab3.mayfly === false && ab3.flying === false, 'nao-OP continua sem voo, mesmo em criativo');

  // espectador tambem nao perde nada
  const ab4 = { mayfly: true, flying: true };
  const spec = { name: 'suikkj', hasPermissions: (n) => n <= 4, abilities: ab4, onUpdateAbilities() {}, isCreative: () => false, isSpectator: () => true };
  A.guardFlight(spec, true); A.guardFlight(spec, false);
  ok(ab4.mayfly === true, 'espectador mantem o voo ao sair');
}

console.log('\n' + (fails === 0 ? 'RESULTADO: TODAS AS VERIFICACOES PASSARAM' : 'RESULTADO: ' + fails + ' FALHA(S)') + '  (' + checks + ' checagens)');
process.exit(fails === 0 ? 0 : 1);
