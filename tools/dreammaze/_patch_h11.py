import io

# ===================================================== 1) dimensao mais funda =
p = 'build_data.py'
s = io.open(p, encoding='utf-8').read()
for antigo, novo in [
    ('"min_y": 0,', '"min_y": -64,'),
    ('"height": 224,', '"height": 288,'),
    ('"logical_height": 224,', '"logical_height": 288,'),
]:
    if antigo in s:
        s = s.replace(antigo, novo)
        print('build_data:', antigo, '->', novo)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)

# ================================================================= 2) template
p = 'dreammaze.template.js'
s = io.open(p, encoding='utf-8').read()


def troca(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:70])
    s = s.replace(a, b)


# --- constantes do esgoto
troca("  var NARROW_FLOOR = 4        // andar 5: corredores de 1 bloco",
"""  var NARROW_FLOOR = 4        // andar 5: corredores de 1 bloco
  var SEWAGE_Y0 = -22         // esgoto: piso (abaixo do Y:0)
  var SEWAGE_TOP = -1         // esgoto: teto, logo abaixo da laje do andar 1
  var SEWAGE_STEP = 12        // ritmo dos pilares/canais""")

# --- materiais do esgoto
troca("  var AIR = stateOf('minecraft:air')",
"""  var AIR = stateOf('minecraft:air')
  var SEW_FLOOR = [
    stateOf('minecraft:mud_bricks'), stateOf('minecraft:stone_bricks'),
    stateOf('minecraft:cracked_stone_bricks'), stateOf('minecraft:deepslate_tiles')
  ]
  var SEW_CEIL = stateOf('minecraft:stone_bricks')
  var SEW_PILLAR = stateOf('minecraft:deepslate_tiles')
  var SEW_WATER = stateOf('minecraft:water')
  var SEW_LIGHT = stateOf('minecraft:lantern')""")

# --- buildSewage + chamada no buildChunk
troca("""  function buildChunk(level, cx, cz) {
    var total = 0
    for (var f = 0; f < FLOORS; f++) total += buildFloor(level, cx, cz, f)
    return total
  }""",
"""  // ---- esgoto: andar unico abaixo do Y:0 ---------------------------------
  // Corredores largos, piso de tijolo/lama, canais de agua a cada SEWAGE_STEP
  // e pilares. Acesso: poco d'agua de 1x1 no centro do tile, que atravessa a
  // laje do andar 1 (o jogador desce nadando e volta subindo).
  function buildSewage(level, cx, cz) {
    var bx = cx * 16
    var bz = cz * 16
    var y = SEWAGE_Y0
    var n = 0, lx, lz, x, z, mat, canal
    for (lx = 0; lx < 16; lx++) {
      for (lz = 0; lz < 16; lz++) {
        x = bx + lx
        z = bz + lz
        mat = SEW_FLOOR[hash3(x, 7, z, 0x5E1) % SEW_FLOOR.length]
        level.setBlock(new BP(x, y, z), mat, 2)
        level.setBlock(new BP(x, y + 1, z), mat, 2)
        level.setBlock(new BP(x, SEWAGE_TOP, z), SEW_CEIL, 2)
        // canal de agua: faixa de 3 blocos a cada SEWAGE_STEP
        canal = (mod(x, SEWAGE_STEP) >= 4 && mod(x, SEWAGE_STEP) <= 6) ||
                (mod(z, SEWAGE_STEP) >= 4 && mod(z, SEWAGE_STEP) <= 6)
        if (canal) level.setBlock(new BP(x, y + 2, z), SEW_WATER, 2)
        else level.setBlock(new BP(x, y + 2, z), AIR, 2)
        // pilares nos cantos da grade
        if (mod(x, SEWAGE_STEP) === 0 && mod(z, SEWAGE_STEP) === 0) {
          for (var py = y; py <= SEWAGE_TOP; py++) level.setBlock(new BP(x, py, z), SEW_PILLAR, 2)
          if (hash3(x, 9, z, 0x5E2) % 3 === 0) level.setBlock(new BP(x, y + 8, z), SEW_LIGHT, 2)
        }
        // interior vazio
        for (var ay = y + 3; ay < SEWAGE_TOP; ay++) {
          if (level.getBlockState(new BP(x, ay, z)).isAir()) continue
          level.setBlock(new BP(x, ay, z), AIR, 2)
        }
        n++
      }
    }
    // poco de acesso no centro do tile
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var wx = tx * TILE + 192
    var wz = tz * TILE + 192
    if (wx >= bx && wx <= bx + 15 && wz >= bz && wz <= bz + 15) {
      for (var wy = y + 2; wy <= PLATE; wy++) {
        level.setBlock(new BP(wx, wy, wz), SEW_WATER, 2)
      }
    }
    return n
  }

  function buildChunk(level, cx, cz) {
    var total = 0
    for (var f = 0; f < FLOORS; f++) total += buildFloor(level, cx, cz, f)
    total += buildSewage(level, cx, cz)      // por ultimo: fura a laje do andar 1
    return total
  }""")

# --- nao teleportar quem esta no esgoto (y<0 agora e' valido)
troca("        if (fIn && fpl.y < 0.5) {", "        if (fIn && fpl.y < -62.5) {")

# --- expõe para teste
s = s.replace("    buildLamps: buildLamps,", "    buildLamps: buildLamps,\n    buildSewage: buildSewage,\n    sewageTop: SEWAGE_TOP,\n    sewageY0: SEWAGE_Y0,")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('template: esgoto abaixo do Y:0')
