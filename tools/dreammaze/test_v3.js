#!/usr/bin/env node
// test_v3.js — texturas misturadas, andar 4 de deepslate, protecao de quebra
//             e comando /dreammaze remodel (refazer com animacao)
//
//   node test_v3.js dreammaze.js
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
};
for (const r of JSON.parse(fs.readFileSync(__dirname + '/rooms_data.json', 'utf8'))) {
  for (const id of r.palette) {
    const base = id.split('[')[0];
    if (!registry[base]) registry[base] = { air: base === 'minecraft:air' };
  }
}
for (const id of ['minecraft:fire', 'minecraft:soul_fire', 'minecraft:lava', 'minecraft:flowing_lava'])
  if (!registry[id]) registry[id] = { air: false };
const stateCache = {};
function makeState(id) {
  return { id, isAir() { return !!(registry[id] && registry[id].air); }, getBlock() { return { id }; }, defaultBlockState() { return this; } };
}
class FakePos { constructor(x, y, z) { this.x = x | 0; this.y = y | 0; this.z = z | 0; } }
const loaded = {};
function loadClass(name) {
  if (loaded[name]) return loaded[name];
  let cls;
  if (name === 'net.minecraft.core.BlockPos') cls = FakePos;
  else if (name === 'net.minecraft.resources.ResourceLocation') cls = { parse: (s) => s };
  else if (name === 'net.minecraft.core.registries.BuiltInRegistries') {
    cls = { BLOCK: {
      get(id) {
        if (!registry[id]) throw new Error('bloco desconhecido: ' + id);
        if (!stateCache[id]) stateCache[id] = makeState(id);
        return { defaultBlockState: () => stateCache[id] };
      },
      getKey(block) { return block.id; },
    }, ITEM: { getKey(item) { return item.id; } } };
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
const A = DMZ.api, C = DMZ.cfg;
const PLATE = C.plate, FPITCH = C.fpitch, WALLH = C.wallH, CELLP = C.cellp;

let fails = 0, checks = 0;
function ok(cond, label, extra) {
  checks++;
  if (!cond) { fails++; console.log('  FALHA  ' + label + (extra ? '  [' + extra + ']' : '')); }
  else console.log('  OK     ' + label + (extra ? '  [' + extra + ']' : ''));
}

console.log('=== v3 — textura, andar 4, quebra, remodel ===\n');

// ------------------------------------------------------ 1. mistura fina ----
console.log('1) textura dos corredores (mistura, sem faixa)');
{
  const cont = {};
  let n = 0;
  for (let x = 0; x < 64; x++) for (let z = 0; z < 64; z++) for (const y of [3, 9, 15]) {
    const id = A.pickMix(C.wallMix, x, y, z, 0x51).id;
    cont[id] = (cont[id] || 0) + 1;
    n++;
  }
  const vals = Object.values(cont);
  ok(vals.length === 3, 'exatamente 3 variacoes na parede', Object.keys(cont).map((k) => k.split(':')[1]).join(' '));
  const min = Math.min(...vals) / n, max = Math.max(...vals) / n;
  ok(min > 0.25 && max < 0.42, 'proporcao equilibrada', (100 * min).toFixed(0) + '%..' + (100 * max).toFixed(0) + '%');

  // "faixa" = vizinho igual por muito tempo. Mede o comprimento medio de sequencia
  let runs = 0, total = 0;
  for (let z = 0; z < 128; z++) {
    let prev = null;
    for (let x = 0; x < 128; x++) {
      const id = A.pickMix(C.wallMix, x, 5, z, 0x51).id;
      if (id === prev) runs++;
      total++;
      prev = id;
    }
  }
  ok(runs / total < 0.75, 'sem faixa (vizinho igual < 75%)', (100 * runs / total).toFixed(0) + '%');
}

// --------------------------------------------------------- 2. por andar ----
console.log('\n2) material por andar');
{
  const f2 = new Set(), f3 = new Set(), f4 = new Set();
  for (let x = 0; x < 40; x++) for (let z = 0; z < 40; z++) {
    f2.add(A.pickMix(C.floorMix[1], x, 3, z, 0x51 + 131).id);
    f3.add(A.pickMix(C.floorMix[2], x, 3, z, 0x51 + 262).id);
    f4.add(A.pickMix(C.floorMix[3], x, 3, z, 0x51 + 393).id);
  }
  ok(f2.size === 1 && f2.has('minecraft:bookshelf'), 'andar 2 so bookshelf', [...f2].join());
  ok(f3.size === 1 && f3.has('minecraft:smooth_quartz'), 'andar 3 so smooth_quartz', [...f3].join());
  ok(f4.size === 2 && f4.has('minecraft:deepslate_bricks') && f4.has('minecraft:cracked_deepslate_bricks'),
    'andar 4 mistura deepslate_bricks + cracked', [...f4].map((s) => s.split(':')[1]).join(' '));
  ok(!C.floorMix[0] && C.floorMix[6] && C.floorMix[6].some(function (x) { return x.id === 'minecraft:mud_bricks' }), 'andar 1 pedra; andar 7 lama');
}

// ------------------------------------------- 3. construcao real por andar --
console.log('\n3) construcao: material aparece no chunk');
{
  const blocks = new Map();
  const level = {
    dimension: 'x',
    setBlock(p, s) { blocks.set(p.x + ',' + p.y + ',' + p.z, s.id); return true; },
    getBlockState(p) { const id = blocks.get(p.x + ',' + p.y + ',' + p.z); return id ? makeState(id) : makeState('minecraft:air'); },
  };
  A.buildFloor(level, 3, 3, 3);
  const yy = 3 * FPITCH + PLATE + 1;
  const ids = new Set();
  for (const [k, id] of blocks) { const p = k.split(',').map(Number); if (p[1] === yy) ids.add(id); }
  ok(ids.has('minecraft:deepslate_bricks') && ids.has('minecraft:cracked_deepslate_bricks'),
    'andar 4 construido com os dois deepslate', [...ids].map((s) => s.split(':')[1]).join(' '));
}

// --------------------------------------------------- 4. protecao de quebra --
console.log('\n4) protecao de quebra');
{
  const dim = 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]';
  const ev = (id, x, y, z) => {
    let canceled = false;
    const e = {
      getLevel: () => ({ dimension: dim }),
      getState: () => makeState(id),
      getPos: () => new FakePos(x, y, z),
      getPlayer: () => null,
      setCanceled() { canceled = true; },
    };
    A.onBlockBreak(e);
    return canceled;
  };
  ok(ev('minecraft:bookshelf', 0, FPITCH + PLATE + 1, 0), 'bookshelf (andar 2) protegido');
  ok(ev('minecraft:smooth_quartz', 0, 2 * FPITCH + PLATE + 1, 0), 'smooth_quartz (andar 3) protegido');
  ok(ev('minecraft:deepslate_bricks', 0, 3 * FPITCH + PLATE + 1, 0), 'deepslate (andar 4) protegido');
  ok(ev('minecraft:cracked_deepslate_bricks', 0, 3 * FPITCH + PLATE + 2, 0), 'cracked deepslate protegido');
  ok(ev('minecraft:stone_bricks', 0, PLATE, 0), 'laje de pedra protegida');
  ok(ev('minecraft:barrier', 0, C.floors * FPITCH, 0), 'barreira do topo protegida');
  // material de sala
  const pal = JSON.parse(fs.readFileSync(__dirname + '/rooms_data.json', 'utf8'))[0].palette;
  const solido = pal.find((p) => !p.startsWith('minecraft:air') && p.includes('quartz'));
  ok(solido ? ev(solido, 0, FPITCH + PLATE + 1, 0) : true, 'material da sala protegido', solido || '-');
  // bloco de outro mod, fora da estrutura, continua quebravel
  ok(!ev('minecraft:nether_bricks', 0, 999, 0), 'bloco fora da estrutura passa');
  // bloco posto pelo jogador volta a ser quebravel
  A.onBlockPlace({ getLevel: () => ({ dimension: dim }), getPos: () => new FakePos(5, FPITCH + PLATE + 1, 5) });
  ok(!ev('minecraft:bookshelf', 5, FPITCH + PLATE + 1, 5), 'bloco posto pelo jogador pode quebrar');
  ok(ev('minecraft:bookshelf', 6, FPITCH + PLATE + 1, 5), 'vizinho (nao posto) segue protegido');
}

// --------------------------- 4b) quebrar parede = teleporte de 50 blocos ---
console.log('\n4b) punicao por tentar quebrar a estrutura');
{
  const dim = 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]';
  const blocos = new Map();
  const level = {
    dimension: dim,
    setBlock(p, st) { blocos.set(p.x + ',' + p.y + ',' + p.z, st.id); return true; },
    getBlockState(p) {
      const k = p.x + ',' + p.y + ',' + p.z;
      const id = blocos.get(k);
      if (id) return makeState(id);
      const ff = Math.floor(p.y / FPITCH);          // piso solido de cada andar
      if (p.y <= ff * FPITCH + 1) return stateCache['minecraft:stone_bricks'];
      return makeState('minecraft:air');
    },
    playSound() { },
  };
  const pl = {
    name: 'Teste', x: 0.5, y: FPITCH + PLATE, z: 0.5, level, teleportes: [],
    displayClientMessage() { }, teleportTo(x, y, z) { this.teleportes.push([x, y, z]); this.x = x; this.y = y; this.z = z; return true; },
  };
  const evento = () => {
    let cancelado = false;
    const e = {
      getLevel: () => level,
      getState: () => makeState('minecraft:bookshelf'),
      getPos: () => new FakePos(0, FPITCH + PLATE + 1, 0),
      getPlayer: () => pl,
      setCanceled() { cancelado = true; },
    };
    A.onBlockBreak(e);
    return cancelado;
  };
  ok(evento(), 'quebra continua cancelada');
  ok(pl.teleportes.length === 1, 'jogador teleportado', pl.teleportes.length + ' teleporte(s)');
  if (pl.teleportes.length) {
    const [x, y, z] = pl.teleportes[0];
    const d = Math.hypot(x - 0.5, z - 0.5);
    ok(d >= 40 && d <= 60, 'distancia de ~50 blocos', Math.round(d) + ' blocos');
    ok(y === FPITCH + PLATE, 'sem trocar de andar', 'y=' + y);
  } else {
    ok(false, 'distancia de ~50 blocos', '-');
    ok(false, 'sem trocar de andar', '-');
  }
  evento();
  ok(pl.teleportes.length === 1, 'cooldown de 4 s entre punicoes', pl.teleportes.length + ' teleporte(s)');
}

