import io

p = 'dreammaze.template.js'
s = io.open(p, encoding='utf-8').read()


def troca(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:80])
    s = s.replace(a, b)


# ============================== 1) laje construida uma vez so por chunk =======
troca("""  function buildPlate(level, cx, cz, f) {
    if (f < 0 || f >= FLOORS) return 0""",
"""  function buildPlate(level, cx, cz, f) {
    if (f < 0 || f >= FLOORS) return 0
    // cada laje era construida DUAS vezes (como chao do andar f e como teto do
    // f-1). Ela e' 1/3 de todo o custo de um chunk-andar, entao marca.
    var pk = cx + ',' + cz + ',' + f
    if (DMZ.plates[pk]) return 0
    DMZ.plates[pk] = 1""")

# ============================== 2) fila em aneis (mais perto primeiro) ======
troca("""      for (var ff = pf; ff >= pf - 1; ff--) {
        if (ff < 0) continue
        for (var dx = -SCAN_R; dx <= SCAN_R; dx++) {
          for (var dz = -SCAN_R; dz <= SCAN_R; dz++) {
            try { if (!src.hasChunk(ccx + dx, ccz + dz)) continue } catch (e2) { continue }
            enqueue(ccx + dx, ccz + dz, ff)
          }
        }
      }""",
"""      // anel a anel: o que esta embaixo do jogador entra na fila primeiro e o
      // resto vai chegando. O andar de baixo so nos aneis de perto.
      for (var rr = 0; rr <= SCAN_R; rr++) {
        for (var dx = -rr; dx <= rr; dx++) {
          for (var dz = -rr; dz <= rr; dz++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== rr) continue
            try { if (!src.hasChunk(ccx + dx, ccz + dz)) continue } catch (e2) { continue }
            enqueue(ccx + dx, ccz + dz, pf)
            if (rr <= 2 && pf - 1 >= 0) enqueue(ccx + dx, ccz + dz, pf - 1)
          }
        }
      }""")

# ============================== 3) construcao imediata do chunk do jogador ===
troca("""  function scanAround(server) {""",
"""  // O chunk-andar em que o jogador esta NAO pode esperar a fila: ele ja ve o
  // chunk (chao plano). Aqui ele e' construido na hora, no maximo 1 por tick.
  function buildUnderPlayers(server) {
    var lvl = dreamLevel(server)
    if (!lvl) return 0
    var players = server.getPlayerList().getPlayers()
    var feito = 0
    for (var p = 0; p < players.size() && feito < 2; p++) {
      var pl = players.get(p)
      if (String(pl.level.dimension).indexOf('dreammaze') < 0) continue
      var pf = Math.floor((pl.y - PLATE) / FPITCH)
      if (pf < -1) pf = -1
      if (pf >= FLOORS) pf = FLOORS - 1
      var ccx = Math.floor(pl.x) >> 4
      var ccz = Math.floor(pl.z) >> 4
      try {
        if (alreadyBuilt(lvl, ccx, ccz, pf)) continue
        lvl.getChunk(ccx, ccz)
        buildFloor(lvl, ccx, ccz, pf)
        markBuilt(ccx + ',' + ccz + ',' + pf)
        resendNear(lvl, ccx, ccz)
        DMZ.stats.urgent = (DMZ.stats.urgent | 0) + 1
        feito++
      } catch (e) { DMZ.stats.err++ }
    }
    return feito
  }

  function scanAround(server) {""")

# ============================== 4) orcamento por tick =======================
troca("  var BUILD_BUDGET_MS = 12    // orcamento por tick para construir chunk-andares",
      "  var BUILD_BUDGET_MS = 28    // orcamento por tick para construir chunk-andares (era 12)")
troca("  var BUILD_MAX_PER_TICK = 4  // teto de chunk-andares por tick (~1.4k blocos cada)",
      "  var BUILD_MAX_PER_TICK = 6  // teto de chunk-andares por tick (~1k blocos cada)")
troca("  var SCAN_R = 8              // raio (chunks) que acompanha o jogador",
      "  var SCAN_R = 6              // raio (chunks) que acompanha o jogador (era 8)")

# ============================== 5) estado + reset ===========================
s = s.replace("  DMZ.built = DMZ.built || {}", "  DMZ.built = DMZ.built || {}\n  DMZ.plates = DMZ.plates || {}")
s = s.replace("    DMZ.built = {}\n", "    DMZ.built = {}\n    DMZ.plates = {}\n")
s = s.replace("letDMZ", "letDMZ")  # no-op

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('otimizacoes aplicadas')
