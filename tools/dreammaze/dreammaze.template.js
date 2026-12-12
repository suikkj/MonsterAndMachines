// ============================================================================
//  DreamMaze v2  —  labirinto PROCEDURAL e infinito, 10 andares
//
//  Geometria (baseada no Labirinto2.schematic): parede de 1 bloco, corredor de 11
//  (passo 12). Cada tile de 384x384 (24x24 chunks) x cada andar tem labirinto
//  proprio, gerado por PRNG deterministica de 32 bits — nada de padrao fixo.
//
//  Salas: Museu (andar 2) e Biblioteca (andar 3), 24x24x20, 3% por 64 chunks.
//
//  Escadas: 4 pocos por (tile, andar) em caracol de lajes (degrau de 0,5),
//  ligando o andar f ao f+1. Como os pocos mudam de celula a cada andar, subir
//  duas vezes leva a lugares sem relacao -> o jogador nao memoriza o mapa.
//
//  Nao usar const/let (o reload reavalia o script no mesmo contexto Rhino).
// ============================================================================
(function () {

  // --------------------------------------------------------------- config ---
  var DIM_ID = 'dreammaze:dreammaze'
  var FLOORS = 10             // andares
  var PLATE = 2               // espessura da laje (stone_bricks + moss_block)
  var WALLH = 20              // altura da parede acima do piso (medido no .schem)
  var FPITCH = PLATE + WALLH  // 22 = passo vertical de um andar
  var HEIGHT = 224            // altura total da dimensao

  var CELLP = 12              // passo da celula: 1 parede + 11 corredor (salas largas)
  var CELLS = 32              // celulas por eixo do tile
  var TILE = CELLP * CELLS    // 384 (multiplo de 16 -> emenda perfeita)
  var TILE_CHUNKS = TILE / 16 // 24

  // Passe livre = nivel de permissao 2 (OP de servidor, o mesmo que /gamemode,
  // /tp, /give). Nao e lista fixa de nick: quem for opado ganha na hora, quem for
  // desopado perde na hora. Quem nao e OP continua sem voar e sem quebrar a
  // estrutura do labirinto.
  var OP_LEVEL = 2

  var SEED = 1337             // muda aqui para um labirinto totalmente diferente
  var STAIRS_PER_TILE = 4     // pocos de escada por andar (era 6: menos escada = mais dificil)

  // ---- SALAS (Museu e Biblioteca, 24x24x20 = 2x2 celulas x 1 andar) --------
  var ROOM_REGION = 128       // 8x8 chunks = "a cada 64 chunks"
  var ROOM_CHANCE = 20        // % por regiao e por andar (era 3)
  var ROOMS_DEF = __ROOMS__   // injetado pelo build_data.py a partir dos .schem
  // material do andar inteiro (parede + chao + teto). Pode ser mistura.
  // andar 2 = bookshelf | andar 3 = smooth_quartz | andar 4 = deepslate
  var FLOOR_MIX = {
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
        { id: 'minecraft:iron_ore', w: 3 }],
    // andar 7: arquivo de lama (paleta do mapa DontTurnLeft: mud + madeira
    // escura + estante). Tudo bloco cheio; `mud_brick_wall` nao entra porque
    // parede vazada contradiz "as paredes sao macicas".
    6: [{ id: 'minecraft:mud_bricks', w: 45 },
        { id: 'minecraft:packed_mud', w: 25 },
        { id: 'minecraft:stripped_spruce_wood', w: 20 },
        { id: 'minecraft:bookshelf', w: 10 }],
    // andar 8: aniversario/playroom -- parede acolchoada rosa e branca
    7: [{ id: 'minecraft:white_concrete', w: 56 },
        { id: 'minecraft:pink_concrete', w: 44 }]
  }

  var NARROW_FLOOR = 4        // andar 5: corredores de 1 bloco
  // cultivo: nunca sobrescrito por recolagem (o jogador colhe e replanta)
  var CULTIVO_RE = /farmland|wheat|carrots|potatoes|beetroots|pumpkin_stem|melon_stem|sugar_cane/
  var SEWAGE_Y0 = -22         // esgoto: piso (abaixo do Y:0)
  var SEWAGE_TOP = -1         // esgoto: teto, logo abaixo da laje do andar 1
  var SEWAGE_STEP = 12        // ritmo dos pilares/canais
  var TREE_FLOOR = 5          // andar 6: caverna com carvalhos

  // ---- animacao de parede -------------------------------------------------
  var ANIM_LAYER_EVERY = 2    // ticks por camada (20 camadas = 2 s no total)

  var SCAN_R = 6              // raio (chunks) que acompanha o jogador (era 8)
  var SHIFT_PERIOD = 6000     // 5 min entre ondas de parede (era 40 s)
  var SHIFT_COOLDOWN = 7200   // 6 min por jogador (era 25 s)
  var SHIFT_WAVE = 2          // paredes que fecham na onda (e reabrem 5 s depois)
  var SHIFT_REOPEN = 100      // ticks ate reabrir (5 s)
  var SHIFT_MAX_DIST = 6      // raio em celulas ao redor do jogador (era 4)
  var BUILD_BUDGET_MS = 10    // orcamento por tick (28 ms derrubava o TPS)
  var BUILD_MAX_PER_TICK = 2  // teto de chunk-andares por tick (~1k blocos cada)

  // orcamento adaptativo: se o servidor ja esta atrasado, constroi quase nada
  // ms entre ticks, medido por nos mesmos (delta de parede). Nao depende de API
  // do MinecraftServer, que muda de versao para versao.
  // [valor, fonte]: 'api' = ms de trabalho por tick (MSPT);
  // 'parede' = ms entre ticks (>= 50 quando saudavel)
  function tickInfo() {
    var s = DMZ.srv
    if (s) {
      var v = 0
      try { if (s.getCurrentSmoothedTickTime) { v = s.getCurrentSmoothedTickTime(); if (v > 0) return [v, 'api'] } } catch (e1) { }
      try { if (s.getAverageTickTimeNanos) { v = s.getAverageTickTimeNanos() / 1000000; if (v > 0) return [v, 'api'] } } catch (e2) { }
      try { if (s.getAverageTickTime) { v = s.getAverageTickTime(); if (v > 0) return [v, 'api'] } } catch (e3) { }
    }
    var t = DMZ.tickEma | 0
    return [t > 0 ? t : 50, 'parede']
  }

  function tickMedio() {
    var ti = tickInfo()
    var v = ti[0]
    if (!(v > 0) || v > 5000) v = 50
    return v
  }

  function budgetAgora(server) {
    var ti = tickInfo()
    var t = ti[0], fonte = ti[1]
    DMZ.tickFonte = fonte
    var ms, max
    if (fonte === 'api') {
      // MSPT: 15-40 e' normal; acima de 45 o servidor esta perdendo tick
      if (t > 45) { ms = 2; max = 1 }
      else if (t > 38) { ms = 4; max = 1 }
      else if (t > 30) { ms = 7; max = 2 }
      else { ms = 8; max = 3 }
    } else {
      // ms entre ticks: 50 = 20 tps
      if (t > 120) { ms = 2; max = 1 }
      else if (t > 70) { ms = 4; max = 1 }
      else if (t > 55) { ms = 6; max = 1 }
      else if (t > 48) { ms = 8; max = 2 }
      else { ms = 8; max = 3 }
    }
    return [ms, max]
  }

  // anel de 8 posicoes ao redor da coluna central do poco (ordem horaria)
  var RINGX = [0, 1, 2, 2, 2, 1, 0, 0]
  var RINGZ = [0, 0, 0, 1, 2, 2, 2, 1]

  // ------------------------------------------------------------- wrappers ---
  var BP = Java.loadClass('net.minecraft.core.BlockPos')
  var RL = Java.loadClass('net.minecraft.resources.ResourceLocation')
  var REG = Java.loadClass('net.minecraft.core.registries.BuiltInRegistries')
  var CHUNK_PKT = null
  try { CHUNK_PKT = Java.loadClass('net.minecraft.network.protocol.game.ClientboundLevelChunkWithLightPacket') } catch (e) {
    console.error('[DreamMaze] sem ClientboundLevelChunkWithLightPacket: ' + e)
  }

  function stateOf(id) {
    try {
      var b = REG.BLOCK.get(RL.parse(id))
      return b == null ? null : b.defaultBlockState()
    } catch (e) {
      console.error('[DreamMaze] blockstate falhou para ' + id + ': ' + e)
      return null
    }
  }

  // aplica uma propriedade do blockstate ("facing=east") num BlockState
  function applyProp(st, nome, valor) {
    try {
      var def = st.getBlock().getStateDefinition()
      var prop = def.getProperty(nome)
      if (!prop) return st
      var it = prop.getPossibleValues().iterator()
      while (it.hasNext()) {
        var v = it.next()
        if (String(v) === valor) return st.setValue(prop, v)
      }
    } catch (e) { }
    return st
  }

  // aceita o estado completo, com ou sem [propriedades]
  function stateOfSpec(spec) {
    var spec2 = String(spec)
    var i = spec2.indexOf('[')
    if (i < 0) return stateOf(spec2)
    var st = stateOf(spec2.substring(0, i))
    if (!st) return null
    try {
      var fim = spec2.lastIndexOf(']')
      var inner = spec2.substring(i + 1, fim > i ? fim : spec2.length)
      var parts = inner.split(',')
      for (var k = 0; k < parts.length; k++) {
        var eq = parts[k].indexOf('=')
        if (eq < 0) continue
        st = applyProp(st, parts[k].substring(0, eq), parts[k].substring(eq + 1))
      }
    } catch (e) { }
    return st
  }

  var AIR = stateOf('minecraft:air')
  var SEW_FLOOR = [
    stateOf('minecraft:mud_bricks'), stateOf('minecraft:stone_bricks'),
    stateOf('minecraft:cracked_stone_bricks'), stateOf('minecraft:deepslate_tiles')
  ]
  var SEW_CEIL = stateOf('minecraft:stone_bricks')
  var SEW_PILLAR = stateOf('minecraft:deepslate_tiles')
  var SEW_WATER = stateOf('minecraft:water')
  var SEW_LIGHT = null
  try { SEW_LIGHT = stateOfSpec('minecraft:lantern[hanging=true]') } catch (eSL) { SEW_LIGHT = stateOf('minecraft:lantern') }
  // ESGOTO v3: labirinto proprio, de saloes. Celula de 24 (2x2 chunks), parede
  // de 2, salao de 22 e passagem de 4. Nada a ver com a malha de 12 dos andares.
  var SEW_CELL = 24
  var SEW_WALL = 2
  var SEW_MARK = stateOf('minecraft:polished_deepslate')   // marca do layout v3

  // Conectividade GARANTIDA por construcao (o sorteio de 26% solidas + 70%
  // de portas fragmentava em ilhas: 14 de 284 saloes num componente):
  //   - a porta OESTE de toda celula e' sempre aberta -> cada linha e' corredor;
  //   - a porta NORTE abre em toda coluna multipla de 4 -> corredores verticais
  //     ligam todas as linhas;
  //   - 30% de portas norte extras viram atalhos (nao arvore pura).
  function sewWallAt(x, z) {
    var ci = Math.floor(x / SEW_CELL)
    var cj = Math.floor(z / SEW_CELL)
    var lx = mod(x, SEW_CELL)
    var lz = mod(z, SEW_CELL)
    if (lx >= SEW_WALL && lz >= SEW_WALL) return false      // salao aberto
    if (lx < SEW_WALL) {
      // parede oeste: porta sempre aberta (faixa 9..12)
      return !(lz >= 9 && lz <= 12)
    }
    // parede norte: ligacao garantida a cada 4 colunas, + 30% de atalho
    var abre = (mod(ci, 4) === 0) || (hash3(ci, 44, cj, 0x5E5) % 100 < 30)
    if (!abre) return true
    return !(lx >= 9 && lx <= 12)
  }

  for (var fmk in FLOOR_MIX) {
    var fmix = FLOOR_MIX[fmk]
    for (var fmi = 0; fmi < fmix.length; fmi++) fmix[fmi].st = stateOf(fmix[fmi].id)
  }
  var SLAB = stateOf('minecraft:stone_brick_slab')   // default = type=bottom (degrau 0,5)
  // Mistura FINA (sal e pimenta) das 3 variacoes de stone brick. Antes era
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
  var BRICKS = WALL_STATES

  // ------------------------------------------------------- utilidades num ---
  function mod(a, n) { return ((a % n) + n) % n }

  // o jogador tem OP (nivel 2)? vale para suikkj e para qualquer outro opado.
  function isOp(player) {
    if (!player) return false
    try { return !!player.hasPermissions(OP_LEVEL) } catch (e) { }
    // fallback: lista de OPs do servidor, caso a wrapper nao exponha hasPermissions
    try {
      var srv = player.level.getServer()
      if (srv) {
        var pl = srv.getPlayerList()
        var gp = null
        try { gp = player.getGameProfile() } catch (e3) { gp = player.gameProfile }
        if (gp && pl.isOp(gp)) return true
      }
    } catch (e2) { }
    return false
  }

  // multiplicacao 32 bits exata SEM Math.imul (o Rhino do KubeJS pode nao ter)
  function mul32(a, b) {
    a = a >>> 0
    b = b >>> 0
    var aLo = a & 0xffff, aHi = a >>> 16
    var bLo = b & 0xffff, bHi = b >>> 16
    var mid = ((aLo * bHi) + (aHi * bLo)) & 0xffff
    return ((aLo * bLo) + (mid * 65536)) >>> 0
  }

  function xs32(s) {
    s = s >>> 0
    s = (s ^ (s << 13)) >>> 0
    s = (s ^ (s >>> 17)) >>> 0
    s = (s ^ (s << 5)) >>> 0
    return s >>> 0
  }

  function mix32(h, v) { return mul32((h ^ (v >>> 0)) >>> 0, 16777619) }

  function seedOf(tx, tz, f, salt) {
    var h = 0x811C9DC5
    h = mix32(h, tx | 0)
    h = mix32(h, tz | 0)
    h = mix32(h, f | 0)
    h = mix32(h, salt | 0)
    h = (h ^ (h >>> 15)) >>> 0
    return h >>> 0
  }

  // -------------------------------------------------------------- estado ----
  var DMZ = null
  try { DMZ = global.dreammaze } catch (e) { DMZ = null }
  if (!DMZ) {
    console.error('[DreamMaze] global.dreammaze ausente: startup_scripts/dreammaze_boot.js nao rodou')
    return
  }
  DMZ.mods = DMZ.mods || {}
  DMZ.eff = DMZ.eff || {}
  DMZ.effCount = DMZ.effCount | 0
  DMZ.gen = DMZ.gen || {}
  DMZ.genN = DMZ.genN | 0
  DMZ.stairs = DMZ.stairs || {}
  DMZ.stairN = DMZ.stairN | 0
  DMZ.session = DMZ.session || {}
  DMZ.built = DMZ.built || {}
  // /kubejs reload NAO reinicia o script: global.dreammaze sobrevive. Zera o que
  // pode ter ficado velho entre recargas (cache de sala sem 'ceiling', Level
  // morto, lajes marcadas sem estar pintadas).
  DMZ.plates = {}
  DMZ.retry = {}
  DMZ.lootGasto = DMZ.lootGasto || {}
  DMZ.loreCache = DMZ.loreCache || {}
  DMZ.loreN = DMZ.loreN || 0
  // 'f:cx,cz' -> 1: chunk ja recebeu a sala. Fonte de verdade PERSISTIDA: a
  // sonda no mundo falhava quando o jogador quebrava a parede e o chunk era
  // repintado, fazendo o cultivo "ir e voltar". Vive no persistentData.
  DMZ.pasted = DMZ.pasted || {}
  DMZ.pastedN = DMZ.pastedN | 0
  DMZ.dirtyPasted = DMZ.dirtyPasted || false
  DMZ.pastSave = DMZ.pastSave | 0
  // ligado pelo drainQueue quando a entrada da fila tem force (e[4]).
  // Sem isto o rebuild nao conseguia restaurar o que foi quebrado.
  DMZ.forceNow = false
  DMZ.roomCache = {}
  DMZ.roomN = 0
  DMZ.lvl = null
  DMZ.lvlSrv = null
  DMZ.resendPend = {}
  DMZ.plateN = 0
  DMZ.builtCount = DMZ.builtCount | 0
  DMZ.inited = false          // forca loadMods a rodar de novo (recarrega lootGasto)
  DMZ.ver = DMZ.ver || {}
  DMZ.stats = DMZ.stats || { ev: 0, enq: 0, built: 0, miss: 0, skip: 0, err: 0 }
  DMZ.queue = DMZ.queue || {}
  DMZ.queueN = DMZ.queueN | 0
  DMZ.noFly = DMZ.noFly || {}
  DMZ.flyGiven = DMZ.flyGiven || {}
  DMZ.breakMsg = DMZ.breakMsg || {}
  DMZ.roomCache = DMZ.roomCache || {}
  DMZ.roomN = DMZ.roomN | 0
  DMZ.anims = DMZ.anims || []
  DMZ.paintQ = DMZ.paintQ || []
  DMZ.roomsPlaced = DMZ.roomsPlaced || {}
  DMZ.placed = DMZ.placed || {}
  DMZ.placedN = DMZ.placedN | 0
  DMZ.rgen = DMZ.rgen || {}
  DMZ.remodel = DMZ.remodel || null
  DMZ.remodelSalt = DMZ.remodelSalt | 0
  DMZ.fine = DMZ.fine || {}
  DMZ.fineN = DMZ.fineN | 0
  if (DMZ.wallsEnabled === undefined) DMZ.wallsEnabled = true
  if (DMZ.modsVer !== 2) { DMZ.mods = {}; DMZ.modsVer = 2 }
  DMZ.VERSION = 2

  // =========================================================== GERADOR ======
  // bits[j*CELLS+i]: bit 1 = parede OESTE da celula (i,j) aberta
  //                  bit 2 = parede NORTE da celula (i,j) aberta

  function degreeOf(bits, i, j) {
    var d = 0
    if (i > 0 && (bits[j * CELLS + i] & 1)) d++
    if (i < CELLS - 1 && (bits[j * CELLS + i + 1] & 1)) d++
    if (j > 0 && (bits[j * CELLS + i] & 2)) d++
    if (j < CELLS - 1 && (bits[(j + 1) * CELLS + i] & 2)) d++
    return d
  }

  // recursive backtracker iterativo (labirinto perfeito) + braid + portas de emenda
  function makeBits(tx, tz, f, salt) {
    var st = seedOf(tx, tz, f, 0x2E00 + (salt | 0) * 7919) || 1
    var n = CELLS * CELLS
    var bits = new Array(n)
    var seen = new Array(n)
    var stack = new Array(n)
    // ATENCAO: neste Rhino `var` e BLOCK-SCOPED (var dentro de while/if nao existe
    // depois do bloco), entao i/j/k ficam declarados aqui, no topo da funcao.
    var k, i, j
    for (k = 0; k < n; k++) { bits[k] = 0; seen[k] = 0 }
    var sp = 0
    stack[sp++] = 0
    seen[0] = 1

    while (sp > 0) {
      var cur = stack[sp - 1]
      i = cur % CELLS
      j = (cur / CELLS) | 0
      var o = []
      if (i > 0 && !seen[cur - 1]) o.push(0)              // oeste
      if (i < CELLS - 1 && !seen[cur + 1]) o.push(1)      // leste
      if (j > 0 && !seen[cur - CELLS]) o.push(2)          // norte
      if (j < CELLS - 1 && !seen[cur + CELLS]) o.push(3)  // sul
      if (o.length === 0) { sp--; continue }
      st = xs32(st)
      var pick = o[st % o.length]
      var nxt
      if (pick === 0) { bits[cur] |= 1; nxt = cur - 1 }
      else if (pick === 1) { nxt = cur + 1; bits[nxt] |= 1 }
      else if (pick === 2) { bits[cur] |= 2; nxt = cur - CELLS }
      else { nxt = cur + CELLS; bits[nxt] |= 2 }
      seen[nxt] = 1
      stack[sp++] = nxt
    }

    // braid: fecha aresta em 15% dos becos (o resto fica beco sem saida = mais dificil)
    for (j = 0; j < CELLS; j++) {
      for (i = 0; i < CELLS; i++) {
        if (degreeOf(bits, i, j) !== 1) continue
        st = xs32(st)
        if ((st % 100) < 85) continue
        var c = []
        if (i > 0 && !(bits[j * CELLS + i] & 1)) c.push(0)
        if (i < CELLS - 1 && !(bits[j * CELLS + i + 1] & 1)) c.push(1)
        if (j > 0 && !(bits[j * CELLS + i] & 2)) c.push(2)
        if (j < CELLS - 1 && !(bits[(j + 1) * CELLS + i] & 2)) c.push(3)
        if (c.length === 0) continue
        st = xs32(st)
        var op = c[st % c.length]
        if (op === 0) bits[j * CELLS + i] |= 1
        else if (op === 1) bits[j * CELLS + i + 1] |= 1
        else if (op === 2) bits[j * CELLS + i] |= 2
        else bits[(j + 1) * CELLS + i] |= 2
      }
    }

    // portas de emenda: a parede da borda oeste/norte pertence a ESTE tile,
    // entao basta abrir algumas aqui para nunca separar tile vizinho
    for (j = 0; j < CELLS; j++) {
      if ((seedOf(tx, tz, j, 0xA11) & 3) === 0) bits[j * CELLS] |= 1
    }
    for (i = 0; i < CELLS; i++) {
      if ((seedOf(tx, tz, i, 0xB22) & 3) === 0) bits[i] |= 2
    }
    return bits
  }

  function genBits(tx, tz, f) {
    var key = tx + '|' + tz + '|' + f
    var rg = DMZ.rgen[key]
    if (rg) return rg
    var hit = DMZ.gen[key]
    if (hit) return hit
    var b = makeBits(tx, tz, f)
    if (DMZ.genN > 400) { DMZ.gen = {}; DMZ.genN = 0 }
    DMZ.gen[key] = b
    DMZ.genN++
    return b
  }

  function modKey(tx, tz, f, axis, i, j) {
    return tx + ',' + tz + ',' + f + ',' + axis + ',' + i + ',' + j
  }

  // bits com overlay das paredes movidas
  function effBits(tx, tz, f) {
    var key = tx + '|' + tz + '|' + f
    var hit = DMZ.eff[key]
    if (hit) return hit
    var out = genBits(tx, tz, f).slice(0)
    var pre = tx + ',' + tz + ',' + f + ','
    for (var k in DMZ.mods) {
      if (k.lastIndexOf(pre, 0) === 0) {
        var p = k.split(',')
        var pi = +p[4]
        var pj = +p[5]
        if (pi < 0 || pi >= CELLS || pj < 0 || pj >= CELLS) continue
        var idx = pj * CELLS + pi
        var bit = p[3] === 'W' ? 1 : 2
        if (DMZ.mods[k]) out[idx] = out[idx] | bit
        else out[idx] = out[idx] & ~bit
      }
    }
    if (DMZ.effCount > 256) { DMZ.eff = {}; DMZ.effCount = 0 }
    DMZ.eff[key] = out
    DMZ.effCount++
    return out
  }

  // ------------------------------------------------------------- geometria --
  // parede = linha de 1 bloco em mod(coord, CELLP) == 0, se aquela aresta fecha
  // ---------- andar 5: labirinto 1x1 (corredor 1, parede 1) ---------------
  // Malha fina de passo 2: no em (par,par), aresta em (impar,par)/(par,impar),
  // canto sempre macico. O labirinto e gerado por TILE (192x192 nos) com wrap,
  // igual ao macro, entao a emenda entre tiles fecha e o andar fica conectado.
  var FINE_PITCH = 2
  var FINE_CELLS = TILE / FINE_PITCH      // 192 nos por eixo do tile

  function fineBits(tx, tz) {
    var key = tx + '|' + tz
    var hit = DMZ.fine[key]
    if (hit) return hit
    var N = FINE_CELLS
    var n = N * N
    var bits = new Array(n)      // 1 = aresta leste, 2 = aresta sul
    var seen = new Array(n)
    var stack = new Array(n)
    var st = seedOf(tx, tz, NARROW_FLOOR, 0xF17E) || 1
    var k, i, j
    for (k = 0; k < n; k++) { bits[k] = 0; seen[k] = 0 }
    var sp = 0
    stack[sp++] = 0
    seen[0] = 1
    var guard = 0
    var lim = n * 8
    while (sp > 0 && guard < lim) {
      guard++
      var cur = stack[sp - 1]
      i = cur % N
      j = (cur / N) | 0
      var w = j * N + ((i + N - 1) % N)
      var e = j * N + ((i + 1) % N)
      var nr = ((j + N - 1) % N) * N + i
      var sr = ((j + 1) % N) * N + i
      var cand = []
      if (!seen[w]) cand.push(0)
      if (!seen[e]) cand.push(1)
      if (!seen[nr]) cand.push(2)
      if (!seen[sr]) cand.push(3)
      if (!cand.length) { sp--; continue }
      st = xs32(st)
      var pick = cand[st % cand.length]
      var nb
      if (pick === 0) { bits[w] = bits[w] | 1; nb = w }
      else if (pick === 1) { bits[cur] = bits[cur] | 1; nb = e }
      else if (pick === 2) { bits[nr] = bits[nr] | 2; nb = nr }
      else { bits[cur] = bits[cur] | 2; nb = sr }
      seen[nb] = 1
      stack[sp++] = nb
    }
    if (DMZ.fineN > 12) { DMZ.fine = {}; DMZ.fineN = 0 }
    DMZ.fine[key] = bits
    DMZ.fineN++
    return bits
  }

  function fineOpen(x, z, tx, tz) {
    var lx = mod(x, FINE_PITCH)
    var lz = mod(z, FINE_PITCH)
    if (lx === 1 && lz === 1) return false                 // canto
    var c = mod(Math.floor(x / FINE_PITCH), FINE_CELLS)
    var d = mod(Math.floor(z / FINE_PITCH), FINE_CELLS)
    if (lx === 0 && lz === 0) return true                  // no
    var bits = fineBits(tx, tz)
    var b = bits[d * FINE_CELLS + c]
    if (lx === 1) return (b & 1) !== 0                     // aresta leste
    return (b & 2) !== 0                                   // aresta sul
  }

  function wallAt(x, z, bits, f, tx, tz) {
    var lx = mod(x, TILE)
    var lz = mod(z, TILE)
    var ax = lx % CELLP
    var az = lz % CELLP
    if (f === NARROW_FLOOR) {
      if (fineOpen(x, z, tx, tz)) return false
      // poco de escada: 3x3 no canto + duas arestas ligando ao no (4,4)
      var sc2 = null
      try { sc2 = stairCells(tx, tz, f) } catch (e) { sc2 = null }
      if (sc2 && sc2.length) {
        var ci2 = Math.floor(mod(x, TILE) / CELLP)
        var cj2 = Math.floor(mod(z, TILE) / CELLP)
        for (var s2 = 0; s2 < sc2.length; s2++) {
          if (sc2[s2][0] !== ci2 || sc2[s2][1] !== cj2) continue
          if (ax >= 1 && ax <= 3 && az >= 1 && az <= 3) return false
          if (ax === 3 && az === 2) return false
          if (ax === 4 && az === 3) return false
          break
        }
      }
      return true
    }
    if (ax === 0) {
      var i = (lx / CELLP) | 0
      if (az === 0) return true
      var j = (lz / CELLP) | 0
      return (bits[j * CELLS + i] & 1) === 0
    }
    if (az === 0) {
      var i2 = (lx / CELLP) | 0
      var j2 = (lz / CELLP) | 0
      return (bits[j2 * CELLS + i2] & 2) === 0
    }
    return false
  }

  function cellOf(x, z) {
    return [(mod(x, TILE) / CELLP) | 0, (mod(z, TILE) / CELLP) | 0]
  }

  // 6 pocos por (tile, andar); o andar de cima (FLOORS-1) nao tem escada pra cima
  function stairCells(tx, tz, f) {
    var key = tx + '|' + tz + '|' + f
    var hit = DMZ.stairs[key]
    if (hit) return hit
    var out = []
    if (f < FLOORS - 1) {
      var bits = genBits(tx, tz, f)     // grade BASE: parede movel nao muda a escada de lugar
      var st = seedOf(tx, tz, f, 0x5EED) || 1
      var tries = 0
      while (out.length < STAIRS_PER_TILE && tries < 3000) {
        tries++
        st = xs32(st)
        var ci = st % CELLS
        st = xs32(st)
        var cj = st % CELLS
        if (degreeOf(bits, ci, cj) > 2) continue
        var dup = false
        for (var q = 0; q < out.length; q++) {
          if (out[q][0] === ci && out[q][1] === cj) dup = true
        }
        if (dup) continue
        out.push([ci, cj])
      }
    }
    if (DMZ.stairN > 400) { DMZ.stairs = {}; DMZ.stairN = 0 }
    DMZ.stairs[key] = out
    DMZ.stairN++
    return out
  }

  // (x,z) e um dos 8 blocos do anel do poco (onde a laje da espiral passa)?
  function stairHoleAt(x, z, f, tx, tz) {
    if (f < 0 || f >= FLOORS) return false
    var sc = stairCells(tx, tz, f)
    if (!sc.length) return false
    var c = cellOf(x, z)
    for (var s = 0; s < sc.length; s++) {
      if (sc[s][0] !== c[0] || sc[s][1] !== c[1]) continue
      var lx = mod(x, TILE) % CELLP
      var lz = mod(z, TILE) % CELLP
      if (lx < 1 || lx > 3 || lz < 1 || lz > 3) return false
      return !(lx === 2 && lz === 2)          // centro = coluna macica, nao e furo
    }
    return false
  }

  // (x,z) esta no nucleo 3x3 de algum poco do andar f?
  function isStairCore(x, z, f, tx, tz) {
    if (f < 0 || f >= FLOORS) return false
    var sc = stairCells(tx, tz, f)
    if (!sc.length) return false
    var c = cellOf(x, z)
    for (var s = 0; s < sc.length; s++) {
      if (sc[s][0] !== c[0] || sc[s][1] !== c[1]) continue
      var lx = mod(x, TILE) % CELLP
      var lz = mod(z, TILE) % CELLP
      return lx >= 1 && lx <= 3 && lz >= 1 && lz <= 3
    }
    return false
  }

  // --------------------------------------------------------------- escrita --
  // Mistura unica para parede, chao e teto: stone_bricks, mossy, cracked e
  // moss_block (o "verde" da pedra). y entra na conta para o bloco variar entre
  // a parede e a laje da mesma coluna.
  // hash 3D de verdade: cada bloco e independente dos vizinhos, sem faixa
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
    return pickMix(mix, x, y, z, 0x51 + (f | 0) * 131) || BRICKS[0]
  }

  // ---------------------------------------------------------- SALAS -------
  // bloco da sala -> tabela de loot (bau vira bau de loot)
  var ROOM_LOOT = { 'minecraft:chest': 'dreammaze:chests/biblioteca' }
  var roomLootIdx = {}     // id -> { indiceDaPaleta: tabela }
  var roomStates = {}      // id -> [BlockState]
  var roomBlocks = {}      // id -> [indice da paleta] (decodificado do RLE)
  var ROOM_BY_FLOOR = {}      // andar -> [salas]
  var ROOM_BY_ID = {}         // id -> sala
  for (var rd = 0; rd < ROOMS_DEF.length; rd++) {
    var rdf = ROOMS_DEF[rd]
    if (!ROOM_BY_FLOOR[rdf.floor]) ROOM_BY_FLOOR[rdf.floor] = []
    ROOM_BY_FLOOR[rdf.floor].push(rdf)
    ROOM_BY_ID[rdf.id] = rdf
  }

  // sorteia a sala do andar de forma DETERMINISTICA pela regiao (mesma regiao =
  // mesma sala). Peso opcional; sem peso, todas empatam.
  function roomPick(f, h) {
    var lista = ROOM_BY_FLOOR[f]
    if (!lista || !lista.length) return null
    if (lista.length === 1) return lista[0]
    var total = 0, i, p
    for (i = 0; i < lista.length; i++) total += (lista[i].peso || 1)
    if (total <= 0) return lista[0]
    var alvo = (h >>> 3) % total
    for (i = 0; i < lista.length; i++) {
      p = lista[i].peso || 1
      alvo -= p
      if (alvo < 0) return lista[i]
    }
    return lista[lista.length - 1]
  }

  function decodeRoom(def) {
    if (roomBlocks[def.id]) return
    var pal = []
    for (var i = 0; i < def.palette.length; i++) pal.push(stateOfSpec(def.palette[i]))
    roomStates[def.id] = pal
    var lootMap = {}
    for (var li = 0; li < def.palette.length; li++) {
      var base = String(def.palette[li]).split('[')[0]
      // sala pode trazer a propria tabela (def.loot); senao usa a global
      var lt = (def.loot && def.loot[base]) || ROOM_LOOT[base]
      if (lt) lootMap[li] = lt
    }
    roomLootIdx[def.id] = lootMap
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
    var faltando = 0
    for (var q = 0; q < pal.length; q++) if (!pal[q]) faltando++
    if (faltando > 0) {
      console.warn('[DreamMaze] sala ' + def.id + ': ' + faltando +
        ' bloco(s) nao existem neste pack e viraram ar')
    }
  }

  // sala sorteada para (regiao, andar)? determinista, 3% por regiao/andar
  function roomAt(rx, rz, f) {
    if (!ROOM_BY_FLOOR[f] || !ROOM_BY_FLOOR[f].length) return null
    var key = rx + '_' + rz + '_' + f
    if (DMZ.roomCache[key] !== undefined) return DMZ.roomCache[key]
    var out = null
    var h = seedOf(rx, rz, f, 0x5A1A)
    var def = null
    if ((h % 100) < ROOM_CHANCE) {
      def = roomPick(f, h)
      if (!def) return null
      var bx = Math.ceil((rx * ROOM_REGION) / CELLP) * CELLP
      var bz = Math.ceil((rz * ROOM_REGION) / CELLP) * CELLP
      var k1 = (h >>> 9) % 9
      var k2 = (h >>> 17) % 9
      out = { id: def.id, ox: bx + k1 * CELLP, oz: bz + k2 * CELLP, w: def.w, h: def.h, l: def.l, ceiling: def.ceiling || 11, mecanico: def.mecanico | 0 }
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
  function edgeIsOpen(x, z, f, vertical) {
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
    var def = ROOM_BY_ID[r.id] || (ROOM_BY_FLOOR[f] && ROOM_BY_FLOOR[f][0])
    if (!def) return 0
    decodeRoom(def)
    var arr = roomBlocks[r.id]
    var pal = roomStates[r.id]
    var lootMap = roomLootIdx[r.id] || {}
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
          if (!st) continue
          // qualquer bloco do interior que o jogador ja quebrou nao volta
          // (bau, ouro do pedestal, movel, maquina): senao vira farm de bloco
          if (DMZ.lootGasto && DMZ.lootGasto[x + ',' + (y0 + ry) + ',' + z]) continue
          // COLAGEM NAO DESTRUTIVA. Regras:
          //  - ry === 0 e' o PISO: sempre cola (senao o moss do gerador flat
          //    fica para sempre e o "corredor de grama" nao sai);
          //  - camadas de cima: sem force, respeita o que ja esta no mundo
          //    (cultivo colhido, movel posto/quebrado pelo jogador);
          //  - force (rebuild) restaura tudo.
          var ehCasca = (ry === 0 || ry >= (r.ceiling || 11) ||
                        rx2 === 0 || rx2 === r.w - 1 || rz2 === 0 || rz2 === r.l - 1)
          // INTERIOR de um chunk ja colado: nao repinta NADA sem force.
          // Ar no interior e' ambiguo (nunca colado x jogador colheu); a marca
          // persistida e' o unico jeito de distinguir. Era aqui que o trigo
          // voltava a cada carga de chunk.
          if (!DMZ.forceNow && !ehCasca && foiPasted(cx, cz, f)) continue
          if (!DMZ.forceNow && !ehCasca) {
            var cur0 = null
            try { cur0 = level.getBlockState(new BP(x, y0 + ry, z)) } catch (e0p) { cur0 = null }
            if (cur0 != null && !cur0.isAir()) {
              var id0 = String(idDe(cur0))
              if (CULTIVO_RE.test(id0)) continue
              if (!mesmoBloco(cur0, st)) continue
            }
          }
          if (ehContainer(st)) {
            // se a sala for colada de novo (chunk recarregado), NAO recria o
            // bau: recriar zerava o conteudo e o bau voltava com loot novo
            var curC = null
            try { curC = level.getBlockState(new BP(x, y0 + ry, z)) } catch (eC) { curC = null }
            if (mesmoBloco(curC, st)) continue
          }
          level.setBlock(new BP(x, y0 + ry, z), st, 2)
          var lt = lootMap[v]
          if (lt) attachLoot(level, x, y0 + ry, z, lt)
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
    var portas = 0
    for (k = 0; k < 2; k++) {
      // oeste: parede em x = ox (a sala tem a propria parede ali)
      zc = r.oz + k * CELLP + 6
      if (edgeIsOpen(r.ox, zc, f, true)) {
        carveBox(level, r.ox, d0, zc - 1, r.ox, d1, zc + 1, cx, cz)
        portas++
      }
      // leste: parede do labirinto em x = ox + 24, sala tem parede em ox + 23
      zc = r.oz + k * CELLP + 6
      if (edgeIsOpen(r.ox + 24, zc, f, true)) {
        carveBox(level, r.ox + 23, d0, zc - 1, r.ox + 24, d1, zc + 1, cx, cz)
        portas++
      }
      // norte: parede em z = oz
      xc = r.ox + k * CELLP + 6
      if (edgeIsOpen(xc, r.oz, f, false)) {
        carveBox(level, xc - 1, d0, r.oz, xc + 1, d1, r.oz, cx, cz)
        portas++
      }
      // sul: parede do labirinto em z = oz + 24, sala tem parede em oz + 23
      xc = r.ox + k * CELLP + 6
      if (edgeIsOpen(xc, r.oz + 24, f, false)) {
        carveBox(level, xc - 1, d0, r.oz + 23, xc + 1, d1, r.oz + 24, cx, cz)
        portas++
      }
    }
    // sala cercada por paredes dos 4 lados: abre uma porta de servico no oeste
    // (so ACRESCENTA passagem, nunca tira)
    if (portas === 0) {
      zc = r.oz + 6
      carveBox(level, r.ox, d0, zc - 1, r.ox, d1, zc + 1, cx, cz)
    }
  }

  // transforma o bau da sala em bau de LOOT (loot table do datapack).
  // 1.21.1: setLootTable(ResourceKey) e setLootTableSeed(long) sao separados.
  function attachLoot(level, x, y, z, tableId) {
    try {
      var be = level.getBlockEntity(new BP(x, y, z))
      if (!be || !be.setLootTable) return false
      // bau ja configurado: nao troca a tabela (re-colar a sala nao pode
      // re-sortear o conteudo -- era daqui que vinha "livro infinito")
      try {
        if (be.getLootTable && be.getLootTable() != null) return false
      } catch (e0) { }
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

  // ---- lampadas do andar claro (indice 2) ---------------------------------
  // Bloco proprio `dreammaze:lamp_on` (lightLevel 15) preso no teto do corredor.
  // O evento de terror troca por `dreammaze:lamp_off` -> o andar apaga de verdade.
  var LAMP_FLOOR = 2
  var LAMP_STEP = 2
  var LAMP_STATE = null

  function buildLamps(level, cx, cz, f, bits) {
    if (f !== LAMP_FLOOR) return 0
    if (!LAMP_STATE) {
      try { LAMP_STATE = stateOfSpec('dreammaze:lamp_on') } catch (e) { LAMP_STATE = null }
    }
    if (!LAMP_STATE) return 0
    var bx = cx * 16
    var bz = cz * 16
    var y = f * FPITCH + PLATE + WALLH - 1
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var n = 0, lx, lz, x, z, c
    for (lz = 0; lz < 16; lz++) {
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        z = bz + lz
        if (mod(x, CELLP) !== 6 || mod(z, CELLP) !== 6) continue
        c = cellOf(x, z)
        if (mod(c[0], LAMP_STEP) !== 0 || mod(c[1], LAMP_STEP) !== 0) continue
        if (wallAt(mod(x, TILE), mod(z, TILE), bits, f, tx, tz)) continue
        level.setBlock(new BP(x, y, z), LAMP_STATE, 2)
        n++
      }
    }
    return n
  }

  // ---- luz sem fonte (andar 7) --------------------------------------------
  // `minecraft:light` e' invisivel e nao tem block entity: a luz existe sem
  // luminaria. Fica na camada do teto, que ja e' protegida por posicao.
  var LIGHT_FLOOR = 6
  var LIGHT_STEP = 2
  var LIGHT_OFF = 6          // 6 acima do piso; no teto (19) nao ilumina o chao
  var LIGHT_STATE = null

  function buildHiddenLight(level, cx, cz, f, bits) {
    if (f !== LIGHT_FLOOR) return 0
    if (!LIGHT_STATE) {
      try { LIGHT_STATE = stateOfSpec('minecraft:light[level=12]') } catch (eL) { LIGHT_STATE = null }
    }
    if (!LIGHT_STATE) return 0
    var bx = cx * 16
    var bz = cz * 16
    var y = f * FPITCH + PLATE + LIGHT_OFF
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var rooms = roomsNear(bx + 8, bz + 8, f)
    var n = 0, lx, lz, x, z, c
    for (lz = 0; lz < 16; lz++) {
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        z = bz + lz
        if (mod(x, CELLP) !== 6 || mod(z, CELLP) !== 6) continue
        c = cellOf(x, z)
        if (mod(c[0], LIGHT_STEP) !== 0 || mod(c[1], LIGHT_STEP) !== 0) continue
        if (wallAt(mod(x, TILE), mod(z, TILE), bits, f, tx, tz)) continue
        if (rooms.length && inRoom(rooms, x, z)) continue   // nao poe luz na mobilia
        level.setBlock(new BP(x, y, z), LIGHT_STATE, 2)
        n++
      }
    }
    return n
  }

  // ---- quadros do museu ---------------------------------------------------
  // Pintura no Minecraft e ENTIDADE, nao bloco: o .schem do WorldEdit veio sem
  // a lista `Entities`, entao os quadros nao atravessaram o export. Aqui eles
  // sao recolocados na parede interna, 1x1, variante sorteada pela posicao.
  var PAINT_VARIANTS = ['aztec', 'aztec2', 'bomb', 'plant', 'wasteland', 'wanderer', 'kebab']

  function isAirAt(level, x, y, z) {
    try {
      var st = level.getBlockState(new BP(x, y, z))
      return st == null || st.isAir()
    } catch (e) { return false }
  }

  function paintMuseum(level, r, cx, cz, f) {
    if (r.id !== 'museu') return 0
    var y0 = f * FPITCH + 1
    var bx = cx * 16
    var bz = cz * 16
    var srv = null
    try { srv = level.getServer() } catch (e) { }
    if (!srv) return 0
    var n = 0
    var k, t, dy, x, z, wx, wz, face
    for (k = 0; k < 4; k++) {
      for (t = 3; t <= 20; t += 3) {
        for (dy = 2; dy <= 3; dy++) {
          if (k === 0) { x = r.ox + 1; z = r.oz + t; face = 3; wx = x - 1; wz = z }
          else if (k === 1) { x = r.ox + 22; z = r.oz + t; face = 1; wx = x + 1; wz = z }
          else if (k === 2) { x = r.ox + t; z = r.oz + 1; face = 0; wx = x; wz = z - 1 }
          else { x = r.ox + t; z = r.oz + 22; face = 2; wx = x; wz = z + 1 }
          if (x < bx || x > bx + 15 || z < bz || z > bz + 15) continue
          var y = y0 + dy
          if (!isAirAt(level, x, y, z)) continue          // tem movel/parede na frente
          if (isAirAt(level, wx, y, wz)) continue          // precisa de parede atras
          var v = PAINT_VARIANTS[hash3(x, y, z, 0x9A17) % PAINT_VARIANTS.length]
          // NAO summona aqui: durante a geracao do chunk a entidade se perde e,
          // sem `execute in`, o comando cai no overworld. Enfileira e o tick cria.
          DMZ.paintQ.push([x, y, z, v, face])
          n++
        }
      }
    }
    return n
  }

  // carvalhos esporadicos no andar da caverna. Nao entram em MATS, entao o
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

  // ---- bau de loot nos becos sem saida, um tema por andar -----------------
  var CHEST_TABLE = {
    0: 'dreammaze:chests/andar1',
    1: 'dreammaze:chests/andar2',
    2: 'dreammaze:chests/andar3',
    3: 'dreammaze:chests/andar4',
    5: 'dreammaze:chests/andar6'
  }
  var CHEST_STATE = null

  function buildChests(level, cx, cz, f, bits) {
    var tab = CHEST_TABLE[f]
    if (!tab) return 0
    if (!CHEST_STATE) CHEST_STATE = stateOf('minecraft:chest')
    if (!CHEST_STATE) return 0
    var bx = cx * 16
    var bz = cz * 16
    var y0 = f * FPITCH + PLATE
    var n = 0
    var lx, lz, x, z
    for (lz = 0; lz < 16; lz++) {
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        z = bz + lz
        if (mod(x, CELLP) !== 6 || mod(z, CELLP) !== 6) continue     // miolo da celula
        var c = cellOf(x, z)
        var dg = degreeOf(bits, c[0], c[1])
        var h = hash3(x, 5, z, 0xC4E5)
        // so beco sem saida, e so metade deles: bau tem que ser achado, nao tropeco
        if (dg !== 1) continue
        if (h % 2 !== 0) continue
        if (isStairCore(x, z, f, Math.floor(cx / TILE_CHUNKS), Math.floor(cz / TILE_CHUNKS))) continue
        if (DMZ.lootGasto && DMZ.lootGasto[x + ',' + y0 + ',' + z]) continue
        var curB = null
        try { curB = level.getBlockState(new BP(x, y0, z)) } catch (eB) { curB = null }
        if (mesmoBloco(curB, CHEST_STATE)) { n++; continue }
        level.setBlock(new BP(x, y0, z), CHEST_STATE, 2)
        attachLoot(level, x, y0, z, tab)
        n++
      }
    }
    return n
  }

  // ---- baus de lore (Sophisticated Storage) -------------------------------
  // O blockstate nao tem cor: tudo mora no block entity `storageWrapper`
  // (mainColor/accentColor/contents). Os valores abaixo saem do jar do servidor
  // (sophisticatedstorage 1.21.1-1.6.24.2256), nao de chute.
  var LORE_CHEST = null
  var LORE = [
    {
      id: 'iselin', cor: -7785800,   // roxo 0xFF8932B8
      autor: 'Iselin', titulo: 'Thalia?',
      paginas: [
        'A gente se perdeu faz um tempo  e eu não consigo voltar pro começo do labirinto. Eu não sei onde você tá, você não responde as minhas mensagens e eu to ficando preocupada.',
        'Você deve sentir o meu cheiro então se você ler isso aqui, me manda mensagem.',
        'Te amo'
      ]
    },
    {
      id: 'eris', cor: -75715,      // amarelo 0xFFFED83D
      autor: 'Eris', titulo: 'Salas',
      paginas: ['4 andar - 1 Andar - Subsolo - 8 Andar - 3 Andar - 5 Andar - 2 Andar - 7 Andar - 6 Andar']
    },
    {
      id: 'carlito', cor: -425955,  // laranja 0xFFF9801D
      autor: 'Carlito', titulo: 'O livro que eu não escrevi',
      paginas: [
        'Não tente se esconder. Isso não vai funcionar. Eu tentei correr, mas não deu certo. Tentei dialogar e funcionou menos ainda. Eu não sei o que isso é nem o que eu deveria estar fazendo.',
        'Independente do que precisar fazer, não vá ao 10ª Andar. Ele não vai te deixar ir.'
      ]
    }
  ]

  function snbtStr(s) {
    return '"' + String(s).replace(/\\/g, '\\\\').replace(/"/g, '\\"').replace(/\n/g, '\\n') + '"'
  }

  // Mesmo padrao do lost_expeditions.js, que ja funciona neste pack.
  function loreBook(def) {
    var pages = []
    for (var i = 0; i < def.paginas.length; i++) {
      var t = String(def.paginas[i]).split(String.fromCharCode(92)).join('')
      t = t.split('"').join('').split("'").join('')
      pages.push("'{\"text\":\"" + t + "\"}'")
    }
    var title = String(def.titulo).split(String.fromCharCode(92)).join('').split('"').join('').split("'").join('')
    var autor = String(def.autor).split(String.fromCharCode(92)).join('').split('"').join('').split("'").join('')
    var snbt = 'minecraft:written_book[written_book_content={pages:[' + pages.join(',') +
      '],title:"' + title + '",author:"' + autor + '",resolved:1b}]'
    return Item.of(snbt)
  }

  function loreNbt(def) {
    var pages = []
    for (var i = 0; i < def.paginas.length; i++) pages.push('{raw:' + snbtStr(def.paginas[i]) + '}')
    var item = '{Slot:0,id:"minecraft:written_book",count:1,components:{"minecraft:written_book_content":{title:{raw:' +
      snbtStr(def.titulo) + '},author:' + snbtStr(def.autor) + ',pages:[' + pages.join(',') + '],resolved:1b}}}'
    return '{storageWrapper:{mainColor:' + def.cor + ',accentColor:' + def.cor +
      ',numberOfInventorySlots:27,contents:{Size:27,Items:[' + item + ']}}}'
  }

  function loreChestState() {
    if (!LORE_CHEST) {
      try { LORE_CHEST = stateOf('sophisticatedstorage:chest') } catch (eL) { LORE_CHEST = null }
    }
    return LORE_CHEST
  }

  function placeLoreChest(level, x, y, z, def) {
    var st = loreChestState()
    if (!st) return false
    try { level.setBlock(new BP(x, y, z), st, 3) } catch (e1) { return false }
    var srv = null
    try { srv = level.getServer() } catch (e2) { srv = null }
    if (!srv) return false
    try {
      srv.runCommandSilent('execute in ' + DIM_ID + ' run data merge block ' + x + ' ' + y + ' ' + z + ' ' + loreNbt(def))
    } catch (e3) { console.error('[DreamMaze] lore nbt: ' + e3); return false }
    // confirma no block entity: se o NBT nao entrou, nao marca e tenta de novo
    // insere como ItemStack real: data merge sozinho nao atualiza o handler
    // vivo do Sophisticated Storage, e o bau abre vazio.
    try {
      if (typeof Item !== 'undefined') {
        var livro = loreBook(def)
        if (livro && !livro.isEmpty()) {
          var beB = level.getBlockEntity(new BP(x, y, z))
          if (beB) {
            var wB = beB.getStorageWrapper()
            var hB = wB ? wB.getInventoryHandler() : null
            if (hB) hB.setStackInSlot(0, livro)
          }
        }
      }
    } catch (eB) { }
    var okLivro = true, verificavel = false
    try {
      var be = level.getBlockEntity(new BP(x, y, z))
      if (be) {
        var w = be.getStorageWrapper()
        var h = w ? w.getInventoryHandler() : null
        var st0 = h ? h.getStackInSlot(0) : null
        verificavel = true
        okLivro = !!st0 && !st0.isEmpty()
      }
    } catch (e5) { verificavel = false }
    if (verificavel && !okLivro) {
      console.error('[DreamMaze] lore: livro nao entrou em ' + x + ',' + y + ',' + z)
      return false
    }
    if (!verificavel) console.warn('[DreamMaze] lore: sem API para verificar o livro em ' + x + ',' + y + ',' + z)
    try { if (!DMZ.lootGasto) DMZ.lootGasto = {}; DMZ.lootGasto[x + ',' + y + ',' + z] = 1; DMZ.dirty = true } catch (e4) { }
    return true
  }

  // 15% por REGIAO de 128x128 (64 chunks), deterministico. A regiao tem no
  // maximo UM bau de lore; o hash escolhe qual livro e em que andar.
  var LORE_CHANCE = 15

  function loreAt(rx, rz) {
    var key = rx + '_' + rz
    if (DMZ.loreCache[key] !== undefined) return DMZ.loreCache[key]
    var h = seedOf(rx, rz, 0, 0x10E)
    var out = null
    if ((h % 100) < LORE_CHANCE) {
      var def = LORE[(h >>> 7) % LORE.length]
      // andar independente do livro (0..8): qualquer um dos tres pode cair
      // em qualquer andar, inclusive o 4. O 10o fica de fora para nao
      // contradizer o aviso do Carlito.
      var f = (h >>> 13) % 9
      var bx = Math.ceil((rx * ROOM_REGION) / CELLP) * CELLP
      var bz = Math.ceil((rz * ROOM_REGION) / CELLP) * CELLP
      var k1 = (h >>> 9) % 9
      var k2 = (h >>> 17) % 9
      out = { id: def.id, def: def, f: f, x: bx + k1 * CELLP + 6, z: bz + k2 * CELLP + 6 }
    }
    if (DMZ.loreN > 4000) { DMZ.loreCache = {}; DMZ.loreN = 0 }
    DMZ.loreCache[key] = out
    DMZ.loreN++
    return out
  }

  // Nasce uma vez por chunk-alvo; se o bau ja esta la, nao recria.
  function buildLore(level, cx, cz, f, bits) {
    var bx = cx * 16, bz = cz * 16
    var tx = Math.floor(cx / TILE_CHUNKS), tz = Math.floor(cz / TILE_CHUNKS)
    var y0 = f * FPITCH + PLATE
    var rooms = roomsNear(bx + 8, bz + 8, f)
    var rx0 = Math.floor((bx - ROOM_REGION) / ROOM_REGION)
    var rx1 = Math.floor((bx + 15) / ROOM_REGION)
    var rz0 = Math.floor((bz - ROOM_REGION) / ROOM_REGION)
    var rz1 = Math.floor((bz + 15) / ROOM_REGION)
    var rx, rz, e, best, bd, lx, lz, x, z, cur, abaixo, d
    for (rx = rx0; rx <= rx1; rx++) {
      for (rz = rz0; rz <= rz1; rz++) {
        e = loreAt(rx, rz)
        if (!e || e.f !== f) continue
        if (e.x < bx || e.x > bx + 15 || e.z < bz || e.z > bz + 15) continue
        best = null; bd = 1e9
        for (lz = 0; lz < 16; lz++) {
          for (lx = 0; lx < 16; lx++) {
            x = bx + lx; z = bz + lz
            if (mod(x, CELLP) !== 6 || mod(z, CELLP) !== 6) continue
            if (wallAt(mod(x, TILE), mod(z, TILE), bits, f, tx, tz)) continue
            if (isStairCore(x, z, f, tx, tz)) continue
            if (rooms.length && inRoom(rooms, x, z)) continue
            cur = level.getBlockState(new BP(x, y0, z))
            if (mesmoBloco(cur, loreChestState())) { best = null; bd = -1; break }
            if (cur && !cur.isAir()) continue
            abaixo = level.getBlockState(new BP(x, y0 - 1, z))
            if (!abaixo || abaixo.isAir()) continue
            d = (x - e.x) * (x - e.x) + (z - e.z) * (z - e.z)
            if (d < bd) { bd = d; best = [x, z] }
          }
          if (bd < 0) break
        }
        if (bd < 0 || !best) continue
        if (DMZ.lootGasto && DMZ.lootGasto[best[0] + ',' + y0 + ',' + best[1]]) continue
        placeLoreChest(level, best[0], y0, best[1], e.def)
      }
    }
  }

  // estado atual e' o mesmo bloco? (evita recriar block entity de baú)
  function mesmoBloco(cur, st) {
    if (!cur || !st) return false
    try { if (cur.is && st.getBlock && cur.is(st.getBlock())) return true } catch (e) { }
    var a = nomeDoBloco(idDe(cur))
    var b = nomeDoBloco(idDe(st))
    if (!a || !b) return false
    return a === b
  }

  function ehContainer(st) {
    var s = idDe(st)
    return s.indexOf('chest') >= 0 || s.indexOf('barrel') >= 0 || s.indexOf('shulker') >= 0
  }

  function podaMapa(m, max) {
    var ks = [], k
    for (k in m) ks.push(k)
    if (ks.length <= max) return m
    var out = {}, i
    for (i = ks.length - max; i < ks.length; i++) out[ks[i]] = m[ks[i]]
    return out
  }

  // ---- persistencia fatiada ------------------------------------------------
  // O NBT usa writeUTF (teto de 65.535 bytes por string). O mapa `pasted`
  // chegou a 390 KB e derrubava a gravacao inteira do server.nbt. Cada pedaco
  // fica em 16 mil caracteres (~48 KB no pior caso UTF-8) e o numero de
  // pedacos vai em base + '.n'.
  var PERSIST_CHUNK = 16000
  var PERSIST_MAX = 2000000

  function putFatiado(pd, base, obj) {
    var s = JSON.stringify(obj || {})
    if (s.length > PERSIST_MAX) {
      console.error('[DreamMaze] persist: ' + base + ' grande demais (' + s.length + '), ignorado')
      return false
    }
    var n = Math.ceil(s.length / PERSIST_CHUNK)
    var i, ped
    for (i = 0; i < n; i++) {
      ped = s.substring(i * PERSIST_CHUNK, (i + 1) * PERSIST_CHUNK)
      if (ped.length > 60000) {
        console.error('[DreamMaze] persist: fatia grande em ' + base + '.' + i)
        return false
      }
      pd.putString(base + '.' + i, ped)
    }
    var antigo = 0
    try { antigo = pd.getInt(base + '.n') | 0 } catch (e0) { antigo = 0 }
    for (i = n; i < antigo; i++) { try { pd.remove(base + '.' + i) } catch (e1) { } }
    pd.putInt(base + '.n', n)
    try { pd.remove(base) } catch (e2) { }
    return true
  }

  function getFatiado(pd, base) {
    var n = 0
    try { n = pd.getInt(base + '.n') | 0 } catch (e0) { n = 0 }
    if (n <= 0) return null
    var s = '', i, ped
    for (i = 0; i < n; i++) {
      try { ped = String(pd.getString(base + '.' + i) || '') } catch (e1) { ped = '' }
      if (!ped) {
        console.error('[DreamMaze] persist: fatia ' + i + ' de ' + base + ' ausente')
        return {}
      }
      s += ped
    }
    try { return JSON.parse(s) } catch (e2) {
      console.error('[DreamMaze] persist: JSON invalido em ' + base)
      return {}
    }
  }

  // le o formato novo; se nao existe, le o antigo, migra e limpa a chave velha
  function lerPersist(pd, base, antiga) {
    var novo = getFatiado(pd, base)
    if (novo !== null) return novo
    try {
      var raw = String(pd.getString(antiga) || '')
      if (!raw) return {}
      var obj = JSON.parse(raw)
      if (putFatiado(pd, base, obj)) {
        try { pd.putString(antiga, '') } catch (e1) { }
      }
      return obj
    } catch (e2) { return {} }
  }

  function chavePasted(cx, cz, f) { return f + ':' + cx + ',' + cz }

  function markPasted(cx, cz, f) {
    if (DMZ.pastedN > 44000) {
      DMZ.pasted = podaMapa(DMZ.pasted, 36000)
      DMZ.pastedN = 36000
    }
    var k = chavePasted(cx, cz, f)
    if (!DMZ.pasted[k]) { DMZ.pasted[k] = 1; DMZ.pastedN++; DMZ.dirtyPasted = true }
  }

  function foiPasted(cx, cz, f) {
    return !!DMZ.pasted[chavePasted(cx, cz, f)]
  }

  function markBuilt(key) {
    if (DMZ.builtCount > 60000) { DMZ.built = {}; DMZ.builtCount = 0 }
    DMZ.built[key] = 1
    DMZ.builtCount++
  }

  // sonda: o andar f deste chunk ja foi construido?
  function alreadyBuilt(level, cx, cz, f) {
    if (f === -1) {
      if (foiPasted(cx, cz, -1)) return true
      // esgoto v3: a marca fica no canto do chunk, na camada do teto. Esgoto
      // antigo (grade de 12) nao tem essa marca e sera reconstruido.
      try {
        var sp = new BP(cx * 16, SEWAGE_TOP, cz * 16)
        var stS = level.getBlockState(sp)
        if (!stS || stS.isAir()) return false
        return String(idDe(stS)).indexOf('polished_deepslate') >= 0
      } catch (e) {
        return false
      }
    }
    if (f < 0 || f >= FLOORS) return true
    var bx = cx * 16
    var bz = cz * 16
    // chunk ja colado nesta sessao de mundo: nao repinta NUNCA (a menos que a
    // laje esteja crua, o que indica colagem antiga incompleta). Era a falta
    // desta marca que fazia o cultivo voltar a cada carga de chunk.
    if (foiPasted(cx, cz, f)) {
      try {
        if (!placaCrua(level, cx, cz, f)) return true
        // marca + laje crua: colagem antiga incompleta. Repinta no maximo 3x
        // e depois aceita, senao vira loop de repintura (o que trazia o cultivo).
        var kR = cx + ',' + cz + ',' + f
        if ((DMZ.retry[kR] | 0) >= 3) return true
      } catch (ePst) { return true }
    }
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    // piso cru (moss do flat) = nao construido, mesmo com parede em pe.
    // Mas se ja tentamos 3x e continua cru, desiste (nao entra em loop).
    try {
      if (placaCrua(level, cx, cz, f)) {
        if ((DMZ.retry[cx + ',' + cz + ',' + f] | 0) >= 3) return true
        return false
      }
    } catch (ePl) { }

    // chunk coberto por uma sala: nao tem parede de labirinto, quem manda e' a
    // propria sala (sonda o teto dela)
    try {
      var rsA = roomsNear(bx + 8, bz + 8, f)
      var kA
      for (kA = 0; kA < rsA.length; kA++) {
        var rrA = rsA[kA]
        if (rrA.ox + rrA.w <= bx || rrA.ox > bx + 15) continue
        if (rrA.oz + rrA.l <= bz || rrA.oz > bz + 15) continue
        var cyA = f * FPITCH + 1 + (rrA.ceiling || 11)
        var pxA = Math.max(rrA.ox + 1, bx)
        var pzA = Math.max(rrA.oz + 1, bz)
        var stA = level.getBlockState(new BP(pxA, cyA, pzA))
        return stA != null && !stA.isAir()
      }
    } catch (eR) { }

    var bits = effBits(tx, tz, f)
    var y = f * FPITCH + PLATE
    var cheios = 0, amostras = 0
    for (var lz = 0; lz < 16 && amostras < 6; lz += 5) {
      for (var lx = 0; lx < 16 && amostras < 6; lx += 5) {
        var x = bx + lx
        var z = bz + lz
        if (!wallAt(x, z, bits, f, tx, tz)) continue
        amostras++
        var st = level.getBlockState(new BP(x, y, z))
        if (st != null && !st.isAir()) cheios++
      }
    }
    if (!amostras) return true
    // maioria solida = construido (um vao de porta nao derruba a conta)
    return cheios * 2 >= amostras
  }

  // laje do andar f: 2 camadas, tudo da mistura de pedra. O furo da escada do
  // andar de baixo (f-1) e preservado, senao taparia a passagem.
  function idDe(st) {
    if (!st) return ''
    var a = ''
    try { a = String(st.getBlock().id) } catch (e) { a = '' }
    // no Rhino, .id pode vir undefined SEM lancar: 'undefined' nao serve
    if (a === '' || a === 'undefined' || a === 'null') {
      try { a = String(st) } catch (e2) { a = '' }
    }
    return a
  }

  function nomeDoBloco(txt) {
    var i = txt.indexOf('minecraft:')
    if (i < 0) return ''
    var t = txt.substring(i)
    var j = t.indexOf('[')
    if (j >= 0) t = t.substring(0, j)
    j = t.indexOf('}')
    if (j >= 0) t = t.substring(0, j)
    j = t.indexOf(' ')
    if (j >= 0) t = t.substring(0, j)
    return t
  }

  // A laje ainda esta crua? O gerador flat poe moss_block na camada de cima de
  // cada andar; o construtor nunca poe moss ali. Se achou moss, a laje nao foi
  // pintada -- e isso que aparecia como "corredor de grama".
  function placaCrua(level, cx, cz, f) {
    if (f < 0 || f >= FLOORS) return false
    var y = f * FPITCH + PLATE - 1
    var bx = cx * 16
    var bz = cz * 16
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var pts = [[8, 8], [4, 12], [12, 4], [12, 12]]
    var i
    for (i = 0; i < 4; i++) {
      var x = bx + pts[i][0]
      var z = bz + pts[i][1]
      if (f > 0 && stairHoleAt(x, z, f - 1, tx, tz)) continue
      var id = ''
      try { id = idDe(level.getBlockState(new BP(x, y, z))) } catch (e) { id = '' }
      if (id.indexOf('moss_block') >= 0) return true
    }
    return false
  }

  function buildPlate(level, cx, cz, f) {
    if (f < 0 || f >= FLOORS) return 0
    // cada laje era construida DUAS vezes (como chao do andar f e como teto do
    // f-1). Ela e' 1/3 de todo o custo de um chunk-andar, entao marca.
    // A marca so vale se a laje realmente esta pintada (senao ficava moss pra
    // sempre, mesmo com /dreammaze rebuild).
    var pk = cx + ',' + cz + ',' + f
    if (DMZ.plates[pk] && !placaCrua(level, cx, cz, f)) return 0
    var bx = cx * 16
    var bz = cz * 16
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var y0 = f * FPITCH
    var n = 0
    for (var lz = 0; lz < 16; lz++) {
      var z = bz + lz
      for (var lx = 0; lx < 16; lx++) {
        var x = bx + lx
        if (stairHoleAt(x, z, f - 1, tx, tz)) continue
        for (var y = y0; y < y0 + PLATE; y++) {
          // Dois blocos entre andares, cada um do dono certo:
          //   camada de baixo  = TETO do andar de baixo  -> material de f-1
          //   camada de cima   = CHAO do andar f        -> material de f
          // Antes as duas camadas usavam o material de f, entao o teto do
          // andar 1 aparecia de bookshelf (material do andar 2).
          var mat = (y === y0) ? (f - 1) : f
          level.setBlock(new BP(x, y, z), brickFor(x, y, z, mat), 18)
        }
        n++
      }
    }
    DMZ.plates[pk] = 1
    DMZ.plateN = (DMZ.plateN | 0) + 1
    if (DMZ.plateN > 60000) { DMZ.plates = {}; DMZ.plateN = 0 }
    return n
  }

  // constroi as paredes de UM andar de UM chunk (+ as escadas daquele andar)
  function buildFloor(level, cx, cz, f) {
    // f = -1 e' o esgoto (abaixo do Y:0). Ele nao e' um andar do labirinto, mas
    // passa pela mesma fila: sem isso o esgoto nunca era construido.
    if (f === -1) return buildSewage(level, cx, cz)
    if (f < 0 || f >= FLOORS) return 0
    var bx = cx * 16
    var bz = cz * 16
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var bits = effBits(tx, tz, f)
    var y0 = f * FPITCH + PLATE
    var y1 = y0 + WALLH
    var n = 0
    var rooms = roomsNear(bx + 8, bz + 8, f)
    // chao deste andar + teto (= chao do andar de cima), com a mistura de pedra.
    // O teto do ultimo andar e a barreira (y = FLOORS*FPITCH) e nao pode ser tocado.
    buildPlate(level, cx, cz, f)
    if (f + 1 < FLOORS) buildPlate(level, cx, cz, f + 1)
    for (var lz = 0; lz < 16; lz++) {
      var z = bz + lz
      for (var lx = 0; lx < 16; lx++) {
        var x = bx + lx
        if (!wallAt(x, z, bits, f, tx, tz)) continue
        if (rooms.length && inRoom(rooms, x, z)) continue   // a sala tem parede propria
        for (var y = y0; y < y1; y++) {
          level.setBlock(new BP(x, y, z), brickFor(x, y, z, f), 18)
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
      try { paintMuseum(level, rr, cx, cz, f) } catch (ep2) { }
      DMZ.roomsPlaced[rr.id + '@' + rr.ox + ',' + rr.oz + ',' + f] = 1
    }
    buildStairs(level, tx, tz, f, bx, bz)
    buildTrees(level, cx, cz, f)
    if (f !== NARROW_FLOOR) buildChests(level, cx, cz, f, bits)
    buildLore(level, cx, cz, f, bits)
    buildLamps(level, cx, cz, f, bits)
    buildHiddenLight(level, cx, cz, f, bits)
    markPasted(cx, cz, f)
    return n
  }

  // poco em caracol: 44 lajes (0,5 cada = 22 blocos = um andar), coluna central
  // macica e furo de 3x3 (menos o centro) na laje do andar de cima
  function buildStairs(level, tx, tz, f, bx, bz) {
    var sc = stairCells(tx, tz, f)
    if (!sc.length) return
    var y0 = f * FPITCH + PLATE
    var top = (f + 1) * FPITCH
    for (var s = 0; s < sc.length; s++) {
      var ox = tx * TILE + sc[s][0] * CELLP + 1
      var oz = tz * TILE + sc[s][1] * CELLP + 1
      if (ox + 2 < bx || ox > bx + 15 || oz + 2 < bz || oz > bz + 15) continue
      var rsc = roomsNear(ox + 1, oz + 1, f)
      if (rsc.length && inRoom(rsc, ox + 1, oz + 1)) continue
      if (f < FLOORS - 1) {
        for (var dy = 0; dy < PLATE; dy++) {
          for (var r = 0; r < 8; r++) {
            level.setBlock(new BP(ox + RINGX[r], top + dy, oz + RINGZ[r]), AIR, 2)
          }
        }
      }
      for (var n = 0; n < 44; n++) {
        var p = n % 8
        level.setBlock(new BP(ox + RINGX[p], y0 + (n >> 1), oz + RINGZ[p]), SLAB, 2)
      }
      for (var cy = y0; cy <= top + 1; cy++) {
        level.setBlock(new BP(ox + 1, cy, oz + 1), BRICKS[0], 2)
      }
    }
  }

  // usado pelas ferramentas de verificacao: constroi o chunk inteiro
  // ---- esgoto v3: labirinto de saloes, agua rasa e teto selado -----------
  // Diferente dos andares de cima: salao de 22, parede de 2, passagem de 4,
  // 20 de altura. A agua sobe pelo evento 'aguasobe' e sufoca quem fica
  // embaixo; o poco de acesso e' a saida.
  function buildSewage(level, cx, cz) {
    var bx = cx * 16
    var bz = cz * 16
    var y = SEWAGE_Y0
    var n = 0, lx, lz, x, z, mat, py
    for (lx = 0; lx < 16; lx++) {
      for (lz = 0; lz < 16; lz++) {
        x = bx + lx
        z = bz + lz
        n++
        if (sewWallAt(x, z)) {
          mat = SEW_FLOOR[hash3(x, 7, z, 0x5E1) % SEW_FLOOR.length]
          for (py = y; py <= SEWAGE_TOP; py++) level.setBlock(new BP(x, py, z), mat, 2)
          continue
        }
        level.setBlock(new BP(x, y, z), SEW_FLOOR[hash3(x, 7, z, 0x5E1) % SEW_FLOOR.length], 2)
        level.setBlock(new BP(x, y + 1, z), SEW_FLOOR[hash3(x, 8, z, 0x5E6) % SEW_FLOOR.length], 2)
        level.setBlock(new BP(x, SEWAGE_TOP, z), SEW_CEIL, 2)
        for (py = y + 2; py < SEWAGE_TOP; py++) level.setBlock(new BP(x, py, z), AIR, 2)
        level.setBlock(new BP(x, y + 2, z), SEW_WATER, 2)          // agua rasa
        if (hash3(x, 11, z, 0x5E7) % 53 === 0) {
          level.setBlock(new BP(x, SEWAGE_TOP - 1, z), SEW_LIGHT, 2)
        }
      }
    }
    // marca do layout v3: a sonda le ESTE bloco, entao esgoto antigo (grade de
    // 12) e' reconhecido como nao construido e reconstruido no rebuild
    level.setBlock(new BP(bx, SEWAGE_TOP, bz), SEW_MARK, 2)
    // poco de acesso: a celula aberta mais proxima do centro do tile
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var wx0 = tx * TILE + 192
    var wz0 = tz * TILE + 192
    var best = null, bd = 1e9, ax, az, qx, qz, dd
    for (ax = -12; ax <= 12; ax += 6) {
      for (az = -12; az <= 12; az += 6) {
        qx = wx0 + ax
        qz = wz0 + az
        if (sewWallAt(qx, qz)) continue
        dd = ax * ax + az * az
        if (dd < bd) { bd = dd; best = [qx, qz] }
      }
    }
    if (best && best[0] >= bx && best[0] <= bx + 15 && best[1] >= bz && best[1] <= bz + 15) {
      for (var wy = y + 2; wy <= PLATE; wy++) {
        level.setBlock(new BP(best[0], wy, best[1]), SEW_WATER, 2)
      }
    }
    markPasted(cx, cz, -1)
    return n
  }

  function buildChunk(level, cx, cz) {
    var total = 0
    for (var f = 0; f < FLOORS; f++) total += buildFloor(level, cx, cz, f)
    total += buildSewage(level, cx, cz)      // por ultimo: fura a laje do andar 1
    return total
  }

  // --------------------------------------------------- evento de paredes ----
  function edgeOpen(bits, axis, i, j) {
    return (bits[j * CELLS + i] & (axis === 'W' ? 1 : 2)) !== 0
  }

  function setEdge(bits, axis, i, j, open) {
    var idx = j * CELLS + i
    var bit = axis === 'W' ? 1 : 2
    bits[idx] = open ? (bits[idx] | bit) : (bits[idx] & ~bit)
  }

  // conectividade do tile inteiro (com wrap = emenda). Invariante de TODA
  // alteracao: nunca isolar uma area do labirinto.
  function tileConnected(bits) {
    var n = CELLS * CELLS
    var seen = new Array(n)
    var stack = new Array(n)
    var k
    for (k = 0; k < n; k++) seen[k] = 0
    var sp = 0
    stack[sp++] = 0
    seen[0] = 1
    var count = 1
    while (sp > 0) {
      var cur = stack[--sp]
      var i = cur % CELLS
      var j = (cur / CELLS) | 0
      var w = j * CELLS + ((i + CELLS - 1) % CELLS)
      if ((bits[j * CELLS + i] & 1) && !seen[w]) { seen[w] = 1; stack[sp++] = w; count++ }
      var e = j * CELLS + ((i + 1) % CELLS)
      if ((bits[e] & 1) && !seen[e]) { seen[e] = 1; stack[sp++] = e; count++ }
      var nr = ((j + CELLS - 1) % CELLS) * CELLS + i
      if ((bits[j * CELLS + i] & 2) && !seen[nr]) { seen[nr] = 1; stack[sp++] = nr; count++ }
      var sr = ((j + 1) % CELLS) * CELLS + i
      if ((bits[sr] & 2) && !seen[sr]) { seen[sr] = 1; stack[sp++] = sr; count++ }
    }
    return count === n
  }

  function carveOrFill(level, tx, tz, f, axis, i, j, solid) {
    var y0 = f * FPITCH + PLATE
    var y1 = y0 + WALLH
    var x, z, y
    if (axis === 'W') {
      x = tx * TILE + i * CELLP
      var z0 = tz * TILE + j * CELLP + 1
      for (z = z0; z < z0 + CELLP - 1; z++) {
        for (y = y0; y < y1; y++) {
          level.setBlock(new BP(x, y, z), solid ? brickFor(x, y, z, f) : AIR, 2)
        }
      }
    } else {
      z = tz * TILE + j * CELLP
      var x0 = tx * TILE + i * CELLP + 1
      for (x = x0; x < x0 + CELLP - 1; x++) {
        for (y = y0; y < y1; y++) {
          level.setBlock(new BP(x, y, z), solid ? brickFor(x, y, z, f) : AIR, 2)
        }
      }
    }
  }

  // pinta UMA camada horizontal da parede (y = camada absoluta)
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
  // pinturas do museu: cria no tick, com a dimensao explicita e o chunk carregado
  function drainPaintings(server) {
    if (!DMZ.paintQ || !DMZ.paintQ.length) return 0
    var n = 0
    var q
    while (DMZ.paintQ.length && n < 8) {
      q = DMZ.paintQ.shift()
      try {
        server.runCommandSilent('execute in ' + DIM_ID + ' positioned ' + (q[0] + 0.5) + ' ' + q[1] + ' ' + (q[2] + 0.5) +
          ' run summon minecraft:painting ~ ~ ~ {variant:"minecraft:' + q[3] + '",facing:' + q[4] + 'b}')
      } catch (e) { DMZ.stats.err++ }
      n++
    }
    return n
  }

  function stepAnims() {
    if (!DMZ.anims.length) return
    var keep = []
    var a, an, layer, y, k
    for (a = 0; a < DMZ.anims.length; a++) {
      an = DMZ.anims[a]
      an.wait = (an.wait | 0) + 1
      if (an.wait < ANIM_LAYER_EVERY) { keep.push(an); continue }
      an.wait = 0
      // fechando: DESCE DO TETO (camada de cima pra baixo); abrindo: sobe do chao
      layer = an.solid ? (WALLH - 1 - an.step) : an.step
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

  // aplica um estado de aresta: open=true abre, open=false fecha
  function flipEdge(server, level, player, tx, tz, pf, axis, i, j, open) {
    var bits = effBits(tx, tz, pf)
    var test = bits.slice(0)
    setEdge(test, axis, i, j, open)
    if (!tileConnected(test)) return false        // nunca isola area
    setEdge(bits, axis, i, j, open)
    queueWallAnim(level, tx, tz, pf, axis, i, j, !open)
    DMZ.mods[modKey(tx, tz, pf, axis, i, j)] = open ? 1 : 0
    DMZ.dirty = true
    DMZ.eff[tx + '|' + tz + '|' + pf] = null
    effects(server, player, Math.floor(player.x), player.y, Math.floor(player.z), open)
    return true
  }

  function shiftOneWall(server, level, player, forcar) {
    var px = Math.floor(player.x)
    var pz = Math.floor(player.z)
    var pf = Math.floor((player.y - PLATE) / FPITCH)
    if (pf < 0 || pf >= FLOORS) return false
    if (pf === NARROW_FLOOR) return false        // andar 5 (spruce): paredes fixas
    var tx = Math.floor(px / TILE)
    var tz = Math.floor(pz / TILE)
    var c = cellOf(px, pz)
    var pci = c[0]
    var pcj = c[1]

    var bits = effBits(tx, tz, pf)
    var R = SHIFT_MAX_DIST
    for (var attempt = 0; attempt < 10; attempt++) {
      var i = mod(pci + ((Math.random() * (2 * R + 1)) | 0) - R, CELLS)
      var j = mod(pcj + ((Math.random() * (2 * R + 1)) | 0) - R, CELLS)
      var axis = Math.random() < 0.5 ? 'W' : 'N'
      // parede que atravessa sala nunca mexe: fecharia o museu/biblioteca por dentro
      var wx = tx * TILE + i * CELLP
      var wz = tz * TILE + j * CELLP
      var rs = roomsNear(wx, wz, pf)
      if (rs.length) {
        var meio = 6
        if (axis === 'W' && (inRoom(rs, wx, wz + meio) || inRoom(rs, wx, wz + CELLP - 1))) continue
        if (axis === 'N' && (inRoom(rs, wx + meio, wz) || inRoom(rs, wx + CELLP - 1, wz))) continue
      }
      var isSeam = (axis === 'W' && i === 0) || (axis === 'N' && j === 0)
      var open = !edgeOpen(bits, axis, i, j)
      if (forcar === 'close' && open) continue         // so fecha o que esta aberto
      if (forcar === 'open' && !open) continue         // so abre o que esta fechado
      if (isSeam && !open) continue                    // emenda nunca fecha
      if (!flipEdge(server, level, player, tx, tz, pf, axis, i, j, open)) continue
      return [tx, tz, pf, axis, i, j]
    }
    return false
  }

  function effects(server, player, x, y, z, opening) {
    var snd = opening ? 'minecraft:block.stone.break' : 'minecraft:block.stone.place'
    var prt = opening ? 'minecraft:poof' : 'minecraft:large_smoke'
    try {
      server.runCommandSilent('execute in ' + DIM_ID + ' positioned ' + x + ' ' + y + ' ' + z +
        ' run playsound ' + snd + ' block @a[distance=..44] ~ ~ ~ 1.5 0.55')
      server.runCommandSilent('execute in ' + DIM_ID + ' positioned ' + x + ' ' + y + ' ' + z +
        ' run particle ' + prt + ' ~ ~ ~ 4 3 4 0.02 45 force')
    } catch (e) { }
    try {
      player.displayClientMessage(Text.literal(opening ? 'A parede se abre...' : 'A parede se fecha...'), true)
    } catch (e) { }
  }

  // ------------------------------------------------------------- regras -----
  var CEIL_Y = FLOORS * FPITCH            // 220 = barreira invisivel
  // TUDO que o gerador (ou a sala colada) escreve. Antes essa lista era so das
  // 4 pedras: assim que um andar virou bookshelf/quartz e as salas entraram,
  // esses blocos passaram a NAO ser reconhecidos como estrutura -> quebraveis.
  var FAKE_PLAYER = null
  try { FAKE_PLAYER = Java.loadClass('net.neoforged.neoforge.common.util.FakePlayer') } catch (efp) { FAKE_PLAYER = null }

  var MATS = {}
  var mi
  for (mi = 0; mi < WALL_MIX.length; mi++) MATS[WALL_MIX[mi].id] = 1
  for (var fmk2 in FLOOR_MIX) {
    for (mi = 0; mi < FLOOR_MIX[fmk2].length; mi++) MATS[FLOOR_MIX[fmk2][mi].id] = 1
  }
  MATS['minecraft:stone_brick_slab'] = 1
  MATS['minecraft:barrier'] = 1
  MATS['minecraft:ladder'] = 1
  MATS['minecraft:light'] = 1
  // NAO entra paleta de sala aqui: mobilia, bau, cultivo e maquina de Create
  // precisam ser quebraveis. A casca da sala e' protegida por POSICAO
  // (isStructurePos), nao por id.
  // O que o jogador pode quebrar DENTRO da sala. Lanterna/vela ficam de fora:
  // elas ficam na camada do teto e abririam buraco para o vazio entre lajes.
  var SOLTO_RE = /chest|barrel|shulker|farmland|wheat|carrots|potatoes|beetroots|create:|crafting_table|carpet|_bed|rail|scaffolding|cobweb|flower_pot|potted|sign|banner|painting|item_frame|lever|button/
  function ehSolto(id) { return SOLTO_RE.test(String(id)) }

  function blockIdOf(state) {
    try { return String(REG.BLOCK.getKey(state.getBlock())) } catch (e) { return '' }
  }

  // a posicao faz parte da ESTRUTURA do labirinto? (laje, parede, poco, barreira)
  // fora dessas posicoes o jogador constroi e quebra o que quiser.
  // null = fora de sala; {casca:true} = casca (protegida); {casca:false} = interior
  function zonaSala(x, y, z, f) {
    var rs = roomsNear(x, z, f)
    var i
    for (i = 0; i < rs.length; i++) {
      var r = rs[i]
      if (x < r.ox || x >= r.ox + r.w) continue
      if (z < r.oz || z >= r.oz + r.l) continue
      var y0 = f * FPITCH + 1
      var ceil = y0 + (r.ceiling || 11)
      if (y <= y0 || y >= ceil) return { casca: true }   // piso, teto e tudo acima
      if (x === r.ox || x === r.ox + r.w - 1 || z === r.oz || z === r.oz + r.l - 1) return { casca: true }
      return { casca: false }
    }
    return null
  }

  function isStructurePos(x, y, z) {
    if (y < SEWAGE_Y0 || y > CEIL_Y) return false
    if (y < 0) {
      // esgoto: piso (-22/-21), teto (-1) e pilares a cada SEWAGE_STEP
      if (y <= SEWAGE_Y0 + 1 || y === SEWAGE_TOP) return true
      return sewWallAt(x, z)
    }
    if (y >= CEIL_Y) return true                        // barreira invisivel
    if ((y % FPITCH) < PLATE) return true               // laje (piso/teto)
    var f = Math.floor((y - PLATE) / FPITCH)
    if (f < 0 || f >= FLOORS) return false
    // sala: a casca (piso, paredes, teto) protege; o conteudo nao.
    // Sala-maquina (Create) tem o interior todo livre, inclusive o gerador.
    try {
      var zS = zonaSala(x, y, z, f)
      if (zS) return zS.casca
    } catch (eRm) { }

    var tx = Math.floor(x / TILE)
    var tz = Math.floor(z / TILE)
    if (wallAt(x, z, effBits(tx, tz, f), f, tx, tz)) return true
    if (isStairCore(x, z, f, tx, tz)) return true
    if (isStairCore(x, z, f - 1, tx, tz)) return true   // poco que vem de baixo
    return false
  }

  function posKey(pos) {
    return pos.x + ',' + pos.y + ',' + pos.z
  }

  // bloco que o jogador colocou: pode quebrar de novo (fila com poda)
  // fogo e lava: nada disso sobrevive dentro do labirinto (o guardiao apaga)
  var FIRE_IDS = {
    'minecraft:fire': 1, 'minecraft:soul_fire': 1,
    'minecraft:lava': 1, 'minecraft:flowing_lava': 1
  }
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
      for (x = px - 10; x <= px + 10; x++) {
        for (z = pz - 10; z <= pz + 10; z++) {
          for (y = y0; y <= y1; y++) {
            st = lvl.getBlockState(new BP(x, y, z))
            if (st == null) continue
            if (st.isAir && st.isAir()) continue
            if (FIRE_IDS[blockIdOf(st)]) {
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

  // tentou quebrar a estrutura? o labirinto cospe o jogador a ~50 blocos dali
  function punirQuebra(pl, pos) {
    var now = Date.now()
    var nm = 'x'
    try { nm = String(pl.name) } catch (e) { }
    if (!DMZ.punT) DMZ.punT = {}
    if (now - (DMZ.punT[nm] || 0) < 4000) return false
    var lvl = null
    try { lvl = pl.level } catch (e) { return false }
    if (!lvl) return false
    var f = Math.floor((pl.y - PLATE) / FPITCH)
    if (f < 0) f = 0
    if (f >= FLOORS) f = FLOORS - 1
    var y = f * FPITCH + PLATE
    var i, ang, d, x, z
    for (i = 0; i < 48; i++) {
      ang = Math.random() * Math.PI * 2
      d = 44 + Math.random() * 12
      x = Math.round(pos.x + Math.cos(ang) * d)
      z = Math.round(pos.z + Math.sin(ang) * d)
      if (!isAirAt(lvl, x, y, z)) continue
      if (!isAirAt(lvl, x, y + 1, z)) continue
      if (isAirAt(lvl, x, y - 1, z)) continue
      DMZ.punT[nm] = now
      try { pl.teleportTo(x + 0.5, y, z + 0.5) } catch (e2) { return false }
      try { lvl.playSound(null, x + 0.5, y, z + 0.5, 'minecraft:entity.enderman.teleport', 'hostile', 1.0, 0.6) } catch (e3) { }
      try { pl.displayClientMessage(Text.literal('A estrutura rejeitou voce'), true) } catch (e4) { }
      DMZ.stats.pun = (DMZ.stats.pun | 0) + 1
      return true
    }
    return false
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
      try {
        var fq = Math.floor((pos.y - PLATE) / FPITCH)
        var zq = (fq >= 0 && fq < FLOORS) ? zonaSala(pos.x, pos.y, pos.z, fq) : null
        // interior de sala = livre (mobilia, cultivo, maquina de Create)
        if (zq && !zq.casca) estrutural = false
      } catch (ez) { }
      var incerto = false
      if (!estrutural) {
        try { estrutural = isStructurePos(pos.x, pos.y, pos.z) } catch (ep) { estrutural = true; incerto = true }
      }
      if (!estrutural) {
        // nao e' casca: bau, cultivo, mobilia e maquina de Create sao livres.
        // So marca o que esta DENTRO de sala (ou container): marcar o mundo
        // inteiro enchia o mapa com arvore/torre quebrada.
        var marca = ehContainer(event.getState())
        if (!marca) {
          try {
            var fq2 = Math.floor((pos.y - PLATE) / FPITCH)
            var zq2 = (fq2 >= 0 && fq2 < FLOORS) ? zonaSala(pos.x, pos.y, pos.z, fq2) : null
            marca = !!(zq2 && !zq2.casca)
          } catch (ez2) { marca = false }
        }
        // cultivo e' gameplay normal: nao marca (senao a lavoura nunca rebrota)
        if (marca && !/wheat|carrots|potatoes|beetroots|farmland|pumpkin|melon|sugar_cane|bamboo|berry/.test(id)) {
          if (!DMZ.lootGasto) DMZ.lootGasto = {}
          DMZ.lootGasto[pos.x + ',' + pos.y + ',' + pos.z] = 1
          DMZ.dirty = true
        }
        return
      }
      // e' casca: protege. Excecao: mobilia solta que caiu na camada da casca
      // (ex: bau em cima da laje) continua quebravel.
      if (ehSolto(id) && !MATS[id]) return
      event.setCanceled(true)
      var podePunir = !!pl && !incerto
      if (podePunir) {
        // criativo/fake player (deployer, fake player de mod) nao leva susto
        try { if (pl.isCreative && pl.isCreative()) podePunir = false } catch (ec) { }
        try { if (FAKE_PLAYER && (pl instanceof FAKE_PLAYER)) podePunir = false } catch (eip) { }
        try { if (String(pl.name).indexOf('[') === 0) podePunir = false } catch (en) { }
        try {
          var cnP = String(pl.getClass().getName())
          if (cnP.indexOf('FakePlayer') >= 0 || cnP.indexOf('.fake.') >= 0) podePunir = false
        } catch (ecn) { }
      }
      if (podePunir) {
        try { punirQuebra(pl, pos) } catch (ep2) { }
        try {
          var now = Date.now()
          if (!DMZ.breakMsg[pl.name] || now - DMZ.breakMsg[pl.name] > 1500) {
            DMZ.breakMsg[pl.name] = now
            pl.displayClientMessage(Text.literal('A estrutura do labirinto nao pode ser quebrada'), true)
          }
        } catch (em) { }
      }
    } catch (e) { console.error('[DreamMaze] break: ' + e) }
  }

  function onExplosionStart(event) {
    try {
      if (String(event.getLevel().dimension).indexOf('dreammaze') >= 0) event.setCanceled(true)
    } catch (e) { }
  }

  var BLOCKED_SPAWNS = {
    NATURAL: 1, CHUNK_GENERATION: 1, STRUCTURE: 1, PATROL: 1, REINFORCEMENT: 1,
    JOCKEY: 1, EVENT: 1, TRIGGERED: 1, TRIAL_SPAWNER: 1
  }

  function onFinalizeSpawn(event) {
    try {
      if (String(event.getLevel().dimension).indexOf('dreammaze') < 0) return
      if (BLOCKED_SPAWNS[String(event.getSpawnType())]) event.setCanceled(true)
    } catch (e) { }
  }

  function guardFlight(player, inDim) {
    try {
      var ab = player.abilities
      if (!ab) return
      var free = isOp(player)
      if (inDim && free) {
        // passe livre: voo liberado dentro da dimensao
        delete DMZ.noFly[player.name]
        if (!ab.mayfly) {
          ab.mayfly = true
          player.onUpdateAbilities()
          DMZ.flyGiven[player.name] = 1
        }
        return
      }
      if (!inDim && free && DMZ.flyGiven[player.name]) {
        // saiu da dimensao: devolve o voo ao normal (criativo/espectador mantem)
        delete DMZ.flyGiven[player.name]
        if (!player.isCreative() && !player.isSpectator()) {
          ab.mayfly = false
          ab.flying = false
          player.onUpdateAbilities()
        }
        return
      }
      if (inDim) {
        if (ab.mayfly || ab.flying) {
          ab.mayfly = false
          ab.flying = false
          player.onUpdateAbilities()
          DMZ.noFly[player.name] = 1
        }
        return
      }
      if (DMZ.noFly[player.name]) {
        delete DMZ.noFly[player.name]
        if (player.isCreative() || player.isSpectator()) {
          ab.mayfly = true
          player.onUpdateAbilities()
        }
      }
    } catch (e) { }
  }

  // ------------------------------------------------------------- persist ----
  function saveMods(server, forcar) {
    if (!DMZ.dirty && !DMZ.dirtyPasted) return
    var pd = server.persistentData
    try {
      if (DMZ.dirty) {
        if (putFatiado(pd, 'dreammaze.mods.v3', DMZ.mods)) {
          try { pd.putString('dreammaze.mods.v2', '') } catch (e0) { }
        }
        try {
          DMZ.lootGasto = podaMapa(DMZ.lootGasto || {}, 20000)
          if (putFatiado(pd, 'dreammaze.loot.v2', DMZ.lootGasto)) {
            try { pd.putString('dreammaze.loot.v1', '') } catch (e2) { }
          }
        } catch (el) { }
      }
      var agoraP = Date.now()
      if (DMZ.dirtyPasted && (forcar || !DMZ.pastSave || agoraP - DMZ.pastSave > 60000)) {
        try {
          DMZ.pasted = podaMapa(DMZ.pasted || {}, 40000)
          DMZ.pastedN = Object.keys(DMZ.pasted).length
          if (putFatiado(pd, 'dreammaze.pasted.v2', DMZ.pasted)) {
            try { pd.putString('dreammaze.pasted.v1', '') } catch (e1) { }
            DMZ.pastSave = agoraP
            DMZ.dirtyPasted = false
          }
        } catch (ep2) { }
      }
      DMZ.dirty = false
    } catch (e) { console.error('[DreamMaze] save mods: ' + e) }
  }

  function loadMods(server) {
    // o topo do script zera DMZ.inited a cada /kubejs reload; se havia
    // alteracao de parede nao salva, grava antes de reler do persistentData
    try { if (DMZ.dirty || DMZ.dirtyPasted) saveMods(server, true) } catch (esm) { }
    DMZ.built = {}
    DMZ.plates = {}
    DMZ.retry = {}
    DMZ.lvl = null
    DMZ.lvlSrv = null
    DMZ.roomCache = {}
    DMZ.roomN = 0
    DMZ.loreCache = {}
    DMZ.loreN = 0
    try {
      var lido = lerPersist(server.persistentData, 'dreammaze.loot.v2', 'dreammaze.loot.v1')
      if (!DMZ.lootGasto) DMZ.lootGasto = {}
      var lk
      for (lk in lido) DMZ.lootGasto[lk] = lido[lk]
      var lidoP = lerPersist(server.persistentData, 'dreammaze.pasted.v2', 'dreammaze.pasted.v1')
      if (!DMZ.pasted) DMZ.pasted = {}
      var pk
      for (pk in lidoP) {
        // esgoto de layout antigo (grade de 12) nao pode continuar marcado:
        // sem isso a marca antiga vence a sonda v3 e o esgoto nunca e' refeito
        if (pk.indexOf('-1:') === 0) continue
        DMZ.pasted[pk] = lidoP[pk]
      }
      DMZ.pastedN = Object.keys(DMZ.pasted).length
    } catch (ell) { }
    DMZ.eff = {}
    DMZ.effCount = 0
    DMZ.gen = {}
    DMZ.genN = 0
    DMZ.stairs = {}
    DMZ.stairN = 0
    // overlay do v1 usava indice de 0..19 (grade de 20); aplicar em 64x64 abriria
    // parede errada -> descarta tudo o que nao for do formato v2
    if (DMZ.modsVer !== 2) { DMZ.mods = {}; DMZ.modsVer = 2; DMZ.dirty = true }
    try {
      var lidoM = lerPersist(server.persistentData, 'dreammaze.mods.v3', 'dreammaze.mods.v2')
      if (!DMZ.mods) DMZ.mods = {}
      var mk2
      for (mk2 in lidoM) DMZ.mods[mk2] = lidoM[mk2]
    } catch (e) { console.error('[DreamMaze] load mods: ' + e) }
    console.info('[DreamMaze] overlay carregado: ' + Object.keys(DMZ.mods).length + ' paredes alteradas')
  }

  // ----------------------------------------------------------------- fila ---
  function dreamLevel(server) {
    // o cache so vale para o MESMO servidor: depois de um reload/restart (ou num
    // teste com outro level) um ServerLevel velho passaria no teste de string e
    // a construcao iria para o mundo morto ("construido mas invisivel").
    var c = DMZ.lvl
    if (c && DMZ.lvlSrv === server) {
      try { if (String(c.dimension).indexOf('dreammaze') >= 0) return c } catch (e0) { DMZ.lvl = null }
    }
    var it = server.getAllLevels().iterator()
    while (it.hasNext()) {
      var l = it.next()
      if (String(l.dimension).indexOf('dreammaze') >= 0) {
        DMZ.lvl = l
        DMZ.lvlSrv = server
        return l
      }
    }
    DMZ.lvl = null
    DMZ.lvlSrv = null
    return null
  }

  function enqueue(cx, cz, f, force) {
    if (f < -1 || f >= FLOORS) return false      // -1 = esgoto
    var key = cx + ',' + cz + ',' + f
    if (DMZ.queue[key]) {
      if (force) DMZ.queue[key][4] = 1
      return false
    }
    if (DMZ.built[key] && !force) return false
    if (DMZ.queueN > 6000) return false
    DMZ.queue[key] = [cx, cz, f, 0, force ? 1 : 0]
    DMZ.queueN++
    DMZ.stats.enq++
    return true
  }

  // SO enfileira (nunca toca no Level)
  function onChunkLoad(event) {
    DMZ.stats.ev++
    if (DMZ.stats.ev <= 3) console.info('[DreamMaze] ChunkEvent.Load #' + DMZ.stats.ev + ' em ' + String(event.getLevel().dimension))
    if (String(event.getLevel().dimension).indexOf('dreammaze') < 0) return
    var cp = event.getChunk().getPos()
    var server = event.getLevel().getServer()
    if (!server) return
    var players = server.getPlayerList().getPlayers()
    for (var p = 0; p < players.size(); p++) {
      var pl = players.get(p)
      if (String(pl.level.dimension).indexOf('dreammaze') < 0) continue
      var pf = Math.floor((pl.y - PLATE) / FPITCH)
      if (pf < -1) pf = -1
      if (pf >= FLOORS) pf = FLOORS - 1
      if (Math.abs(cp.x - (Math.floor(pl.x) >> 4)) > SCAN_R + 4) continue
      if (Math.abs(cp.z - (Math.floor(pl.z) >> 4)) > SCAN_R + 4) continue
      enqueue(cp.x, cp.z, pf)
      enqueue(cp.x, cp.z, pf - 1)
    }
  }

  // acompanha o jogador: enfileira o andar dele e o de baixo num raio fixo
  // O chunk-andar em que o jogador esta NAO pode esperar a fila: ele ja ve o
  // chunk (chao plano). Aqui ele e' construido na hora, no maximo 1 por tick.
  function buildUnderPlayers(server) {
    var lvl = dreamLevel(server)
    if (!lvl) return 0
    var js = jogadoresNoLabirinto(server)
    var feito = 0
    var i, rr, dx, dz
    var maxRing = 2
    var ti = tickInfo()
    if ((ti[1] === 'api' && ti[0] > 45) || (ti[1] === 'parede' && ti[0] > 70)) maxRing = 1
    for (i = 0; i < js.length && feito < maxRing; i++) {
      var j = js[i]
      // pf = -1 (jogador no esgoto) tambem tem que construir: buildFloor(-1)
      // ja trata o esgoto, entao nao pula
      for (rr = 0; rr <= 1 && feito < maxRing; rr++) {
        for (dx = -rr; dx <= rr && feito < maxRing; dx++) {
          for (dz = -rr; dz <= rr && feito < maxRing; dz++) {
            if (Math.max(dx < 0 ? -dx : dx, dz < 0 ? -dz : dz) !== rr) continue
            var ccx = j.cx + dx
            var ccz = j.cz + dz
            var key = ccx + ',' + ccz + ',' + j.f
            try {
              if (DMZ.built[key] && !placaCrua(lvl, ccx, ccz, j.f)) continue
              var src = lvl.getChunkSource()
              if (!src || !src.hasChunk(ccx, ccz)) continue
              if (!alreadyBuilt(lvl, ccx, ccz, j.f)) {
                buildFloor(lvl, ccx, ccz, j.f)
                DMZ.stats.built++
                DMZ.stats.urgent = (DMZ.stats.urgent | 0) + 1
                try {
                  if (placaCrua(lvl, ccx, ccz, j.f)) DMZ.retry[key] = (DMZ.retry[key] | 0) + 1
                  else delete DMZ.retry[key]
                } catch (eR3) { }
                resendNear(lvl, ccx, ccz)
              }
              markBuilt(key)
              feito++
            } catch (e) { DMZ.stats.err++ }
          }
        }
      }
    }
    return feito
  }

  function scanAround(server) {
    var lvl = dreamLevel(server)
    if (!lvl) return
    var src = null
    try { src = lvl.getChunkSource() } catch (e) { return }
    if (!src) return
    var players = server.getPlayerList().getPlayers()
    for (var p = 0; p < players.size(); p++) {
      var pl = players.get(p)
      if (String(pl.level.dimension).indexOf('dreammaze') < 0) continue
      var pf = Math.floor((pl.y - PLATE) / FPITCH)
      if (pf < -1) pf = -1
      if (pf >= FLOORS) pf = FLOORS - 1
      var ccx = Math.floor(pl.x) >> 4
      var ccz = Math.floor(pl.z) >> 4
      // anel a anel: o que esta embaixo do jogador entra na fila primeiro e o
      // resto vai chegando. O andar de baixo so nos aneis de perto.
      for (var rr = 0; rr <= SCAN_R; rr++) {
        for (var dx = -rr; dx <= rr; dx++) {
          for (var dz = -rr; dz <= rr; dz++) {
            if (Math.max(Math.abs(dx), Math.abs(dz)) !== rr) continue
            try { if (!src.hasChunk(ccx + dx, ccz + dz)) continue } catch (e2) { continue }
            enqueue(ccx + dx, ccz + dz, pf)
            if (rr <= 2 && pf - 1 >= 0) enqueue(ccx + dx, ccz + dz, pf - 1)
          }
        }
      }
    }
  }

  // Reenvia o chunk inteiro para quem esta a <=3 chunks. Sem isso, o cliente so
  // recebe as paredes pelo broadcast de secao do fim do tick; quando o servidor
  // engasga por segundos (mundo gerando com o jogador voando), o cliente fica com
  // o chunk antigo e o jogador bate em bloco que nao existe na tela ("invisivel").
  function resendNear(level, cx, cz) {
    if (!CHUNK_PKT) return 0
    // nao inundar o cliente, mas tambem nao perder: guarda para o proximo tick
    if ((DMZ.resendTick | 0) >= 4) {
      if (!DMZ.resendPend) DMZ.resendPend = {}
      DMZ.resendPend[cx + ',' + cz] = [cx, cz]
      return 0
    }
    var n = 0
    try {
      var players = level.getServer().getPlayerList().getPlayers()
      var chunk = null
      var pkt = null
      for (var i = 0; i < players.size(); i++) {
        var pl = players.get(i)
        if (String(pl.level.dimension).indexOf('dreammaze') < 0) continue
        var dx = (Math.floor(pl.x) >> 4) - cx
        var dz = (Math.floor(pl.z) >> 4) - cz
        if (dx * dx + dz * dz > 9) continue
        if (!chunk) {
          chunk = level.getChunk(cx, cz)
          var light = level.getLightEngine()
          pkt = new CHUNK_PKT(chunk, light, null, null)
        }
        pl.connection.send(pkt)
        n++
        DMZ.resendTick = (DMZ.resendTick | 0) + 1
      }
      DMZ.stats.resend = (DMZ.stats.resend | 0) + n
    } catch (e) {
      DMZ.stats.resendErr = (DMZ.stats.resendErr | 0) + 1
      if (DMZ.stats.resendErr === 1) console.error('[DreamMaze] resend: ' + e)
    }
    return n
  }

  function pfDoJogador(pl) {
    var pf = Math.floor((pl.y - PLATE) / FPITCH)
    if (pf < -1) pf = -1
    if (pf >= FLOORS) pf = FLOORS - 1
    return pf
  }

  function jogadoresNoLabirinto(server) {
    var out = []
    try {
      var ps = server.getPlayerList().getPlayers()
      var i
      for (i = 0; i < ps.size(); i++) {
        var pl = ps.get(i)
        if (String(pl.level.dimension).indexOf('dreammaze') < 0) continue
        out.push({ cx: Math.floor(pl.x) >> 4, cz: Math.floor(pl.z) >> 4, f: pfDoJogador(pl), pl: pl })
      }
    } catch (e) { }
    return out
  }

  // [distancia horizontal (chunks), diferenca de andar] do jogador mais proximo
  function pertoDe(e, js) {
    if (!js.length) return [0, 0]
    var melhorD = 1e9, melhorF = 99, i
    for (i = 0; i < js.length; i++) {
      var dx = e[0] - js[i].cx
      var dz = e[1] - js[i].cz
      if (dx < 0) dx = -dx
      if (dz < 0) dz = -dz
      var d = dx > dz ? dx : dz
      var df = e[2] - js[i].f
      if (df < 0) df = -df
      // distancia manda; andar diferente so desempata (nunca poda)
      if (d + df * 3 < melhorD + melhorF * 3) { melhorD = d; melhorF = df }
    }
    return [melhorD, melhorF]
  }

  function drainQueue(server) {
    var lvl = dreamLevel(server)
    if (!lvl) return
    var t0 = Date.now()
    var orc = budgetAgora(server)
    DMZ.budgetMs = orc[0]
    var js = jogadoresNoLabirinto(server)
    var quer = orc[1]
    // UMA varredura por tick: guarda as 'quer' mais proximas e separa o que podar
    var melhor = []
    var podar = []
    var vistos = 0, k
    for (k in DMZ.queue) {
      if (++vistos > 1500) break
      var e0 = DMZ.queue[k]
      var pr = pertoDe(e0, js)
      var d = pr[0], df = pr[1]
      // poda so no MESMO andar e so por distancia horizontal (nunca o esgoto
      // nem o andar de baixo: era isso que apagava a fila do esgoto)
      if (js.length && !e0[4] && ((df === 0 && d > SCAN_R + 4) || (df >= 2 && d > SCAN_R + 8))) { podar.push(k); continue }
      var sc = d + df * 3
      if (melhor.length < quer) {
        melhor.push([sc, k])
        melhor.sort(function (a, b) { return a[0] - b[0] })
      } else if (sc < melhor[melhor.length - 1][0]) {
        melhor[melhor.length - 1] = [sc, k]
        melhor.sort(function (a, b) { return a[0] - b[0] })
      }
    }
    var ip
    for (ip = 0; ip < podar.length && ip < 40; ip++) {
      delete DMZ.queue[podar[ip]]
      DMZ.queueN--
      DMZ.stats.prune = (DMZ.stats.prune | 0) + 1
    }
    var done = 0, im
    for (im = 0; im < melhor.length; im++) {
      if ((Date.now() - t0) > orc[0]) break
      var kk = melhor[im][1]
      var e = DMZ.queue[kk]
      if (!e) continue
      var src = null
      try { src = lvl.getChunkSource() } catch (es) { DMZ.stats.err++ }
      if (!src || !src.hasChunk(e[0], e[1])) {
        e[3] = (e[3] | 0) + 1
        DMZ.stats.miss++
        if (e[3] > 60) { delete DMZ.queue[kk]; DMZ.queueN-- }
        continue
      }
      delete DMZ.queue[kk]
      DMZ.queueN--
      var tItem = Date.now()
      var key = e[0] + ',' + e[1] + ',' + e[2]
      try {
        if (e[4] || !alreadyBuilt(lvl, e[0], e[1], e[2])) {
          DMZ.forceNow = !!e[4]
          try {
            buildFloor(lvl, e[0], e[1], e[2])
          } finally {
            DMZ.forceNow = false
          }
          DMZ.stats.built++
          try {
            if (placaCrua(lvl, e[0], e[1], e[2])) {
              DMZ.retry[key] = (DMZ.retry[key] | 0) + 1
              if (DMZ.retry[key] === 3) console.warn('[DreamMaze] laje crua insiste em ' + key)
            } else {
              delete DMZ.retry[key]
            }
          } catch (eR2) { }
          resendNear(lvl, e[0], e[1])
        } else {
          DMZ.stats.skip++
          // a sonda disse "pronto": migra para a marca persistida, para nao
          // depender dela de novo (era a sonda que falhava e repintava)
          if (e[2] !== -1) markPasted(e[0], e[1], e[2])
        }
        markBuilt(key)
        DMZ.stats.msLast = (DMZ.stats.msLast | 0) + (Date.now() - tItem)
        DMZ.stats.builtJanela = (DMZ.stats.builtJanela | 0) + 1
      } catch (err) {
        DMZ.stats.err++
        console.error('[DreamMaze] build ' + key + ': ' + err)
      }
      done++
    }
    DMZ.lastBuild = done
  }

  // ------------------------------------------------------------- comandos ---
  function msg(ctx, s) {
    try {
      var p = ctx.source.player
      if (p) p.tell(Text.literal(s))
      else ctx.source.sendSuccess(function () { return Text.literal(s) }, false)
    } catch (e) { }
  }

  function enter(ctx, floorArg) {
    var player = ctx.source.player
    if (!player) { ctx.source.sendFailure(Text.literal('Somente jogador')); return 0 }
    var server = player.level.getServer()
    var f = Math.max(0, Math.min(FLOORS - 1, (floorArg | 0) - 1))
    try {
      if (String(player.level.dimension).indexOf('dreammaze') < 0) {
        player.persistentData.putString('dreammaze.back', player.x + '|' + player.y + '|' + player.z)
      }
    } catch (e) { }
    var y = f * FPITCH + PLATE
    // Constroi 3x3 chunks ao redor da entrada ANTES do tp. Com o mundo zerado
    // (ou chuva de chunks novos) o jogador cairia no vazio enquanto a fila anda.
    var ecx = 215 >> 4
    var ecz = 215 >> 4
    try {
      var lvl0 = dreamLevel(server)
      if (lvl0) {
        var bdx, bdz, bcx, bcz, bkey
        for (bdx = -1; bdx <= 1; bdx++) {
          for (bdz = -1; bdz <= 1; bdz++) {
            bcx = ecx + bdx
            bcz = ecz + bdz
            try { lvl0.getChunk(bcx, bcz) } catch (ec) { }
            bkey = bcx + ',' + bcz + ',' + f
            if (!alreadyBuilt(lvl0, bcx, bcz, f)) { buildFloor(lvl0, bcx, bcz, f); markBuilt(bkey) }
            if (f - 1 >= -1) {
              bkey = bcx + ',' + bcz + ',' + (f - 1)
              if (!alreadyBuilt(lvl0, bcx, bcz, f - 1)) { buildFloor(lvl0, bcx, bcz, f - 1); markBuilt(bkey) }
            }
          }
        }
      }
    } catch (e) { }
    server.runCommandSilent('execute in ' + DIM_ID + ' run tp ' + player.name + ' 215.5 ' + y + ' 215.5')
    // enfileira 3x3 chunks ao redor da entrada SEM filtrar por hasChunk: o tp carrega
    // o chunk no tick seguinte e a fila re-tenta por 60 ticks (senao o jogador cai
    // num piso vazio e pode ficar dentro da parede quando ela for construida)
    for (var edx = -1; edx <= 1; edx++) {
      for (var edz = -1; edz <= 1; edz++) {
        enqueue(ecx + edx, ecz + edz, f)
        enqueue(ecx + edx, ecz + edz, f - 1)
      }
    }
    try { scanAround(server) } catch (e) { }
    player.tell(Text.literal('DreamMaze - andar ' + (f + 1) + '/' + FLOORS +
      ' (as escadas mudam de lugar a cada andar)'))
    return 1
  }

  function leave(ctx) {
    var player = ctx.source.player
    if (!player) return 0
    var server = player.level.getServer()
    var ow = server.overworld()
    var sp = ow.getSharedSpawnPos()
    var tx = sp.x
    var ty = 80
    var tz = sp.z
    var back = null
    try { back = player.persistentData.getString('dreammaze.back') } catch (e) { }
    if (back && back.length > 4) {
      var p = back.split('|')
      tx = parseFloat(p[0]); ty = parseFloat(p[1]); tz = parseFloat(p[2])
    }
    server.runCommandSilent('execute in minecraft:overworld run tp ' + player.name + ' ' + tx + ' ' + ty + ' ' + tz)
    return 1
  }

  function status(ctx) {
    var player = ctx.source.player
    if (!player) return 0
    var inDim = String(player.level.dimension).indexOf('dreammaze') >= 0
    var lines = ['DreamMaze v' + DMZ.VERSION + ': ' + (inDim ? 'dentro' : 'fora')]
    if (inDim) {
      var px = Math.floor(player.x)
      var pz = Math.floor(player.z)
      var f = Math.floor((player.y - PLATE) / FPITCH)
      var c = cellOf(px, pz)
      lines.push('andar ' + (f + 1) + '/' + FLOORS + '   celula ' + c[0] + ',' + c[1] +
        '   tile ' + Math.floor(px / TILE) + ',' + Math.floor(pz / TILE))
    }
    lines.push('grade ' + CELLS + 'x' + CELLS + ' celulas de ' + CELLP + ' (parede 1) | tile ' + TILE)
    lines.push('paredes moveis: ' + (DMZ.wallsEnabled ? 'on' : 'off') +
      '   alteracoes salvas: ' + Object.keys(DMZ.mods).length +
      '   fila: ' + DMZ.queueN)
    for (var i = 0; i < lines.length; i++) player.tell(Text.literal(lines[i]))
    return 1
  }

  function debugCmd(ctx) {
    var player = ctx.source.player
    var server = player ? player.level.getServer() : ctx.source.server
    var lvl = dreamLevel(server)
    var lines = []
    lines.push('dim do jogador: ' + (player ? String(player.level.dimension) : '?'))
    lines.push('dreamLevel: ' + (lvl ? String(lvl.dimension) : 'NAO ACHOU'))
    var st = DMZ.stats
    lines.push('eventos: ' + st.ev + '  enfileirados: ' + st.enq + '  construidos: ' + st.built +
      '  ja ok: ' + st.skip + '  sem chunk: ' + st.miss + '  erros: ' + st.err)
    lines.push('reenvios de chunk: ' + (DMZ.stats.resend | 0) + '  pendentes: ' + Object.keys(DMZ.resendPend || {}).length +
      '  podados da fila: ' + (DMZ.stats.prune | 0) + '  falhas: ' + (DMZ.stats.resendErr | 0) +
      '  ticks engasgados: ' + (DMZ.stats.stall | 0))
    lines.push('fila: ' + DMZ.queueN + '  cache gerador: ' + Object.keys(DMZ.gen).length +
      '  marcados: ' + Object.keys(DMZ.built).length)
    var tms = tickMedio()
    var tfonte = DMZ.tickFonte || 'parede'
    lines.push('tick: ' + (Math.round(tms * 10) / 10) + ' ms [' + tfonte + ']' +
      '  orcamento: ' + (DMZ.budgetMs | 0) + ' ms  ms/chunk: ' + (DMZ.stats.msAvg | 0))
    if (player && lvl) {
      var cx = Math.floor(player.x) >> 4
      var cz = Math.floor(player.z) >> 4
      var pf = Math.floor((player.y - PLATE) / FPITCH)
      var has = false
      try { has = lvl.getChunkSource().hasChunk(cx, cz) } catch (e) { }
      var ok = false
      try { ok = alreadyBuilt(lvl, cx, cz, pf) } catch (e) { }
      lines.push('chunk ' + cx + ',' + cz + ' andar ' + pf + ' carregado: ' + has + '  construido: ' + ok)
      var tx = Math.floor(player.x / TILE)
      var tz = Math.floor(player.z / TILE)
      var sc = stairCells(tx, tz, pf)
      var scl = ''
      for (var s = 0; s < sc.length; s++) scl += '[' + sc[s][0] + ',' + sc[s][1] + ']'
      lines.push('escadas deste andar/tile: ' + sc.length + ' ' + scl)
    }
    for (var i = 0; i < lines.length; i++) player.tell(Text.literal(lines[i]))
    return 1
  }

  // re-enfileira chunk-andares JA carregados ao redor (conserta area ja gerada)
  // pinta UMA camada horizontal do chunk inteiro com o labirinto atual
  function paintChunkLayer(level, cx, cz, f, layer) {
    var bx = cx * 16
    var bz = cz * 16
    var tx = Math.floor(cx / TILE_CHUNKS)
    var tz = Math.floor(cz / TILE_CHUNKS)
    var bits = effBits(tx, tz, f)
    var y = f * FPITCH + PLATE + layer
    var rooms = roomsNear(bx + 8, bz + 8, f)
    var lx, lz, x, z, st
    for (lz = 0; lz < 16; lz++) {
      z = bz + lz
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        if (rooms.length && inRoom(rooms, x, z)) continue   // sala fica intacta
        st = wallAt(x, z, bits, f, tx, tz) ? brickFor(x, y, z, f) : AIR
        level.setBlock(new BP(x, y, z), st, 2)
      }
    }
  }

  // /dreammaze remodel [raio]: sorteia labirintos NOVOS em volta do jogador e
  // troca parede por parede com a mesma animacao camada-a-camada da construcao.
  // nucleo do remodel, sem ctx — usado pelo comando e pelos eventos de terror
  function remodelAt(player, r) {
    if (!player) return 0
    var server = player.level.getServer()
    var lvl = dreamLevel(server)
    if (!lvl) return 0
    r = Math.max(1, Math.min(12, r | 0))
    var ccx = Math.floor(player.x) >> 4
    var ccz = Math.floor(player.z) >> 4
    var pf = Math.floor((player.y - PLATE) / FPITCH)
    if (pf < -1) pf = -1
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
    return q.length
  }

  function remodel(ctx, r) {
    var player = ctx.source.player
    if (!player) return 0
    var n = remodelAt(player, r)
    if (!n) { msg(ctx, 'Dimensao nao encontrada'); return 0 }
    msg(ctx, 'Refazendo o labirinto: ' + n + ' chunk-andares, ' +
      (n * WALLH / 20).toFixed(0) + ' s')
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
      // consolida: o labirinto novo passa a ser o gerado (senao DMZ.rgen cresce sem fim)
      for (var rk in DMZ.rgen) {
        DMZ.gen[rk] = DMZ.rgen[rk]
        DMZ.eff[rk] = null
      }
      DMZ.rgen = {}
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

  function rebuild(ctx, r, force) {
    var player = ctx.source.player
    if (!player) return 0
    var server = player.level.getServer()
    var lvl = dreamLevel(server)
    if (!lvl) { msg(ctx, 'Dimensao nao encontrada'); return 0 }
    r = Math.max(1, Math.min(12, r | 0))
    var ccx = Math.floor(player.x) >> 4
    var ccz = Math.floor(player.z) >> 4
    var pf = Math.floor((player.y - PLATE) / FPITCH)
    if (pf < -1) pf = -1
    if (pf >= FLOORS) pf = FLOORS - 1
    var src = lvl.getChunkSource()
    var n = 0
    // force: libera o que o jogador quebrou, so na area e nos andares afetados.
    // UMA passada (antes eram 625 chunks x 20 mil chaves dentro do laco).
    if (force && DMZ.lootGasto) {
      var x0 = (ccx - r) * 16, x1 = (ccx + r) * 16 + 15
      var z0 = (ccz - r) * 16, z1 = (ccz + r) * 16 + 15
      var fy0 = Math.max(0, pf - 1) * FPITCH
      var fy1 = (Math.min(FLOORS - 1, pf + 1) * FPITCH) + WALLH + PLATE
      var apagar = [], gk, gp
      for (gk in DMZ.lootGasto) {
        gp = gk.split(',')
        var gx = +gp[0], gy = +gp[1], gz = +gp[2]
        if (gx < x0 || gx > x1 || gz < z0 || gz > z1) continue
        if (gy < fy0 || gy > fy1) continue
        apagar.push(gk)
      }
      var ai
      for (ai = 0; ai < apagar.length; ai++) delete DMZ.lootGasto[apagar[ai]]
      // a marca de colagem tambem cai: senao o chunk nunca seria repintado
      var pstK
      for (pstK in DMZ.pasted) {
        var pstP = pstK.split(':')[1].split(',')
        var pstF = parseInt(pstK.split(':')[0], 10)
        if (Math.abs(parseInt(pstP[0], 10) - ccx) > r) continue
        if (Math.abs(parseInt(pstP[1], 10) - ccz) > r) continue
        if (pstF !== -1 && (pstF < pf - 1 || pstF > pf + 1)) continue
        delete DMZ.pasted[pstK]
      }
      DMZ.pastedN = Object.keys(DMZ.pasted).length
      DMZ.retry = {}
      DMZ.dirty = true
    }
    for (var ff = pf; ff >= pf - 1; ff--) {
      if (ff < 0) continue
      for (var dx = -r; dx <= r; dx++) {
        for (var dz = -r; dz <= r; dz++) {
          var cx = ccx + dx
          var cz = ccz + dz
          try { if (!src.hasChunk(cx, cz)) continue } catch (e) { continue }
          delete DMZ.built[cx + ',' + cz + ',' + ff]
          if (enqueue(cx, cz, ff, true)) n++
          // no andar 1 o rebuild tambem refaz o esgoto (era o que faltava ver)
          if (ff === 0) {
            delete DMZ.built[cx + ',' + cz + ',-1']
            if (enqueue(cx, cz, -1, true)) n++
          }
        }
      }
    }
    player.tell(Text.literal('DreamMaze: ' + n + ' chunk-andares enfileirados (raio ' + r + ')'))
    return 1
  }

  function reset(ctx) {
    var player = ctx.source.player
    var server = player ? player.level.getServer() : ctx.source.server
    DMZ.mods = {}
    DMZ.eff = {}
    DMZ.effCount = 0
    DMZ.gen = {}
    DMZ.genN = 0
    DMZ.stairs = {}
    DMZ.stairN = 0
    DMZ.built = {}
    DMZ.plates = {}
    DMZ.builtCount = 0
    DMZ.dirty = true
    saveMods(server)
    msg(ctx, 'Overlay limpo (chunks ja gerados mantem o estado antigo; use /dreammaze rebuild)')
    return 1
  }

  // ------------------------------------------------------------------ API ---
  DMZ.cfg = {
    shiftPeriod: SHIFT_PERIOD, shiftCooldown: SHIFT_COOLDOWN,
    buildBudgetMs: BUILD_BUDGET_MS, buildMaxPerTick: BUILD_MAX_PER_TICK,
    floors: FLOORS, fpitch: FPITCH, plate: PLATE, wallH: WALLH,
    cellp: CELLP, cells: CELLS, tile: TILE, seed: SEED, stairs: STAIRS_PER_TILE, height: HEIGHT,
    roomRegion: ROOM_REGION, roomChance: ROOM_CHANCE, rooms: ROOMS_DEF, roomsByFloor: ROOM_BY_FLOOR,
    wallMix: WALL_MIX, floorMix: FLOOR_MIX,
    animLayerEvery: ANIM_LAYER_EVERY
  }
  DMZ.api = {
    buildFloor: buildFloor,
    // reset de estado para os testes: sem isto a marca de colagem vaza de um
    // bloco de teste para o outro (o teste lia "pronto" antes de construir)
    sewWallAt: sewWallAt,
    resetPasted: function () {
      DMZ.pasted = {}
      DMZ.pastedN = 0
      DMZ.dirtyPasted = false
      DMZ.built = {}
      DMZ.builtCount = 0
      DMZ.retry = {}
    },
    foiPasted: foiPasted,
    markPasted: markPasted,
    buildChunk: buildChunk,
    alreadyBuilt: alreadyBuilt,
    effBits: effBits,
    genBits: genBits,
    stairCells: stairCells,
    buildPlate: buildPlate,
    stairHoleAt: stairHoleAt,
    wallAt: wallAt,
    cellOf: cellOf,
    degreeOf: degreeOf,
    makeBits: makeBits,
    seedOf: seedOf,
    xs32: xs32,
    mul32: mul32,
    tileConnected: tileConnected,
    roomAt: roomAt,
    roomsNear: roomsNear,
    inRoom: inRoom,
    pasteRoom: pasteRoom,
    attachLoot: attachLoot,
    paintMuseum: paintMuseum,
    drainPaintings: drainPaintings,
    buildTrees: buildTrees,
    buildChests: buildChests,
    buildLamps: buildLamps,
    buildSewage: buildSewage,
    sewageTop: SEWAGE_TOP,
    sewageY0: SEWAGE_Y0,
    lampFloor: LAMP_FLOOR,
    lightFloor: LIGHT_FLOOR, lightY: LIGHT_OFF,
    fineOpen: fineOpen,
    fineBits: fineBits,
    stateOfSpec: stateOfSpec,
    roomLootIdx: roomLootIdx,
    roomLoot: ROOM_LOOT,
    decodeRoom: decodeRoom,
    edgeIsOpen: edgeIsOpen,
    hash3: hash3,
    pickMix: pickMix,
    paintChunkLayer: paintChunkLayer,
    placaCrua: placaCrua,
    podaMapa: podaMapa,
    zonaSala: zonaSala,
    idDe: idDe,
    budgetAgora: budgetAgora,
    tickInfo: tickInfo,
    drainQueue: drainQueue,
    saveMods: saveMods,
    loadMods: loadMods,
    buildUnderPlayers: buildUnderPlayers,
    enqueue: enqueue,
    markBuilt: markBuilt,
    remodel: remodel,
    remodelAt: remodelAt,
    stepRemodel: stepRemodel,
    onBlockBreak: onBlockBreak,
    onBlockPlace: onBlockPlace,
    onRightClickBlock: onRightClickBlock,
    guardFire: guardFire,
    flipEdge: flipEdge,
    punirQuebra: punirQuebra,
    queueWallAnim: queueWallAnim,
    stepAnims: stepAnims,
    structMats: MATS,
    lore: LORE, loreNbt: loreNbt,
    persistPut: putFatiado, persistGet: getFatiado, lerPersist: lerPersist,
    loreAt: loreAt, loreChance: LORE_CHANCE,
    isStructurePos: isStructurePos,
    blockIdOf: blockIdOf,
    dreamLevel: dreamLevel,
    enqueue: enqueue,
    scanAround: scanAround,
    drainQueue: drainQueue,
    saveMods: saveMods,
    loadMods: loadMods,
    onChunkLoad: onChunkLoad,
    shiftOneWall: shiftOneWall,
    markBuilt: markBuilt,
    saveMods: saveMods,
    loadMods: loadMods,
    onBlockBreak: onBlockBreak,
    onExplosionStart: onExplosionStart,
    onFinalizeSpawn: onFinalizeSpawn,
    guardFlight: guardFlight,
    isOp: isOp,
    debugCmd: debugCmd,
    rebuild: rebuild,
    enter: enter,
    leave: leave,
    status: status,
    reset: reset,
    msg: msg
  }

  // ------------------------------------------------------------ registro ----
  // ID unico por CARGA do script: cada /reload gera um novo, entao TODA carga
  // registra handlers novos e aposenta os anteriores. Nao existe mais o risco de
  // esquecer de subir um numero de versao (foi o que travou o /reload em 30/11).
  var VER = 'L' + Date.now()
  function needReg(kind) {
    if (DMZ.ver[kind] === VER) return false
    DMZ.ver[kind] = VER
    return true
  }
  function stale(kind) { return DMZ.ver[kind] !== VER }

  if (needReg('chunk')) try {
    var ChunkLoad = Java.loadClass('net.neoforged.neoforge.event.level.ChunkEvent$Load')
    NativeEvents.onEvent(ChunkLoad, function (event) {
      if (stale('chunk')) return
      try { DMZ.api.onChunkLoad(event) } catch (e) { DMZ.stats.err++; console.error('[DreamMaze] chunk: ' + e) }
    })
  } catch (e) { console.error('[DreamMaze] registro ChunkEvent: ' + e) }

  if (needReg('break')) try {
    var BreakEvent = Java.loadClass('net.neoforged.neoforge.event.level.BlockEvent$BreakEvent')
    NativeEvents.onEvent(BreakEvent, function (event) { if (stale('break')) return; onBlockBreak(event) })
    var PlaceEvent = Java.loadClass('net.neoforged.neoforge.event.level.BlockEvent$EntityPlaceEvent')
    NativeEvents.onEvent(PlaceEvent, function (event) { if (stale('break')) return; onBlockPlace(event) })
    var RightClick = Java.loadClass('net.neoforged.neoforge.event.entity.player.PlayerInteractEvent$RightClickBlock')
    NativeEvents.onEvent(RightClick, function (event) { if (stale('break')) return; onRightClickBlock(event) })
  } catch (e) { console.error('[DreamMaze] registro BreakEvent: ' + e) }

  if (needReg('boom')) try {
    var ExplosionStart = Java.loadClass('net.neoforged.neoforge.event.level.ExplosionEvent$Start')
    NativeEvents.onEvent(ExplosionStart, function (event) { if (stale('boom')) return; onExplosionStart(event) })
  } catch (e) { console.error('[DreamMaze] registro ExplosionEvent: ' + e) }

  if (needReg('spawn')) try {
    var FinalizeSpawn = Java.loadClass('net.neoforged.neoforge.event.entity.living.FinalizeSpawnEvent')
    NativeEvents.onEvent(FinalizeSpawn, function (event) { if (stale('spawn')) return; onFinalizeSpawn(event) })
  } catch (e) { console.error('[DreamMaze] registro FinalizeSpawn: ' + e) }

  if (needReg('loaded')) try {
    ServerEvents.loaded(function (event) { if (stale('loaded')) return; loadMods(event.server) })
  } catch (e) { console.error('[DreamMaze] registro loaded: ' + e) }

  if (needReg('tick')) try {
    ServerEvents.tick(function (event) {
      if (stale('tick')) return
      try { tickBody(event) } catch (e) { DMZ.stats.err++; console.error('[DreamMaze] tick: ' + e) }
    })
  } catch (e) { console.error('[DreamMaze] registro tick: ' + e) }

  function tickBody(event) {
    {
      var server = event.server
      DMZ.srv = server
      var tc = server.tickCount
      var wallNow = Date.now()
      var delta = DMZ.lastTickAt ? (wallNow - DMZ.lastTickAt) : 0
      DMZ.lastTickAt = wallNow
      // stall = tick anterior demorou muito: o servidor esta engasgado (geracao de
      // mundo/IO). Nao empilha construcao em cima; deixa o tick respirar.
      var stalled = delta > 250
      if (stalled) DMZ.stats.stall = (DMZ.stats.stall | 0) + 1
      // media movel do tempo entre ticks (50 = 20 tps). E' o que manda no orcamento.
      if (delta > 0 && delta < 5000) {
        DMZ.tickEma = DMZ.tickEma ? (DMZ.tickEma * 0.9 + delta * 0.1) : delta
      }
      if (!DMZ.inited) { DMZ.inited = true; loadMods(server) }
      DMZ.resendTick = 0
      if (tc % 600 === 0) {
        DMZ.retry = podaMapa(DMZ.retry || {}, 4000)
        DMZ.breakMsg = podaMapa(DMZ.breakMsg || {}, 500)
        DMZ.punT = podaMapa(DMZ.punT || {}, 500)
        DMZ.queueN = Object.keys(DMZ.queue).length
      }
      // reenvios que nao couberam no tick anterior
      if (DMZ.resendPend) {
        var rpN = 0, rpk
        for (rpk in DMZ.resendPend) {
          if (rpN >= 2) break
          var rpv = DMZ.resendPend[rpk]
          delete DMZ.resendPend[rpk]
          var rpl = dreamLevel(server)
          if (rpl) { try { resendNear(rpl, rpv[0], rpv[1]) } catch (eRp) { } }
          rpN++
        }
      }
      if (tc % 100 === 0) saveMods(server)
      // 1) o chunk em que o jogador esta sai na hora (sem chao plano embaixo)
      if (!stalled && tc % 5 === 0) { try { buildUnderPlayers(server) } catch (eu) { DMZ.stats.err++ } }
      if (tc % 20 === 0) scanAround(server)
      // 2) o resto entra pela fila, com orcamento por tick
      if (DMZ.queueN > 0 && !stalled) drainQueue(server)
      // 3) medidor: de vez em quando diz no log quanto a fila esta custando
      if (tc % 200 === 0 && DMZ.queueN > 40) {
        var quantosJan = (DMZ.stats.builtJanela | 0)
        DMZ.stats.msAvg = quantosJan > 0 ? (DMZ.stats.msLast / quantosJan) : 0
        console.info('[DreamMaze] fila=' + DMZ.queueN + ' construidos=' + DMZ.stats.built +
          ' urgentes=' + (DMZ.stats.urgent | 0) +
          ' ms_desde_ultimo_aviso=' + (DMZ.stats.msLast | 0) +
          ' stalls=' + (DMZ.stats.stall | 0) +
          ' ms/chunk=' + (DMZ.stats.msAvg | 0) + ' orc=' + (DMZ.budgetMs | 0))
        DMZ.stats.msLast = 0
        DMZ.stats.builtJanela = 0
      }
      try { stepAnims() } catch (ea) { DMZ.stats.err++ }
      if (DMZ.reopenQ && DMZ.reopenQ.length) {
        var fq = []
        for (var qi = 0; qi < DMZ.reopenQ.length; qi++) {
          var jq = DMZ.reopenQ[qi]
          if (tc >= jq.at) {
            for (var qj = 0; qj < jq.ed.length; qj++) {
              var ed2 = jq.ed[qj]
              try { flipEdge(server, jq.lvl, jq.pl, ed2[0], ed2[1], ed2[2], ed2[3], ed2[4], ed2[5], true) } catch (eq) { }
            }
          } else fq.push(jq)
        }
        DMZ.reopenQ = fq
      }
      try { drainPaintings(server) } catch (ep) { DMZ.stats.err++ }
      try { stepRemodel(server) } catch (er) { DMZ.stats.err++ }
      if (tc % 20 === 0 && !stalled) { try { guardFire(server) } catch (ef) { DMZ.stats.err++ } }

      var players = server.getPlayerList().getPlayers()
      for (var fp = 0; fp < players.size(); fp++) {
        var fpl = players.get(fp)
        var fIn = String(fpl.level.dimension).indexOf('dreammaze') >= 0
        guardFlight(fpl, fIn)
        // caiu abaixo do mundo (espectador atravessa o piso em min_y=0) -> volta
        if (fIn && fpl.y < -62.5) {
          try {
            server.runCommandSilent('execute in ' + DIM_ID + ' run tp ' + fpl.name + ' 215.5 2 215.5')
            fpl.tell(Text.literal('DreamMaze: voce caiu fora do mundo - voltando para a entrada'))
          } catch (ef) { }
        }
      }

      if (!DMZ.wallsEnabled) return
      if (tc % DMZ.cfg.shiftPeriod !== 0) return
      for (var p = 0; p < players.size(); p++) {
        var pl = players.get(p)
        try {
          if (String(pl.level.dimension).indexOf('dreammaze') < 0) continue
          var last = DMZ.session[pl.name] || -99999
          if (tc - last < DMZ.cfg.shiftCooldown) continue
          // nao gasta a vez num andar onde parede nao se mexe
          var fpl2 = Math.floor((pl.y - PLATE) / FPITCH)
          if (fpl2 === NARROW_FLOOR) continue
          var fechadas = []
          for (var q = 0; q < SHIFT_WAVE; q++) {
            var ed = shiftOneWall(server, pl.level, pl, 'close')
            if (ed) fechadas.push(ed)
          }
          if (!fechadas.length) continue
          // reabre EXATAMENTE as mesmas arestas 5 s depois
          if (!DMZ.reopenQ) DMZ.reopenQ = []
          DMZ.reopenQ.push({ at: tc + SHIFT_REOPEN, lvl: pl.level, pl: pl, ed: fechadas })
          DMZ.session[pl.name] = tc
        } catch (e) { console.error('[DreamMaze] shift: ' + e) }
      }
    }
  }

  function loreCmd(ctx, id) {
    var p = null
    try { p = ctx.source.player } catch (e1) { p = null }
    if (!p) { try { p = ctx.source.getPlayer() } catch (e2) { p = null } }
    if (!p) { msg(ctx, '§cUse em jogo'); return 0 }
    var l = p.level
    if (String(l.dimension).indexOf('dreammaze') < 0) { msg(ctx, '§cVoce nao esta no DreamMaze'); return 0 }
    var px = Math.floor(p.x), py = Math.floor(p.y), pz = Math.floor(p.z)
    var n = 0, i, def, x, z
    for (i = 0; i < LORE.length; i++) {
      def = LORE[i]
      if (id && def.id !== id) continue
      x = px + n * 2; z = pz
      if (!isAirAt(l, x, py, z)) { x = px; z = pz + n * 2 }
      if (placeLoreChest(l, x, py, z, def)) n++
    }
    msg(ctx, '§5Baus de lore colocados: §f' + n)
    return n ? 1 : 0
  }

  if (needReg('cmd')) try {
    ServerEvents.commandRegistry(function (event) {
      var C = event.commands
      var A = event.arguments
      event.register(
        C.literal('dreammaze')
          .executes(function (ctx) { return status(ctx) })
          .then(C.literal('enter')
            .requires(function (src) { return src.hasPermission(2) })
            .executes(function (ctx) { return enter(ctx, 1) })
            .then(C.argument('andar', A.INTEGER.create(event))
              .executes(function (ctx) { return enter(ctx, A.INTEGER.getResult(ctx, 'andar')) })))
          .then(C.literal('leave').executes(function (ctx) { return leave(ctx) }))
          .then(C.literal('status').executes(function (ctx) { return status(ctx) }))
          .then(C.literal('debug')
            .requires(function (src) { return src.hasPermission(2) })
            .executes(function (ctx) { return debugCmd(ctx) }))
          .then(C.literal('rebuild')
            .requires(function (src) { return src.hasPermission(2) })
            .executes(function (ctx) { return rebuild(ctx, 8, false) })
            .then(C.argument('raio', A.INTEGER.create(event))
              .executes(function (ctx) { return rebuild(ctx, A.INTEGER.getResult(ctx, 'raio'), false) })
              .then(C.literal('force')
                .executes(function (ctx) { return rebuild(ctx, A.INTEGER.getResult(ctx, 'raio'), true) }))))
          .then(C.literal('remodel')
            .requires(function (src) { return src.hasPermission(2) })
            .executes(function (ctx) { return remodel(ctx, 4) })
            .then(C.argument('raio', A.INTEGER.create(event))
              .executes(function (ctx) { return remodel(ctx, A.INTEGER.getResult(ctx, 'raio')) }))
            .then(C.literal('stop').executes(function (ctx) { return stopRemodel(ctx) })))
          .then(C.literal('lore')
            .requires(function (src) { return src.hasPermission(2) })
            .executes(function (ctx) { return loreCmd(ctx, null) })
            .then(C.literal('iselin').executes(function (ctx) { return loreCmd(ctx, 'iselin') }))
            .then(C.literal('eris').executes(function (ctx) { return loreCmd(ctx, 'eris') }))
            .then(C.literal('carlito').executes(function (ctx) { return loreCmd(ctx, 'carlito') })))
          .then(C.literal('reset')
            .requires(function (src) { return src.hasPermission(2) })
            .executes(function (ctx) { return reset(ctx) }))
          .then(C.literal('walls')
            .requires(function (src) { return src.hasPermission(2) })
            .then(C.literal('on').executes(function (ctx) {
              DMZ.wallsEnabled = true; msg(ctx, 'Paredes movedicas: LIGADAS'); return 1
            }))
            .then(C.literal('off').executes(function (ctx) {
              DMZ.wallsEnabled = false; msg(ctx, 'Paredes movedicas: DESLIGADAS'); return 1
            })))
      )
    })
  } catch (e) { console.error('[DreamMaze] registro comando: ' + e) }

  console.info('[DreamMaze] v' + DMZ.VERSION + ' carregado: ' + CELLS + 'x' + CELLS +
    ' celulas de ' + CELLP + ' (parede 1) por tile de ' + TILE + ' — ' + FLOORS + ' andares, ' +
    STAIRS_PER_TILE + ' escadas/andar')

})()