// --------------------------------- 4c) fogo e lava sao apagados pelo guardiao -
console.log('\n4c) fogo e lava nao sobrevivem no labirinto');
{
  const dim = 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]';
  const blocos = new Map();
  const f = 1;
  const y0 = f * FPITCH + PLATE;
  const chaves = ['10,' + y0 + ',10', '11,' + y0 + ',10', '12,' + (y0 + 1) + ',10'];
  blocos.set(chaves[0], 'minecraft:fire');
  blocos.set(chaves[1], 'minecraft:lava');
  blocos.set(chaves[2], 'minecraft:flowing_lava');
  const level = {
    dimension: dim,
    setBlock(p, st) { blocos.set(p.x + ',' + p.y + ',' + p.z, st.id); return true; },
    getBlockState(p) { const k = p.x + ',' + p.y + ',' + p.z; const id = blocos.get(k); return id ? makeState(id) : makeState('minecraft:air'); },
  };
  const pl = { x: 10.5, y: y0, z: 10.5, level };
  const lista = { size: () => 1, get: () => pl, iterator() { return { hasNext: () => false, next: () => null }; } };
  A.guardFire({ getPlayerList: () => ({ getPlayers: () => lista }) });
  const restou = chaves.filter((k) => {
    const id = blocos.get(k);
    return id && id !== 'minecraft:air';
  });
  ok(restou.length === 0, 'fogo e lava removidos', restou.length + ' sobraram');
  ok(DMZ.fireKilled >= 3, 'contador do guardiao', DMZ.fireKilled);
}

