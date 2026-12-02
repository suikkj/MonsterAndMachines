import io, os, re

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:70].replace("\n", "\\n")
    s = s.replace(old, new)


# 1) estado novo do DMZ
rep("  DMZ.breakMsg = DMZ.breakMsg || {}",
    """  DMZ.breakMsg = DMZ.breakMsg || {}
  DMZ.roomCache = DMZ.roomCache || {}
  DMZ.roomN = DMZ.roomN | 0
  DMZ.anims = DMZ.anims || []
  DMZ.roomsPlaced = DMZ.roomsPlaced || {}""")

# 2) carveOrFill com material do andar
s = s.replace("solid ? brickFor(x, y, z) : AIR", "solid ? brickFor(x, y, z, f) : AIR")

# 3) animacao: pinta uma camada e enfileira
rep("  function shiftOneWall(server, level, player) {",
    """  // pinta UMA camada horizontal da parede (y = camada absoluta)
  function paintWallLayer(level, tx, tz, axis, i, j, y, solid, f) {
    var x, z
    if (axis === 'W') {
      x = tx * TILE + i * CELLP
      var z0 = tz * TILE + j * CELLP + 1
      for (z = z0; z < z0 + CELLP - 1; z++) {
        level.setBlock(new BP(x, y, z), solid ? brickFor(x, y, z, f) : AIR, 2)
      }
    } else {
      z = tz * TILE + j * CELLP
      var x0 = tx * TILE + i * CELLP + 1
      for (x = x0; x < x0 + CELLP - 1; x++) {
        level.setBlock(new BP(x, y, z), solid ? brickFor(x, y, z, f) : AIR, 2)
      }
    }
  }

  // parede que sobe (fechando) ou afunda (abrindo) camada por camada
  function queueWallAnim(level, tx, tz, f, axis, i, j, solid) {
    var k, l
    for (k = 0; k < DMZ.anims.length; k++) {
      l = DMZ.anims[k]
      if (l.tx === tx && l.tz === tz && l.f === f && l.axis === axis && l.i === i && l.j === j) {
        l.solid = solid
        l.step = 0
        return
      }
    }
    if (DMZ.anims.length > 64) DMZ.anims.shift()
    DMZ.anims.push({ lvl: level, tx: tx, tz: tz, f: f, axis: axis, i: i, j: j, solid: solid, step: 0, wait: 0 })
  }

  // avanca as animacoes; roda TODO tick, mesmo com as paredes desligadas
  function stepAnims() {
    if (!DMZ.anims.length) return
    var keep = []
    var a, an, layer, y, k
    for (a = 0; a < DMZ.anims.length; a++) {
      an = DMZ.anims[a]
      an.wait = (an.wait | 0) + 1
      if (an.wait < ANIM_LAYER_EVERY) { keep.push(an); continue }
      an.wait = 0
      // fechando: sobe do chao; abrindo: desce do teto
      layer = an.solid ? an.step : (WALLH - 1 - an.step)
      y = an.f * FPITCH + PLATE + layer
      paintWallLayer(an.lvl, an.tx, an.tz, an.axis, an.i, an.j, y, an.solid, an.f)
      an.step++
      if (an.step < WALLH) {
        keep.push(an)
      } else {
        try {
          an.lvl.playSound(null, an.tx * TILE + an.i * CELLP, y, an.tz * TILE + an.j * CELLP,
            an.solid ? 'minecraft:block.stone.place' : 'minecraft:block.stone.break',
            'blocks', 1.0, an.solid ? 0.7 : 1.2)
        } catch (es) { }
      }
    }
    DMZ.anims = keep
  }

  function shiftOneWall(server, level, player) {""")

# 4) shift usa a animacao
rep("      carveOrFill(level, tx, tz, pf, axis, i, j, !target)",
    "      queueWallAnim(level, tx, tz, pf, axis, i, j, !target)")

# 5) tick chama stepAnims sempre
rep("      if (DMZ.queueN > 0 && !stalled) drainQueue(server)",
    """      if (DMZ.queueN > 0 && !stalled) drainQueue(server)
      try { stepAnims() } catch (ea) { DMZ.stats.err++ }""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("parte 3 ok")
