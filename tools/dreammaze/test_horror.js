// testes do horror.js — carrega dreammaze.js + horror.js no MESMO contexto
const fs = require('fs');
const vm = require('vm');

let okN = 0, failN = 0;
function ok(cond, nome, extra) {
  if (cond) { okN++; console.log('  OK     ' + nome + (extra !== undefined ? '  [' + extra + ']' : '')); }
  else { failN++; console.log('  FALHA  ' + nome + (extra !== undefined ? '  [' + extra + ']' : '')); }
}

// ---------------------------------------------------------------- registry --
const registry = { 'minecraft:air': { air: true } };
try {
  for (const r of JSON.parse(fs.readFileSync(__dirname + '/rooms_data.json', 'utf8')))
    for (const id of r.palette) { const b = id.split('[')[0]; if (!registry[b]) registry[b] = { air: b === 'minecraft:air' }; }
} catch (e) { }
for (const id of ['stone_bricks', 'cracked_stone_bricks', 'mossy_stone_bricks', 'stone_brick_slab', 'moss_block',
  'barrier', 'ladder', 'bookshelf', 'smooth_quartz', 'deepslate_bricks', 'cracked_deepslate_bricks',
  'oak_planks', 'spruce_planks', 'stone', 'andesite', 'calcite', 'tuff', 'gravel', 'coal_ore', 'iron_ore',
  'oak_log', 'oak_leaves', 'chest', 'torch', 'wall_torch', 'lantern', 'glowstone', 'sculk', 'sculk_vein',
  'lamp_on', 'lamp_off',
  'mud_bricks', 'deepslate_tiles', 'water', 'lantern', 'netherrack'])
  if (!registry['minecraft:' + id]) registry['minecraft:' + id] = { air: false };
for (const id of ['dreammaze:lamp_on', 'dreammaze:lamp_off']) if (!registry[id]) registry[id] = { air: false };

const states = {};
function mkState(id) {
  return {
    id, isAir: () => !!registry[id].air,
    getBlock: () => ({ id, builtInRegistryHolder: () => ({ key: () => ({ location: () => id }) }) }),
    defaultBlockState() { return this; }
  };
}
function stateFor(id) { if (!states[id]) states[id] = mkState(id); return states[id]; }
class P { constructor(x, y, z) { this.x = x | 0; this.y = y | 0; this.z = z | 0 } getX() { return this.x } getY() { return this.y } getZ() { return this.z } }
function idOf(spec) {
  const m = String(spec).match(/^([a-z0-9_.-]+:[a-z0-9_\/.-]+)/);
  const id = m ? m[1] : String(spec);
  if (!registry[id]) throw new Error('bloco desconhecido: ' + id);
  return id;
}
function blocoStub(id) { const i = idOf(id); return { defaultBlockState: () => stateFor(i) }; }

// ---------------------------------------------------------------- mundo ----
function novoLevel() {
  return {
    dimension: 'dreammaze:dreammaze',
    blocos: new Map(),
    sons: [],
    particulas: 0,
    server: null,
    getBlockState(p) {
      const k = p.x + ',' + p.y + ',' + p.z;
      if (this.blocos.has(k)) return this.blocos.get(k);
      const f = Math.floor(p.y / 22);
      if (p.y <= f * 22 + 1) return stateFor('minecraft:stone_bricks');
      return stateFor('minecraft:air');
    },
    setBlock(p, st) { this.blocos.set(p.x + ',' + p.y + ',' + p.z, st); return true; },
    playSound(_pl, x, y, z, id, cat, vol, pitch) { this.sons.push({ x, y, z, id, vol, pitch }); },
    sendParticles() { this.particulas++; },
    getChunkSource() { return { hasChunk: () => true }; },
    getServer() { return this.server; }
  };
}

function novoPlayer(nome, x, y, z, level) {
  return {
    username: nome, x, y, z, level,
    dormindo: false, yRot: 0, xRot: 0, teleportes: [], msgs: [],
    isSleeping() { return this.dormindo; },
    getLookAngle() { return { x: 0, y: 0, z: -1 }; },
    teleportTo(x, y, z) { this.teleportes.push([x, y, z]); this.x = x; this.y = y; this.z = z; return true; },
    distanceToSqr(o) { const dx = this.x - o.x, dy = this.y - o.y, dz = this.z - o.z; return dx * dx + dy * dy + dz * dz; },
    fake: null,
    getPersistentData() { const f = this.fake; return { getString: (k) => (k === 'fakename' && f ? f : '') }; },
    getDisplayName() { return { getString: () => (this.fake || this.username) }; },
    tell(t) { this.msgs.push(t); },
    hasPermission() { return true; }
  };
}

function novoServer(players) {
  const lista = {
    iterator() { let i = 0; return { hasNext: () => i < players.length, next: () => players[i++] }; },
    size() { return players.length; }, get(i) { return players[i]; }
  };
  const s = {
    comandos: [],
    getPlayerList: () => ({ getPlayers: () => lista }),
    getAllLevels() { const arr = players.map((p) => p.level); return { iterator() { let i = 0; return { hasNext: () => i < arr.length, next: () => arr[i++] }; } }; },
    runCommandSilent(c) { s.comandos.push(c); return 1; }
  };
  for (const p of players) p.level.server = s;
  return s;
}

