import io, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, count=1):
    global s
    assert s.count(old) >= 1, "NAO ACHOU: " + old[:70]
    s = s.replace(old, new, count)


# ---------------------------------------------------------------- 1) config
rep("""  var SEED = 1337             // muda aqui para um labirinto totalmente diferente
  var STAIRS_PER_TILE = 6     // pocos de escada por andar""",
    """  var SEED = 1337             // muda aqui para um labirinto totalmente diferente
  var STAIRS_PER_TILE = 4     // pocos de escada por andar (era 6: menos escada = mais dificil)

  // ---- SALAS (Museu e Biblioteca, 24x24x20 = 2x2 celulas x 1 andar) --------
  var ROOM_REGION = 128       // 8x8 chunks = "a cada 64 chunks"
  var ROOM_CHANCE = 3         // % por regiao e por andar
  var ROOMS_DEF = __ROOMS__   // injetado pelo build_data.py a partir dos .schem
  // material do andar inteiro (parede + chao + teto).
  var MATS_BY_FLOOR = { 1: 'minecraft:bookshelf', 2: 'minecraft:smooth_quartz' }

  // ---- animacao de parede -------------------------------------------------
  var ANIM_LAYER_EVERY = 2    // ticks por camada (20 camadas = 2 s no total)""")

# ------------------------------------------------------- 2) estados por andar
rep("  var AIR = stateOf('minecraft:air')",
    """  var AIR = stateOf('minecraft:air')
  var FLOOR_MAT = {}
  for (var fmk in MATS_BY_FLOOR) {
    FLOOR_MAT[fmk] = stateOf(MATS_BY_FLOOR[fmk])
  }""")

# ------------------------------------------------------------ 3) brickFor(f)
rep("""  function brickFor(x, y, z) {
    var h = (mod(x, 131) * 31 + mod(z, 113) * 17 + y * 7) & 1023""",
    """  function brickFor(x, y, z, f) {
    // andares com material unico (andar do museu / da biblioteca)
    if (f !== undefined && FLOOR_MAT[f]) return FLOOR_MAT[f]
    var h = (mod(x, 131) * 31 + mod(z, 113) * 17 + y * 7) & 1023""")

