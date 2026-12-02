import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()

start = s.index("  // ---------- andar 5: labirinto 1x1")
end = s.index("  function wallAt(x, z, bits, f, tx, tz) {")

NOVO = """  // ---------- andar 5: labirinto 1x1 (corredor 1, parede 1) ---------------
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

"""

s = s[:start] + NOVO + s[end:]

# wallAt usa fineOpen(x, z, tx, tz)
s = s.replace("      if (fineOpen(x, z, bits, f, tx, tz)) return false",
              "      if (fineOpen(x, z, tx, tz)) return false")

# API
s = s.replace("    fineOpen: fineOpen,\n    fineTree: fineTree,",
              "    fineOpen: fineOpen,\n    fineBits: fineBits,")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("fine maze por tile ok")
