#!/usr/bin/env node
// test_v4.js — andar 5 (corredor de 1 bloco), andar 6 (caverna + carvalhos),
//              dimensao escura e com ciclo de dia/noite.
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
  'minecraft:barrier': { air: false },
  'minecraft:ladder': { air: false },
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
  'minecraft:mud_bricks': { air: false },
  'minecraft:deepslate_tiles': { air: false },
  'minecraft:water': { air: false },
  'minecraft:lantern': { air: false },
  'minecraft:netherrack': { air: false },
  'sophisticatedstorage:chest': { air: false },
  'minecraft:oak_leaves': { air: false },
};
for (const r of JSON.parse(fs.readFileSync(__dirname + '/rooms_data.json', 'utf8'))) {
  for (const id of r.palette) { const b = id.split('[')[0]; if (!registry[b]) registry[b] = { air: b === 'minecraft:air' }; }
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
  else if (name === 'net.minecraft.resources.ResourceKey') cls = { create: (r, i) => ({ r, i }) };
  else if (name === 'net.minecraft.core.registries.Registries') cls = { LOOT_TABLE: 'lt' };
  else if (name === 'net.minecraft.core.registries.BuiltInRegistries') {
    cls = {
      BLOCK: {
        get(id) { if (!registry[id]) throw new Error('?'); if (!stateCache[id]) stateCache[id] = makeState(id); return { defaultBlockState: () => stateCache[id] }; },
        getKey(b) { return b.id; },
      },
      ITEM: { getKey(i) { return i.id; } },
    };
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
const DMZ = global.dreammaze, A = DMZ.api, C = DMZ.cfg;
const CELLP = C.cellp, PLATE = C.plate, FPITCH = C.fpitch, TILE = C.tile, WALLH = C.wallH;

let fails = 0, checks = 0;
function ok(cond, label, extra) {
  checks++;
  if (!cond) { fails++; console.log('  FALHA  ' + label + (extra ? '  [' + extra + ']' : '')); }
  else console.log('  OK     ' + label + (extra ? '  [' + extra + ']' : ''));
}
function novoLevel() {
  const blocks = new Map();
  return {
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
    blocks,
    setBlock(p, s) { blocks.set(p.x + ',' + p.y + ',' + p.z, s.id); return true; },
    getBlockState(p) { const id = blocks.get(p.x + ',' + p.y + ',' + p.z); return id ? makeState(id) : stateCache['minecraft:air']; },
    getServer() { return { runCommandSilent() { return 1; } }; },
    getBlockEntity(p) { return null; },
  };
}

console.log('=== andares 5 e 6 + dimensao escura ===\n');

// ------------------------------------------------------ 1. andar 5 estreito
console.log('1) andar 5: corredor de 1 bloco, tudo spruce_planks');
{
  const lv = novoLevel();
  // 4 chunks (2x2) para poder medir a area de 32x32 inteira
  for (let cx = 0; cx < 2; cx++) for (let cz = 0; cz < 2; cz++) A.buildFloor(lv, cx, cz, 4);
  const yChao = 4 * FPITCH + 1;
  const yParede = 4 * FPITCH + PLATE + 3;

  // material
  const mats = new Set();
  for (const [k, id] of lv.blocks) {
    const p = k.split(',').map(Number);
    if (p[1] === yParede) mats.add(id);
  }
  ok(mats.size === 1 && mats.has('minecraft:spruce_planks'), 'parede do andar 5 so spruce_planks',
    [...mats].map((x) => x.split(':')[1]).join(' '));

  // largura: em cada linha z, quantas colunas de ar na altura do peito
  const yPeito = 4 * FPITCH + PLATE + 2;
  const livre = (x, z) => {
    const id = lv.blocks.get(x + ',' + yPeito + ',' + z);
    return id === undefined || id === 'minecraft:air';
  };
  let air = 0, total = 0, quad = 0;
  for (let z = 0; z < 32; z++) for (let x = 0; x < 32; x++) { total++; if (livre(x, z)) air++; }
  for (let z = 0; z < 31; z++) for (let x = 0; x < 31; x++) {
    if (livre(x, z) && livre(x + 1, z) && livre(x, z + 1) && livre(x + 1, z + 1)) quad++;
  }
  ok(air / total > 0.40 && air / total < 0.60, 'andar 5: malha 1x1 (metade corredor, metade parede)', (100 * air / total).toFixed(1) + '% de ar');
  ok(quad <= 8, 'sem area aberta 2x2 (fora dos pocos de escada)', quad + ' quadrados 2x2');

  // o eixo da celula e caminhavel: celula (1,1) centro local 6 -> x=18,z=18
  const eixo = lv.blocks.get(18 + ',' + yPeito + ',' + 18);
  ok(eixo === undefined || eixo === 'minecraft:air', 'eixo da celula e caminhavel');

  // poco de escada tem de ser alcancavel: 3x3 aberto + braco ate o eixo
  {
    const sc = A.stairCells(0, 0, 4);
    let okPoco = 0;
    for (const [ci, cj] of sc) {
      const ox = ci * CELLP, oz = cj * CELLP;
      const yP = 4 * FPITCH + PLATE + 2;
      const livreP = (x, z) => {
        const id = lv.blocks.get(x + ',' + yP + ',' + z);
        return id === undefined || id === 'minecraft:air';
      };
      let aberto = 0;
      for (let a = 1; a <= 3; a++) for (let b = 1; b <= 3; b++) if (livreP(ox + a, oz + b)) aberto++;
      // braco: (az=2, ax 4..6) e (ax=6, az 2..5) ate o centro
      let braco = true;
      for (let a = 4; a <= 6; a++) if (!livreP(ox + a, oz + 2)) braco = false;
      for (let b = 3; b <= 5; b++) if (!livreP(ox + 6, oz + b)) braco = false;
      if (aberto >= 8 && braco && livreP(ox + 6, oz + 6)) okPoco++;
    }
    ok(sc.length > 0 && okPoco === sc.length, 'todo poco do andar 5 e alcancavel',
      okPoco + '/' + sc.length);
  }

  // parede de borda fechada continua macica: (12,*,12) e canto
  const no = lv.blocks.get(12 + ',' + yPeito + ',' + 12);
  const canto = lv.blocks.get(13 + ',' + yPeito + ',' + 13);
  ok((no === undefined || no === 'minecraft:air') && canto === 'minecraft:spruce_planks',
    'no (par,par) e corredor, canto (impar,impar) e macico');
}

// ------------------------------------------- 2. andar 6: caverna + arvores
console.log('\n2) andar 6: caverna com minerios e carvalhos');
{
  const lv = novoLevel();
  let n = 0;
  for (let cx = 0; cx < 6; cx++) for (let cz = 0; cz < 6; cz++) { A.buildFloor(lv, cx, cz, 5); n++; }
  const mats = new Set();
  let log = 0, folha = 0;
  for (const [, id] of lv.blocks) {
    if (id === 'minecraft:oak_log') log++;
    else if (id === 'minecraft:oak_leaves') folha++;
    mats.add(id);
  }
  ok(mats.has('minecraft:stone') && mats.has('minecraft:andesite') && mats.has('minecraft:calcite') && mats.has('minecraft:tuff'),
    'pedra/andesito/calcite/tufo na caverna');
  ok(mats.has('minecraft:coal_ore') || mats.has('minecraft:iron_ore'), 'minerios na parede');
  ok(log > 0 && folha > 0, 'carvalhos plantados', log + ' troncos, ' + folha + ' folhas');
  ok(!A.structMats['minecraft:oak_log'] && !A.structMats['minecraft:oak_leaves'],
    'tronco/folha NAO sao material protegido (quebraveis)');
  ok(!!A.structMats['minecraft:stone'] && !!A.structMats['minecraft:andesite'],
    'parede de caverna continua protegida');
  ok(!A.structMats['minecraft:spruce_planks'] ? false : true, 'spruce_planks protegido (andar 5)');
}

// ---------------------------------------------- 3. dimensao escura/clima
console.log('\n3) dimensao: escura, com ciclo de dia/noite e sem mob');
{
  const dt = JSON.parse(fs.readFileSync(__dirname + '/out/data/dreammaze/dimension_type/dreammaze.json', 'utf8'));
  ok(dt.ambient_light === 0.0, 'ambient_light = 0 (escuro de verdade)', 'valor=' + dt.ambient_light);
  ok(dt.natural === true, 'natural = true (tempo corre)');
  ok(dt.has_skylight === true, 'ceu visivel (skylight)');
  ok(dt.fixed_time === undefined, 'sem fixed_time -> ciclo dia/noite');
  const bio = JSON.parse(fs.readFileSync(__dirname + '/out/data/dreammaze/worldgen/biome/dreammaze.json', 'utf8'));
  const total = Object.values(bio.spawners || {}).reduce((a, b) => a + b.length, 0);
  ok(total === 0, 'bioma sem nenhum spawner', total + ' entradas');
}

// ------------------------------------------------- 4. baus por andar -----
console.log('4) baus de loot espalhados por andar');
{
  const temas = { andar1: 'farmersdelight:tomato', andar2: 'minecraft:book', andar3: 'minecraft:glass_bottle',
                  andar4: 'minecraft:sculk_vein', andar6: 'minecraft:raw_iron' };
  for (const [nome, itemEsperado] of Object.entries(temas)) {
    const p = __dirname + '/out/data/dreammaze/loot_table/chests/' + nome + '.json';
    let d = null;
    try { d = JSON.parse(fs.readFileSync(p, 'utf8')); } catch (e) { }
    const nomes = d ? d.pools[0].entries.map((e) => e.name) : [];
    ok(!!d && nomes.indexOf(itemEsperado) >= 0, 'tabela ' + nome + ' existe e tem ' + itemEsperado.split(':')[1], nomes.length + ' itens');
  }
  // baus realmente colados em becos sem saida do andar 1
  const lv = novoLevel();
  const cmds = [];
  lv.getServer = () => ({ runCommandSilent(c) { cmds.push(c); } });
  for (let cx = 0; cx < 8; cx++) for (let cz = 0; cz < 8; cz++) A.buildFloor(lv, cx, cz, 0);
  let chests = 0;
  for (const [, id] of lv.blocks) if (id === 'minecraft:chest') chests++;
  ok(chests > 0, 'baus colados nos becos do andar 1', chests + ' baus em 64 chunks');
  // andar 5 (madeira) nao recebe bau
  const lv2 = novoLevel();
  for (let cx = 0; cx < 3; cx++) for (let cz = 0; cz < 3; cz++) A.buildFloor(lv2, cx, cz, 4);
  let c5 = 0;
  for (const [, id] of lv2.blocks) if (id === 'minecraft:chest') c5++;
  ok(c5 === 0, 'andar 5 sem bau', c5 + ' baus');
}

console.log('6) esgoto abaixo do Y:0');
{
  A.resetPasted();
  const lv = novoLevel();
  const n = A.buildSewage(lv, 0, 0);
  ok(n === 256, 'chunk inteiro montado', n + ' colunas');
  // a laje que o gerador flat ja poe em -22/-21 NAO pode contar como "esgoto
  // pronto": era isso que impedia o esgoto de ser gerado no servidor.
  {
    A.resetPasted();
    const lvF = novoLevel();
    for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
      lvF.blocks.set(x + ',-22,' + z, 'minecraft:stone_bricks');
      lvF.blocks.set(x + ',-21,' + z, 'minecraft:moss_block');
    }
    ok(A.alreadyBuilt(lvF, 0, 0, -1) === false, 'laje do flat nao conta como esgoto pronto', 'ok');
    A.buildSewage(lvF, 0, 0);
    ok(A.alreadyBuilt(lvF, 0, 0, -1) === true, 'depois de construir, a sonda diz pronto', 'ok');
  }
  const piso = lv.blocks.get('5,-22,5');
  const piso2 = lv.blocks.get('5,-21,5');
  const teto = lv.blocks.get('5,-1,5');
  ok(!!piso && piso !== 'minecraft:air', 'piso em y=-22', piso);
  ok(!!piso2 && piso2 !== 'minecraft:air', 'segunda camada em y=-21', piso2);
  ok(!!teto && teto !== 'minecraft:air', 'teto em y=-1 (abaixo da laje do andar 1)', teto);

  // ---- layout v3: parede por sewWallAt, salao aberto e agua rasa ----
  let paredeOk = 0, paredeTotal = 0, aguaRasa = 0, abertoTotal = 0;
  for (let x = 0; x < 16; x++) for (let z = 0; z < 16; z++) {
    const px = x, pz = z;
    if (A.sewWallAt(px, pz)) {
      paredeTotal++;
      if (lv.blocks.get(px + ',-22,' + pz) && lv.blocks.get(px + ',-1,' + pz)) paredeOk++;
    } else {
      abertoTotal++;
      if (lv.blocks.get(px + ',-20,' + pz) === 'minecraft:water') aguaRasa++;
    }
  }
  ok(paredeTotal > 0 && paredeOk === paredeTotal, 'parede solida de -22 a -1 em toda a borda', paredeOk + '/' + paredeTotal);
  ok(abertoTotal > 0 && aguaRasa === abertoTotal, 'agua rasa em y=-20 em todo salao aberto', aguaRasa + '/' + abertoTotal);

  // ---- poco: celula aberta mais proxima do centro do tile ----
  const achaPoco = () => {
    const wx0 = 192, wz0 = 192;
    let best = null, bd = 1e9;
    for (let ax = -12; ax <= 12; ax += 6) for (let az = -12; az <= 12; az += 6) {
      const qx = wx0 + ax, qz = wz0 + az;
      if (A.sewWallAt(qx, qz)) continue;
      const dd = ax * ax + az * az;
      if (dd < bd) { bd = dd; best = [qx, qz]; }
    }
    return best;
  };
  const poco = achaPoco();
  ok(!!poco, 'existe celula aberta para o poco', poco ? poco.join(',') : '-');
  if (poco) {
    const bcx = Math.floor(poco[0] / 16), bcz = Math.floor(poco[1] / 16);
    const lv2 = novoLevel();
    A.buildSewage(lv2, bcx, bcz);
    ok(lv2.blocks.get(poco[0] + ',0,' + poco[1]) === 'minecraft:water', 'poco atravessa a laje do andar 1', lv2.blocks.get(poco[0] + ',0,' + poco[1]));
    ok(lv2.blocks.get(poco[0] + ',-1,' + poco[1]) === 'minecraft:water', 'e o teto do esgoto', lv2.blocks.get(poco[0] + ',-1,' + poco[1]));
    ok(lv2.blocks.get(poco[0] + ',-22,' + poco[1]) !== 'minecraft:water', 'fundo do poco e solido', lv2.blocks.get(poco[0] + ',-22,' + poco[1]));
    ok(A.alreadyBuilt(lv2, bcx, bcz, -1) === true, 'marcador v3 reconhecido pela sonda', 'ok');
  }

  // ---- conectividade: a maioria das celulas abertas num componente so ----
  {
    const N = 20, cel = (i, j) => [i * 24 + 11, j * 24 + 11];
    const abertas = [];
    for (let i = 0; i < N; i++) for (let j = 0; j < N; j++) {
      const p = cel(i, j);
      if (!A.sewWallAt(p[0], p[1])) abertas.push(i + ',' + j);
    }
    const set = new Set(abertas);
    const vis = new Set();
    if (abertas.length) {
      const q = [abertas[0]];
      vis.add(abertas[0]);
      while (q.length) {
        const [a, b] = q.pop().split(',').map(Number);
        for (const [na, nb, mx, mz] of [[a + 1, b, a * 24 + 24, b * 24 + 11], [a - 1, b, a * 24, b * 24 + 11],
                                         [a, b + 1, a * 24 + 11, b * 24 + 24], [a, b - 1, a * 24 + 11, b * 24]]) {
          const k = na + ',' + nb;
          if (!set.has(k) || vis.has(k)) continue;
          if (A.sewWallAt(mx, mz)) continue;      // parede no meio: nao conecta
          vis.add(k); q.push(k);
        }
      }
    }
    const frac = abertas.length ? vis.size / abertas.length : 0;
    ok(frac >= 0.8, '80%+ dos saloes num componente conexo', Math.round(frac * 100) + '% (' + vis.size + '/' + abertas.length + ')');
  }
}

console.log('\npersist');
class PD {
  constructor() { this.m = {}; this.max = 65535; }
  putString(k, v) {
    const s = String(v);
    const b = Buffer.byteLength(s, 'utf8');
    if (b > this.max) throw new Error('UTFDataFormatException: encoded string too long: ' + b);
    this.m[k] = s;
  }
  getString(k) { return this.m[k] || ''; }
  putInt(k, v) { this.m[k] = v | 0; }
  getInt(k) { return this.m[k] | 0; }
  remove(k) { delete this.m[k]; }
}
let velho = '{';
for (let i = 0; i < 19000; i++) { if (i) velho += ','; velho += '"3:' + i + ',0":1'; }
velho += '}';
const pdNeg = new PD();
let negFalhou = false;
try { pdNeg.putString('dreammaze.pasted.v1', velho); } catch (e) { negFalhou = true; }
ok(negFalhou, 'stub rejeita a string antiga de 390KB', Buffer.byteLength(velho, 'utf8') + ' B');

const pd = new PD();
const grande = {};
for (let i = 0; i < 40000; i++) grande['3:' + i + ',0'] = 1;
ok(A.persistPut(pd, 'dreammaze.pasted.v2', grande), 'fatiou 40k');
const nFatias = pd.getInt('dreammaze.pasted.v2.n');
let maxFatia = 0;
for (let i = 0; i < nFatias; i++) maxFatia = Math.max(maxFatia, Buffer.byteLength(pd.getString('dreammaze.pasted.v2.' + i), 'utf8'));
ok(maxFatia <= 60000, 'fatias abaixo de 60k', maxFatia + ' B / ' + nFatias + ' fatias');
ok(Object.keys(A.persistGet(pd, 'dreammaze.pasted.v2')).length === 40000, 'ida e volta 40k');

const pd2 = new PD();
pd2.m['dreammaze.pasted.v1'] = velho;
const mig = A.lerPersist(pd2, 'dreammaze.pasted.v2', 'dreammaze.pasted.v1');
ok(Object.keys(mig).length === 19000, 'migrou 19k', Object.keys(mig).length);
ok(pd2.getString('dreammaze.pasted.v1') === '', 'v1 limpa');

const pd3 = new PD();
for (let i = 0; i < 5; i++) pd3.putString('x.' + i, '{"k":1}');
pd3.putInt('x.n', 5);
A.persistPut(pd3, 'x', { a: 1 });
ok(pd3.getInt('x.n') === 1, 'encolheu .n', pd3.getInt('x.n'));
ok(!pd3.m['x.1'], 'fatia extra removida');

const pd4 = new PD();
pd4.putInt('y.n', 2);
pd4.putString('y.0', '{"a":1}');
ok(Object.keys(A.persistGet(pd4, 'y')).length === 0, 'fatia faltante -> vazio');


console.log('\nlore 15%');
let nL = 0, idsL = {}, fora = 0;
for (let rx = -25; rx < 25; rx++) for (let rz = -25; rz < 25; rz++) {
  const e = A.loreAt(rx, rz);
  if (!e) continue;
  nL++;
  idsL[e.id] = (idsL[e.id] || 0) + 1;
  if (e.f < 0 || e.f > 8) fora++;
  if ((((e.x % 12) + 12) % 12) !== 6 || (((e.z % 12) + 12) % 12) !== 6) fora++;
}
const frL = nL / 2500;
ok(frL > 0.12 && frL < 0.18, '~15% por regiao', (frL * 100).toFixed(2) + '% (' + nL + '/2500)');
ok(Object.keys(idsL).length === 3, '3 livros sorteados', JSON.stringify(idsL));
const ids4 = {};
for (let rx = -25; rx < 25; rx++) for (let rz = -25; rz < 25; rz++) {
  const e4 = A.loreAt(rx, rz);
  if (e4 && e4.f === 3) ids4[e4.id] = 1;
}
ok(Object.keys(ids4).length === 3, 'andar 4 tem os 3 livros', JSON.stringify(ids4));
ok(fora === 0, 'andar 0..8 e centro de celula', fora);
ok(A.loreChance === 15, 'LORE_CHANCE=15', A.loreChance);
ok(JSON.stringify(A.loreAt(7, -3)) === JSON.stringify(A.loreAt(7, -3)), 'deterministico');


console.log('\nlore');
function snbtBalance(str) {
  let d = 0, b = 0, inq = false;
  const bs = String.fromCharCode(92);
  for (let k = 0; k < str.length; k++) {
    const c = str[k];
    if (c === bs) { k++; continue; }
    if (c === '"') { inq = !inq; continue; }
    if (inq) continue;
    if (c === '{') d++; else if (c === '}') d--;
    else if (c === '[') b++; else if (c === ']') b--;
  }
  return d === 0 && b === 0;
}

ok(A.lore && A.lore.length === 3, '3 baus de lore', A.lore && A.lore.length);
var n0 = A.loreNbt(A.lore[0]);
ok(n0.indexOf('mainColor:-7785800') >= 0, 'roxo Iselin', n0.slice(0, 60));
ok(n0.indexOf('author:"Iselin"') >= 0, 'autora Iselin', 'ok');
ok(n0.indexOf('não') >= 0, 'acento preservado', 'ok');
ok(n0.indexOf('Slot:0,') >= 0, 'Slot int', 'ok');
ok(n0.indexOf('contents:{Size:27,Items:[') >= 0, 'contents direto', 'ok');
ok(snbtBalance(n0), 'SNBT balanceado', n0.length + ' chars');
ok(A.loreNbt(A.lore[1]).indexOf('mainColor:-75715') >= 0, 'amarelo Eris', 'ok');
ok(A.loreNbt(A.lore[2]).indexOf('mainColor:-425955') >= 0, 'laranja Carlito', 'ok');
ok(A.loreNbt(A.lore[2]).indexOf('10ª Andar') >= 0, 'texto do Carlito', 'ok');

console.log('\n' + (fails === 0 ? 'RESULTADO: TODAS AS VERIFICACOES PASSARAM' : 'RESULTADO: ' + fails + ' FALHA(S)') + '  (' + checks + ' checagens)');
process.exit(fails === 0 ? 0 : 1);
