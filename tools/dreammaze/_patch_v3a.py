import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:70].replace("\n", "\\n")
    s = s.replace(old, new)


# ------------------------------------------------- 1) mistura das texturas --
rep("""  var BRICKS = [
    stateOf('minecraft:stone_bricks'),
    stateOf('minecraft:cracked_stone_bricks'),
    stateOf('minecraft:mossy_stone_bricks'),
    stateOf('minecraft:moss_block')
  ]""",
    """  // Mistura FINA (sal e pimenta) das 3 variacoes de stone brick. Antes era
  // faixa: o hash (x*31 + z*17 + y*7) criava diagonais de uma variacao so.
  var WALL_MIX = [
    { id: 'minecraft:stone_bricks', w: 34 },
    { id: 'minecraft:mossy_stone_bricks', w: 33 },
    { id: 'minecraft:cracked_stone_bricks', w: 33 }
  ]
  var WALL_STATES = []
  for (var wmi = 0; wmi < WALL_MIX.length; wmi++) {
    WALL_MIX[wmi].st = stateOf(WALL_MIX[wmi].id)
    WALL_STATES.push(WALL_MIX[wmi].st)
  }
  var BRICKS = WALL_STATES""")

rep("""  function brickFor(x, y, z, f) {
    // andares com material unico (andar do museu / da biblioteca)
    if (f !== undefined && FLOOR_MAT[f]) return FLOOR_MAT[f]
    var h = (mod(x, 131) * 31 + mod(z, 113) * 17 + y * 7) & 1023
    if (h < 470) return BRICKS[0]         // stone_bricks       46%
    if (h < 700) return BRICKS[2]         // mossy_stone_bricks 22%
    if (h < 870) return BRICKS[1]         // cracked            17%
    return BRICKS[3]                      // moss_block         15%
  }""",
    """  // hash 3D de verdade: cada bloco e independente dos vizinhos, sem faixa
  function hash3(x, y, z, salt) {
    var h = (mul32(x | 0, 0x27D4EB2D) ^ mul32(z | 0, 0x165667B1) ^
      mul32(y | 0, 0x9E3779B1) ^ (salt | 0)) >>> 0
    h = (h ^ (h >>> 15)) >>> 0
    h = mul32(h, 0x85EBCA6B)
    h = (h ^ (h >>> 13)) >>> 0
    h = mul32(h, 0xC2B2AE35)
    return (h ^ (h >>> 16)) >>> 0
  }

  function pickMix(mix, x, y, z, salt) {
    if (mix.length === 1) return mix[0].st
    var r = hash3(x, y, z, salt) % 100
    for (var mi2 = 0; mi2 < mix.length; mi2++) {
      r -= mix[mi2].w
      if (r < 0) return mix[mi2].st
    }
    return mix[mix.length - 1].st
  }

  function brickFor(x, y, z, f) {
    var mix = (f !== undefined) ? FLOOR_MIX[f] : null
    if (!mix) mix = WALL_MIX
    return pickMix(mix, x, y, z, 0x51 + (f | 0) * 131)
  }""")

# ------------------------------------------------------ 2) material/andar ---
rep("""  // material do andar inteiro (parede + chao + teto).
  var MATS_BY_FLOOR = { 1: 'minecraft:bookshelf', 2: 'minecraft:smooth_quartz' }""",
    """  // material do andar inteiro (parede + chao + teto). Pode ser mistura.
  // andar 2 = bookshelf | andar 3 = smooth_quartz | andar 4 = deepslate
  var FLOOR_MIX = {
    1: [{ id: 'minecraft:bookshelf', w: 100 }],
    2: [{ id: 'minecraft:smooth_quartz', w: 100 }],
    3: [{ id: 'minecraft:deepslate_bricks', w: 50 },
        { id: 'minecraft:cracked_deepslate_bricks', w: 50 }]
  }""")

rep("""  var FLOOR_MAT = {}
  for (var fmk in MATS_BY_FLOOR) {
    FLOOR_MAT[fmk] = stateOf(MATS_BY_FLOOR[fmk])
  }""",
    """  for (var fmk in FLOOR_MIX) {
    var fmix = FLOOR_MIX[fmk]
    for (var fmi = 0; fmi < fmix.length; fmi++) fmix[fmi].st = stateOf(fmix[fmi].id)
  }""")

