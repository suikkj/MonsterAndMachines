import io

p = 'horror.js'
s = io.open(p, encoding='utf-8').read()

# 1) fora do pool por jogador
old = "    var pool = ['foot', 'foot', 'amb', 'amb', 'falsa']"
new = "    var pool = ['foot', 'foot', 'amb', 'amb']"
assert s.count(old) == 1
s = s.replace(old, new)

# 2) timer global proprio (8 a 18 min), so quando tem gente no labirinto
old2 = """    // parede entre dois jogadores: chance pequena, checagem propria"""
new2 = """    // expedicao falsa: evento GLOBAL de chat, entao tem timer proprio longo
    if (H.proxFalsa === 0) {
      H.proxFalsa = H.t + 2400 + Math.floor(Math.random() * 4800)      // 2-6 min
    } else if (H.t >= H.proxFalsa) {
      H.proxFalsa = H.t + FALSA_MIN + Math.floor(Math.random() * (FALSA_MAX - FALSA_MIN))
      var lvF = null
      for (i = 0; i < ps.length; i++) {
        if (ps[i] && isDream(ps[i].level)) { lvF = ps[i].level; break }
      }
      if (lvF) entradaFalsa(lvF)
    }

    // parede entre dois jogadores: chance pequena, checagem propria"""
assert s.count(old2) == 1
s = s.replace(old2, new2)

# 3) constantes
old3 = "  var NICKS = ['Kali', 'Oribela', 'Carlito', 'Roselynne', 'Desi']"
new3 = """  var NICKS = ['Kali', 'Oribela', 'Carlito', 'Roselynne', 'Desi']
  var FALSA_MIN = 9600        // 8 min
  var FALSA_MAX = 21600       // 18 min"""
assert s.count(old3) == 1
s = s.replace(old3, new3)

# 4) estado
old4 = "    chunk: {},"
new4 = "    chunk: {},\n    proxFalsa: 0,"
assert s.count(old4) == 1
s = s.replace(old4, new4)

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('falsa: fora do pool por jogador, timer global 8-18 min')
