import io

p = 'dreammaze.template.js'
s = io.open(p, encoding='utf-8').read()

# ---------------------------------------------------------------- 1) baús ---
old = """        var dg = degreeOf(bits, c[0], c[1])
        var h = hash3(x, 5, z, 0xC4E5)
        // beco sem saida sempre tem chance; curva (grau 2) so 1 em 4
        if (dg > 2) continue
        if (dg === 2 && h % 4 !== 0) continue"""
new = """        var dg = degreeOf(bits, c[0], c[1])
        var h = hash3(x, 5, z, 0xC4E5)
        // so beco sem saida, e so metade deles: bau tem que ser achado, nao tropeco
        if (dg !== 1) continue
        if (h % 2 !== 0) continue"""
assert s.count(old) == 1
s = s.replace(old, new)

# ------------------------------------------------- 2) fila de pinturas -------
old2 = """          var v = PAINT_VARIANTS[hash3(x, y, z, 0x9A17) % PAINT_VARIANTS.length]
          try {
            srv.runCommandSilent('summon minecraft:painting ' + (x + 0.5) + ' ' + y + ' ' + (z + 0.5) +
              ' {variant:"minecraft:' + v + '",facing:' + face + 'b}')
            n++
          } catch (ep) { }"""
new2 = """          var v = PAINT_VARIANTS[hash3(x, y, z, 0x9A17) % PAINT_VARIANTS.length]
          // NAO summona aqui: durante a geracao do chunk a entidade se perde e,
          // sem `execute in`, o comando cai no overworld. Enfileira e o tick cria.
          DMZ.paintQ.push([x, y, z, v, face])
          n++"""
assert s.count(old2) == 1
s = s.replace(old2, new2)

# drena a fila de pinturas
marca = "  function stepAnims() {"
assert s.count(marca) == 1
DRAIN = """  // pinturas do museu: cria no tick, com a dimensao explicita e o chunk carregado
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

""" + marca
s = s.replace(marca, DRAIN)

# init da fila
s = s.replace("  DMZ.anims = DMZ.anims || []", "  DMZ.anims = DMZ.anims || []\n  DMZ.paintQ = DMZ.paintQ || []")

# tick chama o dreno
old3 = "      try { stepAnims() } catch (ea) { DMZ.stats.err++ }"
assert s.count(old3) == 1
s = s.replace(old3, old3 + "\n      try { drainPaintings(server) } catch (ep) { DMZ.stats.err++ }")

# exporta para teste
s = s.replace("    paintMuseum: paintMuseum,", "    paintMuseum: paintMuseum,\n    drainPaintings: drainPaintings,")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('template: baús reduzidos + fila de pinturas')