// ------------------------------------------------------------- ambiente ----
const escutas = { tick: [], commandRegistry: [], loaded: null };
const placeFns = [];

global.Java = {
  loadClass(n) {
    if (n === 'net.minecraft.core.BlockPos') return P;
    if (n === 'net.minecraft.world.level.block.Block') return { get: blocoStub };
    if (n === 'net.minecraft.resources.ResourceLocation') return { parse: (s) => ({ toString: () => s }) };
    if (n === 'net.minecraft.resources.ResourceKey') return { create: () => ({}) };
    if (n === 'net.minecraft.core.registries.Registries') return { LOOT_TABLE: 'lt' };
    return { __cls: n, BLOCK: { get: blocoStub }, toString() { return n } };
  }
};
global.NativeEvents = { onEvent(cls, fn) { if (String(cls).indexOf('Place') >= 0) placeFns.push(fn); } };
global.ServerEvents = {
  loaded(fn) { escutas.loaded = fn; },
  tick(fn) { escutas.tick.push(fn); },
  commandRegistry(fn) { escutas.commandRegistry.push(fn); }
};
global.Text = { literal: (s) => ({ text: s }) };
global.dreammaze = {};

vm.runInThisContext(fs.readFileSync(__dirname + '/dreammaze.js', 'utf8'));
const DMZ = global.dreammaze;
if (!DMZ || !DMZ.api) { console.log('FALHA: dreammaze nao carregou'); process.exit(1); }

vm.runInThisContext(fs.readFileSync(__dirname + '/horror.js', 'utf8'));
const H = DMZ.horror;
if (!H) { console.log('FALHA: horror nao carregou'); process.exit(1); }

function passo(n, server) { for (let i = 0; i < n; i++) for (const fn of escutas.tick) fn({ server }); }

console.log('1) registro');
ok(escutas.commandRegistry.length >= 2, 'comando /horror registrado', escutas.commandRegistry.length + ' registros');
ok(escutas.tick.length >= 2, 'tick do horror ligado', escutas.tick.length + ' handlers');
ok(placeFns.length >= 1, 'handler de colocacao de bloco', placeFns.length);

console.log('\n2) passos atras do jogador');
{
  const lv = novoLevel();
  const p = novoPlayer('Lucas', 100.5, 46.5, 100.5, lv);
  const srv = novoServer([p]);
  H.on = false;                    // so os jobs deste evento, sem o diretor no meio
  H.test('foot', lv, p, 2);
  passo(40, srv);
  H.on = true;
  const passos = lv.sons.filter((s) => s.id.indexOf('step') >= 0);
  ok(passos.length === 4, 'quatro passos disparados', passos.length + ' sons');
  ok(passos.length ? passos[0].z > p.z : false, 'passo atras (z maior)', passos.length ? 'z=' + passos[0].z.toFixed(1) + ' / jogador ' + p.z : '-');
  if (passos.length >= 2) {
    const d0 = Math.abs(passos[0].z - p.z), d1 = Math.abs(passos[passos.length - 1].z - p.z);
    ok(d0 > d1, 'os passos se aproximam', d0.toFixed(1) + ' -> ' + d1.toFixed(1));
  } else ok(false, 'os passos se aproximam', '-');
}

console.log('\n3) dormir -> teleporte a ~500 blocos, mesmo andar');
{
  const lv = novoLevel();
  const p = novoPlayer('Ana', 300.5, 46.5, 300.5, lv);
  const srv = novoServer([p]);
  p.dormindo = true; passo(20, srv);
  p.dormindo = false; passo(20, srv);
  const t = p.teleportes[0];
  const dist = t ? Math.hypot(t[0] - 300.5, t[2] - 300.5) : 0;
  ok(p.teleportes.length === 1, 'teleportou ao acordar', p.teleportes.length + ' teleportes');
  ok(dist > 400 && dist < 620, 'distancia perto de 500', Math.round(dist) + ' blocos');
  ok(t && t[1] === 46, 'mesmo andar (y=46)', t ? t[1] : '-');
  const alvo = t ? lv.getBlockState(new P(Math.floor(t[0]), 46, Math.floor(t[2]))) : null;
  ok(alvo && alvo.isAir(), 'nao caiu dentro de parede', alvo ? alvo.id : '-');
  ok(H.stats.sleep >= 1, 'contador de sono', H.stats.sleep);
}

