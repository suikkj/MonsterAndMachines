// Testa as 30 salas: decodificacao, sorteio por andar, colagem e custo.
const fs = require('fs');
global.console = console;
global.dreammaze = {};

const roomsJson = JSON.parse(fs.readFileSync(__dirname + '/rooms_data.json', 'utf8'));
const registry = { 'minecraft:air': { air: true } };
for (const r of roomsJson) for (const id of r.palette) {
  const b = id.split('[')[0];
  if (!registry[b]) registry[b] = { air: b === 'minecraft:air' };
}
// blocos do proprio labirinto (parede/laje) para a comparacao de custo
for (const id of ['minecraft:stone_bricks', 'minecraft:mossy_stone_bricks', 'minecraft:cracked_stone_bricks',
  'minecraft:stone', 'minecraft:andesite', 'minecraft:calcite', 'minecraft:tuff', 'minecraft:gravel',
  'minecraft:coal_ore', 'minecraft:iron_ore', 'minecraft:deepslate_bricks', 'minecraft:cracked_deepslate_bricks',
  'minecraft:smooth_quartz', 'minecraft:spruce_planks', 'minecraft:bookshelf', 'minecraft:oak_planks',
  'minecraft:white_concrete', 'minecraft:pink_concrete', 'minecraft:light_blue_concrete', 'minecraft:sea_lantern',
  'minecraft:white_wool', 'minecraft:pink_wool', 'minecraft:chest', 'minecraft:mud_bricks', 'minecraft:deepslate_tiles',
  'minecraft:water', 'minecraft:lantern', 'minecraft:moss_block', 'minecraft:ladder', 'minecraft:torch',
  'minecraft:oak_fence', 'minecraft:cobblestone', 'minecraft:smooth_stone', 'minecraft:stone_brick_slab',
  'minecraft:ladder[facing=north]']) registry[id] = { air: false };

const stateCache = {};
function makeState(id) {
  return stateCache[id] || (stateCache[id] = {
    id, isAir() { return !!registry[id].air; }, getBlock() { return { id }; }, defaultBlockState() { return this; },
  });
}
class FakePos { constructor(x, y, z) { this.x = x | 0; this.y = y | 0; this.z = z | 0; } }
const loaded = {};
function loadClass(name) {
  if (loaded[name]) return loaded[name];
  let cls;
  if (name === 'net.minecraft.core.BlockPos') cls = FakePos;
  else if (name === 'net.minecraft.resources.ResourceLocation') cls = { parse: (s) => s };
  else if (name === 'net.minecraft.core.registries.BuiltInRegistries') {
    cls = { BLOCK: { get(id) { if (!registry[id]) throw new Error('bloco desconhecido: ' + id); return { defaultBlockState: () => makeState(id) }; } } };
  } else if (name === 'net.minecraft.resources.ResourceKey') cls = { create: (a, b) => ({ a, b }) };
  else if (name === 'net.minecraft.core.registries.Registries') cls = { LOOT_TABLE: 'minecraft:loot_table' };
  else cls = { __class: name };
  loaded[name] = cls;
  return cls;
}
global.Java = { loadClass };
global.NativeEvents = { onEvent() { } };
global.ServerEvents = { loaded() { }, tick() { }, commandRegistry() { } };
global.Text = { literal: (s) => ({ text: s }) };

require('vm').runInThisContext(fs.readFileSync(__dirname + '/dreammaze.js', 'utf8'), { filename: 'dreammaze.js' });
const DMZ = global.dreammaze;
if (!DMZ || !DMZ.api) { console.error('API nao exposta'); process.exit(2); }
const A = DMZ.api, C = DMZ.cfg, FP = C.fpitch, PLATE = C.plate;

let fails = 0, checks = 0;
function ok(cond, label, extra) {
  checks++;
  if (!cond) { fails++; console.log('  FALHA  ' + label + (extra !== undefined ? '  [' + extra + ']' : '')); }
  else console.log('  OK     ' + label + (extra !== undefined ? '  [' + extra + ']' : ''));
}
function novoLevel() {
  const blocks = new Map();
  const bes = new Map();
  return {
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
    blocks, bes, n: 0,
    getServer() { return { runCommandSilent() { return 1; } }; },
    getBlockEntity(pos) {
      const k = pos.x + ',' + pos.y + ',' + pos.z;
      if (!bes.has(k)) bes.set(k, { loot: null, setLootTable(t) { this.loot = t; }, getLootTable() { return this.loot; }, setLootTableSeed() { } });
      return bes.get(k);
    },
    setBlock(pos, state) {
      if (!state) throw new Error('state nulo');
      this.n++; blocks.set(pos.x + ',' + pos.y + ',' + pos.z, state.id); return true;
    },
    getBlockState(pos) {
      const id = blocks.get(pos.x + ',' + pos.y + ',' + pos.z);
      return id ? makeState(id) : stateCache['minecraft:air'] || makeState('minecraft:air');
    },
  };
}

