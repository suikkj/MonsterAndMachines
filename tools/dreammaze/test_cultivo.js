// test_cultivo.js — o bug relatado: "a comida plantada fica indo e voltando".
//
// Cenarios:
//   1. colher o trigo (vira ar) e recolar o chunk SEM force -> continua ar;
//   2. recolar COM force -> volta;
//   3. casca (piso) e' sempre recolada, mesmo com o mundo sujo (moss do flat);
//   4. a marca de colagem persiste (foiPasted) e nao depende da sonda.
const fs = require('fs');
global.console = console;
global.dreammaze = {};

const registry = { 'minecraft:air': { air: true } };
const roomsJson = JSON.parse(fs.readFileSync(__dirname + '/rooms_data.json', 'utf8'));
for (const r of roomsJson) for (const id of r.palette) {
  const b = id.split('[')[0];
  if (!registry[b]) registry[b] = { air: b === 'minecraft:air' };
}
for (const id of ['minecraft:moss_block', 'minecraft:stone_bricks', 'minecraft:chest',
  'minecraft:wheat', 'minecraft:farmland', 'minecraft:oak_planks']) registry[id] = { air: false };

const cache = {};
function makeState(id) {
  return cache[id] || (cache[id] = {
    id, isAir() { return !!(registry[id.split('[')[0]] && registry[id.split('[')[0]].air); },
    getBlock() { return { id }; }, defaultBlockState() { return this; },
  });
}
class P { constructor(x, y, z) { this.x = x | 0; this.y = y | 0; this.z = z | 0; } }
const L = {};
function loadClass(n) {
  if (L[n]) return L[n];
  let c;
  if (n === 'net.minecraft.core.BlockPos') c = P;
  else if (n === 'net.minecraft.resources.ResourceLocation') c = { parse: (s) => s };
  else if (n === 'net.minecraft.core.registries.BuiltInRegistries') {
    c = { BLOCK: { get(id) { if (!registry[id.split('[')[0]]) throw new Error('bloco ' + id); return { defaultBlockState: () => makeState(id) }; }, getKey(b) { return b.id; } } };
  } else if (n === 'net.minecraft.resources.ResourceKey') c = { create: (a, b) => ({ a, b }) };
  else if (n === 'net.minecraft.core.registries.Registries') c = { LOOT_TABLE: 'minecraft:loot_table' };
  else c = { __class: n };
  L[n] = c; return c;
}
global.Java = { loadClass };
global.NativeEvents = { onEvent() { } };
global.ServerEvents = { loaded() { }, tick() { }, commandRegistry() { } };
global.Text = { literal: (s) => ({ text: s }) };

require('vm').runInThisContext(fs.readFileSync(__dirname + '/dreammaze.js', 'utf8'), { filename: 'dreammaze.js' });
const DMZ = global.dreammaze, A = DMZ.api, C = DMZ.cfg;
const FPITCH = C.fpitch;

let fails = 0, checks = 0;
function ok(c, label, extra) {
  checks++;
  if (!c) { fails++; console.log('  FALHA  ' + label + (extra !== undefined ? '  [' + extra + ']' : '')); }
  else console.log('  OK     ' + label + (extra !== undefined ? '  [' + extra + ']' : ''));
}

function novoLevel() {
  const blocks = new Map();
  return {
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
    blocks,
    getServer() { return { runCommandSilent() { return 1; } }; },
    getBlockEntity() { return { loot: null, getLootTable() { return this.loot; }, setLootTable(t) { this.loot = t; }, setLootTableSeed() { } }; },
    setBlock(p, s) { if (!s) throw new Error('state nulo'); blocks.set(p.x + ',' + p.y + ',' + p.z, s.id || String(s)); return true; },
    getBlockState(p) { return makeState(blocks.get(p.x + ',' + p.y + ',' + p.z) || 'minecraft:air'); },
    getChunkSource() { return { hasChunk: () => true, getChunk: () => ({}) }; },
  };
}

function achaSala(floor, id) {
  for (let rx = -80; rx < 80; rx++) for (let rz = -80; rz < 80; rz++) {
    const r = A.roomAt(rx, rz, floor);
    if (r && (!id || r.id === id)) return r;
  }
  return null;
}

function build(level, r, f) {
  const cx0 = Math.floor(r.ox / 16), cz0 = Math.floor(r.oz / 16);
  const cx1 = Math.floor((r.ox + r.w - 1) / 16), cz1 = Math.floor((r.oz + r.l - 1) / 16);
  for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) A.buildFloor(level, cx, cz, f);
}

console.log('=== cultivo: nao pode ir e voltar ===\n');

A.resetPasted();
const sala = achaSala(3, 'lavoura');
ok(!!sala, 'andar 4 gera a lavoura', sala ? sala.ox + ',' + sala.oz : '-');
if (!sala) process.exit(1);

const lv = novoLevel();
build(lv, sala, 3);
const y0 = 3 * FPITCH + 1;

// 1) acha uma posicao de trigo colada
let posTrigo = null;
for (const [k, v] of lv.blocks) {
  if (v && v.indexOf('minecraft:wheat') === 0) { posTrigo = k; break; }
}
ok(!!posTrigo, 'lavoura tem trigo colado', posTrigo || '-');

// o chunk que importa e' o DO TRIGO (a sala tem 24 de largura e cobre 2 chunks;
// usar o chunk da origem foi o erro que fez este teste falhar antes)
const pt = posTrigo.split(',').map(Number);
const tcx = Math.floor(pt[0] / 16), tcz = Math.floor(pt[2] / 16);

// 2) colhe (vira ar) e recola SEM force
lv.blocks.set(posTrigo, 'minecraft:air');
A.buildFloor(lv, tcx, tcz, 3);
ok(lv.blocks.get(posTrigo) === 'minecraft:air', 'trigo colhido NAO volta na recolagem', lv.blocks.get(posTrigo) || '-');

// 3) recola COM force: tem que voltar
DMZ.forceNow = true;
A.buildFloor(lv, tcx, tcz, 3);
DMZ.forceNow = false;
const voltou = lv.blocks.get(posTrigo) || '';
ok(voltou.indexOf('minecraft:wheat') === 0, 'force restaura o trigo', voltou || '-');

// 4) piso: moss do gerador nao pode sobreviver (casca sempre cola)
const px = sala.ox + 5, pz = sala.oz + 5;
lv.blocks.set(px + ',' + y0 + ',' + pz, 'minecraft:moss_block');
A.buildFloor(lv, Math.floor(px / 16), Math.floor(pz / 16), 3);
const piso = lv.blocks.get(px + ',' + y0 + ',' + pz) || '';
ok(piso !== 'minecraft:moss_block', 'piso da sala recolado sobre o moss', piso || '-');

// 5) marca persistida: markPasted -> foiPasted, e reset limpa
A.markPasted(7, 9, 2);
ok(A.foiPasted(7, 9, 2) === true, 'marca de colagem gravada');
A.resetPasted();
ok(A.foiPasted(7, 9, 2) === false, 'reset limpa a marca');

console.log('\nRESULTADO: ' + (fails === 0 ? 'TODAS AS VERIFICACOES PASSARAM' : fails + ' FALHA(S)') +
  '  (' + checks + ' checagens)');
process.exit(fails ? 1 : 0);
