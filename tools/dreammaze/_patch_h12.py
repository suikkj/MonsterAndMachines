import io

p = 'horror.js'
s = io.open(p, encoding='utf-8').read()


def troca(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:70])
    s = s.replace(a, b)


# ------------------------------------------- 1) expedicao falsa mais rara ----
troca("""  var FALSA_MIN = 9600        // 8 min
  var FALSA_MAX = 21600       // 18 min""",
"""  var FALSA_MIN = 24000       // 20 min
  var FALSA_MAX = 48000       // 40 min""")

# --------------------------------------------------- 2) placas melhoradas ----
troca("""  var VISITA_CHANCE = 1        // % por chunk ja visitado""",
"""  var VISITA_CHANCE = 1        // % por chunk ja visitado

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

  var PLACA_COR = ['black', 'dark_gray', 'dark_red', 'black', 'dark_blue']""")

troca("""  function placa(l, p) {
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
  }""",
"""  // placa na PAREDE atras do jogador (ele tem que se virar para ler), com texto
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
  }""")

troca("    if (!cdOk('placa_' + nm, PLACA_GAP)) return", "    if (!cdOk('placa_' + nm, PLACA_GAP)) return")

# ------------------------------------------------- 3) dois eventos novos -----
marca = "  // ------------------------------------------------------- 8. sustos leves ---"
assert s.count(marca) == 1
NOVOS = """  // ---------------------------------------- 7e. texto corrompido -----------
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
    for (i = 0; i < 14; i++) lixo += '\\u00a7k' + String.fromCharCode(65 + Math.floor(Math.random() * 26))
    try { p.tell(Text.literal('\\u00a78' + lixo + '\\u00a7r \\u00a77' + frase)) } catch (e) { }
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

""" + marca
s = s.replace(marca, NOVOS)

# despachante + pools
troca("    if (nomeEv === 'lampada') { lampadaEstoura(l, p, f); return }",
"""    if (nomeEv === 'texto') { textoCorrompido(l, p); return }
    if (nomeEv === 'instavel') { instabilidade(l, p); return }
    if (nomeEv === 'lampada') { lampadaEstoura(l, p, f); return }""")

troca("    if (f === 1) { pool.push('heart', 'repaint', 'repaint', 'kids', 'amb'); }",
      "    if (f === 1) { pool.push('heart', 'repaint', 'repaint', 'kids', 'amb', 'instavel'); }")
troca("    if (f === 2) { pool.push('janela', 'cego', 'repaint', 'heart', 'separar'); }",
      "    if (f === 2) { pool.push('janela', 'cego', 'repaint', 'heart', 'separar', 'texto'); }")
troca("    if (f === 3) { pool.push('escuro', 'voz', 'gaoler', 'escuro', 'cego'); }",
      "    if (f === 3) { pool.push('escuro', 'voz', 'gaoler', 'escuro', 'cego', 'texto', 'instavel'); }")

# stats + comandos
s = s.replace("eventos: 0,", "eventos: 0, texto: 0, instavel: 0,")
troca("          .then(C.literal('lampada').executes(function (ctx) { return testCmd(ctx, 'lampada') }))",
"""          .then(C.literal('texto').executes(function (ctx) { return testCmd(ctx, 'texto') }))
          .then(C.literal('instavel').executes(function (ctx) { return testCmd(ctx, 'instavel') }))
          .then(C.literal('lampada').executes(function (ctx) { return testCmd(ctx, 'lampada') }))""")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('horror: placas novas, expedicao 20-40 min, texto corrompido e instabilidade')