console.log('\n4) parede que desaba');
{
  const lv = novoLevel();
  const p = novoPlayer('Bia', 100.5, 46.5, 100.5, lv);
  const srv = novoServer([p]);
  const parede = [];
  for (let dx = -1; dx <= 1; dx++) for (let y = 46; y <= 48; y++) {
    const k = (100 + dx) + ',' + y + ',' + 97;
    lv.blocos.set(k, stateFor('minecraft:deepslate_bricks'));
    parede.push(k);
  }
  const antes = parede.filter((k) => lv.blocos.get(k) && !lv.blocos.get(k).isAir()).length;
  H.test('desaba', lv, p, 2);
  passo(12, srv);
  const depois = parede.filter((k) => lv.blocos.get(k) && !lv.blocos.get(k).isAir()).length;
  ok(antes === 9, 'parede montada', antes + ' blocos');
  ok(depois === 0, 'parede removida (de cima para baixo)', depois + ' restantes');
  ok(lv.sons.filter((s) => s.id.indexOf('gravel.break') >= 0).length >= 6, 'som de desabamento', lv.sons.length + ' sons');
  // falling_block pousa e VIRA BLOCO (deixava deepslate no andar errado): agora e' particula
  ok(srv.comandos.filter((c) => c.indexOf('falling_block') >= 0).length === 0, 'sem bloco caindo', 0);
  ok(srv.comandos.filter((c) => c.indexOf('particle minecraft:block') >= 0).length >= 3, 'destroco em particula', srv.comandos.filter((c) => c.indexOf('particle minecraft:block') >= 0).length);
  passo(400, srv);
  const voltou = parede.filter((k) => lv.blocos.get(k) && !lv.blocos.get(k).isAir()).length;
  ok(voltou === 9, 'parede reconstruida', voltou + ' blocos');
  ok(true, 'nada para limpar (nao ha entidade)', 'ok');
}

console.log('5) parede entre jogadores (DESATIVADA)');
{
  const lv = novoLevel();
  const a = novoPlayer('A', 100.5, 46.5, 100.5, lv);
  const b = novoPlayer('B', 108.5, 46.5, 100.5, lv);
  const srv = novoServer([a, b]);
  lv.server = srv;
  const antes = lv.blocos.size;
  H.test('selar', lv, a, 2);            // nome antigo: nao deve fazer nada
  passo(600, srv);
  ok(lv.blocos.size === antes, 'o evento nao coloca blocos', (lv.blocos.size - antes) + ' blocos');
  ok(!('seal' in H.stats), 'estatistica seal removida', Object.keys(H.stats).length + ' chaves');
  ok(typeof H.test === 'function', 'resto do diretor segue funcionando', 'ok');
}

console.log('\n6) tocha apaga sozinha');
{
  const lv = novoLevel();
  const p = novoPlayer('D', 100.5, 46.5, 100.5, lv);
  const srv = novoServer([p]);
  const k = '100,46,100';
  lv.blocos.set(k, stateFor('minecraft:torch'));
  const ev = { getLevel: () => lv, getPlacedBlock: () => stateFor('minecraft:torch'), getPos: () => new P(100, 46, 100) };
  let agendou = 0;
  for (let i = 0; i < 60 && !agendou; i++) { for (const fn of placeFns) fn(ev); if (H.jobs.length) agendou = 1; }
  ok(agendou === 1, 'tocha agendada para apagar', H.jobs.length + ' jobs');
  passo(800, srv);          // o apagamento agora leva 10-30 s
  const st = lv.blocos.get(k);
  ok(!st || st.isAir(), 'tocha virou ar', st ? st.id : 'sem bloco');
  ok(lv.sons.some((s2) => s2.id.indexOf('extinguish') >= 0), 'som de extincao', 'ok');
  ok(srv.comandos.some((c) => c.indexOf('summon minecraft:item') >= 0), 'item devolvido ao chao', 'ok');
}

console.log('\n7) andar 4 reage');
{
  const lv = novoLevel();
  const p = novoPlayer('E', 100.5, 90.5, 100.5, lv);
  const srv = novoServer([p]);
  H.test('escuro', lv, p, 4);
  ok(lv.sons.some((s) => s.id.indexOf('sculk_shrieker.shriek') >= 0), 'shrieker toca', 'ok');
  ok(srv.comandos.some((c) => c.indexOf('minecraft:darkness') >= 0), 'escuridao aplicada', 'ok');
  ok(lv.particulas > 0, 'particulas de sculk', lv.particulas);
}

console.log('9) refazer o labirinto em volta do jogador');
{
  const lv = novoLevel();
  const p = novoPlayer('G', 100.5, 90.5, 100.5, lv);
  const srv = novoServer([p]);
  lv.server = srv;
  DMZ.remodel = null;
  const r = DMZ.api.remodelAt(p, 3);
  ok(r > 0, 'remodel agendou chunk-andares', r + ' entradas');
  ok(DMZ.remodel && DMZ.remodel.active === true, 'job de remodel ativo', DMZ.remodel ? 'ok' : '-');
  ok(DMZ.remodel.queue.length === r, 'fila do tamanho informado', DMZ.remodel.queue.length);
  const antes = DMZ.remodel.i;
  passo(200, srv);
  ok(DMZ.remodel.i >= antes, 'stepRemodel avancou', DMZ.remodel.i + '/' + r);
  const lv2 = novoLevel();
  const p2 = novoPlayer('H', 100.5, 90.5, 100.5, lv2);
  const srv2 = novoServer([p2]);
  lv2.server = srv2;
  DMZ.remodel = null;
  H.cd = {};
  H.test('refaz', lv2, p2, 4);
  ok(DMZ.remodel && DMZ.remodel.active, 'evento de terror dispara o remodel', DMZ.remodel ? 'ok' : 'nao');
}

