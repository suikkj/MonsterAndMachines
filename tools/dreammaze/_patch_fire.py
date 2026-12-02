import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:70].replace("\n", "\\n")
    s = s.replace(old, new)


# ---------------------------------------------- 1) laje: 2 blocos, 2 donos ---
rep("""        if (stairHoleAt(x, z, f - 1, tx, tz)) continue
        for (var y = y0; y < y0 + PLATE; y++) {
          level.setBlock(new BP(x, y, z), brickFor(x, y, z, f), 2)
        }""",
    """        if (stairHoleAt(x, z, f - 1, tx, tz)) continue
        for (var y = y0; y < y0 + PLATE; y++) {
          // Dois blocos entre andares, cada um do dono certo:
          //   camada de baixo  = TETO do andar de baixo  -> material de f-1
          //   camada de cima   = CHAO do andar f        -> material de f
          // Antes as duas camadas usavam o material de f, entao o teto do
          // andar 1 aparecia de bookshelf (material do andar 2).
          var mat = (y === y0) ? (f - 1) : f
          level.setBlock(new BP(x, y, z), brickFor(x, y, z, mat), 2)
        }""")

# ------------------------------------------------------- 2) guarda de fogo ---
rep("""  function onBlockPlace(event) {
    try {
      var lvl = event.getLevel()
      if (String(lvl.dimension).indexOf('dreammaze') < 0) return
      var k = posKey(event.getPos())""",
    """  var FIRE_IDS = { 'minecraft:fire': 1, 'minecraft:soul_fire': 1 }
  var NO_FIRE_ITEMS = {
    'minecraft:flint_and_steel': 1, 'minecraft:fire_charge': 1,
    'minecraft:lava_bucket': 1
  }

  function itemIdOf(stack) {
    try { return String(REG.ITEM.getKey(stack.getItem())) } catch (e) { return '' }
  }

  // acendendor barrado na dimensao (isqueiro, carga de fogo, balde de lava)
  function onRightClickBlock(event) {
    try {
      var lvl = event.getLevel()
      if (String(lvl.dimension).indexOf('dreammaze') < 0) return
      var st = event.getItemStack()
      if (!st || st.isEmpty()) return
      if (!NO_FIRE_ITEMS[itemIdOf(st)]) return
      event.setCanceled(true)
      var pl = event.getEntity()
      if (pl) pl.displayClientMessage(Text.literal('Fogo e lava sao proibidos no labirinto'), true)
    } catch (e) { }
  }

  // rede de seguranca: apaga qualquer fogo que apareca perto de jogador
  function guardFire(server) {
    var players = server.getPlayerList().getPlayers()
    var i, x, y, z, st
    for (i = 0; i < players.size(); i++) {
      var pl = players.get(i)
      if (String(pl.level.dimension).indexOf('dreammaze') < 0) continue
      var lvl = pl.level
      var f = Math.floor((pl.y - PLATE) / FPITCH)
      if (f < 0) f = 0
      if (f >= FLOORS) f = FLOORS - 1
      var px = Math.floor(pl.x)
      var pz = Math.floor(pl.z)
      var y0 = f * FPITCH + PLATE
      var y1 = y0 + WALLH
      var n = 0
      for (x = px - 12; x <= px + 12; x++) {
        for (z = pz - 12; z <= pz + 12; z++) {
          for (y = y0; y <= y1; y++) {
            st = lvl.getBlockState(new BP(x, y, z))
            if (st != null && FIRE_IDS[blockIdOf(st)]) {
              lvl.setBlock(new BP(x, y, z), AIR, 2)
              n++
            }
          }
        }
      }
      if (n > 0) DMZ.fireKilled = (DMZ.fireKilled | 0) + n
    }
  }

  function onBlockPlace(event) {
    try {
      var lvl = event.getLevel()
      if (String(lvl.dimension).indexOf('dreammaze') < 0) return
      // fogo colocado por dispenser / balde tambem barra
      try {
        var posto = blockIdOf(event.getPlacedBlock())
        if (FIRE_IDS[posto]) { event.setCanceled(true); return }
      } catch (ef) { }
      var k = posKey(event.getPos())""")

# --------------------------------------------- 3) tick chama guardFire ------
rep("      try { stepRemodel(server) } catch (er) { DMZ.stats.err++ }",
    """      try { stepRemodel(server) } catch (er) { DMZ.stats.err++ }
      if (tc % 40 === 0 && !stalled) { try { guardFire(server) } catch (ef) { DMZ.stats.err++ } }""")

# ------------------------------------------------- 4) registra o RightClick --
rep("""    var PlaceEvent = Java.loadClass('net.neoforged.neoforge.event.level.BlockEvent$EntityPlaceEvent')
    NativeEvents.onEvent(PlaceEvent, function (event) { if (stale('break')) return; onBlockPlace(event) })""",
    """    var PlaceEvent = Java.loadClass('net.neoforged.neoforge.event.level.BlockEvent$EntityPlaceEvent')
    NativeEvents.onEvent(PlaceEvent, function (event) { if (stale('break')) return; onBlockPlace(event) })
    var RightClick = Java.loadClass('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickBlock')
    NativeEvents.onEvent(RightClick, function (event) { if (stale('break')) return; onRightClickBlock(event) })""")

# ------------------------------------------------------------- 5) API -------
rep("    onBlockPlace: onBlockPlace,",
    """    onBlockPlace: onBlockPlace,
    onRightClickBlock: onRightClickBlock,
    guardFire: guardFire,""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("laje 2 donos + guarda de fogo ok")
