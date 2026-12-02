#!/usr/bin/env node
// Testa as regras da dimensão: proteção de quebra, explosões, spawn de mobs,
// bloqueio de voo e a camada de barreira do topo.
//
//   node test_rules.js dreammaze.js
const fs = require('fs');
const vm = require('vm');

const jsPath = process.argv[2] || 'dreammaze.js';

const registry = {
  'minecraft:air': { air: true }, 'minecraft:stone_bricks': {}, 'minecraft:cracked_stone_bricks': {},
  'minecraft:mossy_stone_bricks': {}, 'minecraft:ladder': {}, 'minecraft:moss_block': {},
  'minecraft:barrier': {}, 'minecraft:torch': {},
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
    else if (n === 'net.minecraft.core.registries.BuiltInRegistries') {
      c = {
        BLOCK: {
          get(id) { if (!sc[id]) sc[id] = ms(id); return { defaultBlockState: () => sc[id] }; },
          getKey(block) { return { toString: () => block.id }; },
        },
      };
    } else c = { __class: n };
    lc[n] = c; return c;
  },
};
const ev = { chunk: [], brk: [], boom: [], spawn: [] };
global.NativeEvents = {
  onEvent(c, cb) {
    const n = c && c.__class ? c.__class : '';
    if (n.indexOf('ChunkEvent') >= 0) ev.chunk.push(cb);
    else if (n.indexOf('BlockEvent$BreakEvent') >= 0) ev.brk.push(cb);
    else if (n.indexOf('ExplosionEvent$Start') >= 0) ev.boom.push(cb);
    else if (n.indexOf('FinalizeSpawnEvent') >= 0) ev.spawn.push(cb);
  },
};
global.ServerEvents = { loaded() { }, tick() { }, commandRegistry() { } };
global.Text = { literal: (s) => ({ text: s }) };
global.dreammaze = {};

vm.runInThisContext(fs.readFileSync(jsPath, 'utf8'), { filename: jsPath });
const DMZ = global.dreammaze;
const C = DMZ.api.cfg;

let fails = 0;
const check = (c, l) => { console.log((c ? '  OK    ' : '  FALHA ') + l); if (!c) fails++; };

check(ev.brk.length === 1 && ev.boom.length === 1 && ev.spawn.length === 1,
  'handlers registrados (break=' + ev.brk.length + ' explosao=' + ev.boom.length + ' spawn=' + ev.spawn.length + ')');

const DIM = 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]';
const OW = 'minecraft:overworld';

function brkEvent(dim, x, y, z, blockId) {
  const e = {
    _c: false,
    getLevel: () => ({ dimension: dim }),
    getState: () => ms(blockId),
    getPos: () => ({ x, y, z }),
    getPlayer: () => ({ name: 'Lucas', displayClientMessage() { } }),
    setCanceled(v) { this._c = v; },
  };
  ev.brk[0](e);
  return e._c;
}

console.log('\n== quebra de bloco ==');
check(brkEvent(DIM, 5, 2, 5, 'minecraft:stone_bricks') === true, 'parede (canto u=0,v=0) protegida');
check(brkEvent(DIM, 5, 2, 105, 'minecraft:stone_bricks') === true, 'parede de emenda oeste protegida');
check(brkEvent(DIM, 30, 0, 30, 'minecraft:moss_block') === true, 'laje (piso do andar 1) protegida');
check(brkEvent(DIM, 30, 22, 30, 'minecraft:stone_bricks') === true, 'laje (teto do andar 1) protegida');
check(brkEvent(DIM, 30, 220, 30, 'minecraft:barrier') === true, 'barreira do topo protegida');
check(brkEvent(DIM, 115, 100, 115, 'minecraft:ladder') === true, 'escada do poco protegida');
check(brkEvent(DIM, 115, 100, 114, 'minecraft:stone_bricks') === true, 'pilar do poco protegido');
check(brkEvent(DIM, 15, 3, 15, 'minecraft:stone_bricks') === false, 'bloco COLOCADO no corredor pode ser quebrado');
check(brkEvent(DIM, 15, 3, 15, 'minecraft:moss_block') === false, 'moss colocado no corredor pode ser quebrado');
check(brkEvent(DIM, 5, 2, 5, 'minecraft:torch') === false, 'tocha (nao e material do labirinto) pode ser quebrada');
check(brkEvent(OW, 5, 2, 5, 'minecraft:stone_bricks') === false, 'outra dimensao nao e protegida');
check(brkEvent(DIM, 30, 221, 30, 'minecraft:stone_bricks') === false, 'acima da barreira pode construir/quebrar');

console.log('\n== explosao ==');
function boomEvent(dim) {
  const e = { _c: false, getLevel: () => ({ dimension: dim }), setCanceled(v) { this._c = v; } };
  ev.boom[0](e);
  return e._c;
}
check(boomEvent(DIM) === true, 'explosao cancelada dentro do labirinto');
check(boomEvent(OW) === false, 'explosao normal fora da dimensao');

console.log('\n== spawn de mobs ==');
function spawnEvent(dim, type) {
  const e = { _c: false, getLevel: () => ({ dimension: dim }), getSpawnType: () => type, setCanceled(v) { this._c = v; } };
  ev.spawn[0](e);
  return e._c;
}
for (const t of ['NATURAL', 'CHUNK_GENERATION', 'STRUCTURE', 'PATROL', 'REINFORCEMENT', 'JOCKEY', 'EVENT', 'TRIGGERED', 'TRIAL_SPAWNER']) {
  check(spawnEvent(DIM, t) === true, 'bloqueado: ' + t);
}
for (const t of ['SPAWNER', 'SPAWN_EGG', 'COMMAND', 'MOB_SUMMONED', 'BREEDING', 'BUCKET', 'DISPENSER', 'CONVERSION']) {
  check(spawnEvent(DIM, t) === false, 'permitido (voce colocou): ' + t);
}
check(spawnEvent(OW, 'NATURAL') === false, 'spawn natural normal fora da dimensao');

console.log('\n== voo ==');
let abilitiesUpdates = 0;
const p = {
  name: 'Lucas', abilities: { mayfly: true, flying: true }, onUpdateAbilities() { abilitiesUpdates++; },
  isCreative: () => true, isSpectator: () => false,
};
DMZ.api.guardFlight(p, true);
check(p.abilities.mayfly === false && p.abilities.flying === false && abilitiesUpdates === 1,
  'voo desligado ao entrar (1 pacote de abilities)');
DMZ.api.guardFlight(p, true);
check(abilitiesUpdates === 1, 'nao reenvia pacote enquanto ja esta desligado');
DMZ.api.guardFlight(p, false);
check(p.abilities.mayfly === true && abilitiesUpdates === 2, 'voo devolvido ao sair (criativo)');

console.log('\n== geometria de protecao ==');
const SP = DMZ.api.isStructurePos;
check(SP(5, 2, 5) === true, 'parede de canto');
check(SP(15, 3, 15) === false, 'corredor livre');
check(SP(30, 199, 30) === true, 'laje superior do andar 10 (y=199)');
check(SP(30, 200, 30) === false, 'piso andavel do andar 10 (y=200)');
check(SP(30, 220, 30) === true, 'barreira y=220');
check(SP(30, 221, 30) === false, 'y=221 livre');

console.log(fails === 0 ? '\nRESULTADO: OK' : '\nRESULTADO: ' + fails + ' FALHAS');
process.exit(fails === 0 ? 0 : 1);