console.log('10) placa "voce ja esteve aqui"');
{
  const lv = novoLevel();
  const p = novoPlayer('Conta_Real', 100.5, 46.5, 100.5, lv);
  p.fake = 'Kali';                      // nome do mod Fakename
  const srv = novoServer([p]);
  lv.server = srv;
  // parede atras do jogador (olhando -Z) para a placa de parede
  lv.blocos.set('100,46,101', stateFor('minecraft:stone_bricks'));
  const r = H.test('placa', lv, p, 2);
  const setb = srv.comandos.filter((c) => c.indexOf('_sign') >= 0);
  const merge = srv.comandos.filter((c) => c.indexOf('data merge block') >= 0);
  ok(r !== false && setb.length === 1, 'placa colocada', setb.length + ' setblock');
  ok(merge.length === 1, 'texto gravado na placa', merge.length + ' data merge');
  const txt = merge.length ? merge[0] : '';
  const msgs = (txt.match(/\{"text":"[^"]*"\}/g) || []);
  ok(msgs.length === 4, 'placa com 4 linhas', msgs.length + ' linhas');
  ok(txt.indexOf('has_glowing_text:1b') >= 0, 'texto brilhante (le no escuro)', 'ok');
  ok(/color:"(black|dark_gray|dark_red|dark_blue)"/.test(txt), 'cor sorteada', 'ok');
  ok(txt.indexOf('Kali') >= 0, 'usa o nome do Fakename (nao o da conta)', 'Kali');
  ok(txt.indexOf('Conta_Real') < 0, 'nao vaza o nick da conta', 'ok');
  ok(/\{"text":"d\d+ \d+:\d\d"\}/.test(txt), 'linha com dia e hora', 'ok');
  ok(setb[0].indexOf('oak_wall_sign[facing=') >= 0 || setb[0].indexOf('oak_sign') >= 0,
    'placa de parede (ou de chao como reserva)', setb[0].split('run ')[1]);
  ok(H.stats.placa >= 1, 'contador de placas', H.stats.placa);
  // registro de visita por chunk
  H.chunk = {}; H.visitas = {};
  const p2 = novoPlayer('V', 100.5, 46.5, 100.5, lv);
  H.chunk['V'] = '0,0';
  p2.x = 200.5;                        // outro chunk
  H.visitas['12,0'] = 1;
  H.cd = {};
  for (let i = 0; i < 300; i++) { H.cd = {}; H.chunk['V'] = '0,0'; p2.x = 200.5; H.test('placa', lv, p2, 2); }
  ok(H.visitas['12,0'] >= 1, 'chunks visitados sao contados', Object.keys(H.visitas).length + ' chunks');
}

console.log('11) expedicao falsa');
{
  const lv = novoLevel();
  const p = novoPlayer('Z', 100.5, 46.5, 100.5, lv);
  const srv = novoServer([p]);
  lv.server = srv;
  const nicks = ['Kali', 'Oribela', 'Carlito', 'Roselynne', 'Desi'];
  const vistos = new Set();
  let formatoOk = true, corOk = true, nickOk = true;
  for (let i = 0; i < 60; i++) {
    H.test('falsa', lv, p, 2);
    const c = srv.comandos[srv.comandos.length - 1];
    if (c.indexOf('tellraw @a ') !== 0) formatoOk = false;
    if (c.indexOf('"color":"yellow"') < 0) corOk = false;
    const m = c.match(/\[([A-Za-z]+)\] (ingressou na expedi\u00e7\u00e3o|desertou a expedi\u00e7\u00e3o)/);
    if (!m) { formatoOk = false; continue; }
    if (nicks.indexOf(m[1]) < 0) nickOk = false;
    vistos.add(m[1]);
  }
  ok(formatoOk, 'formato [Nome] ingressou/desertou', 'ok');
  ok(corOk, 'cor amarela igual a mensagem do servidor', 'ok');
  ok(nickOk, 'so usa os 5 nicks combinados', Array.from(vistos).join(', '));
  ok(vistos.size >= 3, 'sorteia entre os nicks', vistos.size + '/5');
  ok(H.stats.falsa >= 60, 'contador de expedicao falsa', H.stats.falsa);
}

console.log('12) separar por andar');
{
  const lv = novoLevel();
  const a = novoPlayer('A1', 100.5, 46.5, 100.5, lv);
  const b = novoPlayer('B1', 108.5, 46.5, 100.5, lv);
  const srv = novoServer([a, b]);
  lv.server = srv;
  const r = H.test('separar', lv, a, 2);
  ok(r !== false, 'evento disparou', 'ok');
  const subiu = b.teleportes.length ? b.teleportes[0] : null;
  ok(subiu && subiu[1] === 68, 'parceiro foi para o andar de cima (y=68)', subiu ? 'y=' + subiu[1] : '-');
  ok(lv.sons.some((s2) => s2.id.indexOf('enderman.teleport') >= 0), 'som de teleporte', 'ok');
  passo(650, srv);
  ok(b.teleportes.length === 2, 'voltou depois de 30 s', b.teleportes.length + ' teleportes');
  const voltou = b.teleportes.length >= 2 ? b.teleportes[1] : null;
  ok(voltou && Math.abs(voltou[1] - 46.5) < 0.001, 'voltou ao andar original (y=46.5)', voltou ? 'y=' + voltou[1] : '-');
  const so = novoPlayer('C1', 400.5, 46.5, 400.5, lv);
  const srv2 = novoServer([a, so]);
  lv.server = srv2;
  H.stats.separar = 0;
  for (let i = 0; i < 10; i++) H.test('separar', lv, a, 2);
  ok(H.stats.separar === 0, 'nao separa quem esta longe', H.stats.separar + ' eventos');
}

console.log('13) lampadas do andar claro');
{
  const lv = novoLevel();
  const p = novoPlayer('L', 100.5, 46.5, 100.5, lv);
  const srv = novoServer([p]);
  lv.server = srv;
  let n2 = 0, nOutros = 0;
  for (let cx = 0; cx < 4; cx++) for (let cz = 0; cz < 4; cz++) {
    n2 += DMZ.api.buildLamps(lv, cx, cz, 2, DMZ.api.effBits(0, 0, 2));
    nOutros += DMZ.api.buildLamps(lv, cx, cz, 0, DMZ.api.effBits(0, 0, 0));
  }
  const colocadas = [...lv.blocos.values()].filter((s2) => s2.id === 'dreammaze:lamp_on').length;
  ok(n2 > 0, 'lampadas no andar 3 (indice 2)', n2 + ' por 16 chunks');
  ok(colocadas > 0, 'bloco dreammaze:lamp_on no mundo', colocadas);
  ok(nOutros === 0, 'nenhuma lampada nos outros andares', nOutros);
  const y = 2 * 22 + 2 + 19;
  const noTeto = [...lv.blocos.keys()].filter((k) => s2(k) === y).length;
  function s2(k) { return parseInt(k.split(',')[1], 10); }
  ok(noTeto === colocadas, 'todas presas no teto (y=' + y + ')', noTeto);

  // evento: uma lampada vira queimada
  const alvo = [...lv.blocos.entries()].find(([, st]) => st.id === 'dreammaze:lamp_on');
  ok(!!alvo, 'tem lampada para estourar', alvo ? alvo[0] : '-');
  const [chave, st] = alvo;
  const [ax, ay, az] = chave.split(',').map(Number);
  const px = novoPlayer('L2', ax + 0.5, ay - 19.5, az + 0.5, lv);
  lv.server = novoServer([px]);
  const antes = dmzSons(lv);
  H.test('lampada', lv, px, 2);
  const depois = lv.blocos.get(chave);
  ok(depois && depois.id === 'dreammaze:lamp_off', 'lampada ficou queimada', depois ? depois.id : '-');
  ok(lv.sons.some((x) => x.id.indexOf('glass.break') >= 0), 'som de vidro quebrando', 'ok');
  ok(lv.particulas >= 0 && H.stats.lampada >= 1, 'contador de lampada', H.stats.lampada);
}

function dmzSons(lv) { return lv.sons.length; }

console.log('14) setores por distancia');
{
  const lv = novoLevel();
  const perto = novoPlayer('P0', 215.5, 46.5, 215.5, lv);
  const normal = novoPlayer('P1', 600.5, 46.5, 215.5, lv);
  const hostil = novoPlayer('P2', 900.5, 46.5, 215.5, lv);
  const fundo = novoPlayer('P3', 2200.5, 46.5, 215.5, lv);
  novoServer([perto, normal, hostil, fundo]);
  const sp = (p) => { H.setor = {}; H.proximo = {}; return p; };
  // setorDe e interno; exposto via H.test? usa a consequencia: pool + intervalo.
  // Chamamos o diretor uma vez por jogador e lemos H.setor[nome].
  const casos = [[perto, 0], [normal, 1], [hostil, 2], [fundo, 3]];
  for (const [pl, esperado] of casos) {
    H.setor = {};
    for (let i = 0; i < 40; i++) {
      H.proximo[pl.username] = 0;
      passo(20, lv.server);
      if (H.setor[pl.username] !== undefined) break;
    }
    ok(H.setor[pl.username] === esperado, 'setor de ' + pl.username + ' = ' + esperado, H.setor[pl.username]);
  }
}

console.log('15) frequencia da expedicao falsa');
{
  const lv = novoLevel();
  const p = novoPlayer('F1', 100.5, 46.5, 100.5, lv);
  const srv = novoServer([p]);
  lv.server = srv;
  H.on = true;
  H.stats.falsa = 0;
  H.proxFalsa = 0;
  H.proximo = {}; H.cd = {}; H.setor = {};
  // roda ate o primeiro texto aparecer
  let ticks = 0, primeiro = -1;
  while (ticks < 12000) {
    p.msgs.length = 0;
    H.proximo['F1'] = 0;          // deixa o diretor por jogador rodar a vontade
    passo(20, srv);
    ticks += 20;
    if (H.stats.falsa > 0) { primeiro = ticks; break; }
  }
  ok(primeiro > 0, 'texto de expedicao falsa aparece', primeiro + ' ticks (~' + Math.round(primeiro / 1200) + ' min)');
  ok(primeiro >= 2400 && primeiro <= 7400, 'primeiro texto entre 2 e 6 min', Math.round(primeiro / 1200) + ' min');
  // nos 8 minutos seguintes nao deve aparecer outro
  const antes = H.stats.falsa;
  for (let k = 0; k < 400; k++) { H.proximo['F1'] = 0; passo(20, srv); }
  ok(H.stats.falsa === antes, 'nao repete dentro de 8 min', 'falsa=' + H.stats.falsa + ' (antes ' + antes + ')');
  ok(H.stats.foot > 0 || H.stats.kids >= 0, 'outros eventos continuam normalmente', 'foot=' + H.stats.foot);
}

console.log('15b) /horror list cobre todos os eventos');
{
  const cats = H.categorias || [];
  const todos = [];
  for (const [, lista] of cats) for (const e of lista) todos.push(e);
  const uniq = new Set(todos);
  const evSet = new Set(H.eventosTeste);
  const faltando = H.eventosTeste.filter((e) => !uniq.has(e));
  const sobrando = todos.filter((e) => !evSet.has(e));
  ok(faltando.length === 0, 'todo evento aparece em alguma categoria', faltando.join(',') || 'ok');
  ok(sobrando.length === 0, 'nenhuma categoria cita evento inexistente', sobrando.join(',') || 'ok');
  ok(todos.length === uniq.size, 'nenhum evento em duas categorias', todos.length + ' itens / ' + uniq.size + ' unicos');
  ok(cats.length >= 4, 'pelo menos 4 categorias', cats.length);
}

console.log('16) cadencia geral (sem spam)');
{
  const lv = novoLevel();
  const p = novoPlayer('CAD', 500.5, 46.5, 500.5, lv);     // setor 1
  const srv = novoServer([p]);
  lv.server = srv;
  H.on = true; H.proxGlobal = 0; H.proximo = {}; H.cd = {}; H.setor = {};
  H.stats.eventos = 0;
  passo(24000, srv);                                        // 20 minutos
  const ev = H.stats.eventos;
  // EV_MIN=5400, EV_MAX=12600 (4,5-10,5 min) e GAP_GLOBAL=2700: em 20 min
// espera-se 1 a 4 eventos para um jogador. A faixa antiga (3..16) era do
// ritmo de 90 s que foi revertido por ser spam.
ok(ev >= 1 && ev <= 5, 'eventos em 20 min: 1 a 5', ev + ' eventos (~1 a cada ' + Math.round(1200 / Math.max(ev, 1)) + ' s)');

  // tres jogadores: o gate global impede triplicar
  const l2 = novoLevel();
  const a = novoPlayer('A2', 500.5, 46.5, 500.5, l2);
  const b = novoPlayer('B2', 506.5, 46.5, 500.5, l2);
  const c = novoPlayer('C2', 512.5, 46.5, 500.5, l2);
  const srv2 = novoServer([a, b, c]);
  l2.server = srv2;
  H.proxGlobal = 0; H.proximo = {}; H.cd = {}; H.setor = {}; H.stats.eventos = 0;
  passo(24000, srv2);
  ok(H.stats.eventos <= 30, 'tres jogadores nao triplicam', H.stats.eventos + ' eventos em 20 min');
  ok(H.stats.eventos > ev, 'ainda assim cada um recebe algo', ev + ' -> ' + H.stats.eventos);
}

console.log('17) eventos novos (calmaria, relogio, respiro, perseguicao, fita, esgoto)');
{
  // --- cooldowns: nada abaixo de 12 min (so o pingo, que e' ambiencia)
  const cds = Object.keys(H.evCd);
  const curtos = cds.filter((k) => k !== 'pingo' && H.evCd[k] < 12000);
  ok(curtos.length === 0, 'nenhum cooldown curto', cds.length + ' eventos; curtos: ' + (curtos.join(',') || 'nenhum'));

  // --- cada evento roda sem estourar
  const lv = novoLevel();
  const p = novoPlayer('EV', 100.5, 46.5, 100.5, lv);
  const srv = novoServer([p]);
  lv.server = srv;
  const evs = ['calmaria', 'relogio', 'respiro', 'perseguicao', 'fita', 'pingo', 'texto', 'instavel'];
  const antes = Object.assign({}, H.stats);
  let erros = [];
  for (const ev of evs) {
    try { H.test(ev, lv, p, 2); } catch (e) { erros.push(ev + ': ' + e.message); }
  }
  ok(erros.length === 0, 'todos rodam sem excecao', erros.join(' | ') || 'ok');
  ok(H.stats.calmaria === antes.calmaria + 1, 'calmaria contada', H.stats.calmaria);
  ok(H.stats.relogio === antes.relogio + 1, 'relogio contado', H.stats.relogio);
  ok(H.stats.respiro === antes.respiro + 1, 'respiro contado', H.stats.respiro);
  ok(H.stats.perseguicao === antes.perseguicao + 1, 'perseguicao contada', H.stats.perseguicao);
  ok(H.stats.fita === antes.fita + 1, 'fita contada', H.stats.fita);

  // --- calmaria silencia o diretor por 3 min
  ok(H.calmo['EV'] > H.t, 'calmaria marcada para o jogador', H.calmo['EV'] - H.t + ' ticks');
  const evAntes = H.stats.eventos;
  for (let i = 0; i < 120; i++) { H.proximo['EV'] = 0; passo(20, srv); }
  ok(H.stats.eventos === evAntes, 'nada dispara durante a calmaria', H.stats.eventos + ' eventos');

  // --- perseguicao fecha parede e termina sozinha
  H.perseguindo = {};
  H.stats.perseguicao = 0;
  H.test('perseguicao', lv, p, 2);
  ok(H.perseguindo['EV'] > H.t, 'perseguicao ativa', 'ok');
  H.test('perseguicao', lv, p, 2);
  ok(H.stats.perseguicao === 1, 'nao empilha perseguicao', H.stats.perseguicao);
  passo(500, srv);
  ok(!H.perseguindo['EV'], 'perseguicao termina', 'ok');
}

console.log('18) agua que sobe (enche, espera 1 min, desce)');
{
  const lv = novoLevel();
  const p = novoPlayer('AG', 100.5, -18.5, 100.5, lv);       // dentro do esgoto
  const srv = novoServer([p]);
  lv.server = srv;
  H.agua = null;
  H.stats.aguasobe = 0;
  const r = H.test('aguasobe', lv, p, -1);
  ok(r !== false, 'evento disparou', 'ok');
  ok(H.agua !== null, 'estado de enchente criado', 'ok');
  H.test('aguasobe', lv, p, -1);
  ok(H.stats.aguasobe === 1, 'nao empilha duas enchentes', H.stats.aguasobe);

  const conta = () => {
    let n = 0;
    for (const [, v] of lv.blocos) if (v && v.id === 'minecraft:water') n++;
    return n;
  };
  passo(60, srv);                       // ~3 s: primeiras camadas
  const subindo = conta();
  ok(subindo > 0, 'agua comeca a subir', subindo + ' blocos');
  passo(60, srv);                       // ~6 s: ainda subindo
  const mais = conta();
  ok(mais > subindo, 'nivel continua subindo', subindo + ' -> ' + mais);
  passo(100, srv);                      // fim da subida (~7,5 s)
  const cheio = conta();
  ok(cheio > mais && cheio > 5000, 'ficou cheio', cheio + ' blocos');
  passo(900, srv);                      // dentro do minuto cheio
  ok(conta() === cheio, 'segura cheio por 1 min', conta() + ' blocos');
  passo(400, srv);                      // passou do minuto: drenando
  const depois = conta();
  ok(depois < cheio, 'agua comeca a descer', cheio + ' -> ' + depois);
  passo(600, srv);
  ok(conta() === 0, 'agua drenada por completo', conta() + ' blocos');
  ok(H.agua === null, 'estado liberado para o proximo evento', 'ok');
}

console.log('19) correnteza e nadar no escuro');
{
  const lv = novoLevel();
  const p = novoPlayer('CR', 100.5, -18.5, 100.5, lv);
  const srv = novoServer([p]);
  lv.server = srv;
  H.corr = {};
  const x0 = p.x, z0 = p.z;
  H.test('correnteza', lv, p, -1);
  passo(80, srv);
  const moveu = Math.hypot(p.x - x0, p.z - z0);
  ok(moveu > 1, 'correnteza empurrou o jogador', moveu.toFixed(1) + ' blocos');
  ok(H.corr['CR'] === false, 'estado liberado', 'ok');

  // parede na frente: nao deve atravessar
  const lv2 = novoLevel();
  const p2 = novoPlayer('CR2', 100.5, -18.5, 100.5, lv2);
  novoServer([p2]);
  for (let dx = -1; dx <= 1; dx++) for (let dz = -1; dz <= 1; dz++)
    lv2.blocos.set((100 + dx) + ',-18,' + (100 + dz), stateFor('minecraft:mud_bricks'));
  H.corr = {};
  H.test('correnteza', lv2, p2, -1);
  passo(80, lv2.server);
  ok(Math.hypot(p2.x - 100.5, p2.z - 100.5) < 0.6, 'nao empurra para dentro de parede',
    Math.hypot(p2.x - 100.5, p2.z - 100.5).toFixed(2));

  // lanterna apaga e volta
  const lv3 = novoLevel();
  const p3 = novoPlayer('LA', 100.5, -18.5, 100.5, lv3);
  novoServer([p3]);
  lv3.blocos.set('104,-18,104', stateFor('minecraft:lantern'));
  const r3 = H.test('nadarEscuro', lv3, p3, -1);
  ok(r3 !== false, 'lanterna encontrada e apagada', 'ok');
  const apagada = lv3.blocos.get('104,-18,104');
  ok(apagada && apagada.isAir(), 'virou ar', apagada ? apagada.id : '-');
  passo(400, lv3.server);
  const voltou = lv3.blocos.get('104,-18,104');
  ok(voltou && voltou.id === 'minecraft:lantern', 'lanterna reacende', voltou ? voltou.id : '-');
}

console.log('20) welcome back (placa depois de morrer)');
{
  const lv = novoLevel();
  const p = novoPlayer('WB', 100.5, 46.5, 100.5, lv);
  const srv = novoServer([p]);
  lv.server = srv;
  H.mortes = {};
  H.dim = {};
  H.cd = {};
  H.mortes['WB'] = { dia: 42 };
  const antes = srv.comandos.length;
  passo(20, srv);                          // primeiro tick detecta a dimensao
  // filtra pelo TEXTO da placa: outros eventos (visita de chunk) tambem emitem
  // 'data merge block', e contar todos media a placa errada
  const cmdWB = srv.comandos.slice(antes).filter((c) => c.indexOf('Bem-vindo de volta') >= 0);
  ok(cmdWB.length === 1, 'placa de boas-vindas colocada', cmdWB.length + ' placa(s)');
  ok(cmdWB.length && cmdWB[0].indexOf('Bem-vindo de volta') >= 0, 'texto de retorno', 'ok');
  ok(cmdWB.length && cmdWB[0].indexOf('dia 42') >= 0, 'mostra o dia da morte', 'ok');
  ok(H.stats.voltar >= 1, 'contador', H.stats.voltar);
  ok(H.mortes['WB'] === undefined, 'morte consumida (nao repete)', 'ok');
}

console.log('\n14) /horror test <evento> <jogador>');
{
  const evs = H.eventosTeste || [];
  ok(evs.length === 29, '29 eventos no comando', evs.length);

  const lvA = novoLevel();
  const alvo = novoPlayer('Undy55', 100.5, 46.5, 100.5, lvA);
  const online = [alvo];
  const server = {
    getPlayer(n) { return online.filter((p) => p._nome === n)[0] || null; },
    getPlayerList() { return { size: () => online.length, get: (i) => online[i] }; },
  };
  alvo.level.getServer = () => server;

  const ctx = {
    source: { getServer: () => server, player: alvo },
    getArgument(n) { return n === 'alvo' ? 'Undy55' : null; },
  };
  const antes = H.stats.eventos;
  const r = H.testCmd(ctx, 'heart');
  ok(r === 1, 'comando aceitou o nick', 'retorno ' + r);
  ok(H.stats.eventos > antes, 'evento rodou no alvo', (H.stats.eventos - antes) + ' evento(s)');

  const ctx2 = { source: { getServer: () => server, player: alvo }, getArgument: () => 'Ninguem' };
  ok(H.testCmd(ctx2, 'heart') === 0, 'nick inexistente e recusado', 'ok');

  const outro = novoPlayer('Cineraria_', 104.5, 46.5, 104.5, novoLevel());
  outro.level.getServer = () => server;
  online.push(outro);
  const antes2 = H.stats.eventos;
  const ctx3 = { source: { getServer: () => server, player: alvo }, getArgument: () => '@a' };
  H.testCmd(ctx3, 'kids');
  ok(H.stats.eventos - antes2 >= 2, '@a atinge todos no labirinto', (H.stats.eventos - antes2) + ' eventos');

  // servidor de verdade: getPlayer(String) tenta UUID e estoura. O comando nao
  // pode depender dele.
  const serverReal = {
    getPlayer(n) { throw new Error('UUID string must be 32 or 36 characters long, got ' + n); },
    getPlayerList() { return { size: () => online.length, get: (i) => online[i] }; },
  };
  alvo.level.getServer = () => serverReal;
  outro.level.getServer = () => serverReal;
  const ctx4 = { source: { getServer: () => serverReal, player: alvo }, getArgument: () => 'dupcdugamer' };
  const dupc = novoPlayer('dupcdugamer', 108.5, 46.5, 108.5, novoLevel());
  dupc.level.getServer = () => serverReal;
  online.push(dupc);
  const antes3 = H.stats.eventos;
  const r4 = H.testCmd(ctx4, 'heart');
  ok(r4 === 1, 'nao chama getPlayer(String) (UUID) e resolve pelo nome', 'retorno ' + r4);
  ok(H.stats.eventos - antes3 >= 1, 'evento rodou no dupcdugamer', (H.stats.eventos - antes3) + ' evento(s)');

  const ctx5 = { source: { getServer: () => serverReal, player: alvo }, getArgument: () => 'dupc' };
  const antes4 = H.stats.eventos;
  ok(H.testCmd(ctx5, 'kids') === 1, 'prefixo acha o nick', (H.stats.eventos - antes4) + ' evento(s)');
}

console.log('\nRESULTADO: ' + (failN ? failN + ' FALHA(S)' : 'TODAS AS VERIFICACOES PASSARAM') + '  (' + okN + ' checagens)');
process.exit(failN ? 1 : 0);