# ------------------------------------------------------------ 4) salas
ROOMS = r"""  // ---------------------------------------------------------- SALAS -------
  var roomStates = {}      // id -> [BlockState]
  var roomBlocks = {}      // id -> [indice da paleta] (decodificado do RLE)
  var ROOM_BY_FLOOR = {}
  for (var rd = 0; rd < ROOMS_DEF.length; rd++) ROOM_BY_FLOOR[ROOMS_DEF[rd].floor] = ROOMS_DEF[rd]

  function decodeRoom(def) {
    if (roomBlocks[def.id]) return
    var pal = []
    for (var i = 0; i < def.palette.length; i++) pal.push(stateOf(def.palette[i]))
    roomStates[def.id] = pal
    var n = def.w * def.h * def.l
    var arr = new Array(n)
    var parts = def.rle.split(',')
    var k = 0
    var p, bits, c, v, r
    for (p = 0; p < parts.length; p++) {
      bits = parts[p].split(':')
      c = parseInt(bits[0], 10)
      v = parseInt(bits[1], 10)
      for (r = 0; r < c; r++) { arr[k++] = v }
    }
    roomBlocks[def.id] = arr
  }

  // sala sorteada para (regiao, andar)? determinista, 3% por regiao/andar
  function roomAt(rx, rz, f) {
    var def = ROOM_BY_FLOOR[f]
    if (!def) return null
    var key = rx + '_' + rz + '_' + f
    if (DMZ.roomCache[key] !== undefined) return DMZ.roomCache[key]
    var out = null
    var h = seedOf(rx, rz, f, 0x5A1A)
    if ((h % 100) < ROOM_CHANCE) {
      var bx = Math.ceil((rx * ROOM_REGION) / CELLP) * CELLP
      var bz = Math.ceil((rz * ROOM_REGION) / CELLP) * CELLP
      var k1 = (h >>> 9) % 9
      var k2 = (h >>> 17) % 9
      out = { id: def.id, ox: bx + k1 * CELLP, oz: bz + k2 * CELLP, w: def.w, h: def.h, l: def.l }
    }
    if (DMZ.roomN > 400) { DMZ.roomCache = {}; DMZ.roomN = 0 }
    DMZ.roomCache[key] = out
    DMZ.roomN++
    return out
  }

  // salas que podem alcancar (x,z) no andar f (4 regioes vizinhas)
  function roomsNear(x, z, f) {
    var out = []
    var rx0 = Math.floor((x - ROOM_REGION) / ROOM_REGION)
    var rx1 = Math.floor(x / ROOM_REGION)
    var rz0 = Math.floor((z - ROOM_REGION) / ROOM_REGION)
    var rz1 = Math.floor(z / ROOM_REGION)
    var rx, rz, r
    for (rx = rx0; rx <= rx1; rx++) {
      for (rz = rz0; rz <= rz1; rz++) {
        r = roomAt(rx, rz, f)
        if (r) out.push(r)
      }
    }
    return out
  }

  function inRoom(rooms, x, z) {
    var i, r
    for (i = 0; i < rooms.length; i++) {
      r = rooms[i]
      if (x >= r.ox && x < r.ox + r.w && z >= r.oz && z < r.oz + r.l) return r
    }
    return null
  }

  // aresta aberta do labirinto? (trata sala que cruza fronteira de tile)
  function edgeOpen(x, z, f, vertical) {
    var tx = Math.floor(x / TILE)
    var tz = Math.floor(z / TILE)
    var i = Math.floor(mod(x, TILE) / CELLP)
    var j = Math.floor(mod(z, TILE) / CELLP)
    if (i >= CELLS) { i = 0; tx++ }
    if (j >= CELLS) { j = 0; tz++ }
    var bits = effBits(tx, tz, f)
    if (j < 0 || j >= CELLS || i < 0 || i >= CELLS) return false
    return vertical ? ((bits[j * CELLS + i] & 1) !== 0) : ((bits[j * CELLS + i] & 2) !== 0)
  }

  // cava uma caixa (portas), so a fatia deste chunk
  function carveBox(level, x0, y0, z0, x1, y1, z1, cx, cz) {
    var bx = cx * 16
    var bz = cz * 16
    var ax = Math.max(x0, bx)
    var tx2 = Math.min(x1, bx + 15)
    var az = Math.max(z0, bz)
    var tz2 = Math.min(z1, bz + 15)
    var x, z, y
    for (x = ax; x <= tx2; x++) {
      for (z = az; z <= tz2; z++) {
        for (y = y0; y <= y1; y++) {
          level.setBlock(new BP(x, y, z), AIR, 2)
        }
      }
    }
  }

  // cola a fatia da sala que cai neste chunk e abre as portas
  function pasteRoom(level, r, cx, cz, f) {
    var def = ROOM_BY_FLOOR[f]
    decodeRoom(def)
    var arr = roomBlocks[r.id]
    var pal = roomStates[r.id]
    var bx = cx * 16
    var bz = cz * 16
    var y0 = f * FPITCH + 1
    var x, z, ry, lx, lz
    for (lz = 0; lz < 16; lz++) {
      z = bz + lz
      var rz2 = z - r.oz
      if (rz2 < 0 || rz2 >= r.l) continue
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        var rx2 = x - r.ox
        if (rx2 < 0 || rx2 >= r.w) continue
        for (ry = 0; ry < r.h; ry++) {
          var v = arr[(ry * r.l + rz2) * r.w + rx2]
          var st = pal[v]
          if (st) level.setBlock(new BP(x, y0 + ry, z), st, 2)
        }
      }
    }
    // sela a fresta de 1 bloco entre o teto da sala e a laje do labirinto
    var sy = y0 + r.h
    for (lz = 0; lz < 16; lz++) {
      z = bz + lz
      var rz3 = z - r.oz
      if (rz3 < 0 || rz3 >= r.l) continue
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        var rx3 = x - r.ox
        if (rx3 < 0 || rx3 >= r.w) continue
        if (!(rx3 === 0 || rx3 === r.w - 1 || rz3 === 0 || rz3 === r.l - 1)) continue
        level.setBlock(new BP(x, sy, z), brickFor(x, sy, z, f), 2)
      }
    }
    // portas: cada aresta ABERTA do labirinto que encosta na sala ganha um vao
    var d0 = y0 + 1
    var d1 = y0 + 4
    var k, zc, xc
    for (k = 0; k < 2; k++) {
      // oeste: parede em x = ox (a sala tem a propria parede ali)
      zc = r.oz + k * CELLP + 6
      if (edgeOpen(r.ox, zc, f, true)) {
        carveBox(level, r.ox, d0, zc - 1, r.ox, d1, zc + 1, cx, cz)
      }
      // leste: parede do labirinto em x = ox + 24, sala tem parede em ox + 23
      zc = r.oz + k * CELLP + 6
      if (edgeOpen(r.ox + 24, zc, f, true)) {
        carveBox(level, r.ox + 23, d0, zc - 1, r.ox + 24, d1, zc + 1, cx, cz)
      }
      // norte: parede em z = oz
      xc = r.ox + k * CELLP + 6
      if (edgeOpen(xc, r.oz, f, false)) {
        carveBox(level, xc - 1, d0, r.oz, xc + 1, d1, r.oz, cx, cz)
      }
      // sul: parede do labirinto em z = oz + 24, sala tem parede em oz + 23
      xc = r.ox + k * CELLP + 6
      if (edgeOpen(xc, r.oz + 24, f, false)) {
        carveBox(level, xc - 1, d0, r.oz + 23, xc + 1, d1, r.oz + 24, cx, cz)
      }
    }
  }

  function markBuilt(key) {"""

rep("  function markBuilt(key) {", ROOMS)

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("parte 1 ok")