// ------------------------------- 4d) paredes: andar 5 fixo, onda fecha/abre --
console.log('\n4d) paredes movedicas');
{
  const dim = 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]';
  const level = {
    dimension: dim,
    setBlock() { return true; },
    getBlockState() { return makeState('minecraft:air'); },
    playSound() { },
  };
  const srv = { runCommandSilent() { return 1; } };
  const mkP = (nome, andar) => ({
    name: nome, x: 100.5, y: andar * FPITCH + PLATE, z: 100.5, level,
    displayClientMessage() { },
  });

  const modsSnapshot = Object.assign({}, DMZ.mods || {});
  DMZ.anims.length = 0;
  const p4 = mkP('W4', 4);                       // andar 5 = spruce (NARROW_FLOOR)
  let mexeu4 = false;
  for (let i = 0; i < 10; i++) if (A.shiftOneWall(srv, level, p4, 'close')) mexeu4 = true;
  ok(mexeu4 === false, 'andar 5 nao mexe em parede');
  ok(DMZ.anims.length === 0, 'nenhuma animacao no andar 5', DMZ.anims.length + ' animacoes');

  const p0 = mkP('W0', 0);
  let aresta = null;
  for (let i = 0; i < 40 && !aresta; i++) aresta = A.shiftOneWall(srv, level, p0, 'close');
  ok(!!aresta, 'andar 1 fecha parede', Array.isArray(aresta) ? aresta.join(',') : String(aresta));
  if (Array.isArray(aresta)) {
    ok(A.flipEdge(srv, level, p0, aresta[0], aresta[1], aresta[2], aresta[3], aresta[4], aresta[5], true),
      'flipEdge reabre exatamente a aresta fechada', 'ok');
  } else ok(false, 'flipEdge reabre exatamente a aresta fechada', 'sem aresta');
  const modsAntes = Object.keys(DMZ.mods).length;
  let abriu = false;
  for (let i = 0; i < 80 && !abriu; i++) abriu = A.shiftOneWall(srv, level, p0, 'open');
  ok(abriu, 'a mesma onda reabre depois');
  ok(Object.keys(DMZ.mods).length >= modsAntes, 'modificacao registrada no overlay', Object.keys(DMZ.mods).length);

  ok(C.shiftPeriod >= 6000, 'intervalo entre ondas >= 5 min', C.shiftPeriod + ' ticks');
  ok(C.shiftCooldown >= 6000, 'cooldown por jogador >= 5 min', C.shiftCooldown + ' ticks');

  DMZ.mods = modsSnapshot;        // nao vaza parede mexida para os testes seguintes
  DMZ.anims.length = 0;
  DMZ.reopenQ = [];
}

