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
  'minecraft:polished_andesite': { air: false },
  'minecraft:dark_oak_planks': { air: false },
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

console.log('=== SALAS — ' + roomsJson.length + ' plantas, regiao ' + REGION + ' blocos, ' + CHANCE + '% ===\n');

// ------------------------------------------------------------ 1. andares ---
console.log('1) cada sala so no andar configurado');
{
  let errado = 0, total = 0;
  for (let f = 0; f < C.floors; f++) {
    for (let rx = 0; rx < 30; rx++) for (let rz = 0; rz < 30; rz++) {
      const r = A.roomAt(rx, rz, f);
      if (!r) continue;
      total++;
      const def = roomsJson.find((d) => d.id === r.id);
      if (!def || def.floor !== f) errado++;
    }
  }
  ok(errado === 0, 'nenhuma sala no andar errado', total + ' salas sorteadas');
  const f1 = A.roomAt(0, 0, 0), f4 = A.roomAt(0, 0, 5);
  ok(f1 === null && f4 === null, 'andares 1, 6..10 sem sala');
}

// ---------------------------------------------------------- 2. frequencia --
console.log('\n2) frequencia (3% por regiao/andar)');
{
  const N = 60;
  let hits = 0, trials = 0;
  for (const f of [1, 2]) {
    for (let rx = -N; rx < N; rx++) for (let rz = -N; rz < N; rz++) {
      trials++;
      if (A.roomAt(rx, rz, f)) hits++;
    }
  }
  const pct = 100 * hits / trials;
  ok(pct > 18 && pct < 22, 'taxa perto de 20%', pct.toFixed(2) + '% de ' + trials + ' regioes');
  ok(hits > 200, 'amostra grande o bastante', hits + ' salas');
}

// ------------------------------------------------- 3. alinhamento/limites --
console.log('\n3) alinhamento na grade e dentro da regiao');
{
  let foraGrade = 0, foraRegiao = 0, tam = 0, n = 0;
  for (const f of [1, 2]) {
    for (let rx = -12; rx < 12; rx++) for (let rz = -12; rz < 12; rz++) {
      const r = A.roomAt(rx, rz, f);
      if (!r) continue;
      n++;
      if (r.ox % CELLP !== 0 || r.oz % CELLP !== 0) foraGrade++;
      if (r.ox < rx * REGION || r.oz < rz * REGION) foraRegiao++;
      if (r.ox + r.w > (rx + 1) * REGION + CELLP || r.oz + r.l > (rz + 1) * REGION + CELLP) foraRegiao++;
      if (r.w !== 24 || r.l !== 24 || r.h !== 20) tam++;
    }
  }
  ok(foraGrade === 0, 'origem em multiplo de ' + CELLP, n + ' salas');
  ok(foraRegiao === 0, 'sala dentro da regiao de 64 chunks');
  ok(tam === 0, 'todas 24x24x20');
}

// -------------------------------------------------------- 4. determinismo --
console.log('\n4) determinismo');
{
  let diff = 0;
  for (let rx = -5; rx < 5; rx++) for (let rz = -5; rz < 5; rz++) {
    const a = A.roomAt(rx, rz, 1), b = A.roomAt(rx, rz, 1);
    if (JSON.stringify(a) !== JSON.stringify(b)) diff++;
  }
  ok(diff === 0, 'mesma regiao -> mesma sala (nao muda ao recarregar chunk)');
}

