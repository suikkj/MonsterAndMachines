import io

p = 'dreammaze.template.js'
s = io.open(p, encoding='utf-8').read()


def troca(antigo, novo):
    global s
    assert s.count(antigo) == 1, (s.count(antigo), antigo[:80])
    s = s.replace(antigo, novo)


# ------------------------------------------------ 1) cooldown bem mais alto --
troca("""  var SHIFT_PERIOD = 800      // ticks entre tentativas de mexer paredes (40 s)
  var SHIFT_COOLDOWN = 500    // ticks minimos por jogador (25 s)""",
"""  var SHIFT_PERIOD = 6000     // 5 min entre ondas de parede (era 40 s)
  var SHIFT_COOLDOWN = 7200   // 6 min por jogador (era 25 s)
  var SHIFT_WAVE = 2          // paredes que fecham na onda (e reabrem 5 s depois)
  var SHIFT_REOPEN = 100      // ticks ate reabrir (5 s)""")

# ------------------------------------- 2) andar 5 nunca mexe nas paredes ----
troca("""    var pf = Math.floor((player.y - PLATE) / FPITCH)
    if (pf < 0 || pf >= FLOORS) return false
    var tx = Math.floor(px / TILE)""",
"""    var pf = Math.floor((player.y - PLATE) / FPITCH)
    if (pf < 0 || pf >= FLOORS) return false
    if (pf === NARROW_FLOOR) return false        // andar 5 (spruce): paredes fixas
    var tx = Math.floor(px / TILE)""")

# ------------------------------------------------ 3) fechar/abrir forcado ----
troca("  function shiftOneWall(server, level, player) {",
      "  function shiftOneWall(server, level, player, forcar) {")

troca("""      var isSeam = (axis === 'W' && i === 0) || (axis === 'N' && j === 0)
      var target = !edgeOpen(bits, axis, i, j)""",
"""      var isSeam = (axis === 'W' && i === 0) || (axis === 'N' && j === 0)
      var target = !edgeOpen(bits, axis, i, j)
      if (forcar === 'close' && !target) continue      // so fecha o que esta aberto
      if (forcar === 'open' && target) continue        // so abre o que esta fechado""")

# ------------------------------------------ 4) onda: fecha e reabre depois ---
troca("""          if (tc - last < DMZ.cfg.shiftCooldown) continue
          var n = 1 + ((Math.random() * 2) | 0)
          for (var q = 0; q < n; q++) shiftOneWall(server, pl.level, pl)
          DMZ.session[pl.name] = tc""",
"""          if (tc - last < DMZ.cfg.shiftCooldown) continue
          // nao gasta a vez num andar onde parede nao se mexe
          var fpl2 = Math.floor((pl.y - PLATE) / FPITCH)
          if (fpl2 === NARROW_FLOOR) continue
          var feitos = 0
          for (var q = 0; q < SHIFT_WAVE; q++) { if (shiftOneWall(server, pl.level, pl, 'close')) feitos++ }
          if (!feitos) continue
          // reabre as mesmas tantas 5 s depois: o efeito e' fechar e abrir
          if (!DMZ.reopenQ) DMZ.reopenQ = []
          DMZ.reopenQ.push({ at: tc + SHIFT_REOPEN, lvl: pl.level, pl: pl, n: feitos })
          DMZ.session[pl.name] = tc""")

# processa a fila de reabertura no tick
troca("      try { stepAnims() } catch (ea) { DMZ.stats.err++ }",
"""      try { stepAnims() } catch (ea) { DMZ.stats.err++ }
      if (DMZ.reopenQ && DMZ.reopenQ.length) {
        var fq = []
        for (var qi = 0; qi < DMZ.reopenQ.length; qi++) {
          var jq = DMZ.reopenQ[qi]
          if (tc >= jq.at) {
            for (var qj = 0; qj < jq.n; qj++) { try { shiftOneWall(server, jq.lvl, jq.pl, 'open') } catch (eq) { } }
          } else fq.push(jq)
        }
        DMZ.reopenQ = fq
      }""")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('paredes: andar 5 intocado, onda fecha+abre, cooldown 5-6 min')