// ------------------------------------------------------------- 5. remodel --
console.log('\n5) /dreammaze remodel (refazer com animacao)');
{
  const antigo = A.makeBits(0, 0, 0).join(',');
  const novo = A.makeBits(0, 0, 0, 7).join(',');
  ok(antigo !== novo, 'semente nova = labirinto novo');

  // injeta o novo labirinto como se o comando tivesse rodado
  DMZ.rgen['0|0|0'] = A.makeBits(0, 0, 0, 7);
  DMZ.eff['0|0|0'] = null;
  const bits = A.effBits(0, 0, 0);
  ok(bits.join(',') === novo, 'effBits passa a usar o labirinto refeito');

  // animacao: cada chamada pinta UMA camada
  const blocks = new Map();
  const level = {
    dimension: 'x',
    setBlock(p, s) { blocks.set(p.x + ',' + p.y + ',' + p.z, s.id); return true; },
    getBlockState(p) { const id = blocks.get(p.x + ',' + p.y + ',' + p.z); return id ? makeState(id) : makeState('minecraft:air'); },
  };
  A.paintChunkLayer(level, 0, 0, 0, 0);
  const y0 = 0 * FPITCH + PLATE;
  let camada0 = 0, outras = 0;
  for (const k of blocks.keys()) { const y = +k.split(',')[1]; if (y === y0) camada0++; else outras++; }
  ok(camada0 === 256 && outras === 0, 'primeira chamada pinta so a camada 0', camada0 + ' blocos');
  A.paintChunkLayer(level, 0, 0, 0, 1);
  let camada1 = 0;
  for (const k of blocks.keys()) { if (+k.split(',')[1] === y0 + 1) camada1++; }
  ok(camada1 === 256, 'segunda chamada pinta a camada 1', camada1 + ' blocos');
  ok(DMZ.remodel === null || typeof DMZ.remodel === 'object', 'estado do remodel existe no DMZ');
}

