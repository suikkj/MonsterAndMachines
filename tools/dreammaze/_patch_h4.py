import io

# ======================================================= template: lampadas ==
p = 'dreammaze.template.js'
s = io.open(p, encoding='utf-8').read()

marca = "  // ---- quadros do museu ---------------------------------------------------"
assert s.count(marca) == 1
LAMP = """  // ---- lampadas do andar claro (indice 2) ---------------------------------
  // Bloco proprio `dreammaze:lamp_on` (lightLevel 15) preso no teto do corredor.
  // O evento de terror troca por `dreammaze:lamp_off` -> o andar apaga de verdade.
  var LAMP_FLOOR = 2
  var LAMP_STEP = 4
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

""" + marca
s = s.replace(marca, LAMP)

old_call = "    if (f !== NARROW_FLOOR) buildChests(level, cx, cz, f, bits)"
assert s.count(old_call) == 1
s = s.replace(old_call, old_call + "\n    buildLamps(level, cx, cz, f, bits)")

s = s.replace("    buildChests: buildChests,", "    buildChests: buildChests,\n    buildLamps: buildLamps,\n    lampFloor: LAMP_FLOOR,")
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('template: buildLamps ok')

# ======================================================= horror: lampada ====
p = 'horror.js'
h = io.open(p, encoding='utf-8').read()

marca2 = "  // ------------------------------------------- 7b. \"voce ja esteve aqui\" ----"
assert h.count(marca2) == 1
LAMP_EV = """  // ------------------------------------------ 7a. lampada que estoura --------
  function lampadaEstoura(l, p, f) {
    var y = f * CFG.fpitch + 2 + 19            // teto do andar
    var px = Math.floor(p.x), pz = Math.floor(p.z)
    var achados = []
    var i, j, x, z, st, id
    for (i = -8; i <= 8; i++) {
      for (j = -8; j <= 8; j++) {
        x = px + i
        z = pz + j
        st = bst(l, x, y, z)
        if (!st) continue
        try { id = String(st.getBlock().builtInRegistryHolder().key().location()) } catch (e) { continue }
        if (id === 'dreammaze:lamp_on') achados.push([x, y, z])
      }
    }
    if (!achados.length) return false
    var alvo = achados[Math.floor(Math.random() * achados.length)]
    var off = null
    try { off = A.stateOfSpec('dreammaze:lamp_off') } catch (e) { off = null }
    if (!off) return false
    try { l.setBlock(new BP(alvo[0], alvo[1], alvo[2]), off, 3) } catch (e) { return false }
    snd(l, alvo[0], alvo[1], alvo[2], 'minecraft:block.glass.break', 1.0, 0.85)
    snd(l, alvo[0], alvo[1], alvo[2], 'minecraft:entity.firework_rocket.blast', 0.45, 2.0)
    var q, dx, dz
    for (q = 0; q < 14; q++) {
      dx = alvo[0] + (Math.random() - 0.5) * 3
      dz = alvo[2] + (Math.random() - 0.5) * 3
      try { l.sendParticles('minecraft:white_ash', dx, alvo[1] - 0.2, dz, 1, 0.1, 0, 0.1, 0.02) } catch (e2) { }
      try { l.sendParticles('minecraft:smoke', dx, alvo[1] - 0.1, dz, 1, 0.05, 0, 0.05, 0.01) } catch (e3) { }
    }
    // metade das vezes a lampada volta depois de 20 s
    if (Math.random() < 0.5) {
      var on = null
      try { on = A.stateOfSpec('dreammaze:lamp_on') } catch (e4) { on = null }
      if (on) {
        later(400, function () {
          try { l.setBlock(new BP(alvo[0], alvo[1], alvo[2]), on, 3) } catch (e5) { }
        })
      }
    }
    H.stats.lampada++
    return true
  }

""" + marca2
h = h.replace(marca2, LAMP_EV)

# evento no despachante
old_ev = "    if (nomeEv === 'placa') { placa(l, p); return }"
assert h.count(old_ev) == 1
h = h.replace(old_ev, "    if (nomeEv === 'lampada') { lampadaEstoura(l, p, f); return }\n" + old_ev)

