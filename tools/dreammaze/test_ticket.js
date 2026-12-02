#!/usr/bin/env node
// Testa o bilhete de expedição (agora apontando para o DreamMaze) com stubs:
// clique -> pedido ao cliente; "sim" fora do labirinto -> entra em dreammaze:dreammaze
// na entrada fixa; "sim" dentro -> volta para a posição guardada.
//
//   node test_ticket.js expedition_ticket.js
const fs = require('fs');
const vm = require('vm');

const path = process.argv[2] || 'expedition_ticket.js';

const events = { right: [], data: [] };
global.Java = { loadClass: () => ({ MOTION_BLOCKING: 'MOTION_BLOCKING' }) };
global.Text = { of: (s) => ({ text: s }), literal: (s) => ({ text: s }) };
global.ItemEvents = { rightClicked: (id, cb) => events.right.push({ id, cb }) };
global.NetworkEvents = { dataReceived: (ch, cb) => events.data.push({ ch, cb }) };
global.console = console;

vm.runInThisContext(fs.readFileSync(path, 'utf8'), { filename: path });

let fails = 0;
const check = (c, l) => { console.log((c ? '  OK    ' : '  FALHA ') + l); if (!c) fails++; };

check(events.right.length === 1 && events.right[0].id === 'kubejs:expedition_ticket',
  'registrou clique direito no bilhete');
check(events.data.length === 1 && events.data[0].ch === 'exp:ticket:answer',
  'registrou resposta do cliente no canal exp:ticket:answer');

// ---------------------------------------------------------------- fakes ---
function makeLevel(dim) {
  return {
    dimension: dim,
    minBuildHeight: 0,
    getChunk() { return {}; },
    getHeight() { return 221; },
  };
}
const sent = [];
const teleports = [];
function makePlayer(dim) {
  const data = new Map();
  return {
    name: 'Lucas',
    level: makeLevel(dim),
    yRot: 0, xRot: 0,
    x: 100, y: 70, z: -20,
    persistentData: {
      contains: (k) => data.has(k),
      putString: (k, v) => data.set(k, v),
      getString: (k) => data.get(k) || '',
      putDouble: (k, v) => data.set(k, Number(v)),
      getDouble: (k) => Number(data.get(k)),
      putFloat: (k, v) => data.set(k, Number(v)),
      getFloat: (k) => Number(data.get(k)),
    },
    tell(t) { sent.push(t.text); },
    sendData(ch, payload) { sent.push('DATA ' + ch + ' ' + JSON.stringify(payload)); },
    teleportToLevel(level, x, y, z) { teleports.push({ dim: level.dimension, x, y, z }); },
    server: {
      getLevel(id) {
        // simula o registro da dimensão
        if (id === 'dreammaze:dreammaze') return makeLevel('dreammaze:dreammaze');
        if (id === 'minecraft:overworld') return makeLevel('minecraft:overworld');
        return null;
      },
    },
  };
}

// ------------------------------------------------------- clique + resposta -
const p1 = makePlayer('minecraft:overworld');
events.right[0].cb({ player: p1 });
check(sent.some((s) => s.indexOf('exp:ticket') >= 0 && s.indexOf('"in_exp":false') >= 0),
  'clique no overworld pede confirmacao ao cliente (in_exp=false)');

sent.length = 0;
events.data[0].cb({ player: p1, data: { getBoolean: () => true } });
check(teleports.length === 1, 'teleportou 1 vez');
check(teleports[0].dim === 'dreammaze:dreammaze', 'destino = dreammaze:dreammaze');
check(teleports[0].x === 215.5 && teleports[0].y === 2 && teleports[0].z === 215.5,
  'entrada fixa em 215.5 / 2 / 215.5 (celula 10,10, andar 1) — veio: ' +
  JSON.stringify([teleports[0].x, teleports[0].y, teleports[0].z]));
check(sent.some((s) => s.indexOf('DreamMaze') >= 0), 'avisou o jogador');
check(p1.persistentData.getString('expeditionReturnDim') === 'minecraft:overworld',
  'guardou a dimensao de retorno');

// --------------------------------------------- sair de dentro do labirinto -
const p2 = makePlayer('dreammaze:dreammaze');
p2.x = 215.5; p2.y = 2; p2.z = 215.5;
events.right[0].cb({ player: p2 });
check(sent.some((s) => s.indexOf('"in_exp":true') >= 0), 'dentro do labirinto pede confirmacao de saida');
teleports.length = 0;
events.data[0].cb({ player: p2, data: { getBoolean: () => true } });
check(teleports.length === 1 && teleports[0].dim === 'minecraft:overworld',
  'voltou para o overworld na posicao guardada (' + JSON.stringify(teleports[0]) + ')');

// ---------------------------------------------- tecla "nao" nao faz nada --
teleports.length = 0;
events.data[0].cb({ player: makePlayer('minecraft:overworld'), data: { getBoolean: () => false } });
check(teleports.length === 0, 'resposta "nao" nao teleporta');

console.log(fails === 0 ? '\nRESULTADO: OK' : '\nRESULTADO: ' + fails + ' FALHAS');
process.exit(fails === 0 ? 0 : 1);
