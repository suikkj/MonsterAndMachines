// test_laje.js — caminhos NOVOS que as outras suites nao cobrem:
//   placaCrua / trava de tentativas / lootGasto / podaMapa / zonaSala
const fs = require('fs');
global.console = console;
global.dreammaze = {};

const registry = { 'minecraft:air': { air: true } };
const roomsJson = JSON.parse(fs.readFileSync(__dirname + '/rooms_data.json', 'utf8'));
for (const r of roomsJson) for (const id of r.palette) {
  const b = id.split('[')[0];
  if (!registry[b]) registry[b] = { air: b === 'minecraft:air' };
}
for (const id of ['minecraft:moss_block', 'minecraft:stone_bricks', 'minecraft:chest', 'minecraft:barrel',
  'minecraft:wheat', 'minecraft:lantern', 'minecraft:bookshelf', 'minecraft:oak_planks']) {
  registry[id] = { air: false };
}

const cache = {};
function makeState(id) {
  return cache[id] || (cache[id] = {
    id, isAir() { return !!(registry[id] && registry[id].air); },
    getBlock() { return { id }; }, defaultBlockState() { return this; },
    toString() { return 'Block{' + id + '}'; },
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
    c = { BLOCK: { get(id) { if (!registry[id]) throw new Error('bloco ' + id); return { defaultBlockState: () => makeState(id) }; }, getKey(b) { return b.id; } } };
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
const FP = C.fpitch, PLATE = C.plate;

let fails = 0, checks = 0;
function ok(c, label, extra) {
  checks++;
  if (!c) { fails++; console.log('  FALHA  ' + label + (extra !== undefined ? '  [' + extra + ']' : '')); }
  else console.log('  OK     ' + label + (extra !== undefined ? '  [' + extra + ']' : ''));
}

function novoLevel() {
  const blocos = new Map();
  return {
    dimension: 'ResourceKey[minecraft:dimension / dreammaze:dreammaze]',
    blocos,
    set(x, y, z, id) { blocos.set(x + ',' + y + ',' + z, id); },
    getBlockState(p) { return makeState(blocos.get(p.x + ',' + p.y + ',' + p.z) || 'minecraft:air'); },
    setBlock(p, s) { if (!s) return false; blocos.set(p.x + ',' + p.y + ',' + p.z, s.id || String(s)); return true; },
    getBlockEntity() { return { loot: null, getLootTable() { return this.loot; }, setLootTable(t) { this.loot = t; }, setLootTableSeed() { } }; },
    getChunkSource() { return { hasChunk: () => true, getChunk: () => ({}) }; },
    getServer() { return { runCommandSilent() { return 1; } }; },
  };
}

console.log('=== caminhos novos ===\n');

console.log('1) laje crua (moss do flat) e cache da laje');
{
  const lv = novoLevel();
  for (const [x, z] of [[8, 8], [4, 12], [12, 4], [12, 12]]) lv.set(x, 1 * FP + PLATE - 1, z, 'minecraft:moss_block');
  ok(A.placaCrua(lv, 0, 0, 1) === true, 'moss na camada de cima da laje e detectado');
  ok(A.alreadyBuilt(lv, 0, 0, 1) === false, 'chunk com laje crua NAO conta como pronto');

  DMZ.plates['0,0,1'] = 1;                       // cache velho, sem ter pintado
  const n = A.buildPlate(lv, 0, 0, 1);
  ok(n > 0, 'buildPlate repinta mesmo com o cache marcado', n + ' colunas');
  ok(A.placaCrua(lv, 0, 0, 1) === false, 'laje ficou pintada');
  ok(A.buildPlate(lv, 0, 0, 1) === 0, 'cache volta a valer depois de pintar');
}

console.log('\n2) trava de tentativas (nao entra em loop)');
{
  const lv = novoLevel();
  for (const [x, z] of [[8, 8], [4, 12], [12, 4], [12, 12]]) lv.set(x, 2 * FP + PLATE - 1, z, 'minecraft:moss_block');
  DMZ.retry = {};
  ok(A.alreadyBuilt(lv, 0, 0, 2) === false, 'primeira tentativa: ainda tenta');
  DMZ.retry['0,0,2'] = 3;
  ok(A.alreadyBuilt(lv, 0, 0, 2) === true, 'depois de 3 tentativas desiste (sem loop)');
}

console.log('\n3) zona da sala (casca x interior)');
{
  let sala = null;
  for (let rx = -40; rx < 40 && !sala; rx++) for (let rz = -40; rz < 40 && !sala; rz++) {
    const r = A.roomAt(rx, rz, 1);
    if (r && r.id === 'biblioteca') sala = r;
  }
  ok(!!sala, 'biblioteca encontrada', sala ? sala.ox + ',' + sala.oz : '-');
  if (sala) {
    const y0 = 1 * FP + 1;
    const ceu = y0 + (sala.ceiling || 11);
    ok(A.zonaSala(sala.ox, y0 + 2, sala.oz + 5, 1).casca === true, 'parede = casca');
    ok(A.zonaSala(sala.ox + 5, y0, sala.oz + 5, 1).casca === true, 'piso = casca');
    ok(A.zonaSala(sala.ox + 5, ceu, sala.oz + 5, 1).casca === true, 'teto = casca');
    ok(A.zonaSala(sala.ox + 5, ceu + 3, sala.oz + 5, 1).casca === true, 'acima do teto = casca');
    ok(A.zonaSala(sala.ox + 5, y0 + 1, sala.oz + 5, 1).casca === false, 'interior = livre');
    ok(A.zonaSala(sala.ox + 200, y0 + 1, sala.oz + 200, 1) === null, 'fora de sala = null');
  }
}

console.log('\n4) lootGasto persiste e nao volta na re-colagem');
{
  const srv = {
    persistentData: {
      _m: {},
      getString(k) { return this._m[k] || ''; },
      putString(k, v) { this._m[k] = v; },
      getInt(k) { return this._m[k] | 0; },
      putInt(k, v) { this._m[k] = v | 0; },
      remove(k) { delete this._m[k]; }
    },
    getPlayerList() { return { getPlayers: () => ({ size: () => 0, get: () => null }) }; },
    getAllLevels() { return { iterator: () => ({ hasNext: () => false, next: () => null }) }; },
  };
  DMZ.lootGasto = { '10,25,10': 1 };
  DMZ.dirty = true;
  A.saveMods(srv);
  ok((srv.persistentData.getInt('dreammaze.loot.v2.n') | 0) > 0, 'gravou no persistentData (fatiado)');

  DMZ.lootGasto = {};
  A.loadMods(srv);
  ok(DMZ.lootGasto['10,25,10'] === 1, 'voltou depois do load');

  // re-colagem nao recria o bau quebrado
  let sala = null;
  for (let rx = -40; rx < 40 && !sala; rx++) for (let rz = -40; rz < 40 && !sala; rz++) {
    const r = A.roomAt(rx, rz, 1);
    if (r && r.id === 'biblioteca') sala = r;
  }
  if (sala) {
    // a sala tem 24x24: cola TODOS os chunks que ela cobre (o bau fica em z+20,
    // que cai fora do chunk da origem)
    const cx0 = Math.floor(sala.ox / 16), cz0 = Math.floor(sala.oz / 16);
    const cx1 = Math.floor((sala.ox + sala.w - 1) / 16);
    const cz1 = Math.floor((sala.oz + sala.l - 1) / 16);
    const cola = (lv) => {
      for (let cx = cx0; cx <= cx1; cx++) for (let cz = cz0; cz <= cz1; cz++) A.pasteRoom(lv, sala, cx, cz, 1);
    };
    const lv = novoLevel();
    cola(lv);
    let bau = null;
    for (const [k, v] of lv.blocos) if (v === 'minecraft:chest') { bau = k; break; }
    ok(!!bau, 'bau colado na primeira vez', bau || '-');
    if (bau) {
      DMZ.lootGasto[bau] = 1;
      const lv2 = novoLevel();
      cola(lv2);
      ok(lv2.blocos.get(bau) !== 'minecraft:chest', 'bau quebrado nao volta na re-colagem');
      // e o bau que NAO foi quebrado continua voltando
      let outro = null;
      for (const [k, v] of lv.blocos) if (v === 'minecraft:chest' && k !== bau) { outro = k; break; }
      ok(!!outro && lv2.blocos.get(outro) === 'minecraft:chest', 'os outros baus continuam', outro || '-');
    }
  }
}

console.log('\n5) podaMapa mantem os mais recentes');
{
  const m = { a: 1, b: 1, c: 1, d: 1, e: 1 };
  const p = A.podaMapa(m, 2);
  ok(Object.keys(p).join(',') === 'd,e', 'sobrou os 2 ultimos', Object.keys(p).join(','));
  const q = A.podaMapa({ a: 1 }, 10);
  ok(q === q && Object.keys(q).length === 1, 'abaixo do limite nao mexe');
}

console.log('\nRESULTADO: ' + (fails === 0 ? 'TODAS AS VERIFICACOES PASSARAM' : fails + ' FALHA(S)') + '  (' + checks + ' checagens)');
process.exit(fails ? 1 : 0);
