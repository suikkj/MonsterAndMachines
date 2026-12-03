import io

# ===================================================================== 1-5 ===
p = 'dreammaze.template.js'
s = io.open(p, encoding='utf-8').read()


def troca(antigo, novo, n=1):
    global s
    assert s.count(antigo) == n, (s.count(antigo), antigo[:80])
    s = s.replace(antigo, novo)


# ---------------------------------------------------------------- FIX 1 -----
# excecao em isStructurePos nao pode virar teleporte de 50 blocos
troca("""      var estrutural = !!MATS[id]
      if (!estrutural) {
        try { estrutural = isStructurePos(pos.x, pos.y, pos.z) } catch (ep) { estrutural = true }
      }
      if (!estrutural) return
      event.setCanceled(true)
      if (pl) {
        try { punirQuebra(pl, pos) } catch (ep2) { }""",
"""      var estrutural = !!MATS[id]
      var incerto = false
      if (!estrutural) {
        try { estrutural = isStructurePos(pos.x, pos.y, pos.z) } catch (ep) { estrutural = true; incerto = true }
      }
      if (!estrutural) return
      event.setCanceled(true)
      if (pl && !incerto) {          // na duvida protege, mas nao pune
        try { punirQuebra(pl, pos) } catch (ep2) { }""")

# ---------------------------------------------------------------- FIX 2 -----
# aresta com estado explicito: usado pela onda (fechar) e pela reabertura (abrir)
marca = "  function shiftOneWall(server, level, player, forcar) {"
assert s.count(marca) == 1
FLIP = """  // aplica um estado de aresta: open=true abre, open=false fecha
  function flipEdge(server, level, player, tx, tz, pf, axis, i, j, open) {
    var bits = effBits(tx, tz, pf)
    var test = bits.slice(0)
    setEdge(test, axis, i, j, open)
    if (!tileConnected(test)) return false        // nunca isola area
    setEdge(bits, axis, i, j, open)
    queueWallAnim(level, tx, tz, pf, axis, i, j, !open)
    DMZ.mods[modKey(tx, tz, pf, axis, i, j)] = open ? 1 : 0
    DMZ.dirty = true
    DMZ.eff[tx + '|' + tz + '|' + pf] = null
    effects(server, player, Math.floor(player.x), player.y, Math.floor(player.z), open)
    return true
  }

""" + marca
s = s.replace(marca, FLIP)

troca("""      var isSeam = (axis === 'W' && i === 0) || (axis === 'N' && j === 0)
      var target = !edgeOpen(bits, axis, i, j)
      if (forcar === 'close' && !target) continue      // so fecha o que esta aberto
      if (forcar === 'open' && target) continue        // so abre o que esta fechado
      if (isSeam && !target) continue          // emenda nunca fecha
      var test = bits.slice(0)
      setEdge(test, axis, i, j, target)
      if (!tileConnected(test)) continue       // nunca isola area
      setEdge(bits, axis, i, j, target)
      queueWallAnim(level, tx, tz, pf, axis, i, j, !target)
      DMZ.mods[modKey(tx, tz, pf, axis, i, j)] = target ? 1 : 0
      DMZ.dirty = true
      DMZ.eff[tx + '|' + tz + '|' + pf] = null
      effects(server, player, px, player.y, pz, target)
      return true""",
"""      var isSeam = (axis === 'W' && i === 0) || (axis === 'N' && j === 0)
      var open = !edgeOpen(bits, axis, i, j)
      if (forcar === 'close' && open) continue         // so fecha o que esta aberto
      if (forcar === 'open' && !open) continue         // so abre o que esta fechado
      if (isSeam && !open) continue                    // emenda nunca fecha
      if (!flipEdge(server, level, player, tx, tz, pf, axis, i, j, open)) continue
      return [tx, tz, pf, axis, i, j]""")

# onda guarda as arestas exatas
troca("""          var feitos = 0
          for (var q = 0; q < SHIFT_WAVE; q++) { if (shiftOneWall(server, pl.level, pl, 'close')) feitos++ }
          if (!feitos) continue
          // reabre as mesmas tantas 5 s depois: o efeito e' fechar e abrir
          if (!DMZ.reopenQ) DMZ.reopenQ = []
          DMZ.reopenQ.push({ at: tc + SHIFT_REOPEN, lvl: pl.level, pl: pl, n: feitos })""",
"""          var fechadas = []
          for (var q = 0; q < SHIFT_WAVE; q++) {
            var ed = shiftOneWall(server, pl.level, pl, 'close')
            if (ed) fechadas.push(ed)
          }
          if (!fechadas.length) continue
          // reabre EXATAMENTE as mesmas arestas 5 s depois
          if (!DMZ.reopenQ) DMZ.reopenQ = []
          DMZ.reopenQ.push({ at: tc + SHIFT_REOPEN, lvl: pl.level, pl: pl, ed: fechadas })""")

troca("""          if (tc >= jq.at) {
            for (var qj = 0; qj < jq.n; qj++) { try { shiftOneWall(server, jq.lvl, jq.pl, 'open') } catch (eq) { } }
          } else fq.push(jq)""",
"""          if (tc >= jq.at) {
            for (var qj = 0; qj < jq.ed.length; qj++) {
              var ed2 = jq.ed[qj]
              try { flipEdge(server, jq.lvl, jq.pl, ed2[0], ed2[1], ed2[2], ed2[3], ed2[4], ed2[5], true) } catch (eq) { }
            }
          } else fq.push(jq)""")

# ---------------------------------------------------------------- FIX 3 -----
# guardFire: nao converte bloco em string para 95% dos casos (ar)
troca("""            st = lvl.getBlockState(new BP(x, y, z))
            if (st != null && FIRE_IDS[blockIdOf(st)]) {""",
"""            st = lvl.getBlockState(new BP(x, y, z))
            if (st == null || st.isAir()) continue
            if (FIRE_IDS[blockIdOf(st)]) {""")

s = s.replace("    guardFire: guardFire,", "    guardFire: guardFire,\n    flipEdge: flipEdge,")
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('template: fixes 1-3 aplicados')

# ---------------------------------------------------------------- FIX 4-5 ---
p = 'horror.js'
h = io.open(p, encoding='utf-8').read()

h = h.replace("  var SLEAR_GAP = 6000        // 5 min por par de jogadores\n", "")

antigo = """    var n = H.visitas[k] || 0
    H.visitas[k] = n + 1"""
novo = """    if (H.visitaN > 4000) { H.visitas = {}; H.visitaN = 0 }   // nao cresce sem fim
    var n = H.visitas[k] || 0
    H.visitas[k] = n + 1
    H.visitaN = (H.visitaN | 0) + 1"""
assert h.count(antigo) == 1
h = h.replace(antigo, novo)
h = h.replace("    visitas: {},", "    visitas: {},\n    visitaN: 0,")
io.open(p, 'w', encoding='utf-8', newline='\n').write(h)
print('horror: fixes 4-5 aplicados')
