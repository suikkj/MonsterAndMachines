import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:70].replace("\n", "\\n")
    s = s.replace(old, new)


# ------------------------------------------------ 1) materiais dos andares ---
rep("""  var FLOOR_MIX = {
    1: [{ id: 'minecraft:bookshelf', w: 100 }],
    2: [{ id: 'minecraft:smooth_quartz', w: 100 }],
    3: [{ id: 'minecraft:deepslate_bricks', w: 50 },
        { id: 'minecraft:cracked_deepslate_bricks', w: 50 }]
  }""",
    """  var FLOOR_MIX = {
    1: [{ id: 'minecraft:bookshelf', w: 100 }],
    2: [{ id: 'minecraft:smooth_quartz', w: 100 }],
    3: [{ id: 'minecraft:deepslate_bricks', w: 50 },
        { id: 'minecraft:cracked_deepslate_bricks', w: 50 }],
    // andar 5: tudo de spruce_planks, corredor de 1 bloco (ver NARROW_FLOOR)
    4: [{ id: 'minecraft:spruce_planks', w: 100 }],
    // andar 6: caverna (pedra/andesito/calcite/tufo/cascalho + minerios)
    5: [{ id: 'minecraft:stone', w: 34 },
        { id: 'minecraft:andesite', w: 24 },
        { id: 'minecraft:calcite', w: 14 },
        { id: 'minecraft:tuff', w: 14 },
        { id: 'minecraft:gravel', w: 6 },
        { id: 'minecraft:coal_ore', w: 5 },
        { id: 'minecraft:iron_ore', w: 3 }]
  }

  var NARROW_FLOOR = 4        // andar 5: corredores de 1 bloco
  var TREE_FLOOR = 5          // andar 6: caverna com carvalhos""")

# --------------------------------------------------------- 2) wallAt estreito
rep("""  function wallAt(x, z, bits) {
    var lx = mod(x, TILE)
    var lz = mod(z, TILE)
    var ax = lx % CELLP
    var az = lz % CELLP
    if (ax === 0) {""",
    """  // andar estreito: so o eixo da celula e caminhavel (1 bloco de largura),
  // o resto da celula e macico. O poco de escada ganha area 3x3 + braco ate o eixo.
  function narrowOpen(lx, lz, ax, az, bits, f, tx, tz) {
    var i = (lx / CELLP) | 0
    var j = (lz / CELLP) | 0
    if (ax === 0) return az === 6 && ((bits[j * CELLS + i] & 1) !== 0)
    if (az === 0) return ax === 6 && ((bits[j * CELLS + i] & 2) !== 0)
    var iE = (i + 1) % CELLS
    var jS = (j + 1) % CELLS
    if (ax === 6 && az === 6) return true
    if (az === 6 && ax > 0 && ax < 6 && ((bits[j * CELLS + i] & 1) !== 0)) return true
    if (az === 6 && ax > 6 && ax < CELLP && ((bits[j * CELLS + iE] & 1) !== 0)) return true
    if (ax === 6 && az > 0 && az < 6 && ((bits[j * CELLS + i] & 2) !== 0)) return true
    if (ax === 6 && az > 6 && az < CELLP && ((bits[jS * CELLS + i] & 2) !== 0)) return true
    var sc = null
    try { sc = stairCells(tx, tz, f) } catch (e) { sc = null }
    if (sc && sc.length) {
      for (var s = 0; s < sc.length; s++) {
        if (sc[s][0] !== i || sc[s][1] !== j) continue
        if (ax >= 1 && ax <= 3 && az >= 1 && az <= 3) return true
        if (az === 2 && ax > 3 && ax <= 6) return true
        if (ax === 6 && az > 1 && az < 6) return true
        return false
      }
    }
    return false
  }

  function wallAt(x, z, bits, f, tx, tz) {
    var lx = mod(x, TILE)
    var lz = mod(z, TILE)
    var ax = lx % CELLP
    var az = lz % CELLP
    if (f === NARROW_FLOOR) return !narrowOpen(lx, lz, ax, az, bits, f, tx, tz)
    if (ax === 0) {""")

