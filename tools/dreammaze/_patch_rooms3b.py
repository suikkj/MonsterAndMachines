import io

p = 'dreammaze.template.js'
s = io.open(p, encoding='utf-8').read()


def troca(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:80])
    s = s.replace(a, b)


# ---------------------------------------- 1) cada andar tem uma LISTA de salas
troca("""  var ROOM_BY_FLOOR = {}
  for (var rd = 0; rd < ROOMS_DEF.length; rd++) ROOM_BY_FLOOR[ROOMS_DEF[rd].floor] = ROOMS_DEF[rd]""",
"""  var ROOM_BY_FLOOR = {}      // andar -> [salas]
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
  }""")

# ----------------------------------------------- 2) roomAt usa o sorteio -----
troca("""  function roomAt(rx, rz, f) {
    var def = ROOM_BY_FLOOR[f]
    if (!def) return null
    var key = rx + '_' + rz + '_' + f
    if (DMZ.roomCache[key] !== undefined) return DMZ.roomCache[key]
    var out = null
    var h = seedOf(rx, rz, f, 0x5A1A)
    if ((h % 100) < ROOM_CHANCE) {""",
"""  function roomAt(rx, rz, f) {
    if (!ROOM_BY_FLOOR[f] || !ROOM_BY_FLOOR[f].length) return null
    var key = rx + '_' + rz + '_' + f
    if (DMZ.roomCache[key] !== undefined) return DMZ.roomCache[key]
    var out = null
    var h = seedOf(rx, rz, f, 0x5A1A)
    var def = null
    if ((h % 100) < ROOM_CHANCE) {
      def = roomPick(f, h)
      if (!def) return null""")

# ------------------------------------- 3) pasteRoom usa a sala certa ---------
troca("""  function pasteRoom(level, r, cx, cz, f) {
    var def = ROOM_BY_FLOOR[f]
    decodeRoom(def)""",
"""  function pasteRoom(level, r, cx, cz, f) {
    var def = ROOM_BY_ID[r.id] || (ROOM_BY_FLOOR[f] && ROOM_BY_FLOOR[f][0])
    if (!def) return 0
    decodeRoom(def)""")

# ------------------------------------- 4) expõe as salas por andar nos testes
s = s.replace("    roomRegion: ROOM_REGION, roomChance: ROOM_CHANCE, rooms: ROOMS_DEF,",
              "    roomRegion: ROOM_REGION, roomChance: ROOM_CHANCE, rooms: ROOMS_DEF, roomsByFloor: ROOM_BY_FLOOR,")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('template: 3 salas por andar com sorteio ponderado')