# ------------------------------------------------------------------ setores
old_pool = """  function poolDe(f) {
    var pool = ['foot', 'foot', 'amb', 'amb', 'falsa']"""
assert h.count(old_pool) == 1
NOVO_POOL = """  // ---- setores por distancia da entrada (base da expedicao) --------------
  var BASE_X = 215.5
  var BASE_Z = 215.5

  function setorDe(p) {
    var dx = p.x - BASE_X
    var dz = p.z - BASE_Z
    var d = Math.sqrt(dx * dx + dz * dz)
    if (d < 128) return 0        // acampamento: quase nada acontece
    if (d < 512) return 1        // normal
    if (d < 1500) return 2       // hostil
    return 3                     // fundo: tensao maxima
  }

  function poolDe(f, setor) {
    var pool = ['foot', 'foot', 'amb', 'amb', 'falsa']"""
h = h.replace(old_pool, NOVO_POOL)

# ajustes por setor no fim do poolDe
old_fim = """    if (f >= 6) { pool.push('desaba', 'escuro', 'voz', 'heart', 'refaz'); }
    return pool
  }"""
assert h.count(old_fim) == 1
h = h.replace(old_fim, """    if (f >= 6) { pool.push('desaba', 'escuro', 'voz', 'heart', 'refaz'); }
    if (f === CFG.lampFloor) { pool.push('lampada', 'lampada'); }
    // setores: perto da entrada o susto e raro e leve; longe, pesado
    if (setor === 0) {
      pool = ['foot', 'amb', 'amb', 'heart', 'foot']
    } else if (setor === 1) {
      pool.push('heart')
    } else if (setor === 2) {
      pool.push('desaba', 'voz', 'escuro', 'heart')
    } else {
      pool.push('desaba', 'desaba', 'escuro', 'voz', 'gaoler', 'refaz')
    }
    return pool
  }""")

# diretor: usa setor no pool e no intervalo
old_dir = """      var pool = poolDe(f)
      var ev = pool[Math.floor(Math.random() * pool.length)]
      try { susto(ev, l, p, f) } catch (e) { console.error('[Horror] ' + ev + ': ' + e) }"""
assert h.count(old_dir) == 1
h = h.replace(old_dir, """      var setor = setorDe(p)
      H.setor[nm] = setor
      var pool = poolDe(f, setor)
      var ev = pool[Math.floor(Math.random() * pool.length)]
      try { susto(ev, l, p, f) } catch (e) { console.error('[Horror] ' + ev + ': ' + e) }""")

# intervalo entre eventos por setor: 25-60 s, encolhendo no fundo
old_iv = "      H.proximo[nm] = H.t + 500 + Math.floor(Math.random() * 700)   // 25-60 s"
assert h.count(old_iv) == 1
h = h.replace(old_iv, """      var base = 500 + Math.floor(Math.random() * 700)   // 25-60 s
      var setorAgora = H.setor[nm] || 0
      if (setorAgora === 0) base = Math.floor(base * 1.7)
      if (setorAgora === 2) base = Math.floor(base * 0.75)
      if (setorAgora === 3) base = Math.floor(base * 0.55)
      H.proximo[nm] = H.t + base""")

# estado
h = h.replace("    chunk: {},", "    chunk: {},\n    setor: {},")
h = h.replace("refaz: 0, placa: 0, falsa: 0, separar: 0,", "refaz: 0, placa: 0, falsa: 0, separar: 0, lampada: 0,")

# comando de teste
old_c = "          .then(C.literal('placa').executes(function (ctx) { return testCmd(ctx, 'placa') }))"
assert h.count(old_c) == 1
h = h.replace(old_c, "          .then(C.literal('lampada').executes(function (ctx) { return testCmd(ctx, 'lampada') }))\n" + old_c)

# status com setor
old_st = "    msg(ctx, '\u00a77placas \u00a7f' + s.placa"
assert h.count(old_st) == 1
h = h.replace(old_st, "    msg(ctx, '\u00a77lampadas \u00a7f' + s.lampada + ' \u00a77setor \u00a7f' + JSON.stringify(H.setor))\n" + old_st)

io.open(p, 'w', encoding='utf-8', newline='\n').write(h)
print('horror: lampada + setores ok')