console.log('=== 30 SALAS ===\n');

console.log('1) inventario');
ok(roomsJson.length === 30, '30 salas', roomsJson.length);
const porAndar = {};
for (const r of roomsJson) (porAndar[r.floor] = porAndar[r.floor] || []).push(r.id);
let andaresOk = 0;
for (let f = 0; f < 10; f++) if ((porAndar[f] || []).length === 3) andaresOk++;
ok(andaresOk === 10, '3 salas em cada um dos 10 andares', andaresOk + '/10');
ok(C.roomsByFloor && Object.keys(C.roomsByFloor).length === 10, 'lista por andar no script', Object.keys(C.roomsByFloor || {}).length);

console.log('\n2) decodificacao');
let ruins = 0;
for (const r of roomsJson) {
  let n = 0;
  for (const p of r.rle.split(',')) n += parseInt(p.split(':')[0], 10);
  if (n !== r.w * r.h * r.l) { ruins++; console.log('   ' + r.id + ': rle ' + n + ' != ' + r.w * r.h * r.l); }
}
ok(ruins === 0, 'rle de todas cobre o volume', ruins ? ruins + ' ruins' : '30/30');

console.log('\n3) sorteio por andar');
{
  const cont = {};
  for (let rx = -60; rx < 60; rx++) for (let rz = -60; rz < 60; rz++) {
    for (let f = 0; f < 10; f++) {
      const r = A.roomAt(rx, rz, f);
      if (r) cont[f + ':' + r.id] = (cont[f + ':' + r.id] || 0) + 1;
    }
  }
  const ids = Object.keys(cont);
  ok(ids.length === 30, 'as 30 salas aparecem no sorteio', ids.length + ' ids');
  const porAndarSorteio = {};
  for (const k of ids) {
    const f = k.split(':')[0];
    porAndarSorteio[f] = (porAndarSorteio[f] || 0) + cont[k];
  }
  // cada sala do andar deve ficar entre 25% e 42% dos sorteios daquele andar
  const desequilibradas = [];
  for (const f of Object.keys(porAndarSorteio)) {
    for (const k of ids.filter((x) => x.split(':')[0] === f)) {
      const pct = 100 * cont[k] / porAndarSorteio[f];
      if (pct < 25 || pct > 42) desequilibradas.push(k + '=' + pct.toFixed(0) + '%');
    }
  }
  ok(desequilibradas.length === 0, 'sorteio equilibrado dentro do andar (sem peso)',
    desequilibradas.slice(0, 3).join(',') || 'ok');
  // determinismo
  let reg = null;
  for (let rx = -40; rx < 40 && !reg; rx++) for (let rz = -40; rz < 40 && !reg; rz++) {
    if (A.roomAt(rx, rz, 4)) reg = [rx, rz];
  }
  const a1 = reg ? A.roomAt(reg[0], reg[1], 4) : null;
  const a2 = reg ? A.roomAt(reg[0], reg[1], 4) : null;
  ok(a1 && a2 && a1.id === a2.id && a1.ox === a2.ox, 'mesma regiao = mesma sala', a1 ? a1.id : '-');
  // andar sem sala nao devolve nada
  ok(A.roomAt(5, 5, 11) === null || A.roomAt(5, 5, 11) === undefined, 'andar inexistente sem sala', '-');
}

