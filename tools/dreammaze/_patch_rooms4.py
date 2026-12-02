import io, os

HERE = os.path.dirname(os.path.abspath(__file__))


def patch(path, pairs):
    p = os.path.join(HERE, path)
    s = io.open(p, encoding="utf-8").read()
    for old, new, cnt in pairs:
        n = s.count(old)
        assert n == cnt, f"{path}: esperava {cnt}, achei {n}: {old[:60]!r}"
        s = s.replace(old, new)
    io.open(p, "w", encoding="utf-8", newline="\n").write(s)
    print(f"{path}: ok")


# ---------------------------------------------------------------- template ---
patch("dreammaze.template.js", [
    # dificuldade
    ("  var SHIFT_PERIOD = 1200     // ticks entre tentativas de mexer paredes (60 s)",
     "  var SHIFT_PERIOD = 800      // ticks entre tentativas de mexer paredes (40 s)", 1),
    ("  var SHIFT_COOLDOWN = 900    // ticks minimos por jogador (45 s)",
     "  var SHIFT_COOLDOWN = 500    // ticks minimos por jogador (25 s)", 1),
    ("  var SHIFT_MAX_DIST = 4      // raio em celulas ao redor do jogador",
     "  var SHIFT_MAX_DIST = 6      // raio em celulas ao redor do jogador (era 4)", 1),
    ("    // braid: abre aresta em 65% dos becos (sobram ~100 por tile para as escadas)",
     "    // braid: fecha aresta em 15% dos becos (o resto fica beco sem saida = mais dificil)",
     1),
    ("        if ((st % 100) < 65) continue", "        if ((st % 100) < 85) continue", 1),
    # cabecalho desatualizado
    ("""//  Geometria (baseada no Labirinto2.schematic): parede de 1 bloco, corredor de 5
//  (passo 6). Cada tile de 384x384 (24x24 chunks) x cada andar tem labirinto""",
     """//  Geometria (baseada no Labirinto2.schematic): parede de 1 bloco, corredor de 11
//  (passo 12). Cada tile de 384x384 (24x24 chunks) x cada andar tem labirinto""", 1),
    ("//  Escadas: 6 pocos por (tile, andar) em caracol de lajes (degrau de 0,5),",
     "//  Salas: Museu (andar 2) e Biblioteca (andar 3), 24x24x20, 3% por 64 chunks.\n//\n//  Escadas: 4 pocos por (tile, andar) em caracol de lajes (degrau de 0,5),", 1),
])

# ---------------------------------------------------------------- build_data -
patch("build_data.py", [
    ("""    if "__MAZE_TABLES__" in tpl:
        js = tpl.replace("__MAZE_TABLES__", js_tables).replace("__MAZE_SHAFTS__", js_shafts)""",
     """    rooms_json = "[]"
    rooms_path = os.path.join(HERE, "rooms_data.json")
    if os.path.exists(rooms_path):
        with open(rooms_path, encoding="utf-8") as fr:
            rooms_json = fr.read().strip()

    if "__MAZE_TABLES__" in tpl:
        js = tpl.replace("__MAZE_TABLES__", js_tables).replace("__MAZE_SHAFTS__", js_shafts)
    js = js.replace("__ROOMS__", rooms_json)""", 1),
])
