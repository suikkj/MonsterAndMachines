import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:70].replace("\n", "\\n")
    s = s.replace(old, new)


# remodel nao pode passar por cima das salas
rep("""    var bits = effBits(tx, tz, f)
    var y = f * FPITCH + PLATE + layer
    var lx, lz, x, z, st
    for (lz = 0; lz < 16; lz++) {
      z = bz + lz
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        st = wallAt(x, z, bits) ? brickFor(x, y, z, f) : AIR
        level.setBlock(new BP(x, y, z), st, 2)
      }
    }""",
    """    var bits = effBits(tx, tz, f)
    var y = f * FPITCH + PLATE + layer
    var rooms = roomsNear(bx + 8, bz + 8, f)
    var lx, lz, x, z, st
    for (lz = 0; lz < 16; lz++) {
      z = bz + lz
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        if (rooms.length && inRoom(rooms, x, z)) continue   // sala fica intacta
        st = wallAt(x, z, bits) ? brickFor(x, y, z, f) : AIR
        level.setBlock(new BP(x, y, z), st, 2)
      }
    }""")

# ao terminar, o labirinto novo vira o oficial (nao deixa rgen crescendo)
rep("""    if (rm.i >= rm.queue.length) {
      rm.active = false
      DMZ.dirty = true
      return
    }""",
    """    if (rm.i >= rm.queue.length) {
      rm.active = false
      DMZ.dirty = true
      // consolida: o labirinto novo passa a ser o gerado (senao DMZ.rgen cresce sem fim)
      for (var rk in DMZ.rgen) {
        DMZ.gen[rk] = DMZ.rgen[rk]
        DMZ.eff[rk] = null
      }
      DMZ.rgen = {}
      return
    }""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("remodel blindado nas salas + consolidacao ok")