// ------------------------------------------------- 6. laje entre andares ---
console.log('\n6) dois blocos entre andares, cada um do dono certo');
{
  const blocks = new Map();
  const level = {
    dimension: 'x',
    setBlock(p, s) { blocks.set(p.x + ',' + p.y + ',' + p.z, s.id); return true; },
    getBlockState(p) { const id = blocks.get(p.x + ',' + p.y + ',' + p.z); return id ? makeState(id) : makeState('minecraft:air'); },
  };
  A.buildFloor(level, 40, 40, 1);   // andar 2 (bookshelf) no chunk 40,40
  const PEDRA = new Set(['minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:cracked_stone_bricks']);
  const baixo = new Set(), cima = new Set();
  for (const [k, id] of blocks) {
    const p = k.split(',').map(Number);
    if (p[0] < 640 || p[0] > 655 || p[2] < 640 || p[2] > 655) continue;
    if (p[1] === 1 * FPITCH) baixo.add(id);
    if (p[1] === 1 * FPITCH + 1) cima.add(id);
  }
  ok(baixo.size > 0 && [...baixo].every((x) => PEDRA.has(x)),
    'camada de baixo = teto do andar 1 (pedra)', [...baixo].map((x) => x.split(':')[1]).join(' '));
  ok(cima.size > 0 && [...cima].every((x) => x === 'minecraft:bookshelf'),
    'camada de cima = chao do andar 2 (bookshelf)', [...cima].map((x) => x.split(':')[1]).join(' '));

  // e entre o andar 2 e o 3: baixo = bookshelf, cima = smooth_quartz
  blocks.clear();
  A.buildFloor(level, 40, 40, 2);
  const b2 = new Set(), c2 = new Set();
  for (const [k, id] of blocks) {
    const p = k.split(',').map(Number);
    if (p[0] < 640 || p[0] > 655 || p[2] < 640 || p[2] > 655) continue;
    if (p[1] === 2 * FPITCH) b2.add(id);
    if (p[1] === 2 * FPITCH + 1) c2.add(id);
  }
  ok([...b2].every((x) => x === 'minecraft:bookshelf'), 'teto do andar 2 = bookshelf',
    [...b2].map((x) => x.split(':')[1]).join(' '));
  ok([...c2].every((x) => x === 'minecraft:smooth_quartz'), 'chao do andar 3 = smooth_quartz',
    [...c2].map((x) => x.split(':')[1]).join(' '));
}