# --------------------------------------------- 3) materiais protegidos ------
rep("""  var MAT_LIST = ['minecraft:stone_bricks', 'minecraft:cracked_stone_bricks',
    'minecraft:mossy_stone_bricks', 'minecraft:moss_block',
    'minecraft:stone_brick_slab', 'minecraft:barrier']
  var MATS = {}
  for (var mi = 0; mi < MAT_LIST.length; mi++) MATS[MAT_LIST[mi]] = 1""",
    """  // TUDO que o gerador (ou a sala colada) escreve. Antes essa lista era so das
  // 4 pedras: assim que um andar virou bookshelf/quartz e as salas entraram,
  // esses blocos passaram a NAO ser reconhecidos como estrutura -> quebraveis.
  var MATS = {}
  var mi
  for (mi = 0; mi < WALL_MIX.length; mi++) MATS[WALL_MIX[mi].id] = 1
  for (var fmk2 in FLOOR_MIX) {
    for (mi = 0; mi < FLOOR_MIX[fmk2].length; mi++) MATS[FLOOR_MIX[fmk2][mi].id] = 1
  }
  MATS['minecraft:stone_brick_slab'] = 1
  MATS['minecraft:barrier'] = 1
  MATS['minecraft:ladder'] = 1
  for (var rmi = 0; rmi < ROOMS_DEF.length; rmi++) {
    var rpal = ROOMS_DEF[rmi].palette
    for (mi = 0; mi < rpal.length; mi++) {
      var rid = String(rpal[mi]).split('[')[0]
      if (rid !== 'minecraft:air') MATS[rid] = 1
    }
  }""")

# ---------------------------------------------- 4) quebra/coloca bloco ------
rep("""  function onBlockBreak(event) {
    try {
      var lvl = event.getLevel()
      if (String(lvl.dimension).indexOf('dreammaze') < 0) return
      if (!MATS[blockIdOf(event.getState())]) return
      var pos = event.getPos()
      if (!isStructurePos(pos.x, pos.y, pos.z)) return
      var pl = event.getPlayer()
      if (isOp(pl)) {
        // passe livre: quebra o que quiser. O bloco sai do chunk e fica assim
        // ate um /dreammaze rebuild explicito (o overlay nao guarda buraco).
        return
      }
      event.setCanceled(true)""",
    """  function posKey(pos) {
    return pos.x + ',' + pos.y + ',' + pos.z
  }

  // bloco que o jogador colocou: pode quebrar de novo (fila com poda)
  function onBlockPlace(event) {
    try {
      var lvl = event.getLevel()
      if (String(lvl.dimension).indexOf('dreammaze') < 0) return
      var k = posKey(event.getPos())
      DMZ.placed[k] = Date.now()
      DMZ.placedN = (DMZ.placedN | 0) + 1
      if (DMZ.placedN > 15000) {
        var corte = Date.now() - 1800000
        var novo = {}
        var q = 0
        for (var pk in DMZ.placed) {
          if (DMZ.placed[pk] >= corte) { novo[pk] = DMZ.placed[pk]; q++ }
        }
        DMZ.placed = novo
        DMZ.placedN = q
      }
    } catch (e) { }
  }

  function onBlockBreak(event) {
    try {
      var lvl = event.getLevel()
      if (String(lvl.dimension).indexOf('dreammaze') < 0) return
      var pos = event.getPos()
      var pl = event.getPlayer()
      // OP quebra o que quiser
      if (pl) { try { if (isOp(pl)) return } catch (eo) { } }
      // bloco posto pelo jogador: libera (e esquece)
      var k = posKey(pos)
      if (DMZ.placed[k]) { delete DMZ.placed[k]; return }
      var id = blockIdOf(event.getState())
      // estrutura = material do gerador OU posicao do gerador/sala
      var estrutural = !!MATS[id]
      if (!estrutural) {
        try { estrutural = isStructurePos(pos.x, pos.y, pos.z) } catch (ep) { estrutural = true }
      }
      if (!estrutural) return
      event.setCanceled(true)""")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("patch A ok")
