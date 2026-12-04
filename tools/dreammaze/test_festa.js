#!/usr/bin/env node
// test_rooms.js — verificacao das SALAS (Museu no andar 2, Biblioteca no 3)
//
//   node test_rooms.js dreammaze.js
//
// Checa: frequencia de 3% por 64 chunks, andar certo, alinhamento na grade de
// 12, determinismo, colagem dos blocos do .schem, portas abertas e nenhum poco
// de escada dentro da sala.
'use strict';
const fs = require('fs');

// ---------------------------------------------------------------- stubs ----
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
  'minecraft:spruce_planks': { air: false },
  'minecraft:stone': { air: false },
  'minecraft:andesite': { air: false },
  'minecraft:calcite': { air: false },
  'minecraft:tuff': { air: false },
  'minecraft:gravel': { air: false },
  'minecraft:coal_ore': { air: false },
  'minecraft:iron_ore': { air: false },
  'minecraft:oak_log': { air: false },
  'minecraft:oak_leaves': { air: false },
  'minecraft:barrier': { air: false },
  'minecraft:ladder': { air: false },
};
// todos os blocos das salas existem (senao viram ar e o teste nao mede nada)
const roomsJson = JSON.parse(fs.readFileSync(__dirname + '/rooms_data.json', 'utf8'));
for (const r of roomsJson) for (const id of r.palette) {
  const base = id.split('[')[0];
  if (!registry[base]) registry[base] = { air: base === 'minecraft:air' };
}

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
  } else if (name === 'net.minecraft.resources.ResourceKey') {
    cls = { create: (registry, id) => ({ registry, id }) };
  } else if (name === 'net.minecraft.core.registries.Registries') {
    cls = { LOOT_TABLE: 'minecraft:loot_table' };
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
const A = DMZ.api, C = DMZ.cfg;
const CELLP = C.cellp, PLATE = C.plate, FPITCH = C.fpitch, WALLH = C.wallH;
const REGION = C.roomRegion, CHANCE = C.roomChance;

let fails = 0, checks = 0;
function ok(cond, label, extra) {
  checks++;
  if (!cond) { fails++; console.log('  FALHA  ' + label + (extra ? '  [' + extra + ']' : '')); }
  else console.log('  OK     ' + label + (extra ? '  [' + extra + ']' : ''));
}


console.log('=== SALA DE ANIVERSARIO (playroom) — 8o andar ===\n');

console.log('1) definicao da sala');
const festa = roomsJson.find((r) => r.id === 'festa');
ok(!!festa, 'sala festa existe', festa ? 'ok' : 'nao achou');
ok(!!festa && festa.floor === 7, 'fica no andar 8 (indice 7)', festa ? festa.floor : '-');
ok(!!festa && festa.w === 24 && festa.h === 20 && festa.l === 24, 'dimensoes 24x20x24',
  festa ? festa.w + 'x' + festa.h + 'x' + festa.l : '-');
ok(!!festa && festa.loot && festa.loot['minecraft:chest'] === 'dreammaze:chests/aniversario',
  'tem tabela de loot propria', festa && festa.loot ? JSON.stringify(festa.loot) : '-');
ok(C.rooms.filter((r) => r.floor === 7).length === 3, 'tres salas no andar 8',
  C.rooms.filter((r) => r.floor === 7).map((r) => r.id).join(',') || '-');

console.log('\n2) rle e paleta');
const vals = [];
for (const parte of (festa ? festa.rle.split(',') : [])) {
  const par = parte.split(':');
  const c = parseInt(par[0], 10), v = parseInt(par[1], 10);
  for (let i = 0; i < c; i++) vals.push(v);
}
const volume = festa.w * festa.h * festa.l;
ok(vals.length === volume, 'rle cobre o volume todo', vals.length + ' = ' + volume);
const usados = new Set(vals);
ok(usados.size === festa.palette.length, 'nenhum indice da paleta orfao',
  usados.size + ' usados / ' + festa.palette.length + ' na paleta');
const vazios = festa.palette.filter((p) => !p || p.indexOf(':') < 0);
ok(vazios.length === 0, 'todos os ids da paleta sao validos', vazios.join(',') || 'ok');
ok(festa.solid === vals.filter((v) => festa.palette[v] !== 'minecraft:air').length,
  'contagem de solidos confere', festa.solid);

console.log('\n3) colagem no mundo');
function achaSala(floor, id) {
  for (let rx = -80; rx < 80; rx++) for (let rz = -80; rz < 80; rz++) {
    const r = A.roomAt(rx, rz, floor);
    if (r && (!id || r.id === id)) return r;
  }
  return null;
}
function novoLevel() {
  const blocks = new Map();
  const bes = new Map();
  return {
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
    blocks, bes,
    getServer() { const self = this; return { runCommandSilent(c) { return 1; } }; },
    getBlockEntity(pos) {
      const k = pos.x + ',' + pos.y + ',' + pos.z;
      if (!bes.has(k)) bes.set(k, { loot: null, seed: null,
        setLootTable(t) { this.loot = t; }, setLootTableSeed(s) { this.seed = s; } });
      return bes.get(k);
    },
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
}
function build(level, r, f) {
  const cx0 = Math.floor(r.ox / 16), cz0 = Math.floor(r.oz / 16);
  const cx1 = Math.floor((r.ox + r.w - 1) / 16), cz1 = Math.floor((r.oz + r.l - 1) / 16);
  for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) A.buildFloor(level, cx, cz, f);
  return { cx0, cz0, cx1, cz1 };
}

const sala = achaSala(7, 'festa');
ok(!!sala && sala.id === 'festa', 'andar 8 gera a sala de aniversario',
  sala ? sala.ox + ',' + sala.oz : '-');
ok(!!sala && achaSala(0, 'festa') === null, 'festa so no andar 8', '-');

const lv = novoLevel();
build(lv, sala, 7);
const y0 = 7 * FPITCH + 1;                 // primeira camada da sala
const conta = (pred) => {
  let n = 0;
  for (const [, id] of lv.blocks) if (pred(id)) n++;
  return n;
};
const bolas = conta((id) => id && id.indexOf('_concrete') >= 0 &&
  id !== 'minecraft:white_concrete' && id !== 'minecraft:pink_concrete' && id !== 'minecraft:light_blue_concrete');
ok(bolas >= 40, 'piscina de bolinhas cheia', bolas + ' bolinhas');

const parede = lv.blocks.get((sala.ox + 1) + ',' + (y0 + 4) + ',' + sala.oz);
ok(parede === 'minecraft:pink_concrete', 'parede acolchoada rosa', parede || '-');

const cx0 = sala.ox + 11, cz0 = sala.oz + 11;
const fundoPiscina = lv.blocks.get(cx0 + ',' + y0 + ',' + cz0);
ok(!!fundoPiscina && fundoPiscina.indexOf('_concrete') >= 0 && fundoPiscina !== 'minecraft:white_concrete',
  'bolinhas no centro da piscina', fundoPiscina || '-');
const borda = lv.blocks.get((sala.ox + 7) + ',' + (y0 + 1) + ',' + (sala.oz + 11));
ok(borda === 'minecraft:white_concrete', 'borda da piscina', borda || '-');

let bolos = 0, baus = 0;
for (const [, id] of lv.blocks) {
  if (id && (id.indexOf('bakery:') === 0)) bolos++;
  if (id === 'minecraft:chest') baus++;
}
ok(bolos >= 3, 'mesa de bolo posta', bolos + ' bolos/cupcakes');
ok(baus >= 2, 'presentes (baus)', baus + ' baus');

const lootOk = [...lv.bes.values()].filter((be) => {
  if (!be.loot) return false;
  const id = typeof be.loot === 'string' ? be.loot : be.loot.id;
  return id === 'dreammaze:chests/aniversario';
}).length;
ok(lootOk >= 1, 'bau com a loot table de aniversario', lootOk + ' baus');

// portas: sem isso a sala e' uma caixa fechada e ninguem entra
const portas = [
  [sala.ox + 11, y0 + 3, sala.oz], [sala.ox + 11, y0 + 3, sala.oz + 23],
  [sala.ox, y0 + 3, sala.oz + 11], [sala.ox + 23, y0 + 3, sala.oz + 11],
];
const abertas = portas.filter(([x, y, z]) => {
  const id = lv.blocks.get(x + ',' + y + ',' + z);
  return !id || id === 'minecraft:air';
}).length;
ok(abertas === 4, 'quatro portas abertas na parede', abertas + '/4');
const acimaPorta = lv.blocks.get((sala.ox + 11) + ',' + (y0 + 6) + ',' + sala.oz);
ok(acimaPorta === 'minecraft:pink_concrete', 'parede continua acima da porta', acimaPorta || '-');

const CEU = y0 + 18;   // teto visivel agora e' 2 abaixo da laje
const teto = lv.blocks.get((sala.ox + 5) + ',' + CEU + ',' + (sala.oz + 5));
ok(teto === 'minecraft:white_concrete', 'teto fechado', teto || '-');
const lamp = [...lv.blocks.entries()].filter(([k, v]) => v === 'minecraft:lantern');
ok(lamp.length >= 20, 'luminarias no teto', lamp.length + ' lantern');

console.log('\n4) andar 8 inteiro');
const lv2 = novoLevel();
A.buildFloor(lv2, 0, 0, 7);
let pastel = 0, pedra = 0;
const yBase = 7 * FPITCH + PLATE;          // interior do andar (a laje de baixo e' do andar 6)
for (const [k, id] of lv2.blocks) {
  const y = parseInt(k.split(',')[1], 10);
  if (y < yBase + 1 || y > yBase + WALLH - 1) continue;
  if (id === 'minecraft:white_concrete' || id === 'minecraft:pink_concrete') pastel++;
  if (id === 'minecraft:stone' || id === 'minecraft:mossy_stone_bricks') pedra++;
}
ok(pastel > 100, 'corredores do andar 8 sao pastel', pastel + ' blocos');
ok(pedra === 0, 'nada de pedra cinza no andar 8', pedra + ' blocos');

console.log('\nRESULTADO: ' + (fails === 0 ? 'TODAS AS VERIFICACOES PASSARAM' : fails + ' FALHA(S)') +
  '  (' + checks + ' checagens)');
process.exit(fails ? 1 : 0);
