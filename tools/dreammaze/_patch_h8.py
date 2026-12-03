import io

p = 'dreammaze.template.js'
s = io.open(p, encoding='utf-8').read()


def troca(antigo, novo):
    global s
    assert s.count(antigo) == 1, (s.count(antigo), antigo[:80])
    s = s.replace(antigo, novo)


# ---------------------------------------------- 1) fogo E lava no guardiao ---
troca("""  var FIRE_IDS = { 'minecraft:fire': 1, 'minecraft:soul_fire': 1 }""",
"""  // fogo e lava: nada disso sobrevive dentro do labirinto (o guardiao apaga)
  var FIRE_IDS = {
    'minecraft:fire': 1, 'minecraft:soul_fire': 1,
    'minecraft:lava': 1, 'minecraft:flowing_lava': 1
  }""")

# varredura mais frequente (1 s) e um pouco menor para compensar
troca("      if (tc % 40 === 0 && !stalled) { try { guardFire(server) } catch (ef) { DMZ.stats.err++ } }",
      "      if (tc % 20 === 0 && !stalled) { try { guardFire(server) } catch (ef) { DMZ.stats.err++ } }")

troca("""      for (x = px - 12; x <= px + 12; x++) {
        for (z = pz - 12; z <= pz + 12; z++) {""",
"""      for (x = px - 10; x <= px + 10; x++) {
        for (z = pz - 10; z <= pz + 10; z++) {""")

# ------------------------------------- 2) quebrar parede = teleporte 50 ------
marca = "  function onBlockBreak(event) {"
assert s.count(marca) == 1
PUN = """  // tentou quebrar a estrutura? o labirinto cospe o jogador a ~50 blocos dali
  function punirQuebra(pl, pos) {
    var now = Date.now()
    var nm = 'x'
    try { nm = String(pl.name) } catch (e) { }
    if (!DMZ.punT) DMZ.punT = {}
    if (now - (DMZ.punT[nm] || 0) < 4000) return false
    var lvl = null
    try { lvl = pl.level } catch (e) { return false }
    if (!lvl) return false
    var f = Math.floor((pl.y - PLATE) / FPITCH)
    if (f < 0) f = 0
    if (f >= FLOORS) f = FLOORS - 1
    var y = f * FPITCH + PLATE
    var i, ang, d, x, z
    for (i = 0; i < 48; i++) {
      ang = Math.random() * Math.PI * 2
      d = 44 + Math.random() * 12
      x = Math.round(pos.x + Math.cos(ang) * d)
      z = Math.round(pos.z + Math.sin(ang) * d)
      if (!isAirAt(lvl, x, y, z)) continue
      if (!isAirAt(lvl, x, y + 1, z)) continue
      if (isAirAt(lvl, x, y - 1, z)) continue
      DMZ.punT[nm] = now
      try { pl.teleportTo(x + 0.5, y, z + 0.5) } catch (e2) { return false }
      try { lvl.playSound(null, x + 0.5, y, z + 0.5, 'minecraft:entity.enderman.teleport', 'hostile', 1.0, 0.6) } catch (e3) { }
      try { pl.displayClientMessage(Text.literal('A estrutura rejeitou voce'), true) } catch (e4) { }
      DMZ.stats.pun = (DMZ.stats.pun | 0) + 1
      return true
    }
    return false
  }

""" + marca
s = s.replace(marca, PUN)

troca("""      if (!estrutural) return
      event.setCanceled(true)
      if (pl) {""",
"""      if (!estrutural) return
      event.setCanceled(true)
      if (pl) {
        try { punirQuebra(pl, pos) } catch (ep2) { }""")

s = s.replace("    guardFire: guardFire,", "    guardFire: guardFire,\n    punirQuebra: punirQuebra,")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('template: lava no guardiao + teleporte de 50 blocos ao quebrar')
