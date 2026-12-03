import io

# ============================================ 1) andar 8 = aniversario ======
p = 'dreammaze.template.js'
s = io.open(p, encoding='utf-8').read()


def troca(a, b, n=1):
    global s
    assert s.count(a) == n, (s.count(a), a[:70])
    s = s.replace(a, b)


troca("""        { id: 'minecraft:iron_ore', w: 3 }]
  }""",
"""        { id: 'minecraft:iron_ore', w: 3 }],
    // andar 8: aniversario/playroom -- parede acolchoada rosa e branca
    7: [{ id: 'minecraft:white_concrete', w: 56 },
        { id: 'minecraft:pink_concrete', w: 44 }]
  }""")

# --------------------------------------------- 2) loot proprio por sala -----
troca("""    var lootMap = {}
    for (var li = 0; li < def.palette.length; li++) {
      var base = String(def.palette[li]).split('[')[0]
      if (ROOM_LOOT[base]) lootMap[li] = ROOM_LOOT[base]
    }""",
"""    var lootMap = {}
    for (var li = 0; li < def.palette.length; li++) {
      var base = String(def.palette[li]).split('[')[0]
      // sala pode trazer a propria tabela (def.loot); senao usa a global
      var lt = (def.loot && def.loot[base]) || ROOM_LOOT[base]
      if (lt) lootMap[li] = lt
    }""")

io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('template: andar 8 pastel + loot por sala')

# ================================================ 3) loot de aniversario ====
p = 'build_data.py'
s = io.open(p, encoding='utf-8').read()
a = """        "andar6": [item("minecraft:raw_iron", 8),"""
assert s.count(a) == 1
NOVO = """        "aniversario": [item("bakery:strawberry_cupcake", 5),
                        item("bakery:sweetberry_glazed_cookie", 5),
                        item("bakery:chocolate_cake_slice", 4),
                        item("supplementaries:pancake", 4),
                        item("minecraft:cake", 3),
                        item("minecraft:firework_rocket", 3),
                        item("simplehats:partyhat", 2),
                        item("minecraft:music_disc_cat", 1)],
        "andar6": [item("minecraft:raw_iron", 8),"""
s = s.replace(a, NOVO)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('build_data: loot aniversario')