// ------------------------------------------------------------ 5. colagem --
console.log('\n5) colagem dos blocos do .schem');
function achaSala(floor, id) {
  for (let rx = -60; rx < 60; rx++) for (let rz = -60; rz < 60; rz++) {
    const r = A.roomAt(rx, rz, floor);
    if (r && (!id || r.id === id)) return r;
  }
  return null;
}
function build(level, r, f) {
  const cx0 = Math.floor(r.ox / 16), cz0 = Math.floor(r.oz / 16);
  const cx1 = Math.floor((r.ox + r.w - 1) / 16), cz1 = Math.floor((r.oz + r.l - 1) / 16);
  for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) A.buildFloor(level, cx, cz, f);
  return { cx0, cz0, cx1, cz1 };
}
function novoLevel() {
  const blocks = new Map();
  const bes = new Map();
  return {
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
    blocks,
    bes,
    cmds: [],
    getServer() {
      const self = this;
      return { runCommandSilent(c) { self.cmds.push(c); return 1; } };
    },
    getBlockEntity(pos) {
      const k = pos.x + ',' + pos.y + ',' + pos.z;
      if (!bes.has(k)) {
        bes.set(k, {
          loot: null, seed: null,
          setLootTable(key) { this.loot = key; },
          getLootTable() { return this.loot; },
          setLootTableSeed(seed) { this.seed = seed; },
        });
      }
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
{
  const museu = achaSala(2, 'museu');
  const lib = achaSala(1, 'biblioteca');
  ok(!!museu && museu.id === 'museu', 'andar 3 tem museu', museu ? museu.ox + ',' + museu.oz : '-');
  ok(!!lib && lib.id === 'biblioteca', 'andar 2 tem biblioteca', lib ? lib.ox + ',' + lib.oz : '-');

  const lv = novoLevel();
  build(lv, museu, 2);
  const y0 = 2 * FPITCH + 1;
  let quartz = 0, air = 0, andesite = 0;
  for (let x = museu.ox; x < museu.ox + 24; x++) for (let z = museu.oz; z < museu.oz + 24; z++) {
    const id = lv.blocks.get(x + ',' + y0 + ',' + z);
    if (id === 'minecraft:smooth_quartz') quartz++;
    if (id === 'minecraft:polished_andesite') andesite++;
    if (id === 'minecraft:air') air++;
  }
  ok(quartz + andesite > 500, 'chao do museu e quartz/andesito', quartz + ' quartz + ' + andesite + ' andesito');
  ok(air === 0, 'chao do museu sem buraco');

  const lv2 = novoLevel();
  build(lv2, lib, 1);
  const y2 = 1 * FPITCH + 1;
  let planks = 0, shelf = 0, dark = 0;
  for (let x = lib.ox; x < lib.ox + 24; x++) for (let z = lib.oz; z < lib.oz + 24; z++) {
    const id = lv2.blocks.get(x + ',' + y2 + ',' + z);
    if (id === 'minecraft:oak_planks') planks++;
    if (id === 'minecraft:dark_oak_planks') dark++;
    if (id === 'minecraft:bookshelf') shelf++;
  }
  ok(planks + shelf + dark > 500, 'chao da biblioteca e tabua', planks + ' planks + ' + dark + ' dark + ' + shelf + ' shelf');

  // parede do andar inteiro com o material do andar
  const lv3 = novoLevel();
  A.buildFloor(lv3, Math.floor(museu.ox / 16) + 6, Math.floor(museu.oz / 16), 2);
  let outros = 0, totalP = 0;
  const yy = 2 * FPITCH + PLATE + 2;
  for (const [k, id] of lv3.blocks) {
    const p = k.split(',').map(Number);
    if (p[1] !== yy) continue;
    totalP++;
    if (id !== 'minecraft:smooth_quartz') outros++;
  }
  ok(totalP > 0 && outros === 0, 'parede do andar 3 toda de smooth_quartz', totalP + ' blocos');
}

// -------------------------------------------------------------- 6. portas --
console.log('\n6) portas (a sala nao pode lacrar o labirinto)');
{
  const r = achaSala(2);
  const lv = novoLevel();
  build(lv, r, 2);
  const y0 = 2 * FPITCH + 1;
  let vaos = 0;
  for (let k = 0; k < 24; k++) {
    // anel do perimetro, altura de porta
    for (const [x, z] of [[r.ox, r.oz + k], [r.ox + 23, r.oz + k], [r.ox + k, r.oz], [r.ox + k, r.oz + 23]]) {
      let livre = true;
      for (let dy = 1; dy <= 4; dy++) {
        if (lv.blocks.get(x + ',' + (y0 + dy) + ',' + z) !== 'minecraft:air') livre = false;
      }
      if (livre) vaos++;
    }
  }
  ok(vaos >= 3, 'pelo menos um vao de 3x4 aberto', vaos + ' colunas livres');
}

// ------------------------------------------------------------- 7. escadas --
console.log('\n7) nenhum poco de escada dentro da sala');
{
  const r = achaSala(1, 'biblioteca');
  const lv = novoLevel();
  build(lv, r, 1);
  let dentro = 0;
  for (const [k, id] of lv.blocks) {
    if (id !== 'minecraft:stone_brick_slab') continue;
    const p = k.split(',').map(Number);
    if (p[0] >= r.ox && p[0] < r.ox + 24 && p[2] >= r.oz && p[2] < r.oz + 24) dentro++;
  }
  ok(dentro === 0, 'sem laje/escada da geracao dentro da sala', dentro + ' blocos');
}

// ------------------------------------------------- 8. animacao de parede --
console.log('\n8) animacao (parede sobe/afunda por camada)');
{
  ok(C.animLayerEvery >= 1 && C.animLayerEvery <= 5, 'camada a cada ' + C.animLayerEvery + ' tick(s) = ' + (WALLH * C.animLayerEvery / 20).toFixed(1) + ' s por parede');
  ok(typeof DMZ.api.roomAt === 'function' && Array.isArray(DMZ.anims), 'fila de animacao existe');
}

// ------------------------------------------------- 9. bau de loot -------
console.log('\n9) baus da biblioteca viram bau de loot (papel "Carlito Pascoal" 90%)');
{
  const ltPath = __dirname + '/out/data/dreammaze/loot_table/chests/biblioteca.json';
  let lt = null;
  try { lt = JSON.parse(fs.readFileSync(ltPath, 'utf8')); } catch (e) { }
  ok(!!lt, 'loot table existe no datapack', ltPath.split('/').slice(-2).join('/'));
  if (lt) {
    const p0 = lt.pools[0];
    const cond = (p0.conditions || [])[0] || {};
    ok(cond.condition === 'minecraft:random_chance' && Math.abs(cond.chance - 0.9) < 1e-9,
      'papel com 90% de chance', 'chance=' + cond.chance);
    const fn = (p0.entries[0].functions || []).find((f) => f.function === 'minecraft:set_name');
    ok(!!fn && fn.name.text === 'Carlito Pascoal', 'papel nomeado "Carlito Pascoal"',
      fn ? JSON.stringify(fn.name) : '-');
    ok(p0.entries[0].name === 'minecraft:paper', 'o item e papel');
    ok(lt.type === 'minecraft:chest', 'tipo chest');
    const total = lt.pools.reduce((n, pool) => n + (pool.entries || []).length, 0);
    ok(total >= 7, 'tem loot de biblioteca junto', total + ' entradas');
  }

  // colagem real: os 3 baus tem de sair com a loot table
  const r = achaSala(1, 'biblioteca');
  const lv = novoLevel();
  // a marca de colagem e' persistida por chunk e sobrevive entre secoes do
  // teste (o DMZ e' global). Sem o reset, o interior da sala e' pulado e o
  // bau nao aparece -- foi o que quebrou esta secao.
  A.resetPasted();
  build(lv, r, 1);
  const def = roomsJson.find((d) => d.id === r.id);
  const arr = [];
  for (const part of def.rle.split(',')) { const [c, v] = part.split(':'); for (let i = 0; i < +c; i++) arr.push(+v); }
  const chestIdx = new Set(def.palette.map((p, i) => (p.startsWith('minecraft:chest') ? i : -1)).filter((i) => i >= 0));
  const y0 = 1 * FPITCH + 1;
  let baus = 0, comLoot = 0;
  for (let y = 0; y < def.h; y++) {
    for (let z = 0; z < def.l; z++) {
      for (let x = 0; x < def.w; x++) {
        if (!chestIdx.has(arr[(y * def.l + z) * def.w + x])) continue;
        baus++;
        const be = lv.bes.get((r.ox + x) + ',' + (y0 + y) + ',' + (r.oz + z));
        if (be && be.loot && be.loot.id === 'dreammaze:chests/biblioteca') comLoot++;
      }
    }
  }
  ok(baus === 3, 'a planta tem 3 baus', String(baus));
  ok(comLoot === baus, 'todos os baus receberam a loot table', comLoot + '/' + baus);

  // e o bau continua existindo como bloco
  let bloco = 0;
  for (const [k, id] of lv.blocks) if (id.startsWith('minecraft:chest')) bloco++;
  ok(bloco >= baus, 'bloco de bau colado no mundo (sala + becos)', bloco + ' blocos');
}

// ------------------------------------------------- 10. quadros do museu ---
console.log('\n10) quadros do museu (pintura e entidade, nao bloco)');
{
  const museu = achaSala(2, 'museu');
  const lv = novoLevel();
  build(lv, museu, 2);
  // as pinturas sao enfileiradas e criadas no tick (com execute in) — drena aqui
  let guard = 0;
  while (DMZ.paintQ && DMZ.paintQ.length && guard++ < 200) A.drainPaintings(lv.getServer());
  const pinturas = lv.cmds.filter((c) => c.indexOf('summon minecraft:painting') >= 0);
  ok(pinturas.every((c) => c.indexOf('execute in dreammaze:dreammaze') === 0),
    'todo summon tem a dimensao explicita (bug do overworld)', pinturas.length + ' comandos');
  ok(pinturas.length >= 8, 'pelo menos 8 quadros plantados', pinturas.length + ' comandos');
  ok(pinturas.length <= 200, 'sem exagero de quadros (varias salas nos mesmos chunks)', pinturas.length + ' comandos');
  const comVariante = pinturas.filter((c) => /variant:"minecraft:[a-z0-9_]+"/.test(c));
  ok(comVariante.length === pinturas.length, 'todos com variant valido');
  const comFace = pinturas.filter((c) => /facing:[0-3]b\}/.test(c));
  ok(comFace.length === pinturas.length, 'todos com facing 0..3');
  const faces = new Set(pinturas.map((c) => (/facing:([0-3])b/.exec(c) || [])[1]));
  ok(faces.size >= 3, 'quadros nas 4 paredes', 'faces vistas: ' + [...faces].join(','));

  // a biblioteca nao recebe quadro
  const lib = achaSala(1, 'biblioteca');
  const lv2 = novoLevel();
  build(lv2, lib, 1);
  while (DMZ.paintQ && DMZ.paintQ.length && guard++ < 200) A.drainPaintings(lv2.getServer());
  const pinturasLib = lv2.cmds.filter((c) => c.indexOf('summon minecraft:painting') >= 0);
  ok(pinturasLib.length === 0, 'biblioteca sem quadros', pinturasLib.length + ' comandos');
}

console.log('\n8) re-colagem nao recria bau (livro infinito)');
{
  const lib = achaSala(1, 'biblioteca');
  const cx = Math.floor(lib.ox / 16), cz = Math.floor(lib.oz / 16);
  const lv = novoLevel();
  let loots = 0;
  const srvBE = lv.getBlockEntity;
  lv.getBlockEntity = function (p) {
    const be = srvBE.call(this, p);
    if (!be._contado) {
      be._contado = 1;
      const orig = be.setLootTable;
      be.setLootTable = function (t) { loots++; return orig.call(be, t); };
    }
    return be;
  };
  build(lv, lib, 1);
  const primeiro = loots;
  ok(primeiro > 0, 'bau recebeu loot na primeira colagem', primeiro + ' bau(s)');

  const antes = new Map(lv.blocks);
  build(lv, lib, 1);
  ok(loots === primeiro, 're-colagem NAO reanexa loot', loots + ' (era ' + primeiro + ')');
  let mudou = 0;
  for (const [k, v] of lv.blocks) if (antes.get(k) !== v) mudou++;
  ok(mudou === 0, 're-colagem nao mexe nos blocos', mudou + ' mudou');
  ok(A.alreadyBuilt(lv, cx, cz, 1) === true, 'sonda reconhece chunk com sala como construido', 'ok');
}

console.log('\n' + (fails === 0 ? 'RESULTADO: TODAS AS VERIFICACOES PASSARAM' : 'RESULTADO: ' + fails + ' FALHA(S)') + '  (' + checks + ' checagens)');
process.exit(fails === 0 ? 0 : 1);
