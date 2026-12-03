import io

p = 'dreammaze.template.js'
s = io.open(p, encoding='utf-8').read()


def troca(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:80])
    s = s.replace(a, b)


# ============================================ 1) buildFloor constroi o esgoto ==
troca("""  function buildFloor(level, cx, cz, f) {
    if (f < 0 || f >= FLOORS) return 0""",
"""  function buildFloor(level, cx, cz, f) {
    // f = -1 e' o esgoto (abaixo do Y:0). Ele nao e' um andar do labirinto, mas
    // passa pela mesma fila: sem isso o esgoto nunca era construido.
    if (f === -1) return buildSewage(level, cx, cz)
    if (f < 0 || f >= FLOORS) return 0""")

# ==================================== 2) alreadyBuilt reconhece o esgoto ======
troca("""  function alreadyBuilt(level, cx, cz, f) {
    if (f < 0 || f >= FLOORS) return true""",
"""  function alreadyBuilt(level, cx, cz, f) {
    if (f === -1) {
      // esgoto: ja existe se o piso em SEWAGE_Y0 nao for ar
      try {
        var sp = new BP(cx * 16 + 5, SEWAGE_Y0, cz * 16 + 5)
        return !level.getBlockState(sp).isAir()
      } catch (e) {
        return false
      }
    }
    if (f < 0 || f >= FLOORS) return true""")

# ============================== 3) nao travar o pf em 0 quando esta no esgoto ==
s = s.replace("""      if (pf < 0) pf = 0
      if (pf >= FLOORS) pf = FLOORS - 1""",
"""      if (pf < -1) pf = -1
      if (pf >= FLOORS) pf = FLOORS - 1""")
s = s.replace("""    if (pf < 0) pf = 0
    if (pf >= FLOORS) pf = FLOORS - 1""",
"""    if (pf < -1) pf = -1
    if (pf >= FLOORS) pf = FLOORS - 1""")

# ============================ 4) buildSewage mais barato (sem varrer o miolo) =
troca("""        // interior vazio
        for (var ay = y + 3; ay < SEWAGE_TOP; ay++) {
          if (level.getBlockState(new BP(x, ay, z)).isAir()) continue
          level.setBlock(new BP(x, ay, z), AIR, 2)
        }
        n++""",
"""        n++""")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('template: esgoto entra na fila de construcao')

# ================================= 5) loot da biblioteca: set_lore invalido ===
p = 'build_data.py'
s = io.open(p, encoding='utf-8').read()
a = """                        {"function": "minecraft:set_lore",
                         "lore": [{"text": "Escrito a mao, com pressa.",
                                   "color": "gray", "italic": True}]},"""
assert s.count(a) == 1
s = s.replace(a, """                        {"function": "minecraft:set_lore",
                         "lore": [{"text": "Escrito a mao, com pressa.",
                                   "color": "gray", "italic": True}],
                         "mode": "replace"},""")
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('build_data: set_lore com mode (a tabela da biblioteca nao parseava)')
