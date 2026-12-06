// ============================================================================
//  DreamMaze — eventos de terror (servidor)
//
//  Arquivo independente: le global.dreammaze (api + cfg) e so age dentro da
//  dimensao dreammaze. Se o DreamMaze nao carregou, avisa e nao faz nada.
//
//  Nao usar const/let (Rhino reavalia o script no mesmo contexto).
// ============================================================================
(function () {

  var DMZ = null
  try { DMZ = global.dreammaze } catch (e) { DMZ = null }
  if (!DMZ || !DMZ.api) {
    console.warn('[Horror] DreamMaze ausente — eventos de terror desligados')
    return
  }
  var A = DMZ.api
  var CFG = DMZ.cfg
  var BP = Java.loadClass('net.minecraft.core.BlockPos')
  var DMZ_DIM = 'dreammaze:dreammaze'

  var H = {
    on: true,
    t: 0,
    jobs: [],
    cd: {},
    dormindo: {},
    chunk: {},
    proxFalsa: 0,
    log: [],
    calmo: {}, mortes: {}, dim: {}, pos: {}, parado: {}, perseguindo: {}, corr: {}, silencio: {}, agua: null,
    setor: {},
    visitas: {},
    visitaN: 0,
    proximo: {},
    stats: { foot: 0, torch: 0, collapse: 0, sleep: 0, repaint: 0, react4: 0, refaz: 0, placa: 0, falsa: 0, separar: 0, lampada: 0, eventos: 0, texto: 0, instavel: 0, calmaria: 0, relogio: 0, respiro: 0, perseguicao: 0, fita: 0, voltar: 0, aguasobe: 0, nadarEscuro: 0, correnteza: 0, kids: 0, voz: 0, coracao: 0, janela: 0, cego: 0, escuridao: 0, gaoler: 0, shriek: 0, silencio: 0, fantasma: 0, cegueira: 0, enchente: 0 }
  }
  DMZ.horror = H

  // ------------------------------------------------------------- utilidades --
  function srv(l) { try { return l.getServer() } catch (e) { return null } }
  function isDream(l) { try { return String(l.dimension).indexOf('dreammaze') >= 0 } catch (e) { return false } }
  function fOf(y) { return Math.floor(y / CFG.fpitch) }
  function bst(l, x, y, z) { try { return l.getBlockState(new BP(x, y, z)) } catch (e) { return null } }
  function solido(l, x, y, z) { var s = bst(l, x, y, z); return s != null && !s.isAir() }
  function ar(l, x, y, z) { var s = bst(l, x, y, z); return s == null || s.isAir() }
  function snd(l, x, y, z, id, vol, pitch) {
    try { l.playSound(null, x, y, z, id, 'ambient', vol, pitch) } catch (e) { }
  }
  function cmd(s, c) { try { s.runCommandSilent(c) } catch (e) { } }
  function later(d, fn) { H.jobs.push({ at: H.t + d, fn: fn }) }
  function cdOk(k, espera) {
    var at = H.cd[k] || 0
    if (H.t < at) return false
    H.cd[k] = H.t + espera
    return true
  }
  function players(server) {
    var out = []
    try {
      var it = server.getPlayerList().getPlayers().iterator()
      while (it.hasNext()) out.push(it.next())
    } catch (e) { }
    return out
  }
  function airState() {
    try { return A.stateOfSpec('minecraft:air') } catch (e) { return null }
  }
  // Material do andar, tirado do proprio FLOOR_MIX (nada de tabela paralela: a
  // antiga estava deslocada e o desabamento jogava deepslate no andar errado).
  function blocoDeFundo(f) {
    var mix = CFG.floorMix && CFG.floorMix[f]
    if (mix && mix.length) {
      var melhor = mix[0], i
      for (i = 1; i < mix.length; i++) {
        if ((mix[i].w | 0) > (melhor.w | 0)) melhor = mix[i]
      }
      if (melhor && melhor.id) return melhor.id
    }
    return 'minecraft:stone_bricks'
  }
  function nome(p) { try { return String(p.username) } catch (e) { return String(p.getName().getString()) } }

  // nome do mod Fakename: ele grava em getPersistentData().getString('fakename')
  // (FakenameEvents.renderName le exatamente essa chave), NAO no perfil da conta.
  function nomeFake(p) {
    var t = ''
    try {
      var pd = p.getPersistentData()
      if (pd != null) t = String(pd.getString('fakename'))
    } catch (e) { t = '' }
    if (t && t !== 'null' && t !== 'undefined' && t.length > 0) return t
    try {
      var d = p.getDisplayName()
      if (d != null) {
        var d2 = d.getString()
        if (d2) return String(d2)
      }
    } catch (e2) { }
    return nome(p)
  }

  // ------------------------------------------------------- 1. passos atras ---
  function passoAtras(l, p) {
    var dx = 0, dz = 1, look = null
    try { look = p.getLookAngle() } catch (e) { look = null }
    if (look) { dx = look.x; dz = look.z }
    var tam = Math.sqrt(dx * dx + dz * dz)
    if (!tam) { dx = 0; dz = 1; tam = 1 }
    dx = dx / tam
    dz = dz / tam
    var px = p.x, py = p.y, pz = p.z
    var i, d
    for (i = 0; i < 4; i++) {
      d = 6.5 - i * 1.4
      later(i * 7, (function (dd) {
        return function () {
          snd(l, px - dx * dd, py, pz - dz * dd, 'minecraft:block.gravel.step', 0.55, 0.85 + dd * 0.01)
        }
      })(d))
    }
    H.stats.foot++
  }

  // -------------------------------------------------- 2. tocha que apaga -----
  function agendarApagarTocha(l, x, y, z, quem) {
    var espera = 200 + Math.floor(Math.random() * 400)      // 10-30 s
    later(espera, function () {
      if (!solido(l, x, y, z)) return
      var st = bst(l, x, y, z)
      var id = ''
      try { id = String(st.getBlock().builtInRegistryHolder().key().location()) } catch (e) { id = '' }
      if (id.indexOf('torch') < 0 && id.indexOf('lantern') < 0 && id.indexOf('campfire') < 0) return
      var a = airState()
      if (!a) return
      try { l.setBlock(new BP(x, y, z), a, 3) } catch (e) { return }
      snd(l, x, y, z, 'minecraft:block.fire.extinguish', 0.9, 1.0)
      snd(l, x, y, z, 'minecraft:entity.blaze.burn', 0.35, 0.6)
      cmd(srv(l), 'execute in ' + DMZ_DIM + ' run summon minecraft:item ' + (x + 0.5) + ' ' + y + ' ' + (z + 0.5) +
        ' {Item:{id:"' + id + '",count:1},PickupDelay:10s}')
      H.stats.torch++
    })
  }

  // ---------------------------------------------------- 3. andar 4 reage -----
  function andar4Reage(l, p, f) {
    var x = p.x, y = p.y, z = p.z
    snd(l, x, y, z, 'minecraft:block.sculk_shrieker.shriek', 1.0, 0.85)
    snd(l, x + 2, y, z, 'minecraft:block.sculk_sensor.clicking', 0.7, 1.1)
    snd(l, x - 2, y, z, 'minecraft:block.sculk_sensor.clicking', 0.7, 0.9)
    cmd(srv(l), 'effect give ' + nome(p) + ' minecraft:darkness 5 0 true')
    var i, dx, dz
    for (i = 0; i < 10; i++) {
      dx = x + (Math.random() * 10 - 5)
      dz = z + (Math.random() * 10 - 5)
      try { l.sendParticles('minecraft:sculk_soul', dx, y + Math.random() * 2, dz, 1, 0, 0, 0, 0.01) } catch (e) { }
    }
    H.stats.react4++
  }

  // ------------------------------------------------- 4. parede que desaba ----
  function desabar(l, p, f) {
    var base = blocoDeFundo(f)
    var look = null
    try { look = p.getLookAngle() } catch (e) { look = null }
    var dx = 0, dz = 1
    if (look) {
      if (Math.abs(look.x) > Math.abs(look.z)) { dx = look.x > 0 ? 1 : -1; dz = 0 }
      else { dz = look.z > 0 ? 1 : -1; dx = 0 }
    }
    var px = Math.floor(p.x), pz = Math.floor(p.z)
    var px2 = p.y
    var k, wx = 0, wz = 0, achou = false
    for (k = 1; k <= 8; k++) {
      wx = px + dx * k
      wz = pz + dz * k
      if (solido(l, wx, Math.floor(px2), wz)) { achou = true; break }
    }
    if (!achou) return false
    // painel de 3 de largura x 3 de altura, perpendicular ao olhar
    var lx = dz !== 0 ? 1 : 0        // eixo da largura
    var lz = dz !== 0 ? 0 : 1
    var yb = f * CFG.fpitch + 2
    var alt = 3
    var cam = []
    var a, b, ly
    for (a = -1; a <= 1; a++) {
      for (ly = 0; ly < alt; ly++) {
        cam.push([wx + lx * a, yb + ly, wz + lz * a])
      }
    }
    // remove de cima para baixo
    var passo = 0
    var i
    for (i = 0; i < cam.length; i++) {
      (function (c) {
        var atraso = Math.floor(i / 3) * 2
        later(atraso, function () {
          var a2 = airState()
          if (!a2) return
          try { l.setBlock(new BP(c[0], c[1], c[2]), a2, 3) } catch (e) { }
          snd(l, c[0], c[1], c[2], 'minecraft:block.gravel.break', 0.8, 0.8 + Math.random() * 0.3)
        })
      })(cam[i])
    }
    // destroco: so poeira. falling_block pousa e VIRA BLOCO no chao (DropItem:0
    // nao impede), e se cair no poco da escada desce pro andar de baixo. Era
    // isso que deixava deepslate no andar errado.
    later(8, function () {
      var s = srv(l)
      if (!s) return
      var j
      for (j = 0; j < 3; j++) {
        try {
          cmd(s, 'execute in ' + DMZ_DIM + ' run particle minecraft:block ' +
            (wx + 0.5 + (Math.random() - 0.5) * 1.6) + ' ' + (yb + 1 + j * 0.5) + ' ' +
            (wz + 0.5 + (Math.random() - 0.5) * 1.6) + ' 0.4 0.5 0.4 0.02 14 normal ' + base)
        } catch (e) { }
      }
      snd(l, wx, yb + 1, wz, 'minecraft:block.gravel.break', 0.9, 0.6)
    })
    // reconstroi depois de 15 s
    later(300, function () {
      var st = null
      try { st = A.stateOfSpec('minecraft:' + base.split(':')[1]) } catch (e) { st = null }
      if (!st) return
      var q
      for (q = 0; q < cam.length; q++) {
        try { l.setBlock(new BP(cam[q][0], cam[q][1], cam[q][2]), st, 3) } catch (e) { }
      }
      snd(l, wx, yb, wz, 'minecraft:block.stone.place', 0.7, 0.6)
    })
    H.stats.collapse++
    return true
  }

  // (evento "parede entre dois jogadores" DESATIVADO: prendia gente e o cooldown
  //  nao segurava. Se voltar um dia, a logica vivia aqui: selarEntre/tentaSelar.)

  // ------------------------------------------- 6. quadros que mudam (museu) --
  var PINTA = [
    'minecraft:aztec', 'minecraft:aztec2', 'minecraft:bomb', 'minecraft:plant',
    'minecraft:wasteland', 'minecraft:wanderer', 'minecraft:kebab',
    'darkpaintings:acorn', 'darkpaintings:shroom', 'darkpaintings:pumkin',
    'darkpaintings:scarlet_moon', 'darkpaintings:seavibe', 'darkpaintings:hoot',
    'darkpaintings:mr_moon', 'darkpaintings:silent_watcher', 'darkpaintings:the_tower'
  ]

  function repintarMuseu(l, r, f) {
    var s = srv(l)
    if (!s) return 0
    var y0 = f * CFG.fpitch + 1
    var x1 = r.ox, z1 = r.oz, x2 = r.ox + r.w, z2 = r.oz + r.l
    cmd(s, 'execute in ' + DMZ_DIM + ' run kill @e[type=minecraft:painting,x=' + x1 + ',y=' + y0 + ',z=' + z1 +
      ',dx=' + (x2 - x1) + ',dy=6,dz=' + (z2 - z1) + ']')
    var semente = Math.floor(Math.random() * 100000)
    var n = 0, k, t, dy, x, z, wx, wz, face, v
    for (k = 0; k < 4; k++) {
      for (t = 3; t <= 20; t += 3) {
        for (dy = 2; dy <= 3; dy++) {
          if (k === 0) { x = r.ox + 1; z = r.oz + t; face = 3; wx = x - 1; wz = z }
          else if (k === 1) { x = r.ox + 22; z = r.oz + t; face = 1; wx = x + 1; wz = z }
          else if (k === 2) { x = r.ox + t; z = r.oz + 1; face = 0; wx = x; wz = z - 1 }
          else { x = r.ox + t; z = r.oz + 22; face = 2; wx = x; wz = z + 1 }
          if (!ar(l, x, y0 + dy, z)) continue
          if (ar(l, wx, y0 + dy, wz)) continue
          v = PINTA[A.hash3(x, dy + semente, z, 0x9A17) % PINTA.length]
          try {
            s.runCommandSilent('execute in ' + DMZ_DIM + ' run summon minecraft:painting ' +
              (x + 0.5) + ' ' + (y0 + dy) + ' ' + (z + 0.5) + ' {variant:"' + v + '",facing:' + face + 'b}')
            n++
          } catch (e) { }
        }
      }
    }
    H.stats.repaint++
    return n
  }

  // -------------------------------------------- 7. dormir -> teleporte 500 ---
  function acharPonto(l, x0, z0, f) {
    var y0 = f * CFG.fpitch + 2
    var i, ang, raio, x, z
    for (i = 0; i < 70; i++) {
      ang = Math.random() * Math.PI * 2
      raio = 6 + Math.random() * 46
      x = Math.round(x0 + Math.cos(ang) * raio)
      z = Math.round(z0 + Math.sin(ang) * raio)
      if (!ar(l, x, y0, z)) continue
      if (!ar(l, x, y0 + 1, z)) continue
      if (ar(l, x, y0 - 1, z)) continue
      return { x: x, y: y0, z: z }
    }
    return null
  }

  function dormirTeleporte(l, p) {
    var f = fOf(p.y)
    var ang = Math.random() * Math.PI * 2
    var dist = 470 + Math.random() * 60
    var tx = Math.round(p.x + Math.cos(ang) * dist)
    var tz = Math.round(p.z + Math.sin(ang) * dist)
    var alvo = acharPonto(l, tx, tz, f)
    if (!alvo) alvo = acharPonto(l, tx, tz, f)
    if (!alvo) return false
    try { p.teleportTo(alvo.x + 0.5, alvo.y, alvo.z + 0.5) } catch (e) { return false }
    snd(l, alvo.x, alvo.y, alvo.z, 'horror_element_mod:heart_beating', 0.8, 1.0)
    cmd(srv(l), 'effect give ' + nome(p) + ' minecraft:nausea 6 0 true')
    H.stats.sleep++
    return true
  }

  // ------------------------------------------ 7a. lampada que estoura --------
  function lampadaEstoura(l, p, f) {
    var y = f * CFG.fpitch + 2 + 19            // teto do andar
    var px = Math.floor(p.x), pz = Math.floor(p.z)
    var achados = []
    var i, j, x, z, st, id
    for (i = -8; i <= 8; i++) {
      for (j = -8; j <= 8; j++) {
        x = px + i
        z = pz + j
        st = bst(l, x, y, z)
        if (!st) continue
        try { id = String(st.getBlock().builtInRegistryHolder().key().location()) } catch (e) { continue }
        if (id === 'dreammaze:lamp_on') achados.push([x, y, z])
      }
    }
    if (!achados.length) return false
    var alvo = achados[Math.floor(Math.random() * achados.length)]
    var off = null
    try { off = A.stateOfSpec('dreammaze:lamp_off') } catch (e) { off = null }
    if (!off) return false
    try { l.setBlock(new BP(alvo[0], alvo[1], alvo[2]), off, 3) } catch (e) { return false }
    snd(l, alvo[0], alvo[1], alvo[2], 'minecraft:block.glass.break', 1.0, 0.85)
    snd(l, alvo[0], alvo[1], alvo[2], 'minecraft:entity.firework_rocket.blast', 0.45, 2.0)
    var q, dx, dz
    for (q = 0; q < 14; q++) {
      dx = alvo[0] + (Math.random() - 0.5) * 3
      dz = alvo[2] + (Math.random() - 0.5) * 3
      try { l.sendParticles('minecraft:white_ash', dx, alvo[1] - 0.2, dz, 1, 0.1, 0, 0.1, 0.02) } catch (e2) { }
      try { l.sendParticles('minecraft:smoke', dx, alvo[1] - 0.1, dz, 1, 0.05, 0, 0.05, 0.01) } catch (e3) { }
    }
    // metade das vezes a lampada volta depois de 20 s
    if (Math.random() < 0.5) {
      var on = null
      try { on = A.stateOfSpec('dreammaze:lamp_on') } catch (e4) { on = null }
      if (on) {
        later(400, function () {
          try { l.setBlock(new BP(alvo[0], alvo[1], alvo[2]), on, 3) } catch (e5) { }
        })
      }
    }
    H.stats.lampada++
    return true
  }

  // ------------------------------------------- 7b. "voce ja esteve aqui" ----
  var VISITA_CHANCE = 1        // % por chunk ja visitado

  // frases das placas: variam, e algumas respondem ao que o jogador fez
  var PLACA_TXT = [
    'Voce ja esteve aqui',
    'Eu vi voce passar',
    'Nao era voce ontem',
    'Ele anotou seu nome',
    'Volte por onde veio',
    'A saida nao existe',
    'Pare de olhar para tras',
    'Contei seus passos'
  ]

  var PLACA_COR = ['black', 'dark_gray', 'dark_red', 'black', 'dark_blue']

  function horaTexto(l) {
    var t = 0
    try { t = l.getDayTime() } catch (e) { t = 0 }
    var dia = Math.floor(t / 24000)
    var h = Math.floor(((t % 24000) / 1000 + 6) % 24)
    var mm = Math.floor(((t % 1000) / 1000) * 60)
    return 'd' + dia + ' ' + h + ':' + (mm < 10 ? '0' + mm : '' + mm)
  }

  function corta(txt, n) {
    var t = String(txt)
    return t.length > n ? t.substring(0, n) : t
  }

  // placa na PAREDE atras do jogador (ele tem que se virar para ler), com texto
  // brilhante para aparecer no escuro, frase sorteada e o nome do Fakename.
  function placa(l, p) {
    var s = srv(l)
    if (!s) return false
    var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)
    var dx = 0, dz = 1, look = null
    try { look = p.getLookAngle() } catch (e) { look = null }
    if (look) {
      if (Math.abs(look.x) > Math.abs(look.z)) { dx = look.x > 0 ? 1 : -1; dz = 0 }
      else { dx = 0; dz = look.z > 0 ? 1 : -1 }
    }
    // parede tem que estar do lado OPOSTO ao olhar
    var wx = x - dx, wz = z - dz
    if (!solido(l, wx, y, wz)) {
      // sem parede atras: cai para o chao, como antes
      if (!ar(l, x, y, z) || !solido(l, x, y - 1, z)) return false
      cmd(s, 'execute in ' + DMZ_DIM + ' run setblock ' + x + ' ' + y + ' ' + z + ' minecraft:oak_sign')
      var f1 = PLACA_TXT[Math.floor(Math.random() * PLACA_TXT.length)]
      cmd(s, 'execute in ' + DMZ_DIM + ' run data merge block ' + x + ' ' + y + ' ' + z +
        ' {front_text:{messages:[' + j1(f1) + ',' + j1('') + ',' + j1(corta(nomeFake(p), 15)) + ',' + j1(horaTexto(l)) + ']}}')
      H.stats.placa++
      return true
    }
    var face = dx > 0 ? 'east' : dx < 0 ? 'west' : dz > 0 ? 'south' : 'north'
    if (!ar(l, x, y, z)) return false
    cmd(s, 'execute in ' + DMZ_DIM + ' run setblock ' + x + ' ' + y + ' ' + z +
      ' minecraft:oak_wall_sign[facing=' + face + ']')
    var frase = PLACA_TXT[Math.floor(Math.random() * PLACA_TXT.length)]
    var cor = PLACA_COR[Math.floor(Math.random() * PLACA_COR.length)]
    cmd(s, 'execute in ' + DMZ_DIM + ' run data merge block ' + x + ' ' + y + ' ' + z +
      ' {front_text:{color:"' + cor + '",has_glowing_text:1b,messages:[' +
      j1(frase) + ',' + j1(corta(nomeFake(p), 15)) + ',' + j1(horaTexto(l)) + ',' + j1('--') + ']}}')
    H.stats.placa++
    return true
  }

  function j1(txt) {
    return "'" + '{"text":"' + String(txt).replace(/"/g, '') + '"}' + "'"
  }

  function visitaChunk(l, p) {
    var nm = nome(p)
    var cx = Math.floor(p.x) >> 4
    var cz = Math.floor(p.z) >> 4
    var k = cx + ',' + cz + ',' + fOf(p.y)     // visita e' por (chunk, andar)
    var ant = H.chunk[nm]
    if (ant === k) return
    H.chunk[nm] = k
    if (H.visitaN > 4000) { H.visitas = {}; H.visitaN = 0 }   // nao cresce sem fim
    var n = H.visitas[k] || 0
    H.visitas[k] = n + 1
    H.visitaN = (H.visitaN | 0) + 1
    if (n === 0) return                       // primeira vez: nada
    if (Math.random() * 100 >= VISITA_CHANCE) return
    if (!cdOk('placa_' + nm, PLACA_GAP)) return
    placa(l, p)
  }

  // --------------------------------------------- 7c. expedicao falsa --------
  var NICKS = ['Kali', 'Oribela', 'Carlito', 'Roselynne', 'Desi']
  var FALSA_MIN = 24000       // 20 min
  var FALSA_MAX = 48000       // 40 min
  // 20 ticks = 1 s
  var EV_MIN = 5400           // 4,5 min entre eventos de um mesmo jogador
  var EV_MAX = 12600          // 10,5 min
  var GAP_GLOBAL = 2700       // 2,25 min entre QUALQUER evento, no servidor todo
  var REFAZ_GAP = 9600        // 8 min
  var REPAINT_GAP = 6000      // 5 min
  var PLACA_GAP = 14400       // 12 min
  var TOCHA_GAP = 1200        // 1 tocha por minuto no maximo

  // cooldown de cada evento novo, em ticks (nada aqui abaixo de 12 min)
  var EV_CD = {
    calmaria: 24000,      // 20 min
    relogio: 30000,       // 25 min
    respiro: 21600,       // 18 min
    perseguicao: 36000,   // 30 min
    fita: 27000,          // 22 min
    voltar: 48000,        // 40 min
    aguasobe: 60000,      // 50 min
    nadarEscuro: 14400,   // 12 min
    correnteza: 18000,    // 15 min
    silencio: 18000,      // 15 min
    fantasma: 24000,      // 20 min
    cegueira: 30000,      // 25 min
    enchente: 24000,      // 20 min (esgoto, com aviso)
    pingo: 200            // ambiencia do esgoto (nao e susto)
  }
  var CALMO_TICKS = 3600      // 3 min de silencio depois da calmaria
  var CHEIA_TICKS = 1200      // 1 min com a agua cheia
  var ENTROU = 'ingressou na expedi\u00e7\u00e3o'
  var SAIU = 'desertou a expedi\u00e7\u00e3o'

  function entradaFalsa(l) {
    var s = srv(l)
    if (!s) return false
    var n = NICKS[Math.floor(Math.random() * NICKS.length)]
    var acao = Math.random() < 0.5 ? ENTROU : SAIU
    cmd(s, 'tellraw @a {"text":"[' + n + '] ' + acao + '","color":"yellow"}')
    H.stats.falsa++
    return true
  }

  // ------------------------------------- 7d. separar por andar -------------
  function separarPorAndar(l, p, f) {
    var s = srv(l)
    if (!s) return false
    if (f + 1 >= CFG.floors) return false
    var ps = players(s)
    var i, o, d, alvo = null
    for (i = 0; i < ps.length; i++) {
      o = ps[i]
      if (!o || o === p) continue
      if (!isDream(o.level)) continue
      if (fOf(o.y) !== f) continue
      d = p.distanceToSqr(o)
      if (d > 196 || d < 4) continue
      alvo = o
      break
    }
    if (!alvo) return false
    var x = Math.floor(alvo.x), z = Math.floor(alvo.z)
    var y = (f + 1) * CFG.fpitch + 2
    if (!ar(l, x, y, z) || !ar(l, x, y + 1, z) || ar(l, x, y - 1, z)) return false
    var volta = [alvo.x, alvo.y, alvo.z]
    try { alvo.teleportTo(x + 0.5, y, z + 0.5) } catch (e) { return false }
    snd(l, x, y, z, 'minecraft:entity.enderman.teleport', 1.0, 0.6)
    try { alvo.tell(Text.literal('\u00a78voce nao esta mais com ele.')) } catch (e2) { }
    later(600, function () {
      try { alvo.teleportTo(volta[0], volta[1], volta[2]) } catch (e3) { }
      snd(l, volta[0], volta[1], volta[2], 'minecraft:entity.enderman.teleport', 0.8, 1.2)
    })
    H.stats.separar++
    return true
  }

  // ---------------------------------------- 7e. texto corrompido -----------
  var TEXTOS = [
    'VOCE NAO ESTA SOZINHO',
    'ELE ESTA ATRAS DE VOCE',
    'NAO ERA VOCE ONTEM',
    'EU CONTEI SEUS PASSOS',
    'SAIA ENQUANTO PODE',
    'O LABIRINTO LEMBRA'
  ]

  function textoCorrompido(l, p) {
    var frase = TEXTOS[Math.floor(Math.random() * TEXTOS.length)]
    var lixo = ''
    var i
    for (i = 0; i < 14; i++) lixo += '\u00a7k' + String.fromCharCode(65 + Math.floor(Math.random() * 26))
    try { p.tell(Text.literal('\u00a78' + lixo + '\u00a7r \u00a77' + frase)) } catch (e) { }
    snd(l, p.x, p.y, p.z, 'horror_element_mod:acouphene', 0.3, 0.7)
    H.stats.texto++
  }

  // ---------------------------------------- 7f. instabilidade ---------------
  function instabilidade(l, p) {
    var px = Math.floor(p.x), py = Math.floor(p.y), pz = Math.floor(p.z)
    var i, x, y, z, st, id
    var trocas = []
    var mal = null
    try { mal = A.stateOfSpec('minecraft:netherrack') } catch (e) { mal = null }
    if (!mal) return false
    for (i = 0; i < 60 && trocas.length < 6; i++) {
      x = px + Math.floor(Math.random() * 11) - 5
      y = py + Math.floor(Math.random() * 5) - 2
      z = pz + Math.floor(Math.random() * 11) - 5
      st = bst(l, x, y, z)
      if (!st || (st.isAir && st.isAir())) continue
      try { id = String(st.getBlock().builtInRegistryHolder().key().location()) } catch (e2) { continue }
      if (id.indexOf('lamp') >= 0 || id.indexOf('chest') >= 0 || id.indexOf('sign') >= 0) continue
      trocas.push([x, y, z, st])
      try { l.setBlock(new BP(x, y, z), mal, 3) } catch (e3) { }
    }
    if (!trocas.length) return false
    snd(l, p.x, p.y, p.z, 'minecraft:block.stone.break', 0.55, 0.5)
    snd(l, p.x, p.y, p.z, 'minecraft:entity.enderman.stare', 0.4, 0.7)
    later(60, function () {
      var q
      for (q = 0; q < trocas.length; q++) {
        try { l.setBlock(new BP(trocas[q][0], trocas[q][1], trocas[q][2]), trocas[q][3], 3) } catch (e4) { }
      }
    })
    H.stats.instavel++
    return true
  }

  // ===================== eventos novos (cooldown longo) ===================
  var SEW_WATER_FIX = null
  var LANTERN_FIX = null

  function waterState() {
    if (!SEW_WATER_FIX) { try { SEW_WATER_FIX = A.stateOfSpec('minecraft:water') } catch (e) { SEW_WATER_FIX = null } }
    return SEW_WATER_FIX
  }
  function lanternState() {
    if (!LANTERN_FIX) { try { LANTERN_FIX = A.stateOfSpec('minecraft:lantern') } catch (e) { LANTERN_FIX = null } }
    return LANTERN_FIX
  }
  function modH(a, b) { var r = a % b; return r < 0 ? r + b : r }
  var AIR_FIX = null
  function arState() {
    if (!AIR_FIX) { try { AIR_FIX = A.stateOfSpec('minecraft:air') } catch (e) { AIR_FIX = null } }
    return AIR_FIX
  }
  function inSewage(p) { return fOf(p.y) === -1 }
  function molhado(l, p) {
    var st = bst(l, Math.floor(p.x), Math.floor(p.y + 0.2), Math.floor(p.z))
    if (!st) return false
    var id = ''
    try { id = String(st.getBlock().builtInRegistryHolder().key().location()) } catch (e) { return false }
    return id.indexOf('water') >= 0
  }

  // ---------------------------------------------- calmaria (false calm) ----
  function calmaria(l, p) {
    var nm = nome(p)
    H.calmo[nm] = H.t + CALMO_TICKS
    var i
    for (i = 0; i < 3; i++) {
      later(i * 45, function () { snd(l, p.x, p.y, p.z, 'minecraft:block.note_block.chime', 0.3, 0.5) })
    }
    H.stats.calmaria++
    return true
  }

  // ---------------------------------------------- relogio (tick/tock) ------
  function relogio(l, p) {
    var i
    for (i = 0; i < 16; i++) {
      later(Math.floor(i * i * 0.5) + i * 3, (function (k) {
        return function () {
          snd(l, p.x, p.y + 0.5, p.z, 'minecraft:block.note_block.hat', 0.45, k % 2 === 0 ? 1.9 : 1.3)
        }
      })(i))
    }
    H.stats.relogio++
    return true
  }

  // ---------------------------------------------- respiro (silhueta) -------
  function respiro(l, p) {
    var dx = 0, dz = 1, look = null
    try { look = p.getLookAngle() } catch (e) { look = null }
    if (look) { dx = look.x; dz = look.z }
    var t = Math.sqrt(dx * dx + dz * dz)
    if (!t) { dx = 0; dz = 1; t = 1 }
    var i
    for (i = 0; i < 3; i++) {
      later(i * 26, (function (k) {
        return function () {
          snd(l, p.x - (dx / t) * 2.5, p.y + 0.4, p.z - (dz / t) * 2.5,
            'minecraft:entity.warden.ambient', 0.3 + k * 0.05, 0.55)
        }
      })(i))
    }
    H.stats.respiro++
    return true
  }

  // ---------------------------------------------- perseguicao (null chase) --
  function perseguicao(l, p) {
    var nm = nome(p)
    if (H.perseguindo[nm]) return false
    H.perseguindo[nm] = H.t + 420
    var i
    for (i = 0; i < 22; i++) {
      later(i * 9, (function (k) {
        return function () {
          snd(l, p.x - 4, p.y, p.z, 'minecraft:block.gravel.step', 0.85, 0.8 + k * 0.025)
          if (k % 4 === 0) snd(l, p.x, p.y, p.z, 'horror_element_mod:heart_beating', 0.55, 1.0 + k * 0.015)
        }
      })(i))
      if (i % 5 === 0) {
        later(i * 9, (function () {
          return function () {
            try { A.shiftOneWall(A.srvOf ? A.srvOf(l) : l.getServer(), l, p, 'close') } catch (e) { }
          }
        })())
      }
    }
    later(430, function () {
      H.perseguindo[nm] = 0
      snd(l, p.x, p.y, p.z, 'horror_element_mod:screamer', 0.6, 1.0)
    })
    H.stats.perseguicao++
    return true
  }

  // ---------------------------------------------- fita (tape hiss) --------
  function fita(l, p) {
    try { H.log.push('fita'); if (H.log.length > 400) H.log.splice(0, 200) } catch (eL) { }
    snd(l, p.x, p.y, p.z, 'minecraft:block.fire.ambient', 0.35, 0.55)
    snd(l, p.x, p.y, p.z, 'minecraft:ambient.cave', 0.3, 0.45)
    H.stats.fita++
    return true
  }

  // ---------------------------------------------- esgoto: pingos ----------
  function pingo(l, p) {
    if (H.silencio[nome(p)] && H.t < H.silencio[nome(p)]) return false
    var x = p.x + (Math.random() - 0.5) * 16
    var z = p.z + (Math.random() - 0.5) * 16
    snd(l, x, -18, z, 'minecraft:block.pointed_dripstone.drip_water', 0.5, 0.9)
    snd(l, x, -20, z, 'minecraft:block.water.ambient', 0.25, 0.7)
    return true
  }

  // ---------------------------------------------- agua que sobe -----------
  function aguasobe(l, p) {
    if (H.agua) return false
    var agua = waterState()
    if (!agua) return false
    var px = Math.floor(p.x)
    var pz = Math.floor(p.z)
    // salao do esgoto v3 tem 22 de largura: R=14 cobre o jogador e a volta.
    // yTop=-2 porque -1 e' o teto solido (nao ha o que inundar la).
    var R = 14
    var yTop = -2
    var y0 = -20
    var SUBIDA = 8          // 8 ticks por camada (~7,5 s para encher)
    var DESCIDA = 6         // 6 ticks por camada
    var est = { x: px, z: pz, porCamada: {}, total: 0 }
    H.agua = est
    var camadas = []
    var y
    for (y = y0; y <= yTop; y++) camadas.push(y)
    var n = camadas.length
    var i
    for (i = 0; i < n; i++) {
      later(i * SUBIDA, (function (yy) {
        return function () {
          var x, z, st
          var marcas = []
          for (x = px - R; x <= px + R; x++) {
            for (z = pz - R; z <= pz + R; z++) {
              st = bst(l, x, yy, z)
              if (!st || !(st.isAir && st.isAir())) continue
              marcas.push([x, z])
              try { l.setBlock(new BP(x, yy, z), agua, 3) } catch (e) { }
            }
          }
          est.porCamada[yy] = marcas
          est.total += marcas.length
          snd(l, px, yy, pz, 'minecraft:item.bucket.empty', 0.6, 0.5 + (yy - y0) * 0.02)
        }
      })(camadas[i]))
    }
    // 1 minuto cheio, depois desce camada por camada, de cima para baixo
    later(n * SUBIDA + CHEIA_TICKS, function () {
      if (H.agua !== est) return
      var k
      for (k = 0; k < n; k++) {
        later(k * DESCIDA, (function (yy) {
          return function () {
            var marcas = est.porCamada[yy] || []
            var ar = arState()
            var q
            if (!ar) return
            for (q = 0; q < marcas.length; q++) {
              try { l.setBlock(new BP(marcas[q][0], yy, marcas[q][1]), ar, 3) } catch (e) { }
            }
            snd(l, px, yy, pz, 'minecraft:block.water.ambient', 0.4, 0.6)
          }
        })(camadas[n - 1 - k]))
      }
      later(n * DESCIDA + 40, function () {
        snd(l, px, y0, pz, 'minecraft:item.bucket.fill', 0.8, 0.45)
        if (H.agua === est) H.agua = null
      })
    })
    H.stats.aguasobe++
    return true
  }

  // ---------------------------------------------- nadar no escuro ---------
  function nadarEscuro(l, p) {
    // Guarda o estado REAL de cada lanterna e restaura com ele: nao depende de
    // stateOfSpec (que pode nao existir) e preserva 'hanging' em jogo.
    var arL = arState()
    if (!arL) return false
    var px = Math.floor(p.x), pz = Math.floor(p.z)
    var x, y, z, st, id
    var apagadas = []
    for (x = px - 8; x <= px + 8; x++) {
      for (z = pz - 8; z <= pz + 8; z++) {
        for (y = -22; y <= -1; y++) {
          st = bst(l, x, y, z)
          if (!st || (st.isAir && st.isAir())) continue
          try { id = String(st.getBlock().builtInRegistryHolder().key().location()) }
          catch (e) {
            try { id = String(st.getBlock().id) } catch (e2) { continue }
          }
          if (id.indexOf('minecraft:lantern') !== 0) continue
          apagadas.push([x, y, z, st])
          try { l.setBlock(new BP(x, y, z), arL, 3) } catch (e3) { }
        }
      }
    }
    if (!apagadas.length) return false
    later(360, function () {
      var q
      for (q = 0; q < apagadas.length; q++) {
        try { l.setBlock(new BP(apagadas[q][0], apagadas[q][1], apagadas[q][2]), apagadas[q][3], 3) } catch (e4) { }
      }
    })
    H.stats.nadarEscuro++
    return true
  }

  // ---------------------------------------------- correnteza --------------
  function correnteza(l, p) {
    var nm = nome(p)
    if (H.corr[nm]) return false
    H.corr[nm] = true
    var dir = Math.random() < 0.5 ? 1 : -1
    var i
    for (i = 0; i < 30; i++) {
      later(i * 2, (function () {
        return function () {
          var bx = Math.floor(p.x), bz = Math.floor(p.z)
          // esgoto v3: o corredor aberto e' o salao de 22. Empurra no eixo
          // que tem espaco livre a frente (a malha de 12 nao existe mais).
          var livreX = !A.sewWallAt(bx + 3 * dir, bz)
          var nx = livreX ? p.x + dir * 0.55 : p.x
          var nz = livreX ? p.z : p.z + dir * 0.55
          if (!ar(l, Math.floor(nx), Math.floor(p.y), Math.floor(nz))) return
          if (!ar(l, Math.floor(nx), Math.floor(p.y) + 1, Math.floor(nz))) return
          try { p.teleportTo(nx, p.y, nz) } catch (e) { }
        }
      })())
    }
    later(64, function () { H.corr[nm] = false })
    H.stats.correnteza++
    return true
  }

  // ---------------------------------------------- welcome back ------------
  function placaLivre(l, p, l1, l2, l3, l4, cor) {
    var s = srv(l)
    if (!s) return false
    var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)
    if (!ar(l, x, y, z) || !solido(l, x, y - 1, z)) return false
    cmd(s, 'execute in ' + DMZ_DIM + ' run setblock ' + x + ' ' + y + ' ' + z + ' minecraft:oak_sign')
    cmd(s, 'execute in ' + DMZ_DIM + ' run data merge block ' + x + ' ' + y + ' ' + z +
      ' {front_text:{color:"' + (cor || 'dark_red') + '",has_glowing_text:1b,messages:[' +
      j1(l1) + ',' + j1(l2) + ',' + j1(l3) + ',' + j1(l4) + ']}}')
    return true
  }

  function boasVindas(l, p) {
    var nm = nome(p)
    var m = H.mortes[nm]
    if (!m) return false
    if (!cdOk('voltar_' + nm, EV_CD.voltar)) return false
    var ok = placaLivre(l, p, 'Bem-vindo de volta', corta(nomeFake(p), 15),
      'voce morreu no', 'dia ' + m.dia)
    if (!ok) return false
    delete H.mortes[nm]
    snd(l, p.x, p.y, p.z, 'horror_element_mod:heart_beating', 0.5, 0.8)
    try { p.tell(Text.literal('§8O labirinto notou que voce voltou.')) } catch (e) { }
    H.stats.voltar++
    return true
  }

  // ---------------------------------------------- apaga a luz sem fonte ---
  // Andar 7 tem `minecraft:light` no teto; `escuro` remove os blocos num raio
  // e devolve 10 s depois. E' o unico jeito de escurecer um andar sem tocha.
  function apagaLuz(l, p, f) {
    var y = f * CFG.fpitch + CFG.plate + (CFG.lightY || 6)
    var px = Math.floor(p.x), pz = Math.floor(p.z)
    var apagadas = []
    var x, z, st, id
    for (x = px - 10; x <= px + 10; x++) {
      for (z = pz - 10; z <= pz + 10; z++) {
        st = bst(l, x, y, z)
        if (!st) continue
        try { id = String(st.getBlock().builtInRegistryHolder().key().location()) } catch (e) { continue }
        if (id !== 'minecraft:light') continue
        apagadas.push([x, y, z, st])
        try { l.setBlock(new BP(x, y, z), airState(), 3) } catch (e2) { }
      }
    }
    if (!apagadas.length) return false
    later(200, function () {
      var q
      for (q = 0; q < apagadas.length; q++) {
        try { l.setBlock(new BP(apagadas[q][0], apagadas[q][1], apagadas[q][2]), apagadas[q][3], 3) } catch (e3) { }
      }
    })
    H.stats.escuridao++
    return true
  }

  // ---------------------------------------------- silencio (sem som) ------
  function silencio(l, p) {
    var nm = nome(p)
    H.silencio[nm] = H.t + 200
    snd(l, p.x, p.y, p.z, 'minecraft:block.note_block.chime', 0.18, 0.4)
    try { p.tell(Text.literal('\u00a78...')) } catch (e) { }
    H.stats.silencio++
    return true
  }

  // ---------------------------------------------- placa fantasma ----------
  // Placa em branco nasce aos pes do jogador e ganha texto 3 s depois: o
  // susto e' a mudanca, nao a placa. Mesmo data merge de placaLivre.
  function fantasma(l, p) {
    var s = srv(l)
    if (!s) return false
    var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)
    if (!ar(l, x, y, z) || !solido(l, x, y - 1, z)) return false
    cmd(s, 'execute in ' + DMZ_DIM + ' run setblock ' + x + ' ' + y + ' ' + z + ' minecraft:oak_sign')
    cmd(s, 'execute in ' + DMZ_DIM + ' run data merge block ' + x + ' ' + y + ' ' + z +
      ' {front_text:{color:"black",has_glowing_text:0b,messages:["","","",""]}}')
    later(60, function () {
      cmd(s, 'execute in ' + DMZ_DIM + ' run data merge block ' + x + ' ' + y + ' ' + z +
        ' {front_text:{color:"dark_red",has_glowing_text:1b,messages:[' +
        j1('voce nao') + ',' + j1('esta sozinho') + ',"",""]}}')
      snd(l, x, y, z, 'minecraft:block.wood.break', 0.45, 0.6)
    })
    // a placa nao fica no mundo: some 12 s depois (o susto e' a mudanca)
    later(240, function () {
      try {
        var st = bst(l, x, y, z)
        var id = st ? String(st.getBlock().builtInRegistryHolder().key().location()) : ''
        if (id.indexOf('sign') >= 0) l.setBlock(new BP(x, y, z), arState(), 3)
      } catch (eR) { }
    })
    H.stats.fantasma++
    return true
  }

  // ---------------------------------------------- night vision falha ------
  function cegueira(l, p) {
    var s = srv(l)
    if (!s) return false
    cmd(s, 'effect give ' + nome(p) + ' minecraft:night_vision 8 0 true')
    later(80, function () {
      // blindness escurece sem apagar uma night vision que o jogador ja tinha
      cmd(s, 'effect give ' + nome(p) + ' minecraft:blindness 2 0 true')
      snd(l, p.x, p.y, p.z, 'minecraft:entity.vex.charge', 0.6, 0.8)
    })
    H.stats.cegueira++
    return true
  }

  // ---------------------------------------------- enchente avisada --------
  // O esgoto ja tem `aguasobe`; aqui ele ganha aviso e cooldown curto para
  // a agua subir de forma recorrente em vez de uma vez por sessao.
  function enchente(l, p) {
    if (H.agua) return false
    if (!waterState()) return false
    if (!cdOk('enchente_' + nome(p), EV_CD.enchente)) return false
    later(100, function () {
      try {
        if (!aguasobe(l, p)) return
        snd(l, p.x, p.y, p.z, 'minecraft:block.bell.resonate', 0.9, 0.6)
        try { p.tell(Text.literal('\u00a73A agua esta subindo.')) } catch (e) { }
        H.stats.enchente++
      } catch (e2) { }
    })
    return true
  }

  // ------------------------------------------------------- 8. sustos leves ---
  function susto(nomeEv, l, p, f) {
    // silencio: enquanto ativo, os eventos SONOROS nao disparam. O proprio
    // evento `silencio` passa, senao ele se bloquearia.
    if (nomeEv !== 'silencio' && H.silencio[nome(p)] && H.t < H.silencio[nome(p)]) {
      if (nomeEv === 'foot' || nomeEv === 'heart' || nomeEv === 'voz' || nomeEv === 'kids' ||
          nomeEv === 'janela' || nomeEv === 'gaoler' || nomeEv === 'pingo' || nomeEv === 'amb') return
    }
    H.stats.eventos++
    try {
      H.log.push(nomeEv)
      if (H.log.length > 400) H.log.splice(0, 200)
    } catch (e) { }
    if (nomeEv === 'foot') { passoAtras(l, p); return }
    if (nomeEv === 'sono') { dormirTeleporte(l, p); return }
    if (nomeEv === 'amb') {
      if (H.silencio[nome(p)] && H.t < H.silencio[nome(p)]) return
      snd(l, p.x + (Math.random() - 0.5) * 26, p.y, p.z + (Math.random() - 0.5) * 26, 'minecraft:ambient.cave', 0.7, 0.9)
      return
    }
    if (nomeEv === 'kids') {
      snd(l, p.x + 6, p.y, p.z + 6, 'horror_element_mod:kids_laughing', 0.7, 0.85)
      H.stats.kids++
      return
    }
    if (nomeEv === 'heart') {
      snd(l, p.x, p.y, p.z, 'horror_element_mod:heart_beating', 0.55, 1.0)
      H.stats.coracao++
      return
    }
    if (nomeEv === 'voz') {
      snd(l, p.x + 3, p.y, p.z - 3, 'discerning_the_eldritch:insanity_voices', 0.6, 0.8)
      H.stats.voz++
      return
    }
    if (nomeEv === 'janela') {
      snd(l, p.x - 4, p.y, p.z, 'horror_element_mod:window1', 0.8, 0.9)
      H.stats.janela++
      return
    }
    if (nomeEv === 'cego') {
      cmd(srv(l), 'effect give ' + nome(p) + ' minecraft:blindness 1 0 true')
      snd(l, p.x, p.y, p.z, 'minecraft:entity.vex.charge', 0.7, 0.8)
      H.stats.cego++
      return
    }
    if (nomeEv === 'escuro') {
      if (f === (CFG.lightFloor || 6)) { apagaLuz(l, p, f); return }
      andar4Reage(l, p, f); return
    }
    if (nomeEv === 'gaoler') {
      var i
      for (i = 0; i < 4; i++) {
        later(i * 8, (function (dd) {
          return function () { snd(l, p.x - dd, p.y, p.z, 'discerning_the_eldritch:entity.gaoler.step', 0.8, 0.9) }
        })(8 - i * 1.6))
      }
      H.stats.gaoler++
      return
    }
    if (nomeEv === 'repaint') {
      var rooms = null
      try { rooms = A.roomsNear(Math.floor(p.x), Math.floor(p.z), f) } catch (e) { rooms = null }
      if (!rooms) return
      var i2, r
      for (i2 = 0; i2 < rooms.length; i2++) {
        r = rooms[i2]
        if (!r || r.id !== 'museu') continue
        if (!A.inRoom(rooms, Math.floor(p.x), Math.floor(p.z))) continue
        if (!cdOk('repaint_' + nome(p), REPAINT_GAP)) return
        var q = repintarMuseu(l, r, f)
        if (q > 0) snd(l, p.x, p.y, p.z, 'minecraft:block.wood.break', 0.4, 0.6)
        return
      }
      return
    }
    if (nomeEv === 'desaba') { if (desabar(l, p, f)) snd(l, p.x, p.y, p.z, 'minecraft:entity.generic.explode', 0.5, 0.5); return }
    if (nomeEv === 'texto') { textoCorrompido(l, p); return }
    if (nomeEv === 'calmaria') { calmaria(l, p); return }
    if (nomeEv === 'relogio') { relogio(l, p); return }
    if (nomeEv === 'respiro') { respiro(l, p); return }
    if (nomeEv === 'perseguicao') { perseguicao(l, p); return }
    if (nomeEv === 'fita') { fita(l, p); return }
    if (nomeEv === 'pingo') { pingo(l, p); return }
    if (nomeEv === 'aguasobe') { aguasobe(l, p); return }
    if (nomeEv === 'silencio') { silencio(l, p); return }
    if (nomeEv === 'fantasma') { fantasma(l, p); return }
    if (nomeEv === 'cegueira') { cegueira(l, p); return }
    if (nomeEv === 'enchente') { enchente(l, p); return }
    if (nomeEv === 'nadarEscuro') { nadarEscuro(l, p); return }
    if (nomeEv === 'correnteza') { correnteza(l, p); return }
    if (nomeEv === 'voltar') { boasVindas(l, p); return }
    if (nomeEv === 'instavel') { instabilidade(l, p); return }
    if (nomeEv === 'lampada') { lampadaEstoura(l, p, f); return }
    if (nomeEv === 'placa') { placa(l, p); return }
    if (nomeEv === 'falsa') { entradaFalsa(l); return }
    if (nomeEv === 'separar') { separarPorAndar(l, p, f); return }
    if (nomeEv === 'refaz') {
      if (!cdOk('refaz_' + nome(p), REFAZ_GAP)) return
      var n = A.remodelAt(p, 4)
      H.stats.refaz++
      if (n > 0) {
        snd(l, p.x, p.y, p.z, 'minecraft:block.deepslate.break', 1.0, 0.5)
        try { p.tell(Text.literal('§8o labirinto esta se refazendo.')) } catch (e) { }
      }
      return
    }
  }

  // ------------------------------------------------------------ diretor ----
  // ---- setores por distancia da entrada (base da expedicao) --------------
  var BASE_X = 215.5
  var BASE_Z = 215.5

  function setorDe(p) {
    var dx = p.x - BASE_X
    var dz = p.z - BASE_Z
    var d = Math.sqrt(dx * dx + dz * dz)
    if (d < 128) return 0        // acampamento: quase nada acontece
    if (d < 512) return 1        // normal
    if (d < 1500) return 2       // hostil
    return 3                     // fundo: tensao maxima
  }

  function poolDe(f, setor) {
    var pool = ['foot', 'foot', 'amb', 'amb']
    if (f === 0) { pool.push('kids', 'foot', 'separar', 'relogio', 'fita'); }
    if (f === 1) { pool.push('heart', 'repaint', 'repaint', 'kids', 'amb', 'instavel', 'relogio', 'respiro'); }
    if (f === 2) { pool.push('janela', 'cego', 'repaint', 'heart', 'separar', 'texto', 'respiro', 'calmaria', 'silencio', 'fantasma', 'cegueira'); }
    if (f === 3) { pool.push('escuro', 'voz', 'gaoler', 'escuro', 'cego', 'texto', 'instavel', 'respiro', 'calmaria', 'perseguicao'); }
    if (f === 4) { pool.push('refaz', 'respiro', 'calmaria'); }
    if (f === 4) { pool.push('voz', 'amb', 'foot', 'janela'); }
    if (f === 5) { pool.push('desaba', 'desaba', 'foot', 'heart', 'refaz', 'perseguicao'); }
    if (f >= 6) { pool.push('desaba', 'escuro', 'voz', 'heart', 'refaz', 'perseguicao', 'silencio', 'fantasma', 'cegueira'); }
    if (f === CFG.lampFloor) { pool.push('lampada', 'lampada'); }
    if (f === -1) {
      // ESGOTO tem pool proprio e NAO passa pela logica de setor: ela trocava
      // o pool inteiro por ['foot','amb','heart'], e correnteza/aguasobe/
      // nadarEscuro nunca podiam ser sorteados para quem estava no esgoto.
      return ['pingo', 'pingo', 'pingo', 'amb', 'nadarEscuro', 'correnteza', 'enchente', 'respiro']
    }
    // setores: perto da entrada o susto e raro e leve; longe, pesado
    if (setor === 0) {
      pool = ['foot', 'amb', 'amb', 'heart', 'foot']
    } else if (setor === 1) {
      pool.push('heart')
    } else if (setor === 2) {
      pool.push('desaba', 'voz', 'escuro', 'heart')
    } else {
      pool.push('desaba', 'desaba', 'escuro', 'voz', 'gaoler', 'refaz')
    }
    return pool
  }

  function diretor(server) {
    if (!H.on) return
    if (H.t % 20 !== 0) return
    if (!server) return
    var ps = players(server)
    var i, p, l, nm, f
    var gh = H.t
    for (i = 0; i < ps.length; i++) {
      p = ps[i]
      if (!p) continue
      try { l = p.level } catch (e) { continue }
      if (!isDream(l)) continue
      nm = nome(p)
      // dormir -> acordar longe
      var dormindo = false
      try { dormindo = p.isSleeping() } catch (e) { dormindo = false }
      if (H.dormindo[nm] === true && dormindo !== true) {
        if (dormirTeleporte(l, p)) {
          try { p.tell(Text.literal('§8Voce nao sabe onde esta.')) } catch (e) { }
        }
      }
      H.dormindo[nm] = dormindo

      f = fOf(p.y)
      try { visitaChunk(l, p) } catch (e) { console.error('[Horror] placa: ' + e) }
      // ambiencia do esgoto (pingos), independente do diretor de sustos
      if (f === -1 && gh % 200 === 0) { try { pingo(l, p) } catch (e) { } }
      // "welcome back": entrou na dimensao com uma morte pendente
      try {
        var dimAgora = String(l.dimension)
        if (H.dim[nm] !== dimAgora) {
          H.dim[nm] = dimAgora
          boasVindas(l, p)
        }
      } catch (e) { }
      // parado ha 30 s -> chiado de fita
      try {
        var px0 = Math.floor(p.x), pz0 = Math.floor(p.z), py0 = Math.floor(p.y)
        var ult = H.pos[nm]
        if (!ult || ult[0] !== px0 || ult[1] !== py0 || ult[2] !== pz0) {
          H.pos[nm] = [px0, py0, pz0]
          H.parado[nm] = 0
        } else {
          H.parado[nm] = (H.parado[nm] | 0) + 20
          if (H.parado[nm] >= 600 && cdOk('fita_' + nm, EV_CD.fita)) fita(l, p)
        }
      } catch (e) { }
      // calmaria: nada acontece com esse jogador por 3 min
      if (H.t < (H.calmo[nm] || 0)) continue
      var prox = H.proximo[nm] || 0
      if (H.t < prox) continue
      // sem spam: 1.5-3.5 min por jogador, e nunca dois eventos em 45 s no servidor
      var base = EV_MIN + Math.floor(Math.random() * (EV_MAX - EV_MIN))
      var setorAgora = H.setor[nm] || 0
      if (setorAgora === 0) base = Math.floor(base * 1.5)
      if (setorAgora === 2) base = Math.floor(base * 0.85)
      if (setorAgora === 3) base = Math.floor(base * 0.7)
      H.proximo[nm] = H.t + base
      var setor = setorDe(p)
      H.setor[nm] = setor
      if (H.t < (H.proxGlobal || 0)) { H.proximo[nm] = H.t + 200; continue }
      H.proxGlobal = H.t + GAP_GLOBAL
      var pool = poolDe(f, setor)
      var ev = pool[Math.floor(Math.random() * pool.length)]
      try { susto(ev, l, p, f) } catch (e) { console.error('[Horror] ' + ev + ': ' + e) }
    }
    // expedicao falsa: evento GLOBAL de chat, entao tem timer proprio longo
    if (H.proxFalsa === 0) {
      H.proxFalsa = H.t + 2400 + Math.floor(Math.random() * 4800)      // 2-6 min
    } else if (H.t >= H.proxFalsa) {
      H.proxFalsa = H.t + FALSA_MIN + Math.floor(Math.random() * (FALSA_MAX - FALSA_MIN))
      var lvF = null
      for (i = 0; i < ps.length; i++) {
        if (ps[i] && isDream(ps[i].level)) { lvF = ps[i].level; break }
      }
      if (lvF) entradaFalsa(lvF)
    }

  }

  function rodaJobs() {
    if (!H.jobs.length) return
    var keep = []
    var i, j
    var fila = H.jobs
    H.jobs = []                    // jobs agendados DENTRO de um job vao para ca
    for (i = 0; i < fila.length; i++) {
      j = fila[i]
      if (H.t >= j.at) {
        try { j.fn() } catch (e) { console.error('[Horror] job: ' + e) }
      } else keep.push(j)
    }
    H.jobs = keep.concat(H.jobs)
  }

  // ----------------------------------------------------------- comandos -----
  function msg(ctx, s) {
    try {
      var p = ctx.source.player
      if (p) p.tell(Text.literal(s))
      else ctx.source.sendSuccess(function () { return Text.literal(s) }, false)
    } catch (e) { }
  }

  function statusCmd(ctx) {
    var s = H.stats
    msg(ctx, '§5Horror §7| §f' + (H.on ? 'ligado' : 'desligado') + ' §7| t=' + H.t + ' jobs=' + H.jobs.length)
    msg(ctx, '§7passos §f' + s.foot + ' §7tocha §f' + s.torch + ' §7desaba §f' + s.collapse +
      ' §7sono §f' + s.sleep + ' §7quadros §f' + s.repaint +
      ' §7andar4 §f' + s.react4)
    msg(ctx, '§7eventos §f' + s.eventos + ' §7lampadas §f' + s.lampada + ' §7setor §f' + JSON.stringify(H.setor))
    msg(ctx, '§7placas §f' + s.placa + ' §7expedicao falsa §f' + s.falsa + ' §7separar §f' + s.separar + ' §7refaz §f' + s.refaz)
    msg(ctx, '§7calmaria §f' + s.calmaria + ' §7relogio §f' + s.relogio + ' §7respiro §f' + s.respiro +
      ' §7perseguicao §f' + s.perseguicao + ' §7fita §f' + s.fita)
    msg(ctx, '§7voltar §f' + s.voltar + ' §7aguasobe §f' + s.aguasobe + ' §7nadarEscuro §f' + s.nadarEscuro +
      ' §7correnteza §f' + s.correnteza + ' §7kids §f' + s.kids + ' §7voz §f' + s.voz + ' §7gaoler §f' + s.gaoler)
    return 1
  }

  function servidorDo(ctx) {
    var s = null
    try { s = ctx.source.getServer() } catch (e) { s = null }
    if (!s) {
      try { s = ctx.source.player.level.getServer() } catch (e2) { s = null }
    }
    return s
  }

  function jogadoresOnline(s) {
    var out = []
    var l = null
    try { l = s.getPlayerList() } catch (e) { l = null }
    if (!l) return out
    var i
    if (l.size && l.get) {
      for (i = 0; i < l.size(); i++) {
        var p = l.get(i)
        if (p) out.push(p)
      }
      return out
    }
    var pl = null
    try { pl = l.getPlayers ? l.getPlayers() : null } catch (e2) { pl = null }
    if (pl && pl.iterator) {
      var it = pl.iterator()
      while (it.hasNext()) {
        var q = it.next()
        if (q) out.push(q)
      }
    }
    return out
  }

  function testCmd(ctx, ev) {
    try {
      return testCmd2(ctx, ev)
    } catch (e) {
      msg(ctx, '§cerro: ' + e)
      return 0
    }
  }

  function testCmd2(ctx, ev) {
    var src = null
    try { src = ctx.source.player } catch (e) { src = null }
    var alvo = null
    try { alvo = String(ctx.getArgument('alvo', Java.loadClass('java.lang.String'))) } catch (e) { alvo = null }
    var s = servidorDo(ctx)

    // sem alvo: quem executou
    if (!alvo) {
      if (!src) { msg(ctx, '§cUse em jogo ou passe o nick: /horror test ' + ev + ' <jogador|@a>'); return 0 }
      if (!isDream(src.level)) { msg(ctx, '§cVoce nao esta no DreamMaze'); return 0 }
      susto(ev, src.level, src, fOf(src.y))
      msg(ctx, '§5Evento: §f' + ev)
      return 1
    }

    var lista = []
    var i
    if (alvo === '@a' || alvo === '@e') {
      var todos = jogadoresOnline(s)
      for (i = 0; i < todos.length; i++) {
        var sp = todos[i]
        if (sp && isDream(sp.level)) lista.push(sp)
      }
      if (!lista.length) { msg(ctx, '§cNinguem no DreamMaze agora'); return 0 }
    } else {
      // NAO usar server.getPlayer(String): em 1.21 esse metodo e' getPlayer(UUID)
      // e o nick vira "UUID string must be 32 or 36 characters". Resolve pela
      // lista de jogadores (exato e depois prefixo).
      var p = null
      var todos2 = jogadoresOnline(s)
      for (i = 0; i < todos2.length; i++) {
        if (nome(todos2[i]).toLowerCase() === alvo.toLowerCase()) { p = todos2[i]; break }
      }
      if (!p) {
        for (i = 0; i < todos2.length; i++) {
          if (nome(todos2[i]).toLowerCase().indexOf(alvo.toLowerCase()) === 0) { p = todos2[i]; break }
        }
      }
      if (!p) { msg(ctx, '§cJogador nao encontrado: ' + alvo); return 0 }
      if (!isDream(p.level)) { msg(ctx, '§c' + nome(p) + ' nao esta no DreamMaze'); return 0 }
      lista.push(p)
    }

    var feitos = 0
    for (i = 0; i < lista.length; i++) {
      var alvoP = lista[i]
      try {
        susto(ev, alvoP.level, alvoP, fOf(alvoP.y))
        feitos++
        try { alvoP.tell(Text.literal('§8...')) } catch (e) { }
      } catch (e2) { }
    }
    msg(ctx, '§5Evento §f' + ev + ' §5em §f' + feitos + ' jogador(es)')
    return feitos ? 1 : 0
  }

  var Commands = Java.loadClass('net.minecraft.commands.Commands')
  var StrArg = Java.loadClass('com.mojang.brigadier.arguments.StringArgumentType')

  // ordem por CATEGORIA (som -> visual -> estrutura -> esgoto -> meta)
  var CATEGORIAS = [
    ['SOM', ['foot', 'heart', 'voz', 'kids', 'janela', 'pingo', 'amb', 'gaoler', 'silencio']],
    ['VISUAL', ['cego', 'escuro', 'texto', 'instavel', 'lampada', 'placa', 'falsa', 'fantasma', 'cegueira']],
    ['ESTRUTURA', ['desaba', 'repaint', 'separar', 'refaz', 'perseguicao', 'fita']],
    ['ESGOTO', ['aguasobe', 'nadarEscuro', 'correnteza', 'respiro', 'enchente']],
    ['META', ['calmaria', 'relogio', 'voltar', 'sono']]
  ]

  function listCmd(ctx) {
    msg(ctx, '§5Eventos de horror (§7' + EVENTOS_TESTE.length + '§5):')
    for (var ci = 0; ci < CATEGORIAS.length; ci++) {
      msg(ctx, '§7' + CATEGORIAS[ci][0] + '§8: §f' + CATEGORIAS[ci][1].join(', '))
    }
    msg(ctx, '§8/horror test <evento> [jogador|@a]')
    return 1
  }

  var EVENTOS_TESTE = ['foot', 'kids', 'heart', 'voz', 'janela', 'cego', 'gaoler', 'escuro',
    'desaba', 'repaint', 'calmaria', 'relogio', 'respiro', 'perseguicao', 'fita', 'pingo',
    'aguasobe', 'nadarEscuro', 'correnteza', 'voltar', 'texto', 'instavel', 'lampada',
    'placa', 'falsa', 'separar', 'refaz', 'sono', 'amb', 'silencio', 'fantasma', 'cegueira', 'enchente']

  // /horror test <evento> [alvo]   -- alvo = nick ou @a
  function montaTeste(C) {
    var no = C.literal('test')
    var i
    for (i = 0; i < EVENTOS_TESTE.length; i++) {
      (function (ev) {
        var argAlvo = Commands.argument('alvo', StrArg.word())
        // tab-completion e' opcional: se a API nao existir, o comando ainda
        // registra (perder o /horror inteiro por causa de sugestao seria pior)
        try {
          argAlvo = argAlvo.suggests(function (ctx, b) {
            try {
              var ss = servidorDo(ctx)
              var tt = jogadoresOnline(ss)
              for (var q = 0; q < tt.length; q++) b.suggest(nome(tt[q]))
              b.suggest('@a')
            } catch (esg) { }
            return b.buildFuture()
          })
        } catch (eSug) { }
        no.then(C.literal(ev)
          .executes(function (ctx) { return testCmd(ctx, ev) })
          .then(argAlvo.executes(function (ctx) { return testCmd(ctx, ev) })))
      })(EVENTOS_TESTE[i])
    }
    return no
  }

  ServerEvents.commandRegistry(function (event) {
    var C = event.commands
    event.register(
      C.literal('horror')
        .requires(function (src) { return src.hasPermission(2) })
        .executes(function (ctx) { return statusCmd(ctx) })
        .then(C.literal('on').executes(function (ctx) { H.on = true; msg(ctx, '§5Terror: LIGADO'); return 1 }))
        .then(C.literal('off').executes(function (ctx) { H.on = false; msg(ctx, '§5Terror: DESLIGADO'); return 1 }))
        .then(C.literal('status').executes(function (ctx) { return statusCmd(ctx) }))
        .then(C.literal('list').executes(function (ctx) { return listCmd(ctx) }))
        .then(montaTeste(C))
    )
  })

  // ------------------------------------------------------------- eventos ----
  // morte no labirinto fica anotada: o proximo "welcome back" usa a data
  var DeathEvent = Java.loadClass('net.neoforged.neoforge.event.entity.living.LivingDeathEvent')
  NativeEvents.onEvent(DeathEvent, function (event) {
    try {
      var ent = event.getEntity()
      if (!ent || !isDream(ent.level)) return
      var nm = nome(ent)
      var dia = 0
      try { dia = Math.floor(ent.level.getDayTime() / 24000) } catch (e) { }
      H.mortes[nm] = { dia: dia }
    } catch (e) { }
  })

  var PlaceEvent = Java.loadClass('net.neoforged.neoforge.event.level.BlockEvent$EntityPlaceEvent')
  NativeEvents.onEvent(PlaceEvent, function (event) {
    try {
      var l = event.getLevel()
      if (!isDream(l)) return
      var st = event.getPlacedBlock()
      var id = ''
      try { id = String(st.getBlock().builtInRegistryHolder().key().location()) } catch (e) { return }
      if (id.indexOf('torch') < 0 && id.indexOf('lantern') < 0) return
      if (Math.random() > 0.25) return                          // 25% das tochas
      var quem = null
      try { quem = event.getEntity() } catch (e) { quem = null }
      if (!cdOk('tocha_' + (quem ? nome(quem) : 'servidor'), TOCHA_GAP)) return
      var pos = event.getPos()
      agendarApagarTocha(l, pos.getX(), pos.getY(), pos.getZ(), null)
    } catch (e) { }
  })

  ServerEvents.tick(function (event) {
    H.t++
    try { rodaJobs() } catch (e) { console.error('[Horror] jobs: ' + e) }
    try { diretor(event.server) } catch (e) { console.error('[Horror] diretor: ' + e) }
  })

  H.blocoDeFundo = blocoDeFundo
  H.evCd = EV_CD
  H.test = susto          // usado pelos testes automatizados
  H.testCmd = testCmd
  H.eventosTeste = EVENTOS_TESTE
  H.categorias = CATEGORIAS

  console.info('[Horror] carregado — /horror on|off|status|test <evento>')

})()
