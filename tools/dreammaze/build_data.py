#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
DreamMaze — construtor de dados.

Le o .schem do Lucas (LaburintoMerlin.schem), extrai o grafo do labirinto,
bordeia (braid) os becos sem saida, abre as portas de emenda (periodo 400),
gera as 4 rotacoes e escreve:
  - dreammaze.js            (server_scripts, com as tabelas embutidas)
  - data/dreammaze/...      (dimensao, dimension_type, bioma)
  - report.txt              (relatorio de verificacao)

Uso: python3.12 build_data.py [caminho.schem]
"""
import json
import math
import os
import sys
from collections import deque

import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SCHEM = sys.argv[1] if len(sys.argv) > 1 else r"C:/Users/lucas/Desktop/LaburintoMerlin.schem"

NC = 20          # celulas por eixo
UNIT = 10        # bloco de grade (parede 10 / corredor 10)
PITCH = 22       # passo vertical (laje 2 + parede 20)
PLATE = 2
WALLH = 20
FLOORS = 10
HEIGHT = 288          # -64 .. 224 (esgoto em -22, topo em 220)
MIN_Y = -64           # fundo da dimensao (multiplo de 16)
TILE = NC * 2 * UNIT            # 400
REPORT = []


def log(s=""):
    print(s)
    REPORT.append(str(s))


# --------------------------------------------------------------------------
# 1. leitura do schematic (Sponge v2, varint palette)
# --------------------------------------------------------------------------
def read_schem(path):
    import nbtlib
    nbt = nbtlib.load(path)
    W = int(nbt["Width"]); H = int(nbt["Height"]); L = int(nbt["Length"])
    pal = {int(v): k for k, v in nbt["Palette"].items()}
    data = nbt["BlockData"]
    out = np.zeros(W * H * L, dtype=np.uint16)
    i = 0
    n = len(data)
    o = 0
    while i < n:
        val = 0
        shift = 0
        while True:
            b = int(data[i]); i += 1
            val |= (b & 0x7F) << shift
            if not (b & 0x80):
                break
            shift += 7
        out[o] = val; o += 1
    return out[:W * H * L].reshape(H, L, W), pal


def build_edges(arr, pal, axis):
    """extrai W/N (porta oeste/norte aberta) da camada de altura do piso+1"""
    air = [i for i, n in pal.items() if n.startswith("minecraft:air")]
    t = arr[2] != air[0]          # y=2: acima do piso
    # caixa do labirinto: 41 unidades de 10 x 41 (x0=104, z0=5 no arquivo)
    cols = t.sum(axis=0)
    rows = t.sum(axis=1)
    x0 = int(np.argmax(cols > 0.5 * cols.max()))
    z0 = int(np.argmax(rows > 0.5 * rows.max()))
    log("bbox do labirinto: x0=%d z0=%d  (%.1f x %.1f unidades)" %
        (x0, z0, (arr.shape[2] - x0) / UNIT, (arr.shape[1] - z0) / UNIT))

    def frac(a, b):
        return float(t[a:a + UNIT, b:b + UNIT].mean())

    W = np.zeros((NC, NC), bool)
    N = np.zeros((NC, NC), bool)
    amb = 0
    for j in range(NC):
        for i in range(NC):
            v = frac(z0 + UNIT * (2 * j + 1), x0 + UNIT * (2 * i))
            h = frac(z0 + UNIT * (2 * j), x0 + UNIT * (2 * i + 1))
            if 0.2 < v < 0.8 or 0.2 < h < 0.8:
                amb += 1
            W[j, i] = v < 0.5
            N[j, i] = h < 0.5
    log("arestas ambiguas (nao 0%%/100%% de parede): %d" % amb)
    return W, N


# --------------------------------------------------------------------------
# 2. grafo: graus, conectividade, braid
# --------------------------------------------------------------------------
def nbrs(i, j):
    return [((i - 1) % NC, j, 'W'), ((i + 1) % NC, j, 'E'),
            (i, (j - 1) % NC, 'N'), (i, (j + 1) % NC, 'S')]


def is_open(W, N, i, j, d):
    if d == 'W': return bool(W[j, i])
    if d == 'E': return bool(W[j, (i + 1) % NC])
    if d == 'N': return bool(N[j, i])
    return bool(N[(j + 1) % NC, i])


def set_open(W, N, i, j, d, v):
    if d == 'W': W[j, i] = v
    elif d == 'E': W[j, (i + 1) % NC] = v
    elif d == 'N': N[j, i] = v
    else: N[(j + 1) % NC, i] = v


def degrees(W, N):
    return {(i, j): sum(1 for (_, _, d) in nbrs(i, j) if is_open(W, N, i, j, d))
            for j in range(NC) for i in range(NC)}


def bfs_cells(W, N, src=(0, 0)):
    seen = {src}
    q = deque([src])
    while q:
        i, j = q.popleft()
        for (ni, nj, d) in nbrs(i, j):
            if is_open(W, N, i, j, d) and (ni, nj) not in seen:
                seen.add((ni, nj)); q.append((ni, nj))
    return seen


def braid(W, N):
    """abre uma aresta extra em cada beco sem saida, preferindo ciclo curto"""
    added = 0
    for _ in range(4):
        D = degrees(W, N)
        deg1 = [c for c, k in D.items() if k == 1]
        if not deg1:
            break
        for (i, j) in deg1:
            if degrees(W, N)[(i, j)] != 1:
                continue
            dist = {(i, j): 0}
            q = deque([(i, j)])
            while q:
                ci, cj = q.popleft()
                for (ni, nj, d) in nbrs(ci, cj):
                    if is_open(W, N, ci, cj, d) and (ni, nj) not in dist:
                        dist[(ni, nj)] = dist[(ci, cj)] + 1
                        q.append((ni, nj))
            cands = []
            for (ni, nj, d) in nbrs(i, j):
                if (not is_open(W, N, i, j, d)) and ((ni, nj) in dist):
                    cands.append((dist[(ni, nj)], (ni, nj, d)))
            cands.sort()
            if cands:
                _, (ni, nj, d) = cands[0]
                set_open(W, N, i, j, d, True)
                added += 1
    return added


# --------------------------------------------------------------------------
# 3. emendas periodicas (portas entre tiles) + grade de unidades
# --------------------------------------------------------------------------
def seam_doors(W, N):
    """W[j,0] = parede de emenda oeste/leste; N[0,i] = parede de emenda norte/sul"""
    rows = [4, 7, 10, 13, 16]
    cols = [2, 5, 8, 11, 14, 17]
    for j in rows:
        W[j, 0] = True
    for i in cols:
        N[0, i] = True
    return rows, cols


def unit_grid(W, N):
    g = np.zeros((2 * NC, 2 * NC), bool)
    for v in range(2 * NC):
        for u in range(2 * NC):
            if u % 2 == 0 and v % 2 == 0:
                g[v, u] = True
            elif u % 2 == 0:
                g[v, u] = not W[(v - 1) // 2, u // 2]
            elif v % 2 == 0:
                g[v, u] = not N[v // 2, (u - 1) // 2]
    return g


def edges_from_unit(g):
    W = np.zeros((NC, NC), bool)
    N = np.zeros((NC, NC), bool)
    for j in range(NC):
        for i in range(NC):
            W[j, i] = not g[2 * j + 1, 2 * i]
            N[j, i] = not g[2 * j, 2 * i + 1]
    return W, N


def rot_cw(W, N):
    Wn = np.zeros((NC, NC), bool)
    Nn = np.zeros((NC, NC), bool)
    for j in range(NC):
        for i in range(NC):
            Nn[i, (NC - 1 - j) % NC] = W[j, i]
            Wn[i, (NC - j) % NC] = N[j, i]
    return Wn, Nn


def encode(W, N):
    return "".join("0123456789abcdef"[(1 if W[j, i] else 0) | (2 if N[j, i] else 0)]
                   for j in range(NC) for i in range(NC))


# --------------------------------------------------------------------------
# 4. verificacao a nivel de bloco (o que o jogo vai realmente construir)
# --------------------------------------------------------------------------
def block_mask(W, N):
    g = unit_grid(W, N)
    return np.repeat(np.repeat(g, UNIT, axis=0), UNIT, axis=1)


def components(free, reps=1):
    big = np.tile(free, (reps, reps))
    H, Wd = big.shape
    vis = bytearray(big.size)
    flat = big.ravel()
    tot = int(flat.sum())
    start = int(np.argmax(flat))
    st = [start]; vis[start] = 1; n = 0
    while st:
        p = st.pop(); n += 1
        z, x = divmod(p, Wd)
        if x > 0 and flat[p - 1] and not vis[p - 1]:
            vis[p - 1] = 1; st.append(p - 1)
        if x < Wd - 1 and flat[p + 1] and not vis[p + 1]:
            vis[p + 1] = 1; st.append(p + 1)
        if z > 0 and flat[p - Wd] and not vis[p - Wd]:
            vis[p - Wd] = 1; st.append(p - Wd)
        if z < H - 1 and flat[p + Wd] and not vis[p + Wd]:
            vis[p + Wd] = 1; st.append(p + Wd)
    return tot, n


def main():
    log("DreamMaze - construcao de dados")
    log("fonte: " + SCHEM)
    if not os.path.exists(SCHEM):
        raise SystemExit("schematic nao encontrado")

    arr, pal = read_schem(SCHEM)
    H, L, Wd = arr.shape
    log("schem: %d x %d x %d (x,y,z)  DataVersion=%s" %
        (Wd, H, L, "?"))
    log("paleta com %d estados" % len(pal))

    # altura real das paredes no arquivo
    air = [i for i, n in pal.items() if n.startswith("minecraft:air")]
    solid = np.zeros(H, int)
    for y in range(H):
        solid[y] = int((arr[y] != air[0]).sum())
    wall_top = max(y for y in range(H) if solid[y] > 0)
    log("altura do schematic: %d   topo solido em y=%d" % (H, wall_top))
    log("piso no arquivo: y=0 (dirt) + y=1 (grass/stone) -> parede comeca em y=1")
    log("ALTURA DA PAREDE ACIMA DO PISO = %d blocos" % (wall_top - 1))

    W, N = build_edges(arr, pal, 'x')
    D = degrees(W, N)
    tot_open = int(W.sum() + N.sum())
    log("")
    log("== grafo original ==")
    log("celulas: %d   arestas abertas: %d   becos sem saida: %d   isoladas: %d" %
        (NC * NC, tot_open, sum(1 for v in D.values() if v == 1), sum(1 for v in D.values() if v == 0)))
    log("celulas alcancaveis de (0,0): %d/%d" % (len(bfs_cells(W, N)), NC * NC))
    # W[j,i] = parede oeste da celula (i,j); a externa e a COLUNA i=0
    # N[j,i] = parede norte da celula (i,j); a externa e a LINHA j=0
    internal = int(W[:, 1:].sum() + N[1:, :].sum())
    border = int(W[:, 0].sum() + N[0, :].sum())
    tree = internal == (NC * NC - 1)
    log("arestas internas abertas: %d (arvore = %d)  portas na parede externa: %d"
        % (internal, NC * NC - 1, border))
    log("e arvore (labirinto perfeito): %s  -> loops = %d" % (tree, internal - (NC * NC - 1)))

    added = braid(W, N)
    rows, cols = seam_doors(W, N)
    D = degrees(W, N)
    tot_open = int(W.sum() + N.sum())
    log("")
    log("== depois do braid + emendas ==")
    log("arestas extras de braid: %d" % added)
    log("portas de emenda: oeste/leste nas linhas %s ; norte/sul nas colunas %s" % (rows, cols))
    log("celulas: %d   arestas abertas: %d   loops: %d" %
        (NC * NC, tot_open, tot_open - (NC * NC - 1)))
    log("becos sem saida: %d   celulas de grau 0: %d   grau minimo: %d" %
        (sum(1 for v in D.values() if v == 1), sum(1 for v in D.values() if v == 0), min(D.values())))
    reach = len(bfs_cells(W, N))
    log("alcancaveis: %d/%d  %s" % (reach, NC * NC, "OK" if reach == NC * NC else "FALHOU"))

    # ---- 4 rotacoes ----
    tables = []
    units = []
    cur = (W.copy(), N.copy())
    for r in range(4):
        Wm, Nm = cur
        g = unit_grid(Wm, Nm)
        Wb, Nb = edges_from_unit(g)
        assert (Wb == Wm).all() and (Nb == Nm).all(), "roundtrip falhou rot %d" % r
        tables.append(encode(Wm, Nm))
        units.append(g)
        Dm = degrees(Wm, Nm)
        log("rot %d: parede %.1f%%  arestas %d  becos %d  grau min %d  conectado %s" % (
            r, 100 * g.mean(), int(Wm.sum() + Nm.sum()),
            sum(1 for v in Dm.values() if v == 1), min(Dm.values()),
            len(bfs_cells(Wm, Nm)) == NC * NC))
        cur = rot_cw(Wm, Nm)

    # ---- verificacao a nivel de bloco, 3x3 tiles, para cada rotacao ----
    log("")
    log("== verificacao a nivel de bloco (3x3 tiles emendados) ==")
    for r in range(4):
        m = block_mask(edges_from_unit(units[r])[0], edges_from_unit(units[r])[1])
        tot, n = components(~m, reps=3)
        log("rot %d: blocos livres %d  alcancados %d  componente unica: %s" %
            (r, tot, n, "OK" if tot == n else "FALHOU"))

    # ---- shafts ----
    shafts = [[115, 115], [315, 115], [115, 315], [315, 315]]
    for (sx, sz) in shafts:
        for r in range(4):
            g = units[r]
            assert not g[sz // UNIT, sx // UNIT] and not g[sz // UNIT, (sx + 1) // UNIT]
            assert not g[(sz + 1) // UNIT, sx // UNIT]
    log("")
    log("== escadas (ligam os 10 andares) ==")
    log("colunas verificadas abertas nas 4 rotacoes: %s" % shafts)
    log("ladder em (x,z) + pilar de apoio em (x,z-1); lajes furadas em y=22k e 22k+1")

    # ---- geometria vertical ----
    log("")
    log("== geometria vertical ==")
    log("parede acima do piso : %d" % WALLH)
    log("laje (stone+moss)    : %d" % PLATE)
    log("passo por andar      : %d" % PITCH)
    log("andares              : %d" % FLOORS)
    log("ultimo bloco usado   : barreira em y=%d (paredes do andar 10 terminam em %d)" % (FLOORS * PITCH, FLOORS * PITCH - 1))
    log("ALTURA DA DIMENSAO   : %d  (multiplo de 16, min_y=-64)" % HEIGHT)
    log("altura util ocupada  : %d de %d blocos -> %.1f%% preenchido" %
        (FLOORS * PITCH, HEIGHT, 100.0 * FLOORS * PITCH / HEIGHT))

    # ---- areas de escrita ----
    m0 = block_mask(W, N)
    wall_cols = int(m0.sum())
    up = np.roll(m0, 1, axis=0); dn = np.roll(m0, -1, axis=0)
    lf = np.roll(m0, 1, axis=1); rt = np.roll(m0, -1, axis=1)
    exposed = m0 & ~(up & dn & lf & rt)
    per_chunk = exposed.sum() / (TILE / 16) ** 2
    log("")
    log("== custo de geracao ==")
    log("colunas de parede por tile: %d (%.1f%%)" % (wall_cols, 100.0 * wall_cols / (TILE * TILE)))
    log("colunas visiveis (casca): %d (%.1f%% das paredes)" % (exposed.sum(), 100.0 * exposed.sum() / wall_cols))
    log("por chunk: %.1f colunas -> %d blocos/andar -> %d blocos (10 andares, parede oca)" %
        (per_chunk, int(per_chunk * WALLH), int(per_chunk * WALLH * FLOORS)))
    log("por chunk com parede macica: %d blocos" % int(per_chunk * 0 + (wall_cols / (TILE / 16) ** 2) * WALLH * FLOORS))

    # ---------------------------------------------------------------- saida --
    with open(os.path.join(HERE, "dreammaze.template.js"), encoding="utf-8") as f:
        tpl = f.read()
    js_tables = "[\n    " + ",\n    ".join("'%s'" % t for t in tables) + "\n  ]"
    js_shafts = "[" + ", ".join("[%d, %d]" % (s[0], s[1]) for s in shafts) + "]"
    rooms_json = "[]"
    rooms_path = os.path.join(HERE, "rooms_data.json")
    if os.path.exists(rooms_path):
        with open(rooms_path, encoding="utf-8") as fr:
            rooms_json = fr.read().strip()

    if "__MAZE_TABLES__" in tpl:
        js = tpl.replace("__MAZE_TABLES__", js_tables).replace("__MAZE_SHAFTS__", js_shafts)
    else:
        js = tpl          # v2: gerador procedural, sem tabelas no script
    js = js.replace("__ROOMS__", rooms_json)
    with open(os.path.join(HERE, "dreammaze.js"), "w", encoding="utf-8", newline="\n") as f:
        f.write(js)
    log("")
    log("escrito: dreammaze.js (%d bytes)" % len(js))
    with open(os.path.join(HERE, "maze_tables.json"), "w", encoding="utf-8") as f:
        json.dump({"tables": tables, "shafts": shafts}, f, indent=1)

    # datapack
    out = os.path.join(HERE, "out", "data", "dreammaze")
    os.makedirs(os.path.join(out, "dimension"), exist_ok=True)
    os.makedirs(os.path.join(out, "dimension_type"), exist_ok=True)
    os.makedirs(os.path.join(out, "worldgen", "biome"), exist_ok=True)

    # O gerador flat comeca a empilhar em MIN_Y, nao em 0. Como o labirinto e'
    # construido em Y ABSOLUTO (andar f = f*FPITCH), tudo tem que ficar alinhado
    # com essa grade. Com min_y=-64 sao 64 blocos de folga: 42 de ar + a laje do
    # esgoto (-22/-21) + 20 de ar, e so entao o ciclo dos andares a partir de 0.
    # Sem essa folga as lajes caem 64 blocos abaixo e o corredor enche de pedra.
    FOLGA = 0 - MIN_Y                      # 64
    assert FOLGA == (FOLGA - 2 - WALLH) + 2 + WALLH, "folga do gerador flat invalida"
    layers = [
        {"block": "minecraft:air", "height": FOLGA - 2 - WALLH},   # -64 .. -23
        {"block": "minecraft:stone_bricks", "height": 1},          # -22 (piso do esgoto)
        {"block": "minecraft:moss_block", "height": 1},            # -21
        {"block": "minecraft:air", "height": WALLH},               # -20 .. -1
    ]
    for k in range(FLOORS):
        layers.append({"block": "minecraft:stone_bricks", "height": 1})
        layers.append({"block": "minecraft:moss_block", "height": 1})
        layers.append({"block": "minecraft:air", "height": WALLH})
    layers.append({"block": "minecraft:barrier", "height": 1})
    total = sum(l["height"] for l in layers)
    assert total <= HEIGHT, "lajes nao cabem na altura: %d > %d" % (total, HEIGHT)

    # confere em que Y cada laje cai de verdade (o bug do min_y passou batido)
    y = MIN_Y
    lajes = []
    for cam in layers:
        if cam["block"] in ("minecraft:stone_bricks", "minecraft:barrier"):
            lajes.append(y)
        y += cam["height"]
    esperado = [MIN_Y + FOLGA - 2 - WALLH] + [f * PITCH for f in range(FLOORS)] + [FLOORS * PITCH]
    assert lajes == esperado, "lajes fora da grade: %s != %s" % (lajes[:4], esperado[:4])
    log("gerador flat: %d camadas, laje do esgoto em %d, andares de 0 a %d, barreira em %d"
        % (len(layers), lajes[0], lajes[-2], lajes[-1]))

    dim = {
        "type": "dreammaze:dreammaze",
        "generator": {
            "type": "minecraft:flat",
            "settings": {
                "layers": layers,
                "biome": "dreammaze:dreammaze",
                "lakes": False,
                "features": False,
                "structure_overrides": []
            }
        }
    }
    dtyp = {
        "ultrawarm": False,
        "piglin_safe": False,
        "respawn_anchor_works": False,
        "has_raids": False,
        "has_skylight": True,
        "has_ceiling": False,
        "natural": True,
        "coordinate_scale": 1.0,
        "ambient_light": 0.0,   # escuro de verdade: sem esse brilho base da pra ver no escuro
        "logical_height": HEIGHT,
        "min_y": MIN_Y,
        "height": HEIGHT,
        "infiniburn": "#minecraft:infiniburn_overworld",
        "effects": "minecraft:overworld",
        "monster_spawn_light_level": {"type": "minecraft:uniform", "min_inclusive": 0, "max_inclusive": 0},
        "monster_spawn_block_light_limit": 0,
        "bed_works": True
    }
    # formato copiado de data/minecraft/worldgen/biome/the_void.json (1.21.1):
    # carvers e um MAPA, features tem 11 passos, spawners traz as 8 categorias
    biome = {
        # sem chuva/raio: raio poderia incendiar escadas e quebrar os pocos
        "has_precipitation": False,
        "temperature": 0.5,
        "downfall": 0.0,
        "creature_spawn_probability": 0.0,
        "spawners": {
            "ambient": [], "axolotls": [], "creature": [], "misc": [],
            "monster": [], "underground_water_creature": [],
            "water_ambient": [], "water_creature": []
        },
        "spawn_costs": {},
        "carvers": {},
        "features": [[], [], [], [], [], [], [], [], [], [], []],
        "effects": {
            "fog_color": 12638463,
            "sky_color": 7907327,
            "water_color": 4159204,
            "water_fog_color": 329011,
            "grass_color": 7999066,
            "foliage_color": 5876432
        }
    }
    for name, obj in (("dimension/dreammaze.json", dim),
                      ("dimension_type/dreammaze.json", dtyp),
                      ("worldgen/biome/dreammaze.json", biome)):
        p = os.path.join(out, name)
        with open(p, "w", encoding="utf-8", newline="\n") as f:
            json.dump(obj, f, indent=2)
            f.write("\n")
    log("escrito: data/dreammaze/{dimension,dimension_type,worldgen/biome}")

    # ------------------------------------------------- baus da biblioteca ----
    # Um bau para loot: 90% de chance do papel nomeado "Carlito Pascoal" e um
    # punhado de itens de biblioteca no resto.
    lt_dir = os.path.join(out, "loot_table", "chests")
    os.makedirs(lt_dir, exist_ok=True)
    loot_biblioteca = {
        "type": "minecraft:chest",
        "random_sequence": "dreammaze:chests/biblioteca",
        "pools": [
            {
                "rolls": 1,
                "conditions": [{"condition": "minecraft:random_chance", "chance": 0.9}],
                "entries": [{
                    "type": "minecraft:item",
                    "name": "minecraft:paper",
                    "functions": [
                        {"function": "minecraft:set_name",
                         "name": {"text": "Carlito Pascoal", "italic": False}},
                        {"function": "minecraft:set_lore",
                         "lore": [{"text": "Escrito a mao, com pressa.",
                                   "color": "gray", "italic": True}],
                         "mode": "replace"},
                    ],
                }],
            },
            {
                "rolls": {"type": "minecraft:uniform", "min": 2, "max": 4},
                "entries": [
                    {"type": "minecraft:item", "name": "minecraft:book", "weight": 10},
                    {"type": "minecraft:item", "name": "minecraft:paper", "weight": 8,
                     "functions": [{"function": "minecraft:set_count", "count": 2}]},
                    {"type": "minecraft:item", "name": "minecraft:ink_sac", "weight": 6},
                    {"type": "minecraft:item", "name": "minecraft:feather", "weight": 5},
                    {"type": "minecraft:item", "name": "minecraft:candle", "weight": 4},
                    {"type": "minecraft:item", "name": "minecraft:lantern", "weight": 3},
                ],
            },
            {
                "rolls": 1,
                "conditions": [{"condition": "minecraft:random_chance", "chance": 0.35}],
                "entries": [{
                    "type": "minecraft:item",
                    "name": "minecraft:book",
                    "functions": [{"function": "minecraft:enchant_randomly",
                                   "options": "#minecraft:on_random_loot"}],
                }],
            },
        ],
    }
    with open(os.path.join(lt_dir, "biblioteca.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump(loot_biblioteca, f, indent=2)
        f.write("\n")
    log("escrito: data/dreammaze/loot_table/chests/biblioteca.json")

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
        "aniversario": [item("bakery:strawberry_cupcake", 5),
                        item("bakery:sweetberry_glazed_cookie", 5),
                        item("bakery:chocolate_cake_slice", 4),
                        item("supplementaries:pancake", 4),
                        item("minecraft:cake", 3),
                        item("minecraft:firework_rocket", 3),
                        item("simplehats:partyhat", 2),
                        item("minecraft:music_disc_cat", 1)],
        "escritorio": [item("minecraft:paper", 10),
                       item("minecraft:book", 8),
                       item("minecraft:ink_sac", 6),
                       item("minecraft:feather", 6),
                       item("minecraft:writable_book", 4),
                       item("minecraft:name_tag", 2),
                       item("minecraft:compass", 2),
                       item("minecraft:clock", 2)],
        "arquivo": [item("minecraft:book", 10),
                    item("minecraft:paper", 8),
                    item("minecraft:writable_book", 5),
                    item("minecraft:enchanted_book", 3,
                         [{"function": "minecraft:enchant_randomly",
                           "options": "#minecraft:on_random_loot"}]),
                    item("minecraft:ink_sac", 5),
                    item("minecraft:feather", 5),
                    item("minecraft:map", 2)],
        "mineracao": [item("minecraft:raw_iron", 9),
                      item("minecraft:raw_copper", 9),
                      item("minecraft:coal", 8),
                      item("minecraft:torch", 6),
                      item("minecraft:gold_nugget", 4),
                      item("minecraft:lapis_lazuli", 3),
                      item("minecraft:stone_pickaxe", 3,
                           [{"function": "minecraft:set_damage", "damage": 0.55}])],
        "cozinha": [item("minecraft:bread", 9),
                    item("minecraft:apple", 7),
                    item("farmersdelight:tomato", 6),
                    item("bakery:sweetberry_glazed_cookie", 5),
                    item("minecraft:honey_bottle", 4),
                    item("minecraft:wheat", 4),
                    item("minecraft:cookie", 3)],
        "enfermaria": [item("minecraft:golden_apple", 3),
                       item("minecraft:honey_bottle", 5),
                       item("minecraft:glass_bottle", 8),
                       item("minecraft:glow_berries", 6),
                       item("minecraft:sugar", 6),
                       item("minecraft:paper", 5)],
        "brinquedo": [item("minecraft:slime_ball", 6),
                      item("minecraft:cookie", 6),
                      item("minecraft:cake", 2),
                      item("minecraft:firework_rocket", 3),
                      item("simplehats:partyhat", 2),
                      item("blocksyouneed_luna:balloon_pink", 2),
                      item("cluttered:teddy_bear", 2)],
        "quimico": [item("minecraft:glowstone_dust", 8),
                    item("minecraft:redstone", 8),
                    item("minecraft:gunpowder", 5),
                    item("minecraft:blaze_powder", 3),
                    item("minecraft:glass_bottle", 6),
                    item("minecraft:sugar", 4),
                    item("minecraft:slime_ball", 3)],
        "santuario": [item("minecraft:gold_ingot", 4),
                      item("minecraft:gold_nugget", 8),
                      item("minecraft:amethyst_shard", 5),
                      item("minecraft:echo_shard", 2),
                      item("minecraft:candle", 6),
                      item("minecraft:glowstone_dust", 5)],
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
        with open(os.path.join(lt_dir, nome + ".json"), "w", encoding="utf-8", newline="\n") as f:
            json.dump(tabela, f, indent=2)
            f.write("\n")
    log("escrito: data/dreammaze/loot_table/chests/{%d tabelas}.json" % len(TEMAS))
    log("lajes do gerador: %d blocos ate y=%d (altura da dimensao %d)" % (total, total - 1, HEIGHT))

    with open(os.path.join(HERE, "report.txt"), "w", encoding="utf-8") as f:
        f.write("\n".join(REPORT) + "\n")
    log("")
    log("relatorio: _tools/dreammaze/report.txt")


if __name__ == "__main__":
    main()
