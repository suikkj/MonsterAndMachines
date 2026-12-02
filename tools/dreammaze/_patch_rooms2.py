import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=None):
    global s
    n = s.count(old)
    assert n >= 1, "NAO ACHOU: " + old[:80]
    if cnt is not None:
        assert n == cnt, f"esperava {cnt} ocorrencias, achei {n}: " + old[:60]
    s = s.replace(old, new)


# 1) nome unico (ja existe edgeOpen(bits,axis,i,j) mais abaixo)
s = s.replace("function edgeOpen(x, z, f, vertical)", "function edgeIsOpen(x, z, f, vertical)")
s = s.replace("if (edgeOpen(r.ox, zc, f, true))", "if (edgeIsOpen(r.ox, zc, f, true))")
s = s.replace("if (edgeOpen(r.ox + 24, zc, f, true))", "if (edgeIsOpen(r.ox + 24, zc, f, true))")
s = s.replace("if (edgeOpen(xc, r.oz, f, false))", "if (edgeIsOpen(xc, r.oz, f, false))")
s = s.replace("if (edgeOpen(xc, r.oz + 24, f, false))", "if (edgeIsOpen(xc, r.oz + 24, f, false))")

# 2) brickFor agora recebe o andar (as duas ocorrencias: laje e parede)
rep("""level.setBlock(new BP(x, y, z), brickFor(x, y, z), 2)
        }
        n++""",
    """level.setBlock(new BP(x, y, z), brickFor(x, y, z, f), 2)
        }
        n++""", 2)

# 3) buildFloor: pula parede dentro de sala, cola a sala, abre portas
rep("""    var bits = effBits(tx, tz, f)
    var y0 = f * FPITCH + PLATE
    var y1 = y0 + WALLH
    var n = 0""",
    """    var bits = effBits(tx, tz, f)
    var y0 = f * FPITCH + PLATE
    var y1 = y0 + WALLH
    var n = 0
    var rooms = roomsNear(bx + 8, bz + 8, f)""")

rep("""    for (var lz = 0; lz < 16; lz++) {
      var z = bz + lz
      for (var lx = 0; lx < 16; lx++) {
        var x = bx + lx
        if (!wallAt(x, z, bits)) continue
        for (var y = y0; y < y1; y++) {
          level.setBlock(new BP(x, y, z), brickFor(x, y, z, f), 2)
        }
        n++
      }
    }
    buildStairs(level, tx, tz, f, bx, bz)
    return n""",
    """    for (var lz = 0; lz < 16; lz++) {
      var z = bz + lz
      for (var lx = 0; lx < 16; lx++) {
        var x = bx + lx
        if (!wallAt(x, z, bits)) continue
        if (rooms.length && inRoom(rooms, x, z)) continue   // a sala tem parede propria
        for (var y = y0; y < y1; y++) {
          level.setBlock(new BP(x, y, z), brickFor(x, y, z, f), 2)
        }
        n++
      }
    }
    // salas (museu no andar 2, biblioteca no 3)
    var rq
    for (rq = 0; rq < rooms.length; rq++) {
      var rr = rooms[rq]
      if (rr.ox + rr.w <= bx || rr.ox > bx + 15) continue
      if (rr.oz + rr.l <= bz || rr.oz > bz + 15) continue
      pasteRoom(level, rr, cx, cz, f)
      DMZ.roomsPlaced[rr.id + '@' + rr.ox + ',' + rr.oz + ',' + f] = 1
    }
    buildStairs(level, tx, tz, f, bx, bz)
    return n""")

# 4) buildStairs: nao constroi poco dentro de sala
rep("""      if (ox + 2 < bx || ox > bx + 15 || oz + 2 < bz || oz > bz + 15) continue""",
    """      if (ox + 2 < bx || ox > bx + 15 || oz + 2 < bz || oz > bz + 15) continue
      var rsc = roomsNear(ox + 1, oz + 1, f)
      if (rsc.length && inRoom(rsc, ox + 1, oz + 1)) continue""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("parte 2 ok")
