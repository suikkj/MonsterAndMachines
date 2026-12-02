import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:70].replace("\n", "\\n")
    s = s.replace(old, new)


# avisa quando algum bloco da sala nao existe no pack
rep("""    roomBlocks[def.id] = arr
  }""",
    """    roomBlocks[def.id] = arr
    var faltando = 0
    for (var q = 0; q < pal.length; q++) if (!pal[q]) faltando++
    if (faltando > 0) {
      console.warn('[DreamMaze] sala ' + def.id + ': ' + faltando +
        ' bloco(s) nao existem neste pack e viraram ar')
    }
  }""")

# expoe para os testes
rep("    tileConnected: tileConnected,",
    """    tileConnected: tileConnected,
    roomAt: roomAt,
    roomsNear: roomsNear,
    inRoom: inRoom,
    pasteRoom: pasteRoom,
    decodeRoom: decodeRoom,
    edgeIsOpen: edgeIsOpen,""")

rep("    cellp: CELLP, cells: CELLS, tile: TILE, seed: SEED, stairs: STAIRS_PER_TILE, height: HEIGHT",
    """    cellp: CELLP, cells: CELLS, tile: TILE, seed: SEED, stairs: STAIRS_PER_TILE, height: HEIGHT,
    roomRegion: ROOM_REGION, roomChance: ROOM_CHANCE, rooms: ROOMS_DEF,
    matsByFloor: MATS_BY_FLOOR, animLayerEvery: ANIM_LAYER_EVERY""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("api de salas exposta")
