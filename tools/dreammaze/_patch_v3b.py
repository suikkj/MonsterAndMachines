import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:70].replace("\n", "\\n")
    s = s.replace(old, new)


# ------------------------------------------------------- 1) estado do DMZ ---
rep("  DMZ.roomsPlaced = DMZ.roomsPlaced || {}",
    """  DMZ.roomsPlaced = DMZ.roomsPlaced || {}
  DMZ.placed = DMZ.placed || {}
  DMZ.placedN = DMZ.placedN | 0
  DMZ.rgen = DMZ.rgen || {}
  DMZ.remodel = DMZ.remodel || null
  DMZ.remodelSalt = DMZ.remodelSalt | 0""")

# ------------------------------------------------- 2) makeBits com semente --
rep("""  function makeBits(tx, tz, f) {
    var st = seedOf(tx, tz, f, 1) || 1""",
    """  function makeBits(tx, tz, f, salt) {
    var st = seedOf(tx, tz, f, 0x2E00 + (salt | 0) * 7919) || 1""")

# --------------------------------------------- 3) genBits respeita remodel --
rep("""  function genBits(tx, tz, f) {
    var key = tx + '|' + tz + '|' + f
    var hit = DMZ.gen[key]
    if (hit) return hit""",
    """  function genBits(tx, tz, f) {
    var key = tx + '|' + tz + '|' + f
    var rg = DMZ.rgen[key]
    if (rg) return rg
    var hit = DMZ.gen[key]
    if (hit) return hit""")

# ------------------------------------------------- 4) refazer com animacao --
rep("  function rebuild(ctx, r) {",
    """  // pinta UMA camada horizontal do chunk inteiro com o labirinto atual
  function paintChunkLayer(level, cx, cz, f, layer) {
    var bx = cx * 16
    var bz = cz * 16
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var bits = effBits(tx, tz, f)
    var y = f * FPITCH + PLATE + layer
    var lx, lz, x, z, st
    for (lz = 0; lz < 16; lz++) {
      z = bz + lz
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        st = wallAt(x, z, bits) ? brickFor(x, y, z, f) : AIR
        level.setBlock(new BP(x, y, z), st, 2)
      }
    }
  }

  // /dreammaze remodel [raio]: sorteia labirintos NOVOS em volta do jogador e
  // troca parede por parede com a mesma animacao camada-a-camada da construcao.
  function remodel(ctx, r) {
    var player = ctx.source.player
    if (!player) return 0
    var server = player.level.getServer()
    var lvl = dreamLevel(server)
    if (!lvl) { msg(ctx, 'Dimensao nao encontrada'); return 0 }
    r = Math.max(1, Math.min(12, r | 0))
    var ccx = Math.floor(player.x) >> 4
    var ccz = Math.floor(player.z) >> 4
    var pf = Math.floor((player.y - PLATE) / FPITCH)
    if (pf < 0) pf = 0
    if (pf >= FLOORS) pf = FLOORS - 1
    var src = lvl.getChunkSource()
    DMZ.remodelSalt = ((DMZ.remodelSalt | 0) + 1) | 0
    var salt = DMZ.remodelSalt
    var q = []
    var tiles = {}
    var ff, dx, dz, cx, cz, tx, tz, key
    for (ff = Math.max(0, pf - 1); ff <= Math.min(FLOORS - 1, pf + 1); ff++) {
      for (dx = -r; dx <= r; dx++) {
        for (dz = -r; dz <= r; dz++) {
          cx = ccx + dx
          cz = ccz + dz
          try { if (!src.hasChunk(cx, cz)) continue } catch (e) { continue }
          q.push([cx, cz, ff])
          tx = Math.floor(cx / TILE_CHUNKS)
          tz = Math.floor(cz / TILE_CHUNKS)
          tiles[tx + '|' + tz + '|' + ff] = [tx, tz, ff]
        }
      }
    }
    for (key in tiles) {
      var t = tiles[key]
      DMZ.rgen[key] = makeBits(t[0], t[1], t[2], salt)
      DMZ.eff[key] = null
      delete DMZ.gen[key]
      var pre = t[0] + ',' + t[1] + ',' + t[2] + ','
      for (var mk in DMZ.mods) {
        if (mk.lastIndexOf(pre, 0) === 0) delete DMZ.mods[mk]
      }
    }
    DMZ.remodel = { active: true, queue: q, i: 0, layer: 0, salt: salt }
    msg(ctx, 'Refazendo o labirinto: ' + q.length + ' chunk-andares, ' +
      (q.length * WALLH / 20).toFixed(0) + ' s')
    return 1
  }

  function stopRemodel(ctx) {
    if (DMZ.remodel) DMZ.remodel.active = false
    if (ctx) msg(ctx, 'Refazer o labirinto: parado')
    return 1
  }

  // avanca 1 camada por tick = a parede sobe/afunda na frente do jogador
  function stepRemodel(server) {
    var rm = DMZ.remodel
    if (!rm || !rm.active) return
    var lvl = dreamLevel(server)
    if (!lvl) { rm.active = false; return }
    if (rm.i >= rm.queue.length) {
      rm.active = false
      DMZ.dirty = true
      return
    }
    var job = rm.queue[rm.i]
    paintChunkLayer(lvl, job[0], job[1], job[2], rm.layer)
    rm.layer++
    if (rm.layer >= WALLH) {
      rm.layer = 0
      rm.i++
    }
  }

  function rebuild(ctx, r) {""")

