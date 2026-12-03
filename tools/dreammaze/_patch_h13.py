import io

p = 'horror.js'
s = io.open(p, encoding='utf-8').read()


def troca(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:70])
    s = s.replace(a, b)


# ============================================================ 1) constantes ==
troca("  var TOCHA_GAP = 1200        // 1 tocha por minuto no maximo",
"""  var TOCHA_GAP = 1200        // 1 tocha por minuto no maximo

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
    pingo: 200            // ambiencia do esgoto (nao e susto)
  }
  var CALMO_TICKS = 3600      // 3 min de silencio depois da calmaria
  var CHEIA_TICKS = 1200      // 1 min com a agua cheia""")

# =============================================================== 2) eventos ==
marca = "  // ------------------------------------------------------- 8. sustos leves ---"
assert s.count(marca) == 1

NOVOS = """  // ===================== eventos novos (cooldown longo) ===================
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
    snd(l, p.x, p.y, p.z, 'minecraft:block.fire.ambient', 0.35, 0.55)
    snd(l, p.x, p.y, p.z, 'minecraft:ambient.cave', 0.3, 0.45)
    H.stats.fita++
    return true
  }

  // ---------------------------------------------- esgoto: pingos ----------
  function pingo(l, p) {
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
    var R = 9
    var yTop = -1
    var y0 = -20
    H.agua = { list: [], x: px, z: pz }
    var list = H.agua.list
    var camadas = []
    var y
    for (y = y0; y <= yTop; y++) camadas.push(y)
    var i
    for (i = 0; i < camadas.length; i++) {
      later(i * 2, (function (yy) {
        return function () {
          var x, z, st
          for (x = px - R; x <= px + R; x++) {
            for (z = pz - R; z <= pz + R; z++) {
              st = bst(l, x, yy, z)
              if (!st || !(st.isAir && st.isAir())) continue
              list.push([x, yy, z])
              try { l.setBlock(new BP(x, yy, z), agua, 3) } catch (e) { }
            }
          }
          snd(l, px, yy, pz, 'minecraft:item.bucket.empty', 0.6, 0.5 + yy * 0.01)
        }
      })(camadas[i]))
    }
    later(camadas.length * 2 + CHEIA_TICKS, function () {
      var q
      for (q = 0; q < list.length; q++) {
        try { l.setBlock(new BP(list[q][0], list[q][1], list[q][2]), AIR, 3) } catch (e) { }
      }
      snd(l, px, y0, pz, 'minecraft:item.bucket.fill', 0.8, 0.45)
      H.agua = null
    })
    H.stats.aguasobe++
    return true
  }

  // ---------------------------------------------- nadar no escuro ---------
  function nadarEscuro(l, p) {
    var lant = lanternState()
    if (!lant) return false
    var px = Math.floor(p.x), pz = Math.floor(p.z)
    var x, y, z, st, id
    var apagadas = []
    for (x = px - 8; x <= px + 8; x++) {
      for (z = pz - 8; z <= pz + 8; z++) {
        for (y = -22; y <= -1; y++) {
          st = bst(l, x, y, z)
          if (!st) continue
          try { id = String(st.getBlock().builtInRegistryHolder().key().location()) } catch (e) { continue }
          if (id !== 'minecraft:lantern') continue
          apagadas.push([x, y, z])
          try { l.setBlock(new BP(x, y, z), AIR, 3) } catch (e2) { }
        }
      }
    }
    if (!apagadas.length) return false
    later(360, function () {
      var q
      for (q = 0; q < apagadas.length; q++) {
        try { l.setBlock(new BP(apagadas[q][0], apagadas[q][1], apagadas[q][2]), lant, 3) } catch (e3) { }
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
          var canalZ = mod(bx, 12) >= 4 && mod(bx, 12) <= 6
          var nx = canalZ ? p.x : p.x + dir * 0.55
          var nz = canalZ ? p.z + dir * 0.55 : p.z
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

""" + marca
s = s.replace(marca, NOVOS)

# ============================================================ 3) despacho ===
troca("    if (nomeEv === 'texto') { textoCorrompido(l, p); return }",
"""    if (nomeEv === 'texto') { textoCorrompido(l, p); return }
    if (nomeEv === 'calmaria') { calmaria(l, p); return }
    if (nomeEv === 'relogio') { relogio(l, p); return }
    if (nomeEv === 'respiro') { respiro(l, p); return }
    if (nomeEv === 'perseguicao') { perseguicao(l, p); return }
    if (nomeEv === 'fita') { fita(l, p); return }
    if (nomeEv === 'pingo') { pingo(l, p); return }
    if (nomeEv === 'aguasobe') { aguasobe(l, p); return }
    if (nomeEv === 'nadarEscuro') { nadarEscuro(l, p); return }
    if (nomeEv === 'correnteza') { correnteza(l, p); return }
    if (nomeEv === 'voltar') { boasVindas(l, p); return }""")

