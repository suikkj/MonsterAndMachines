import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()

old = """    var k, zc, xc
    for (k = 0; k < 2; k++) {"""
new = """    var k, zc, xc
    var portas = 0
    for (k = 0; k < 2; k++) {"""
assert s.count(old) == 1
s = s.replace(old, new)

old2 = """      if (edgeIsOpen(r.ox, zc, f, true)) {
        carveBox(level, r.ox, d0, zc - 1, r.ox, d1, zc + 1, cx, cz)
      }"""
new2 = """      if (edgeIsOpen(r.ox, zc, f, true)) {
        carveBox(level, r.ox, d0, zc - 1, r.ox, d1, zc + 1, cx, cz)
        portas++
      }"""
assert s.count(old2) == 1
s = s.replace(old2, new2)

old3 = """      if (edgeIsOpen(r.ox + 24, zc, f, true)) {
        carveBox(level, r.ox + 23, d0, zc - 1, r.ox + 24, d1, zc + 1, cx, cz)
      }"""
new3 = """      if (edgeIsOpen(r.ox + 24, zc, f, true)) {
        carveBox(level, r.ox + 23, d0, zc - 1, r.ox + 24, d1, zc + 1, cx, cz)
        portas++
      }"""
assert s.count(old3) == 1
s = s.replace(old3, new3)

old4 = """      if (edgeIsOpen(xc, r.oz, f, false)) {
        carveBox(level, xc - 1, d0, r.oz, xc + 1, d1, r.oz, cx, cz)
      }"""
new4 = """      if (edgeIsOpen(xc, r.oz, f, false)) {
        carveBox(level, xc - 1, d0, r.oz, xc + 1, d1, r.oz, cx, cz)
        portas++
      }"""
assert s.count(old4) == 1
s = s.replace(old4, new4)

old5 = """      if (edgeIsOpen(xc, r.oz + 24, f, false)) {
        carveBox(level, xc - 1, d0, r.oz + 23, xc + 1, d1, r.oz + 24, cx, cz)
      }
    }
  }"""
new5 = """      if (edgeIsOpen(xc, r.oz + 24, f, false)) {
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
  }"""
assert s.count(old5) == 1
s = s.replace(old5, new5)

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("porta de servico ok")