// ---------------------------------------------------------- 7. fogo --------
console.log('\n7) fogo nao pega nas bookshelfs (andar 2)');
{
  const dim = 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]';
  // a) isqueiro / carga de fogo / balde de lava barrados
  function click(itemId, dimension) {
    let canceled = false;
    A.onRightClickBlock({
      getLevel: () => ({ dimension: dimension }),
      getItemStack: () => ({ isEmpty: () => false, getItem: () => ({ id: itemId }) }),
      getEntity: () => null,
      setCanceled() { canceled = true; },
    });
    return canceled;
  }
  ok(click('minecraft:flint_and_steel', dim), 'isqueiro barrado no labirinto');
  ok(click('minecraft:fire_charge', dim), 'carga de fogo barrada');
  ok(click('minecraft:lava_bucket', dim), 'balde de lava barrado');
  ok(!click('minecraft:flint_and_steel', 'ResourceKey[minecraft:dimension / minecraft:overworld]'),
    'fora do labirinto continua normal');
  ok(!click('minecraft:stone', dim), 'bloco comum pode ser colocado');

  // b) dispensador: fogo colocado e cancelado
  let cancelado = false;
  A.onBlockPlace({
    getLevel: () => ({ dimension: dim }),
    getPlacedBlock: () => makeState('minecraft:fire'),
    getPos: () => new FakePos(1, 2, 3),
    setCanceled() { cancelado = true; },
  });
  ok(cancelado, 'fogo posto por dispensador e cancelado');

  // c) rede de seguranca apaga fogo que ja existe
  const blocks = new Map();
  const level = {
    dimension: dim,
    setBlock(p, s) { blocks.set(p.x + ',' + p.y + ',' + p.z, s.id); return true; },
    getBlockState(p) { const id = blocks.get(p.x + ',' + p.y + ',' + p.z); return id ? makeState(id) : makeState('minecraft:air'); },
  };
  const yf = 1 * FPITCH + PLATE + 1;
  for (const [dx, dz] of [[0, 0], [3, -2], [-5, 4]]) {
    blocks.set((100 + dx) + ',' + yf + ',' + (100 + dz), 'minecraft:fire');
  }
  const players = {
    size: () => 1,
    get: () => ({ name: 'x', x: 100, y: yf, z: 100, level }),
  };
  A.guardFire({ getPlayerList: () => ({ getPlayers: () => players }) });
  let restou = 0;
  for (const [, id] of blocks) if (id === 'minecraft:fire') restou++;
  ok(restou === 0, 'fogo existente apagado na varredura', 'restou=' + restou);
}

// ------------------------------------------- 8. direcao da animacao ------
console.log('8) animacao: parede fechando de CIMA pra baixo');
{
  const painted = [];
  const level = {
    dimension: 'x',
    setBlock(p) { painted.push(p.y); return true; },
    getBlockState() { return makeState('minecraft:air'); },
    playSound() {},
  };
  const f = 2;
  const y0 = f * FPITCH + PLATE;

  DMZ.anims = [{ lvl: level, tx: 0, tz: 0, f: f, axis: 'W', i: 1, j: 1,
    solid: true, step: 0, wait: (C.animLayerEvery || 2) - 1 }];
  A.stepAnims();
  const topo = Math.max(...painted);
  ok(painted.length > 0 && topo === y0 + WALLH - 1,
    'primeira camada fechando = topo da parede', 'y=' + topo + ' topo=' + (y0 + WALLH - 1));

  painted.length = 0;
  DMZ.anims = [{ lvl: level, tx: 0, tz: 0, f: f, axis: 'W', i: 1, j: 1,
    solid: false, step: 0, wait: (C.animLayerEvery || 2) - 1 }];
  A.stepAnims();
  ok(painted.length > 0 && Math.min(...painted) === y0,
    'primeira camada abrindo = chao', 'y=' + Math.min(...painted));
  DMZ.anims = [];
}

console.log('\n' + (fails === 0 ? 'RESULTADO: TODAS AS VERIFICACOES PASSARAM' : 'RESULTADO: ' + fails + ' FALHA(S)') + '  (' + checks + ' checagens)');
process.exit(fails === 0 ? 0 : 1);
