import io, os

HERE = os.path.dirname(os.path.abspath(__file__))

# ---------------------------------------------------------------- build_data
p = os.path.join(HERE, "build_data.py")
s = io.open(p, encoding="utf-8").read()

old = '''    log("escrito: data/dreammaze/loot_table/chests/biblioteca.json")'''
new = '''    log("escrito: data/dreammaze/loot_table/chests/biblioteca.json")

    # ---------------------------------------------------- baús por andar ----
    # Um bau tematico por andar (menos o 5, que e o labirinto de madeira).
    def item(nome, w=1, funcs=None):
        e = {"type": "minecraft:item", "name": nome, "weight": w}
        if funcs:
            e["functions"] = funcs
        return e

    def tatuagem(txt):
        return [{"function": "minecraft:set_name",
                 "name": {"text": txt, "italic": False}}]

    TEMAS = {
        "andar1": [item("minecraft:moss_block", 10),
                   item("minecraft:cobweb", 8),
                   item("farmersdelight:tomato", 6),
                   item("minecraft:bread", 6),
                   item("minecraft:brown_mushroom", 5),
                   item("minecraft:bone", 3)],
        "andar2": [item("minecraft:book", 10),
                   item("minecraft:enchanted_book", 4,
                        [{"function": "minecraft:enchant_randomly",
                          "options": "#minecraft:on_random_loot"}]),
                   item("minecraft:paper", 6),
                   item("minecraft:writable_book", 3)],
        "andar3": [item("minecraft:potion", 6,
                        [{"function": "minecraft:set_components",
                          "components": {"minecraft:potion_contents": {"potion": "minecraft:water"}}},
                         {"function": "minecraft:set_name",
                          "name": {"text": "Agua da nascente", "italic": False}}]),
                   item("minecraft:glass_bottle", 6),
                   item("minecraft:glowstone_dust", 5),
                   item("minecraft:redstone", 5),
                   item("minecraft:red_dye", 3),
                   item("minecraft:blue_dye", 3),
                   item("minecraft:green_dye", 3)],
        "andar4": [item("minecraft:sculk_vein", 8),
                   item("minecraft:sculk", 6),
                   item("minecraft:echo_shard", 4),
                   item("minecraft:music_disc_13", 2),
                   item("minecraft:music_disc_cat", 2),
                   item("minecraft:music_disc_stal", 2),
                   item("minecraft:music_disc_otherside", 1)],
        "andar6": [item("minecraft:raw_iron", 8),
                   item("minecraft:raw_copper", 8),
                   item("minecraft:coal", 7),
                   item("minecraft:raw_gold", 3),
                   item("minecraft:stone_pickaxe", 3,
                        [{"function": "minecraft:set_damage", "damage": 0.55}])],
    }
    for nome, entradas in TEMAS.items():
        tabela = {
            "type": "minecraft:chest",
            "random_sequence": "dreammaze:chests/" + nome,
            "pools": [{
                "rolls": {"type": "minecraft:uniform", "min": 2, "max": 4},
                "entries": entradas,
            }],
        }
        with open(os.path.join(lt_dir, nome + ".json"), "w", encoding="utf-8", newline="\\n") as f:
            json.dump(tabela, f, indent=2)
            f.write("\\n")
    log("escrito: data/dreammaze/loot_table/chests/{andar1..andar6}.json")'''

assert s.count(old) == 1
s = s.replace(old, new)
io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("build_data: loot por andar ok")

# ---------------------------------------------------------------- template --
p = os.path.join(HERE, "dreammaze.template.js")
s = io.open(p, encoding="utf-8").read()

old = "  function markBuilt(key) {"
new = """  // ---- bau de loot nos becos sem saida, um tema por andar -----------------
  var CHEST_TABLE = {
    0: 'dreammaze:chests/andar1',
    1: 'dreammaze:chests/andar2',
    2: 'dreammaze:chests/andar3',
    3: 'dreammaze:chests/andar4',
    5: 'dreammaze:chests/andar6'
  }
  var CHEST_STATE = null

  function buildChests(level, cx, cz, f, bits) {
    var tab = CHEST_TABLE[f]
    if (!tab) return 0
    if (!CHEST_STATE) CHEST_STATE = stateOf('minecraft:chest')
    if (!CHEST_STATE) return 0
    var bx = cx * 16
    var bz = cz * 16
    var y0 = f * FPITCH + PLATE
    var n = 0
    var lx, lz, x, z
    for (lz = 0; lz < 16; lz++) {
      for (lx = 0; lx < 16; lx++) {
        x = bx + lx
        z = bz + lz
        if (mod(x, CELLP) !== 6 || mod(z, CELLP) !== 6) continue     // miolo da celula
        var c = cellOf(x, z)
        if (degreeOf(bits, c[0], c[1]) !== 1) continue               // so beco sem saida
        var h = hash3(x, 5, z, 0xC4E5)
        if (h % 3 !== 0) continue                                    // 1 em cada 3 becos
        if (isStairCore(x, z, f, Math.floor(cx / TILE_CHUNKS), Math.floor(cz / TILE_CHUNKS))) continue
        level.setBlock(new BP(x, y0, z), CHEST_STATE, 2)
        attachLoot(level, x, y0, z, tab)
        n++
      }
    }
    return n
  }

  function markBuilt(key) {"""

assert s.count(old) == 1
s = s.replace(old, new)

old2 = """    buildStairs(level, tx, tz, f, bx, bz)
    buildTrees(level, cx, cz, f)"""
new2 = """    buildStairs(level, tx, tz, f, bx, bz)
    buildTrees(level, cx, cz, f)
    if (f !== NARROW_FLOOR) buildChests(level, cx, cz, f, bits)"""
assert s.count(old2) == 1
s = s.replace(old2, new2)

s = s.replace("    buildTrees: buildTrees,",
              "    buildTrees: buildTrees,\n    buildChests: buildChests,")

io.open(p, "w", encoding="utf-8", newline="\n").write(s)
print("template: baus nos becos ok")
