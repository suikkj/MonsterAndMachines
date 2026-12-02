import io, os

HERE = os.path.dirname(os.path.abspath(__file__))
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()

old = """      var axis = Math.random() < 0.5 ? 'W' : 'N'
      var isSeam = (axis === 'W' && i === 0) || (axis === 'N' && j === 0)"""
new = """      var axis = Math.random() < 0.5 ? 'W' : 'N'
      // parede que atravessa sala nunca mexe: fecharia o museu/biblioteca por dentro
      var wx = tx * TILE + i * CELLP
      var wz = tz * TILE + j * CELLP
      var rs = roomsNear(wx, wz, pf)
      if (rs.length) {
        var meio = 6
        if (axis === 'W' && (inRoom(rs, wx, wz + meio) || inRoom(rs, wx, wz + CELLP - 1))) continue
        if (axis === 'N' && (inRoom(rs, wx + meio, wz) || inRoom(rs, wx + CELLP - 1, wz))) continue
      }
      var isSeam = (axis === 'W' && i === 0) || (axis === 'N' && j === 0)"""
assert s.count(old) == 1
s = s.replace(old, new)

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("guarda de sala nas paredes movedicas ok")
