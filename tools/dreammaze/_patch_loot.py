import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:70].replace("\n", "\\n")
    s = s.replace(old, new)


# 1) tabela de loot por bloco da sala
rep("""  var roomStates = {}      // id -> [BlockState]""",
    """  // bloco da sala -> tabela de loot (bau vira bau de loot)
  var ROOM_LOOT = { 'minecraft:chest': 'dreammaze:chests/biblioteca' }
  var roomLootIdx = {}     // id -> { indiceDaPaleta: tabela }
  var roomStates = {}      // id -> [BlockState]""")

# 2) decodeRoom monta o mapa de loot
rep("""    roomStates[def.id] = pal
    var n = def.w * def.h * def.l""",
    """    roomStates[def.id] = pal
    var lootMap = {}
    for (var li = 0; li < def.palette.length; li++) {
      var base = String(def.palette[li]).split('[')[0]
      if (ROOM_LOOT[base]) lootMap[li] = ROOM_LOOT[base]
    }
    roomLootIdx[def.id] = lootMap
    var n = def.w * def.h * def.l""")

# 3) attachLoot helper
rep("""  function markBuilt(key) {""",
    """  // transforma o bau da sala em bau de LOOT (loot table do datapack).
  // 1.21.1: setLootTable(ResourceKey) e setLootTableSeed(long) sao separados.
  function attachLoot(level, x, y, z, tableId) {
    try {
      var be = level.getBlockEntity(new BP(x, y, z))
      if (!be || !be.setLootTable) return false
      if (!DMZ.rkLoot) {
        DMZ.rkLoot = Java.loadClass('net.minecraft.resources.ResourceKey')
        DMZ.regs = Java.loadClass('net.minecraft.core.registries.Registries')
      }
      be.setLootTable(DMZ.rkLoot.create(DMZ.regs.LOOT_TABLE, RL.parse(tableId)))
      be.setLootTableSeed(((x * 341873128712 + z * 132897987541 + y * 42317861) | 0))
      return true
    } catch (e) {
      console.error('[DreamMaze] loot table falhou em ' + x + ',' + y + ',' + z + ': ' + e)
      return false
    }
  }

  function markBuilt(key) {""")

# 4) pasteRoom cola e ja aplica o loot
rep("""        for (ry = 0; ry < r.h; ry++) {
          var v = arr[(ry * r.l + rz2) * r.w + rx2]
          var st = pal[v]
          if (st) level.setBlock(new BP(x, y0 + ry, z), st, 2)
        }""",
    """        for (ry = 0; ry < r.h; ry++) {
          var v = arr[(ry * r.l + rz2) * r.w + rx2]
          var st = pal[v]
          if (!st) continue
          level.setBlock(new BP(x, y0 + ry, z), st, 2)
          var lt = lootMap[v]
          if (lt) attachLoot(level, x, y0 + ry, z, lt)
        }""")

# 5) lootMap no escopo da funcao
rep("""    var arr = roomBlocks[r.id]
    var pal = roomStates[r.id]""",
    """    var arr = roomBlocks[r.id]
    var pal = roomStates[r.id]
    var lootMap = roomLootIdx[r.id] || {}""")

# 6) API de teste
rep("    pasteRoom: pasteRoom,",
    """    pasteRoom: pasteRoom,
    attachLoot: attachLoot,
    roomLootIdx: roomLootIdx,
    roomLoot: ROOM_LOOT,""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("loot dos baus ok")
