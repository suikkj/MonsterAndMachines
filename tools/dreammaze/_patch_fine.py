import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()


def rep(old, new, cnt=1):
    global s
    n = s.count(old)
    assert n == cnt, f"esperava {cnt}, achei {n}: " + old[:70].replace("\n", "\\n")
    s = s.replace(old, new)


# ---------------------------------------------------------------- 1) fine 1x1
start = s.index("  // andar estreito: so o eixo da celula e caminhavel")
end = s.index("  function wallAt(x, z, bits, f, tx, tz) {")
NOVO = """  // ---------- andar 5: labirinto 1x1 (corredor 1, parede 1) ---------------
  // Cada celula de 12 vira um miolo de 6x6 nos com passo 2: no em (par,par),
  // aresta aberta em (impar,par) / (par,impar), canto sempre macico. O miolo de
  // cada celula e uma arvore gerada por backtracker (semente da celula) e as
  // portas entre celulas saem do labirinto macro (bits), num no sorteado por
  // aresta — assim o andar inteiro fica conectado e com cara de labirinto fino.
  var FINE_N = 6              // nos por eixo dentro de uma celula de 12

  function fineTree(ci, cj) {
    var key = ci + '_' + cj
    var hit = DMZ.fine[key]
    if (hit) return hit
    var N = FINE_N
    var n = N * N
    var seen = new Array(n)
    var hEd = new Array(n)          // aresta (a,b)-(a+1,b)
    var vEd = new Array(n)          // aresta (a,b)-(a,b+1)
    var k
    for (k = 0; k < n; k++) { seen[k] = 0; hEd[k] = 0; vEd[k] = 0 }
    var st = seedOf(ci, cj, NARROW_FLOOR, 0xF17E) || 1
    var stack = new Array(n)
    var sp = 0
    stack[sp++] = 0
    seen[0] = 1
    var guard = 0
    while (sp > 0 && guard < 4000) {
      guard++
      var cur = stack[sp - 1]
      var a = cur % N
      var b = (cur / N) | 0
      var cand = []
      if (a > 0 && !seen[cur - 1]) cand.push(0)
      if (a < N - 1 && !seen[cur + 1]) cand.push(1)
      if (b > 0 && !seen[cur - N]) cand.push(2)
      if (b < N - 1 && !seen[cur + N]) cand.push(3)
      if (!cand.length) { sp--; continue }
      st = xs32(st)
      var pick = cand[st % cand.length]
      var nb
      if (pick === 0) { hEd[cur - 1] = 1; nb = cur - 1 }
      else if (pick === 1) { hEd[cur] = 1; nb = cur + 1 }
      else if (pick === 2) { vEd[cur - N] = 1; nb = cur - N }
      else { vEd[cur] = 1; nb = cur + N }
      seen[nb] = 1
      stack[sp++] = nb
    }
    var out = { h: hEd, v: vEd }
    if (DMZ.fineN > 600) { DMZ.fine = {}; DMZ.fineN = 0 }
    DMZ.fine[key] = out
    DMZ.fineN++
    return out
  }

  // no sorteado (0..5) para a porta entre duas celulas naquela aresta
  function finePortal(tx, tz, f, axis, i, j) {
    return seedOf(tx * 977 + i, tz * 331 + j, f, axis === 'W' ? 0xA1 : 0xB2) % FINE_N
  }

  function fineOpen(x, z, bits, f, tx, tz) {
    var lx = mod(x, CELLP)
    var lz = mod(z, CELLP)
    var i = mod(Math.floor(x / CELLP), CELLS)
    var j = mod(Math.floor(z / CELLP), CELLS)
    var oddX = (lx & 1) === 1
    var oddZ = (lz & 1) === 1
    if (oddX && oddZ) return false                       // canto entre 4 nos
    if (!oddX && !oddZ) return true                      // no
    var t = fineTree(Math.floor(x / CELLP), Math.floor(z / CELLP))
    // aresta horizontal (entre nos em a e a+1, mesma linha b)
    if (oddX && !oddZ) {
      var a = (lx - 1) / 2
      var b2 = lz / 2
      if (lx === CELLP - 1) {                            // divisa leste da celula
        var iE = (i + 1) % CELLS
        if ((bits[j * CELLS + iE] & 1) === 0) return false
        return b2 === finePortal(tx, tz, f, 'W', iE, j)
      }
      return t.h[b2 * FINE_N + a] !== 0
    }
    // aresta vertical (entre nos em b e b+1, mesma coluna a)
    var a2 = lx / 2
    var b3 = (lz - 1) / 2
    if (lz === CELLP - 1) {                              // divisa sul da celula
      var jS = (j + 1) % CELLS
      if ((bits[jS * CELLS + i] & 2) === 0) return false
      return a2 === finePortal(tx, tz, f, 'N', i, jS)
    }
    return t.v[b3 * FINE_N + a2] !== 0
  }

"""
s = s[:start] + NOVO + s[end:]

# wallAt: funcao nova
rep("""    if (f === NARROW_FLOOR) return !narrowOpen(lx, lz, ax, az, bits, f, tx, tz)""",
    """    if (f === NARROW_FLOOR) return !fineOpen(x, z, bits, f, tx, tz)""")

# poco de escada no andar fino: 3x3 aberto + ligacao ate o no
rep("""    if (f === NARROW_FLOOR) return !fineOpen(x, z, bits, f, tx, tz)""",
    """    if (f === NARROW_FLOOR) {
      if (fineOpen(x, z, bits, f, tx, tz)) return false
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
    }""")

# estado do cache
rep("  DMZ.remodelSalt = DMZ.remodelSalt | 0",
    "  DMZ.remodelSalt = DMZ.remodelSalt | 0\n  DMZ.fine = DMZ.fine || {}\n  DMZ.fineN = DMZ.fineN | 0")

# API
rep("    narrowOpen: narrowOpen,",
    "    fineOpen: fineOpen,\n    fineTree: fineTree,")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("andar 5 refeito: labirinto 1x1")