# ------------------------------------------- 3) chamadas passam andar/tile ---
rep("""        if (!wallAt(x, z, bits)) continue
        var st = level.getBlockState(new BP(x, y, z))""",
    """        if (!wallAt(x, z, bits, f, tx, tz)) continue
        var st = level.getBlockState(new BP(x, y, z))""")

rep("""        if (!wallAt(x, z, bits)) continue
        if (rooms.length && inRoom(rooms, x, z)) continue""",
    """        if (!wallAt(x, z, bits, f, tx, tz)) continue
        if (rooms.length && inRoom(rooms, x, z)) continue""")

rep("""    if (wallAt(x, z, effBits(tx, tz, f))) return true""",
    """    if (wallAt(x, z, effBits(tx, tz, f), f, tx, tz)) return true""")

rep("""        st = wallAt(x, z, bits) ? brickFor(x, y, z, f) : AIR""",
    """        st = wallAt(x, z, bits, f, tx, tz) ? brickFor(x, y, z, f) : AIR""")

# ------------------------------------------------------- 4) arvores andar 6 --
rep("  function markBuilt(key) {",
    """  // carvalhos esporadicos no andar da caverna. Nao entram em MATS, entao o
  // jogador quebra normalmente (a protecao e por material/posicao de parede).
  var OAK_LOG = stateOf('minecraft:oak_log')
  var OAK_LEAVES = stateOf('minecraft:oak_leaves')

  function buildTrees(level, cx, cz, f) {
    if (f !== TREE_FLOOR) return 0
    if (!OAK_LOG || !OAK_LEAVES) return 0
    var bx = cx * 16
    var bz = cz * 16
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var bits = effBits(tx, tz, f)
    var y0 = f * FPITCH + PLATE
    var n = 0
    var lx, lz, x, z, ax, az
    for (lz = 3; lz <= 12; lz++) {
      for (lx = 3; lx <= 12; lx++) {
        x = bx + lx
        z = bz + lz
        ax = mod(x, CELLP)
        az = mod(z, CELLP)
        if (ax !== 6 || az !== 6) continue                 // miolo da celula
        if (wallAt(x, z, bits, f, tx, tz)) continue
        if (isStairCore(x, z, f, tx, tz)) continue
        if (isStairCore(x, z, f - 1, tx, tz)) continue
        var h = hash3(x, 3, z, 0x7EEE)
        if (h % 5 !== 0) continue
        var altura = 4 + ((h >>> 8) % 3)
        var yy, lxx, lzz, r
        for (yy = 0; yy < altura; yy++) {
          level.setBlock(new BP(x, y0 + yy, z), OAK_LOG, 2)
        }
        for (yy = altura - 2; yy <= altura; yy++) {
          r = (yy === altura) ? 0 : 1
          for (lxx = -r; lxx <= r; lxx++) {
            for (lzz = -r; lzz <= r; lzz++) {
              if (r === 1 && lxx === 0 && lzz === 0) continue   // tronco
              var px = x + lxx
              var pz = z + lzz
              if (wallAt(px, pz, bits, f, tx, tz)) continue
              level.setBlock(new BP(px, y0 + yy, pz), OAK_LEAVES, 2)
            }
          }
        }
        n++
      }
    }
    return n
  }

  function markBuilt(key) {""")

rep("""    buildStairs(level, tx, tz, f, bx, bz)
    return n""",
    """    buildStairs(level, tx, tz, f, bx, bz)
    buildTrees(level, cx, cz, f)
    return n""")

# ------------------------------------------------------------- 5) API -------
rep("    paintMuseum: paintMuseum,",
    """    paintMuseum: paintMuseum,
    buildTrees: buildTrees,
    narrowOpen: narrowOpen,""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("andares 5/6 + arvores ok")