console.log('\n4) colagem de cada sala no seu andar');
{
  const vistos = {};
  const custo = [];
  for (let rx = -80; rx < 80 && Object.keys(vistos).length < 30; rx++) {
    for (let rz = -80; rz < 80 && Object.keys(vistos).length < 30; rz++) {
      for (let f = 0; f < 10; f++) {
        const r = A.roomAt(rx, rz, f);
        if (!r || vistos[r.id]) continue;
        vistos[r.id] = 1;
        const lv = novoLevel();
        const cx0 = Math.floor(r.ox / 16), cz0 = Math.floor(r.oz / 16);
        const cx1 = Math.floor((r.ox + r.w - 1) / 16), cz1 = Math.floor((r.oz + r.l - 1) / 16);
        const t0 = Date.now();
        // um chunk so (o primeiro que a sala ocupa) para medir custo por chunk
        A.buildFloor(lv, cx0, cz0, f);
        const ms = Date.now() - t0;
        // amostra dentro do chunk construido (cx0,cz0)
        const sx = Math.max(cx0 * 16 + 2, Math.min(cx0 * 16 + 13, r.ox + 5));
        const sz = Math.max(cz0 * 16 + 2, Math.min(cz0 * 16 + 13, r.oz + 5));
        const y0 = f * FP + 1;
        const chao = lv.blocks.get(sx + ',' + y0 + ',' + sz);
        const teto = lv.blocks.get(sx + ',' + (y0 + 18) + ',' + sz);
        // quantos blocos DA SALA aparecem neste chunk (prova que colou)
        const defR = roomsJson.filter((x) => x.id === r.id)[0] || { palette: [] };
        const daSala = new Set(defR.palette.filter((x) => x !== 'minecraft:air'));
        let marcas = 0;
        for (const [, id] of lv.blocks) if (daSala.has(id)) marcas++;
        const bom = marcas > 150;
        custo.push({ id: r.id, blocos: lv.n, ms, marcas });
      }
    }
  }
  ok(Object.keys(vistos).length === 30, 'as 30 foram coladas', Object.keys(vistos).length + '/30');
  const ruins2 = custo.filter((c) => c.marcas <= 150);
  ok(ruins2.length === 0, 'todas colaram os proprios blocos no chunk',
    ruins2.length ? 'falhou: ' + ruins2.map((c) => c.id).join(',') : '30/30');

  const media = custo.reduce((s, c) => s + c.blocos, 0) / custo.length;
  const maximo = Math.max(...custo.map((c) => c.blocos));
  console.log('   blocos por chunk-andar COM sala: media ' + Math.round(media) + ', pior ' + maximo);
  ok(maximo < 6500, 'pior chunk com sala (andar 5, labirinto fino) fica < 6500 blocos', maximo);
}

console.log('\n5) custo extra da sala (chunk com sala x chunk vazio)');
{
  const semSala = novoLevel();
  A.buildFloor(semSala, 500, 500, 3);            // chunk longe de qualquer sala
  let comSala = 0;
  for (let rx = -80; rx < 80 && !comSala; rx++) {
    for (let rz = -80; rz < 80 && !comSala; rz++) {
      const r = A.roomAt(rx, rz, 3);
      if (!r) continue;
      const lv = novoLevel();
      A.buildFloor(lv, Math.floor(r.ox / 16), Math.floor(r.oz / 16), 3);
      comSala = lv.n;
    }
  }
  const razao = comSala / semSala.n;
  console.log('   chunk sem sala: ' + semSala.n + ' blocos | chunk com sala: ' + comSala +
    '  (' + razao.toFixed(2) + 'x)');
  ok(semSala.n > 500, 'chunk sem sala constroi normalmente', semSala.n);
  ok(razao < 2.2, 'sala custa no maximo ~2x um chunk normal', razao.toFixed(2) + 'x');
}

console.log('\n6) loot dos conteineres');
{
  const alvos = ['recepcao', 'acampamento', 'escritorio', 'deposito_malas', 'copa', 'mapa'];
  const feito = {};
  const semLoot = [];
  let cont = 0;
  for (let rx = -80; rx < 80 && Object.keys(feito).length < alvos.length; rx++) {
    for (let rz = -80; rz < 80 && Object.keys(feito).length < alvos.length; rz++) {
      for (let f = 0; f < 10; f++) {
        const r = A.roomAt(rx, rz, f);
        if (!r || feito[r.id] || alvos.indexOf(r.id) < 0) continue;
        feito[r.id] = 1;
        const lv = novoLevel();
        const cx0 = Math.floor(r.ox / 16), cz0 = Math.floor(r.oz / 16);
        const cx1 = Math.floor((r.ox + r.w - 1) / 16), cz1 = Math.floor((r.oz + r.l - 1) / 16);
        for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) A.buildFloor(lv, cx, cz, f);
        for (const [k, st] of lv.blocks) {
          const base = st.split('[')[0];
          if (base !== 'minecraft:chest' && base !== 'minecraft:barrel') continue;
          cont++;
          const p = k.split(',');
          const be = lv.getBlockEntity({ x: +p[0], y: +p[1], z: +p[2] });
          if (!be || !be.loot) semLoot.push(r.id + ' ' + base);
        }
      }
    }
  }
  ok(cont > 20, 'conteineres colados nas salas de teste', cont);
  ok(semLoot.length === 0, 'todo bau e todo barril recebeu loot table', semLoot.slice(0, 2).join(' | ') || 'ok');
}

console.log('\nRESULTADO: ' + (fails === 0 ? 'TODAS AS VERIFICACOES PASSARAM' : fails + ' FALHA(S)') + '  (' + checks + ' checagens)');
process.exit(fails ? 1 : 0);
