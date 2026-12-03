import io

p = 'horror.js'
s = io.open(p, encoding='utf-8').read()


def troca(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:70])
    s = s.replace(a, b)


# ---- 1) mod() nao existe no horror.js: helper local
troca("  function inSewage(p) { return fOf(p.y) === -1 }",
"""  function modH(a, b) { var r = a % b; return r < 0 ? r + b : r }
  function inSewage(p) { return fOf(p.y) === -1 }""")
troca("          var canalZ = mod(bx, 12) >= 4 && mod(bx, 12) <= 6",
      "          var canalZ = modH(bx, 12) >= 4 && modH(bx, 12) <= 6")

# ---- 2) enchente: subida lenta, descida em camadas
antigo_inicio = "  function aguasobe(l, p) {"
antigo_fim = "  // ---------------------------------------------- nadar no escuro ---------"
i0 = s.index(antigo_inicio)
i1 = s.index(antigo_fim)
NOVO = """  function aguasobe(l, p) {
    if (H.agua) return false
    var agua = waterState()
    if (!agua) return false
    var px = Math.floor(p.x)
    var pz = Math.floor(p.z)
    var R = 9
    var yTop = -1
    var y0 = -20
    var SUBIDA = 8          // 8 ticks por camada (~7,5 s para encher)
    var DESCIDA = 6         // 6 ticks por camada
    var est = { x: px, z: pz, porCamada: {}, total: 0 }
    H.agua = est
    var camadas = []
    var y
    for (y = y0; y <= yTop; y++) camadas.push(y)
    var n = camadas.length
    var i
    for (i = 0; i < n; i++) {
      later(i * SUBIDA, (function (yy) {
        return function () {
          var x, z, st
          var marcas = []
          for (x = px - R; x <= px + R; x++) {
            for (z = pz - R; z <= pz + R; z++) {
              st = bst(l, x, yy, z)
              if (!st || !(st.isAir && st.isAir())) continue
              marcas.push([x, z])
              try { l.setBlock(new BP(x, yy, z), agua, 3) } catch (e) { }
            }
          }
          est.porCamada[yy] = marcas
          est.total += marcas.length
          snd(l, px, yy, pz, 'minecraft:item.bucket.empty', 0.6, 0.5 + (yy - y0) * 0.02)
        }
      })(camadas[i]))
    }
    // 1 minuto cheio, depois desce camada por camada, de cima para baixo
    later(n * SUBIDA + CHEIA_TICKS, function () {
      if (H.agua !== est) return
      var k
      for (k = 0; k < n; k++) {
        later(k * DESCIDA, (function (yy) {
          return function () {
            var marcas = est.porCamada[yy] || []
            var q
            for (q = 0; q < marcas.length; q++) {
              try { l.setBlock(new BP(marcas[q][0], yy, marcas[q][1]), AIR, 3) } catch (e) { }
            }
            snd(l, px, yy, pz, 'minecraft:block.water.ambient', 0.4, 0.6)
          }
        })(camadas[n - 1 - k]))
      }
      later(n * DESCIDA + 40, function () {
        snd(l, px, y0, pz, 'minecraft:item.bucket.fill', 0.8, 0.45)
        if (H.agua === est) H.agua = null
      })
    })
    H.stats.aguasobe++
    return true
  }

"""
s = s[:i0] + NOVO + s[i1:]

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('enchente animada (sobe 7,5 s / desce em camadas), modH criado')
