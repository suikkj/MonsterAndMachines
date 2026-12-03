import io

p = 'horror.js'
s = io.open(p, encoding='utf-8').read()


def troca(antigo, novo, vezes=1):
    global s
    assert s.count(antigo) == vezes, (s.count(antigo), antigo[:70])
    s = s.replace(antigo, novo)


# ------------------------------------------------------------- constantes ---
troca("""  var FALSA_MIN = 9600        // 8 min
  var FALSA_MAX = 21600       // 18 min""",
"""  var FALSA_MIN = 9600        // 8 min
  var FALSA_MAX = 21600       // 18 min
  var EV_MIN = 5400           // 90 s entre eventos de um mesmo jogador
  var EV_MAX = 12600          // 210 s
  var GAP_GLOBAL = 2700       // 45 s entre QUALQUER evento, no servidor todo
  var SLEAR_GAP = 6000        // 5 min por par de jogadores
  var REFAZ_GAP = 9600        // 8 min
  var REPAINT_GAP = 6000      // 5 min
  var PLACA_GAP = 14400       // 12 min
  var TOCHA_GAP = 3600        // 1 tocha por minuto no maximo""")

# --------------------------------------------------------------- intervalo --
troca("""      var base = 500 + Math.floor(Math.random() * 700)   // 25-60 s
      var setorAgora = H.setor[nm] || 0
      if (setorAgora === 0) base = Math.floor(base * 1.7)
      if (setorAgora === 2) base = Math.floor(base * 0.75)
      if (setorAgora === 3) base = Math.floor(base * 0.55)
      H.proximo[nm] = H.t + base""",
"""      // sem spam: 1.5-3.5 min por jogador, e nunca dois eventos em 45 s no servidor
      var base = EV_MIN + Math.floor(Math.random() * (EV_MAX - EV_MIN))
      var setorAgora = H.setor[nm] || 0
      if (setorAgora === 0) base = Math.floor(base * 1.5)
      if (setorAgora === 2) base = Math.floor(base * 0.85)
      if (setorAgora === 3) base = Math.floor(base * 0.7)
      H.proximo[nm] = H.t + base
      if (H.t < (H.proxGlobal || 0)) { H.proximo[nm] = H.t + 200; continue }
      H.proxGlobal = H.t + GAP_GLOBAL""")

# ------------------------------------------------------------------- selar --
troca("""        if (!cdOk('seal_' + nome(a) + nome(b), 600)) continue
        if (Math.random() > 0.8) continue                   // 20% por tentativa""",
"""        if (!forcar) {
          if (!cdOk('seal_' + nome(a) + nome(b), SLEAR_GAP)) continue
          if (Math.random() > 0.15) continue                // 15% por tentativa
        }""")

troca("  function tentaSelar(l, f) {", "  function tentaSelar(l, f, forcar) {")
troca("      if (!tentaSelar(l, f)) { msg(ctx, '\u00a77Sem par de jogadores perto (ou sem sorte)'); return 1 }",
      "      if (!tentaSelar(l, f, true)) { msg(ctx, '\u00a77Sem par de jogadores perto (ou sem sorte)'); return 1 }")

# checagem automatica de par: era a cada 5 s com 35%
troca("""    if (H.t % 60 === 0 && Math.random() < 0.35) {""",
      """    if (H.t % 120 === 0 && Math.random() < 0.25) {      // a cada 2 min, 1 em 4""")

# ------------------------------------------------------------------- refaz --
troca("      if (!cdOk('refaz_' + nome(p), 900)) return", "      if (!cdOk('refaz_' + nome(p), REFAZ_GAP)) return")
# ----------------------------------------------------------------- repaint --
troca("        if (!cdOk('repaint_' + nome(p), 400)) return", "        if (!cdOk('repaint_' + nome(p), REPAINT_GAP)) return")
# ------------------------------------------------------------------- placa --
troca("    if (!cdOk('placa_' + nm, 1200)) return", "    if (!cdOk('placa_' + nm, PLACA_GAP)) return")

# ------------------------------------------------------------------- tocha --
troca("""    var espera = 80 + Math.floor(Math.random() * 220)""",
      """    var espera = 200 + Math.floor(Math.random() * 400)      // 10-30 s""")

troca("""      if (id.indexOf('torch') < 0 && id.indexOf('lantern') < 0) return
      if (Math.random() > 0.55) return""",
"""      if (id.indexOf('torch') < 0 && id.indexOf('lantern') < 0) return
      if (Math.random() > 0.25) return                          // 25% das tochas
      var quem = null
      try { quem = event.getEntity() } catch (e) { quem = null }
      if (!cdOk('tocha_' + (quem ? nome(quem) : 'servidor'), TOCHA_GAP)) return""")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('cooldowns aumentados em todos os eventos')