# ------------------------------------------------- 5) tick chama stepRemodel -
rep("      try { stepAnims() } catch (ea) { DMZ.stats.err++ }",
    """      try { stepAnims() } catch (ea) { DMZ.stats.err++ }
      try { stepRemodel(server) } catch (er) { DMZ.stats.err++ }""")

# ------------------------------------------------------- 6) comando remodel --
rep("""          .then(C.literal('reset')""",
    """          .then(C.literal('remodel')
            .requires(function (src) { return src.hasPermission(2) })
            .executes(function (ctx) { return remodel(ctx, 4) })
            .then(C.argument('raio', A.INTEGER.create(event))
              .executes(function (ctx) { return remodel(ctx, A.INTEGER.getResult(ctx, 'raio')) }))
            .then(C.literal('stop').executes(function (ctx) { return stopRemodel(ctx) })))
          .then(C.literal('reset')""")

# --------------------------------------------- 7) registra evento de colocar -
rep("""    var BreakEvent = Java.loadClass('net.neoforged.neoforge.event.level.BlockEvent$BreakEvent')
    NativeEvents.onEvent(BreakEvent, function (event) { if (stale('break')) return; onBlockBreak(event) })""",
    """    var BreakEvent = Java.loadClass('net.neoforged.neoforge.event.level.BlockEvent$BreakEvent')
    NativeEvents.onEvent(BreakEvent, function (event) { if (stale('break')) return; onBlockBreak(event) })
    var PlaceEvent = Java.loadClass('net.neoforged.neoforge.event.level.BlockEvent$EntityPlaceEvent')
    NativeEvents.onEvent(PlaceEvent, function (event) { if (stale('break')) return; onBlockPlace(event) })""")

# ------------------------------------------------------- 8) API p/ testes ---
rep("    edgeIsOpen: edgeIsOpen,",
    """    edgeIsOpen: edgeIsOpen,
    hash3: hash3,
    pickMix: pickMix,
    paintChunkLayer: paintChunkLayer,
    remodel: remodel,
    stepRemodel: stepRemodel,
    onBlockBreak: onBlockBreak,
    onBlockPlace: onBlockPlace,
    structMats: MATS,""")

rep("    roomRegion: ROOM_REGION, roomChance: ROOM_CHANCE, rooms: ROOMS_DEF,",
    """    roomRegion: ROOM_REGION, roomChance: ROOM_CHANCE, rooms: ROOMS_DEF,
    wallMix: WALL_MIX, floorMix: FLOOR_MIX,""")

rep("    matsByFloor: MATS_BY_FLOOR, animLayerEvery: ANIM_LAYER_EVERY",
    "    animLayerEvery: ANIM_LAYER_EVERY")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("patch B ok")
