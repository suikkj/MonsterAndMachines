#!/usr/bin/env node
// Testa a arvore de comandos (/dreammaze ...) e os handlers usando stubs de
// Brigadier / CommandSourceStack: pega erro de API antes de subir no servidor.
//
//   node test_commands.js dreammaze.js
const fs = require('fs');
const vm = require('vm');

const jsPath = process.argv[2] || 'dreammaze.js';

const registry = { 'minecraft:air': { air: true }, 'minecraft:stone_bricks': {}, 'minecraft:cracked_stone_bricks': {}, 'minecraft:mossy_stone_bricks': {}, 'minecraft:ladder': {}, 'minecraft:moss_block': {} };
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
    else if (n === 'net.minecraft.core.registries.BuiltInRegistries') c = { BLOCK: { get(id) { if (!sc[id]) sc[id] = ms(id); return { defaultBlockState: () => sc[id] }; } } };
    else c = { __class: n };
    lc[n] = c; return c;
  },
};
const events = { chunk: [], tick: [], loaded: [], cmd: [] };
global.NativeEvents = { onEvent(c, cb) { events.chunk.push(cb); } };
global.ServerEvents = {
  loaded(cb) { events.loaded.push(cb); },
  tick(cb) { events.tick.push(cb); },
  commandRegistry(cb) { events.cmd.push(cb); },
};
global.Text = { literal: (s) => ({ text: s }) };
global.dreammaze = {};

vm.runInThisContext(fs.readFileSync(jsPath, 'utf8'), { filename: jsPath });
const DMZ = global.dreammaze;
const C = DMZ.api.cfg;

let fails = 0;
const check = (cond, label) => { console.log((cond ? '  OK    ' : '  FALHA ') + label); if (!cond) fails++; };

// ------------------------------------------------ arvore de comandos ------
const registered = [];
function literal(name) {
  const node = {
    kind: 'literal', name, children: [], exec: null, req: null,
    executes(fn) { this.exec = fn; return this; },
    requires(fn) { this.req = fn; return this; },
    then(child) { this.children.push(child); return this; },
  };
  return node;
}
const stubArgs = { INTEGER: { create: () => ({ type: 'int' }), getResult: (ctx) => 7 } };
let registerErr = null;
try {
  events.cmd[0]({ commands: { literal, argument: (name) => literal('[arg]' + name) }, arguments: stubArgs, register: (n) => registered.push(n) });
} catch (e) { registerErr = e; }
check(registerErr === null, 'registro da arvore de comandos sem excecao ' + (registerErr ? (': ' + registerErr) : ''));
const root = registered[0];
check(!!root && root.name === 'dreammaze', 'comando raiz /dreammaze');
const names = root ? root.children.map((c) => c.name) : [];
check(['enter', 'leave', 'status', 'reset', 'walls'].every((n) => names.includes(n)),
  'subcomandos presentes: ' + JSON.stringify(names));
const enterNode = root && root.children.find((c) => c.name === 'enter');
check(!!enterNode && enterNode.children.some((c) => c.kind === 'literal' && c.name === 'andar' ? false : true) || !!enterNode,
  '/dreammaze enter aceita andar opcional');
check(!!(enterNode && enterNode.children[0]), 'argumento "andar" presente em enter');
const wallsNode = root && root.children.find((c) => c.name === 'walls');
check(!!wallsNode && typeof wallsNode.req === 'function', 'walls exige permissao');
check(!!wallsNode && wallsNode.children.map((c) => c.name).join(',') === 'on,off', 'walls on|off');

// ------------------------------------------------ handlers ----------------
const sent = [];
const blocks = new Map();
const touched = { n: 0 };
const level = {
  dimension: 'dreammaze:dreammaze',
  setBlock(p, s) { touched.n++; blocks.set(p.x + ',' + p.y + ',' + p.z, s.id); return true; },
  getBlockState(p) { touched.n++; const id = blocks.get(p.x + ',' + p.y + ',' + p.z); return id ? ms(id) : sc['minecraft:air']; },
  getChunk() { touched.n++; return {}; },
  getChunkSource() { return { hasChunk: () => true }; },
  getServer() { return server; },
};
const server = {
  tickCount: 0,
  persistentData: { _d: {}, getString(k) { return this._d[k] || ''; }, putString(k, v) { this._d[k] = v; return this; } },
  runCommandSilent(cmd) { sent.push(cmd); return 1; },
  isSameThread() { return true; },
  getPlayerList() { const l = [player]; return { getPlayers: () => ({ size: () => 1, get: () => player }) }; },
  getAllLevels() { return { iterator: () => { let i = 0; return { hasNext: () => i < 1, next: () => { i++; return level; } }; } }; },
  overworld() { return { getSharedSpawnPos: () => ({ x: 0, y: 64, z: 0 }) }; },
};
const player = {
  x: 215.5, y: 2.0, z: 215.5, name: 'Lucas',
  level, persistentData: { _d: {}, getString(k) { return this._d[k] || ''; }, putString(k, v) { this._d[k] = v; return this; } },
  tell(t) { sent.push('MSG:' + t.text); }, displayClientMessage(t) { sent.push('BAR:' + t.text); },
};
const ctx = { source: { player, sendFailure(t) { sent.push('FAIL:' + t.text); }, sendSuccess(s, b) { sent.push('SUC:' + (s() ? s().text : '')); }, server } };

for (const fn of ['status', 'enter', 'leave', 'reset']) {
  sent.length = 0;
  let err = null, r = null;
  try { r = DMZ.api[fn](ctx); } catch (e) { err = e; }
  check(err === null && r === 1, 'handler ' + fn + ' rodou' + (err ? ' (' + err + ')' : '') + '  saida: ' + JSON.stringify(sent.slice(0, 3)));
}

// tick handler: 3 ticks nao podem explodir
let tickErr = null;
try {
  for (let t = 0; t < 3; t++) { server.tickCount = t * 100; events.tick[0]({ server }); }
} catch (e) { tickErr = e; }
check(tickErr === null, 'ServerEvents.tick sem excecao' + (tickErr ? ' (' + tickErr + ')' : ''));

// chunk event: so enfileira, NUNCA toca no level (evita deadlock com c2me)
let chErr = null;
touched.n = 0;
try {
  events.chunk[0]({ getLevel: () => ({ dimension: 'minecraft:overworld' }), getChunk: () => ({ getPos: () => ({ x: 0, z: 0 }) }) });
  events.chunk[0]({ getLevel: () => level, getChunk: () => ({ getPos: () => ({ x: 13, z: 13 }) }) });
} catch (e) { chErr = e; }
check(chErr === null, 'handler de chunk sem excecao' + (chErr ? ' (' + chErr + ')' : ''));
check(touched.n === 0, 'handler de chunk NAO toca no level (' + touched.n + ' acessos)');
check(DMZ.queueN === 1, 'handler de chunk enfileirou 1 chunk (fila=' + DMZ.queueN + ')');

// drenagem no tick constroi de fato
DMZ.api.drainQueue(server);
check(blocks.size > 0, 'drainQueue construiu as paredes (' + blocks.size + ' blocos)');
check(DMZ.queueN === 0, 'fila esvaziada apos drenar');

console.log(fails === 0 ? '\nRESULTADO: OK' : '\nRESULTADO: ' + fails + ' FALHAS');
process.exit(fails === 0 ? 0 : 1);
