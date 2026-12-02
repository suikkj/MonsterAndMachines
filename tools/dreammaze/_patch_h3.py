import io

p = 'horror.js'
s = io.open(p, encoding='utf-8').read()
antes = s

# ---------------------------------------------------------------- 1. helpers
old = "  function nome(p) { try { return String(p.username) } catch (e) { return String(p.getName().getString()) } }"
new = old + """

  // nome de exibicao = o do mod Fakename (PlayerEvent.NameFormat), nao o da conta
  function nomeFake(p) {
    var n = null
    try { n = p.getDisplayName() } catch (e) { n = null }
    if (n) {
      try {
        var t = n.getString()
        if (t) return String(t)
      } catch (e2) { }
      try { if (String(n)) return String(n) } catch (e3) { }
    }
    return nome(p)
  }"""
assert s.count(old) == 1
s = s.replace(old, new)

# ------------------------------------------------------- 2. placas de visita
marca = "  // ------------------------------------------------------- 8. sustos leves ---"
assert s.count(marca) == 1
NOVO = """  // ------------------------------------------- 7b. "voce ja esteve aqui" ----
  var VISITA_CHANCE = 1        // % por chunk ja visitado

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

  function placa(l, p) {
    var s = srv(l)
    if (!s) return false
    var x = Math.floor(p.x), y = Math.floor(p.y), z = Math.floor(p.z)
    var dx = 0, dz = 0, look = null
    try { look = p.getLookAngle() } catch (e) { look = null }
    if (look) {
      if (Math.abs(look.x) > Math.abs(look.z)) dx = look.x > 0 ? 1 : -1
      else dz = look.z > 0 ? 1 : -1
    }
    var px = x + dx, pz = z + dz
    if (!ar(l, px, y, pz) || !solido(l, px, y - 1, pz)) { px = x; pz = z }
    if (!ar(l, px, y, pz) || !solido(l, px, y - 1, pz)) return false
    cmd(s, 'execute in ' + DMZ_DIM + ' run setblock ' + px + ' ' + y + ' ' + pz + ' minecraft:oak_sign')
    var q1 = "'" + '{"text":"Voce ja esteve"}' + "'"
    var q2 = "'" + '{"text":"aqui."}' + "'"
    var q3 = "'" + '{"text":"' + corta(nomeFake(p), 15) + '"}' + "'"
    var q4 = "'" + '{"text":"' + horaTexto(l) + '"}' + "'"
    cmd(s, 'execute in ' + DMZ_DIM + ' run data merge block ' + px + ' ' + y + ' ' + pz +
      ' {front_text:{messages:[' + q1 + ',' + q2 + ',' + q3 + ',' + q4 + ']}}')
    H.stats.placa++
    return true
  }

  function visitaChunk(l, p) {
    var nm = nome(p)
    var cx = Math.floor(p.x) >> 4
    var cz = Math.floor(p.z) >> 4
    var k = cx + ',' + cz
    var ant = H.chunk[nm]
    if (ant === k) return
    H.chunk[nm] = k
    var n = H.visitas[k] || 0
    H.visitas[k] = n + 1
    if (n === 0) return                       // primeira vez: nada
    if (Math.random() * 100 >= VISITA_CHANCE) return
    if (!cdOk('placa_' + nm, 1200)) return
    placa(l, p)
  }

  // --------------------------------------------- 7c. expedicao falsa --------
  var NICKS = ['Kali', 'Oribela', 'Carlito', 'Roselynne', 'Desi']
  var ENTROU = 'ingressou na expedi\\u00e7\\u00e3o'
  var SAIU = 'desertou a expedi\\u00e7\\u00e3o'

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
    try { alvo.tell(Text.literal('\\u00a78voce nao esta mais com ele.')) } catch (e2) { }
    later(600, function () {
      try { alvo.teleportTo(volta[0], volta[1], volta[2]) } catch (e3) { }
      snd(l, volta[0], volta[1], volta[2], 'minecraft:entity.enderman.teleport', 0.8, 1.2)
    })
    H.stats.separar++
    return true
  }

"""
s = s.replace(marca, NOVO + marca)

# ------------------------------------------------------------- estado novo
s = s.replace("dormindo: {},", "dormindo: {},\n    chunk: {},\n    visitas: {},", 1)
s = s.replace("refaz: 0,", "refaz: 0, placa: 0, falsa: 0, separar: 0,", 1)

# ------------------------------------------------------------- eventos
old_ev = "    if (nomeEv === 'refaz') {"
assert s.count(old_ev) == 1
s = s.replace(old_ev, """    if (nomeEv === 'placa') { placa(l, p); return }
    if (nomeEv === 'falsa') { entradaFalsa(l); return }
    if (nomeEv === 'separar') { separarPorAndar(l, p, f); return }
    if (nomeEv === 'refaz') {""")

# ------------------------------------------------------------- pools
s = s.replace("var pool = ['foot', 'foot', 'amb', 'amb']", "var pool = ['foot', 'foot', 'amb', 'amb', 'falsa']")
s = s.replace("if (f === 0) { pool.push('kids', 'foot'); }", "if (f === 0) { pool.push('kids', 'foot', 'separar'); }")
s = s.replace("if (f === 2) { pool.push('janela', 'cego', 'repaint', 'heart'); }",
              "if (f === 2) { pool.push('janela', 'cego', 'repaint', 'heart', 'separar'); }")

# ------------------------------------------------------------- diretor
old_dir = """      f = fOf(p.y)
      var prox = H.proximo[nm] || 0"""
assert s.count(old_dir) == 1
s = s.replace(old_dir, """      f = fOf(p.y)
      try { visitaChunk(l, p) } catch (e) { console.error('[Horror] placa: ' + e) }
      var prox = H.proximo[nm] || 0""")

# ------------------------------------------------------------- comandos
old_c = "          .then(C.literal('refaz').executes(function (ctx) { return testCmd(ctx, 'refaz') }))"
assert s.count(old_c) == 1
s = s.replace(old_c, """          .then(C.literal('placa').executes(function (ctx) { return testCmd(ctx, 'placa') }))
          .then(C.literal('falsa').executes(function (ctx) { return testCmd(ctx, 'falsa') }))
          .then(C.literal('separar').executes(function (ctx) { return testCmd(ctx, 'separar') }))
    """ + old_c)

# ------------------------------------------------------------- status
old_st = "      ' \u00a77andar4 \u00a7f' + s.react4)"
assert s.count(old_st) == 1
s = s.replace(old_st, old_st + "\n    msg(ctx, '\u00a77placas \u00a7f' + s.placa + ' \u00a77expedicao falsa \u00a7f' + s.falsa + ' \u00a77separar \u00a7f' + s.separar + ' \u00a77refaz \u00a7f' + s.refaz)")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('patch aplicado: placa / expedicao falsa / separar por andar')
print('linhas:', len(s.split('\n')))
