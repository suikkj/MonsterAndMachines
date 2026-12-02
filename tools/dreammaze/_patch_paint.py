import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:70].replace("\n", "\\n")
    s = s.replace(old, new)


# ------------------------------------------------------- 1) chance 20% ------
rep("  var ROOM_CHANCE = 3         // % por regiao e por andar",
    "  var ROOM_CHANCE = 20        // % por regiao e por andar (era 3)")

# ------------------------------------------------- 2) quadros do museu ------
rep("  function markBuilt(key) {",
    """  // ---- quadros do museu ---------------------------------------------------
  // Pintura no Minecraft e ENTIDADE, nao bloco: o .schem do WorldEdit veio sem
  // a lista `Entities`, entao os quadros nao atravessaram o export. Aqui eles
  // sao recolocados na parede interna, 1x1, variante sorteada pela posicao.
  var PAINT_VARIANTS = ['aztec', 'aztec2', 'bomb', 'plant', 'wasteland', 'wanderer', 'kebab']

  function isAirAt(level, x, y, z) {
    try {
      var st = level.getBlockState(new BP(x, y, z))
      return st == null || st.isAir()
    } catch (e) { return false }
  }

  function paintMuseum(level, r, cx, cz, f) {
    if (r.id !== 'museu') return 0
    var y0 = f * FPITCH + 1
    var bx = cx * 16
    var bz = cz * 16
    var srv = null
    try { srv = level.getServer() } catch (e) { }
    if (!srv) return 0
    var n = 0
    var k, t, dy, x, z, wx, wz, face
    for (k = 0; k < 4; k++) {
      for (t = 3; t <= 20; t++) {
        for (dy = 2; dy <= 3; dy++) {
          if (k === 0) { x = r.ox + 1; z = r.oz + t; face = 3; wx = x - 1; wz = z }
          else if (k === 1) { x = r.ox + 22; z = r.oz + t; face = 1; wx = x + 1; wz = z }
          else if (k === 2) { x = r.ox + t; z = r.oz + 1; face = 0; wx = x; wz = z - 1 }
          else { x = r.ox + t; z = r.oz + 22; face = 2; wx = x; wz = z + 1 }
          if (x < bx || x > bx + 15 || z < bz || z > bz + 15) continue
          var y = y0 + dy
          if (!isAirAt(level, x, y, z)) continue          // tem movel/parede na frente
          if (isAirAt(level, wx, y, wz)) continue          // precisa de parede atras
          var v = PAINT_VARIANTS[hash3(x, y, z, 0x9A17) % PAINT_VARIANTS.length]
          try {
            srv.runCommandSilent('summon minecraft:painting ' + (x + 0.5) + ' ' + y + ' ' + (z + 0.5) +
              ' {variant:"minecraft:' + v + '",facing:' + face + 'b}')
            n++
          } catch (ep) { }
        }
      }
    }
    return n
  }

  function markBuilt(key) {""")

# ------------------------------------- 3) chama depois de colar a sala ------
rep("""      pasteRoom(level, rr, cx, cz, f)""",
    """      pasteRoom(level, rr, cx, cz, f)
      try { paintMuseum(level, rr, cx, cz, f) } catch (ep2) { }""")

# ---------------------------------------------------------- 4) API ---------
rep("    attachLoot: attachLoot,",
    """    attachLoot: attachLoot,
    paintMuseum: paintMuseum,""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("quadros + 20% ok")
