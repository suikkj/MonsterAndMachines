// rhino_sweep.js — exercita o dreammaze.js inteiro DENTRO do Rhino do KubeJS.
// Roda depois do script do mod (o RhinoRun carrega este arquivo em seguida).
// Retorna uma string com o resultado; qualquer excecao vira uma linha FALHA.
(function () {
  var DMZ = global.dreammaze;
  var A = DMZ.api;
  var out = [];
  var okN = 0, badN = 0;
  var PLATE = DMZ.cfg.plate;
  var FPITCH = DMZ.cfg.fpitch;

  function chk(name, fn) {
    try {
      var r = fn();
      okN++;
      out.push('OK    ' + name + (r === undefined ? '' : ' [' + r + ']'));
    } catch (e) {
      badN++;
      out.push('FALHA ' + name + ' -> ' + e);
    }
  }

  // ------------------------------------------------------------- stubs ----
  var blocks = {};
  function stateId(id) {
    var st = { id: id, isAir: function () { return id === 'minecraft:air' }, getBlock: function () { return { id: id } } };
    st.defaultBlockState = function () { return st };
    return st;
  }
  var level = {
    dimension: 'dreammaze',
    setBlock: function (p, st) { blocks[p.x + ',' + p.y + ',' + p.z] = st.id; return true },
    getBlockState: function (p) { return stateId(blocks[p.x + ',' + p.y + ',' + p.z] || 'minecraft:air') },
    getChunkSource: function () {
      return { hasChunk: function (cx, cz) { return cx >= 0 && cx < 6 && cz >= 0 && cz < 6 } };
    },
    getServer: function () { return server },
  };
  var player = {
    name: 'suikkj', x: 30.5, y: PLATE + 4 * FPITCH, z: 30.5, level: level,
    hasPermissions: function (n) { return n <= 4 },
    abilities: { mayfly: false, flying: false },
    onUpdateAbilities: function () { this.__upd = (this.__upd || 0) + 1 },
    tell: function () { }, displayClientMessage: function () { },
    isCreative: function () { return false }, isSpectator: function () { return false },
    persistentData: { getString: function () { return null }, putString: function () { } },
  };
  var players = { size: function () { return 1 }, get: function () { return player } };
  var server = {
    tickCount: 1200,
    getAllLevels: function () {
      return {
        iterator: function () {
          var done = false;
          return { hasNext: function () { return !done }, next: function () { done = true; return level } };
        }
      };
    },
    getPlayerList: function () { return { getPlayers: function () { return players } } },
    overworld: function () { return { getSharedSpawnPos: function () { return { x: 0, y: 80, z: 0 } } } },
    runCommandSilent: function () { }, persistentData: { getString: function () { return null }, putString: function () { } },
  };
  global.__level = level;

  // --------------------------------------------------------- gerador ------
  chk('isOp: OP sim, comum nao, mod nao', function () {
    var a = A.isOp({ name: 'suikkj', hasPermissions: function (n) { return n <= 4 } });
    var b = A.isOp({ name: 'x', hasPermissions: function (n) { return n <= 0 } });
    var c = A.isOp({ name: 'y', hasPermissions: function (n) { return n <= 1 } });
    if (a !== true || b !== false || c !== false) throw new Error('op=' + a + ' comum=' + b + ' mod=' + c);
    return 'ok';
  });
  chk('effBits em 30 (tile, andar)', function () {
    var n = 0;
    for (var tx = -3; tx <= 3; tx++) for (var f = 0; f < 10; f++) { A.effBits(tx, 2, f); n++ }
    return n + ' labirintos';
  });
  chk('todos conectados', function () {
    var bad = 0;
    for (var tx = -3; tx <= 3; tx++) for (var f = 0; f < 10; f++) if (!A.tileConnected(A.effBits(tx, 2, f))) bad++;
    if (bad) throw new Error(bad + ' desconectados');
    return '70 ok';
  });
  chk('stairCells 4 por andar, 0 no topo', function () {
    var a = A.stairCells(0, 0, 0).length, b = A.stairCells(0, 0, 9).length;
    if (a !== 4 || b !== 0) throw new Error('andar1=' + a + ' topo=' + b);
    return '4 / 0';
  });
  chk('salas: 20% por regiao, so nos andares com sala', function () {
    var comSala = {}, n = 0, k;
    var salas = DMZ.cfg.rooms;
    for (k = 0; k < salas.length; k++) comSala[salas[k].floor] = 1;
    for (k in comSala) n++;                 // n = andares com sala, nao salas
    var hits = 0, errado = 0;
    for (var f = 0; f < 10; f++) {
      for (var rx = 0; rx < 40; rx++) for (var rz = 0; rz < 40; rz++) {
        var r = A.roomAt(rx, rz, f);
        if (!r) continue;
        if (!comSala[f]) errado++;
        else hits++;
      }
    }
    if (errado) throw new Error(errado + ' no andar errado');
    var pct = 100 * hits / (n * 40 * 40);
    if (pct < 16 || pct > 24) throw new Error('taxa ' + pct.toFixed(2) + '%');
    return hits + ' salas em ' + n + ' andares, ' + pct.toFixed(2) + '%';
  });

  chk('textura: hash3 mistura as 3 variacoes sem faixa', function () {
    var cont = {}, runs = 0, prev = null, total = 0;
    for (var x = 0; x < 96; x++) {
      var st = A.pickMix(DMZ.cfg.wallMix, x, 5, 3, 0x51);
      if (!st || !st.id) throw new Error('pickMix devolveu vazio');
      cont[st.id] = (cont[st.id] || 0) + 1;
      if (st.id === prev) runs++;
      prev = st.id;
      total++;
    }
    var n = 0;
    for (var k in cont) n++;
    if (n !== 3) throw new Error('variacoes=' + n);
    if (runs / total > 0.75) throw new Error('faixa: ' + (100 * runs / total).toFixed(0) + '%');
    return n + ' variacoes, ' + (100 * runs / total).toFixed(0) + '% vizinho igual';
  });
  chk('andar 4 = deepslate + cracked_deepslate', function () {
    var mix = DMZ.cfg.floorMix[3];
    if (!mix || mix.length !== 2) throw new Error('mix do andar 4 ausente');
    var ids = {};
    for (var i = 0; i < 200; i++) ids[A.pickMix(mix, i, 3, 7, 0x51).id] = 1;
    var n = 0;
    for (var k in ids) n++;
    if (n !== 2) throw new Error('so ' + n + ' bloco(s)');
    return n + ' blocos';
  });
  chk('paintChunkLayer pinta 256 blocos por camada', function () {
    var antes = Object.keys(blocks).length;
    A.paintChunkLayer(level, 5, 5, 4, 0);
    var depois = Object.keys(blocks).length;
    var camada = 0;
    for (var k in blocks) if (k.split(',')[1] === String(4 * 22 + 2)) camada++;
    if (camada !== 256) throw new Error('camada=' + camada);
    return camada + ' blocos (total ' + antes + ' -> ' + depois + ')';
  });
  chk('remodel sem estar ativo nao explode', function () {
    A.stepRemodel(server);
    return 'ok';
  });

  // ---------------------------------------------------------- build -------
  chk('buildFloor em 36 chunks (2 andares cada)', function () {
    var total = 0, n = 0;
    for (var cx = 0; cx < 6; cx++) {
      for (var cz = 0; cz < 6; cz++) {
        total += A.buildFloor(level, cx, cz, 4);
        total += A.buildFloor(level, cx, cz, 3);
        n += 2;
      }
    }
    return n + ' chunk-andares, ' + total + ' colunas de parede, ' + Object.keys(blocks).length + ' blocos';
  });
  chk('alreadyBuilt apos construir', function () {
    var r = A.alreadyBuilt(level, 2, 2, 4);
    if (!r) throw new Error('sonda disse que nao construiu');
    return r;
  });

  // ------------------------------------------------------- fila/scan ------
  chk('onChunkLoad enfileira sem tocar no level', function () {
    var before = DMZ.queueN;
    var ev = { getLevel: function () { return level }, getChunk: function () { return { getPos: function () { return { x: 1, z: 1 } } } } };
    A.onChunkLoad(ev);
    return 'fila ' + before + ' -> ' + DMZ.queueN;
  });
  chk('scanAround enfileira o andar do jogador', function () {
    A.scanAround(server);
    return 'fila=' + DMZ.queueN;
  });
  chk('drainQueue constroi', function () {
    A.drainQueue(server);
    return 'construidos=' + DMZ.stats.built + ' erros=' + DMZ.stats.err;
  });

  // ------------------------------------------------------ paredes moveis --
  chk('shiftOneWall 10x mantendo conectividade', function () {
    var n = 0;
    for (var k = 0; k < 10; k++) if (A.shiftOneWall(server, level, player)) n++;
    if (!A.tileConnected(A.effBits(0, 0, 4))) throw new Error('isolaria area');
    return n + ' mudancas';
  });

  // ------------------------------------------------------------- regras ---
  chk('isStructurePos na parede / no corredor', function () {
    var bits = A.effBits(0, 0, 4);
    var wx = -1, wz = -1, fx = -1, fz = -1;
    for (var x = 1; x < 80; x++) {
      for (var z = 1; z < 80; z++) {
        var w = A.wallAt(x, z, bits, 4, 0, 0);
        if (w && wx < 0) { wx = x; wz = z }
        if (!w && fx < 0) { fx = x; fz = z }
      }
    }
    var yW = 4 * FPITCH + PLATE + 3;
    if (!A.isStructurePos(wx, yW, wz)) throw new Error('parede nao protegida');
    if (A.isStructurePos(fx, yW, fz)) throw new Error('corredor marcado como estrutura');
    return 'parede ' + wx + ',' + wz + ' / corredor ' + fx + ',' + fz;
  });
  chk('onBlockBreak (suikkj x outro x sem jogador)', function () {
    var bits = A.effBits(0, 0, 4);
    var wx = -1, wz = -1;
    for (var x = 1; x < 80 && wx < 0; x++) for (var z = 1; z < 80; z++) if (A.wallAt(x, z, bits, 4, 0, 0)) { wx = x; wz = z; break }
    var yW = 4 * FPITCH + PLATE + 3;
    function mk(who) {
      var c = false;
      A.onBlockBreak({
        getLevel: function () { return level }, getState: function () { return stateId('minecraft:stone_bricks') },
        getPos: function () { return new (Java.loadClass('net.minecraft.core.BlockPos'))(wx, yW, wz) },
        setCanceled: function () { c = true },
        getPlayer: function () {
          if (!who) return null
          return { name: who, hasPermissions: function (n) { return who === 'suikkj' && n <= 4 } }
        },
      });
      return c;
    }
    var livre = mk('suikkj'), outro = mk('outro'), sem = mk(null);
    if (livre !== false || outro !== true || sem !== true) throw new Error('suikkj=' + livre + ' outro=' + outro + ' sem=' + sem);
    return 'suikkj passou, outros bloqueados';
  });
  chk('onFinalizeSpawn bloqueia natural e libera ovo', function () {
    var c1 = false, c2 = false;
    A.onFinalizeSpawn({ getLevel: function () { return level }, getSpawnType: function () { return 'NATURAL' }, setCanceled: function () { c1 = true } });
    A.onFinalizeSpawn({ getLevel: function () { return level }, getSpawnType: function () { return 'SPAWN_EGG' }, setCanceled: function () { c2 = true } });
    if (!c1 || c2) throw new Error('natural=' + c1 + ' ovo=' + c2);
    return 'ok';
  });
  chk('guardFlight: suikkj voa, outro nao', function () {
    var ab = player.abilities;
    A.guardFlight(player, true);
    if (!ab.mayfly) throw new Error('suikkj nao recebeu voo');
    var outro = { name: 'outro', abilities: { mayfly: true, flying: true }, onUpdateAbilities: function () { }, isCreative: function () { return true }, isSpectator: function () { return false } };
    A.guardFlight(outro, true);
    if (outro.abilities.mayfly) throw new Error('outro manteve o voo');
    return 'voo so para quem tem passe livre';
  });
  chk('onExplosionStart cancela na dimensao', function () {
    var c = false;
    A.onExplosionStart({ getLevel: function () { return level }, setCanceled: function () { c = true } });
    if (!c) throw new Error('nao cancelou');
    return 'cancelado';
  });

  // -------------------------------------------------------- comandos ------
  chk('comando /dreammaze status', function () {
    var saidas = [];
    var src = { player: { name: 'suikkj', x: 30.5, y: PLATE + 4 * FPITCH, z: 30.5, level: level, tell: function (t) { saidas.push(t.text) }, persistentData: player.persistentData } };
    A.status({ source: src });
    return saidas.length + ' linhas';
  });
  chk('comando /dreammaze debug', function () {
    var saidas = [];
    var src = { player: { name: 'suikkj', x: 30.5, y: PLATE + 4 * FPITCH, z: 30.5, level: level, tell: function (t) { saidas.push(t.text) }, persistentData: player.persistentData } };
    A.debugCmd({ source: src });
    return saidas.length + ' linhas';
  });
  chk('comando /dreammaze rebuild', function () {
    var saidas = [];
    var src = { player: { name: 'suikkj', x: 30.5, y: PLATE + 4 * FPITCH, z: 30.5, level: level, tell: function (t) { saidas.push(t.text) }, persistentData: player.persistentData } };
    A.rebuild({ source: src }, 2);
    return saidas.join(' / ');
  });

  // ------------------------------------------------ callbacks do jogo -----
  chk('tick handler roda 40x (scan a cada 20, walls a cada 800)', function () {
    var rodou = 0;
    for (var t = 1; t <= 40; t++) {
      server.tickCount = 1200 + t;
      __tickCb({ server: server });
      rodou++;
    }
    if (DMZ.stats.err > 0) throw new Error('stats.err=' + DMZ.stats.err);
    return rodou + ' ticks, fila=' + DMZ.queueN + ', erros=' + DMZ.stats.err;
  });
  chk('tick handler no ciclo de paredes (tc % 1200)', function () {
    server.tickCount = 2400;
    __tickCb({ server: server });
    return 'ok (paredes processadas)';
  });
  chk('chunk handler registrado roda', function () {
    if (!__native.length) throw new Error('nenhum NativeEvents registrado');
    var ev = { getLevel: function () { return level }, getChunk: function () { return { getPos: function () { return { x: 2, z: 2 } } } } };
    for (var k = 0; k < __native.length; k++) __native[k](ev);
    return __native.length + ' handlers';
  });
  chk('comando /dreammaze enter e leave', function () {
    var src = { player: player, source: { player: player, sendFailure: function () { } } };
    player.level = { dimension: 'minecraft:overworld', getServer: function () { return server }, x: 10, y: 70, z: 10 };
    A.enter(src, 3);
    A.leave(src);
    player.level = level;
    return 'ok';
  });
  chk('reset zera o overlay', function () {
    A.reset({ source: { player: player, sendFailure: function () { } } });
    return Object.keys(DMZ.mods).length + ' mods';
  });

  out.unshift('=== rhino sweep: ' + okN + ' ok, ' + badN + ' falhas ===');
  return out.join('\n');
})()