# ============================================================== 4) pools ====
troca("    if (f === 0) { pool.push('kids', 'foot', 'separar'); }",
      "    if (f === 0) { pool.push('kids', 'foot', 'separar', 'relogio', 'fita'); }")
troca("    if (f === 1) { pool.push('heart', 'repaint', 'repaint', 'kids', 'amb', 'instavel'); }",
      "    if (f === 1) { pool.push('heart', 'repaint', 'repaint', 'kids', 'amb', 'instavel', 'relogio', 'respiro'); }")
troca("    if (f === 2) { pool.push('janela', 'cego', 'repaint', 'heart', 'separar', 'texto'); }",
      "    if (f === 2) { pool.push('janela', 'cego', 'repaint', 'heart', 'separar', 'texto', 'respiro', 'calmaria'); }")
troca("    if (f === 3) { pool.push('escuro', 'voz', 'gaoler', 'escuro', 'cego', 'texto', 'instavel'); }",
      "    if (f === 3) { pool.push('escuro', 'voz', 'gaoler', 'escuro', 'cego', 'texto', 'instavel', 'respiro', 'calmaria'); }")
troca("    if (f === 4) { pool.push('refaz'); }",
      "    if (f === 4) { pool.push('refaz', 'respiro', 'calmaria'); }")

marca2 = "    if (f === CFG.lampFloor) { pool.push('lampada', 'lampada'); }"
assert s.count(marca2) == 1
s = s.replace(marca2, marca2 + """
    if (f === -1) {                       // esgoto tem pool proprio
      pool = ['pingo', 'pingo', 'pingo', 'amb', 'nadarEscuro', 'correnteza', 'aguasobe', 'respiro']
    }""")

# ============================================== 5) diretor: calmaria/parado =
troca("""      f = fOf(p.y)
      try { visitaChunk(l, p) } catch (e) { console.error('[Horror] placa: ' + e) }""",
"""      f = fOf(p.y)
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
      if (H.t < (H.calmo[nm] || 0)) continue""")

troca("""    var ps = players(server)
    var i, p, l, nm, f""",
"""    var ps = players(server)
    var i, p, l, nm, f
    var gh = H.t""")

# ======================================================= 6) estado e stats ==
troca("    proxFalsa: 0,",
"""    proxFalsa: 0,
    calmo: {}, mortes: {}, dim: {}, pos: {}, parado: {}, perseguindo: {}, corr: {}, agua: null,""")
s = s.replace("texto: 0, instavel: 0,", "texto: 0, instavel: 0, calmaria: 0, relogio: 0, respiro: 0, perseguicao: 0, fita: 0, voltar: 0, aguasobe: 0, nadarEscuro: 0, correnteza: 0,")

# ==================================================== 7) morte registrada ==
troca("""  var PlaceEvent = Java.loadClass('net.neoforged.neoforge.event.level.BlockEvent$EntityPlaceEvent')""",
"""  // morte no labirinto fica anotada: o proximo "welcome back" usa a data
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

  var PlaceEvent = Java.loadClass('net.neoforged.neoforge.event.level.BlockEvent$EntityPlaceEvent')""")

# ========================================================= 8) comandos =====
troca("          .then(C.literal('texto').executes(function (ctx) { return testCmd(ctx, 'texto') }))",
"""          .then(C.literal('calmaria').executes(function (ctx) { return testCmd(ctx, 'calmaria') }))
          .then(C.literal('relogio').executes(function (ctx) { return testCmd(ctx, 'relogio') }))
          .then(C.literal('respiro').executes(function (ctx) { return testCmd(ctx, 'respiro') }))
          .then(C.literal('perseguicao').executes(function (ctx) { return testCmd(ctx, 'perseguicao') }))
          .then(C.literal('fita').executes(function (ctx) { return testCmd(ctx, 'fita') }))
          .then(C.literal('pingo').executes(function (ctx) { return testCmd(ctx, 'pingo') }))
          .then(C.literal('aguasobe').executes(function (ctx) { return testCmd(ctx, 'aguasobe') }))
          .then(C.literal('nadarEscuro').executes(function (ctx) { return testCmd(ctx, 'nadarEscuro') }))
          .then(C.literal('correnteza').executes(function (ctx) { return testCmd(ctx, 'correnteza') }))
          .then(C.literal('voltar').executes(function (ctx) { return testCmd(ctx, 'voltar') }))
          .then(C.literal('texto').executes(function (ctx) { return testCmd(ctx, 'texto') }))""")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('horror: 10 eventos novos com cooldown longo')
