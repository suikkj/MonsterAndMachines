#!/usr/bin/env python3
"""build_rooms.py — converte Museu.schem e BibliotecaLab.schem em tabelas RLE
para o dreammaze.js plantar como salas.

Cada sala e 24x24x20 = exatamente 2x2 celulas da grade (24 blocos) e a altura
util de um andar (20). O JS cola a fatia de 16x16 que cai em cada chunk.

    python3.12 build_rooms.py   ->  rooms_data.json
"""
import json
import os
import nbtlib

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.path.expanduser("~"), "AppData", "Local", "hermes", "attachments")

ROOMS = [
    # andares 0-based: 1 = segundo andar (bookshelf), 2 = terceiro (smooth_quartz)
    {"id": "biblioteca", "file": "BibliotecaLab-2.schem", "floor": 1},
    {"id": "museu", "file": "Museu-2.schem", "floor": 2},
]

# blocos que nao existem no servidor ou que nao fazem sentido colar viram ar
REMAP = {
    "decocraft:animated": "minecraft:air",
}

# prefixos que viram ar (perdem o NBT: framed door sem camuflagem, etc.)
REMAP_PREFIX = [
    "framedblocks:framed_door",   # pedido do Lucas: deixar ar no lugar das portas
]


def remap(name):
    """Nome final do bloco: REMAP exato, prefixo proibido ou o proprio nome."""
    if name in REMAP:
        return REMAP[name]
    for pref in REMAP_PREFIX:
        if name.startswith(pref):
            return "minecraft:air"
    return name


def rle(values):
    out = []
    prev = values[0]
    n = 1
    for v in values[1:]:
        if v == prev:
            n += 1
        else:
            out.append(f"{n}:{prev}")
            prev = v
            n = 1
    out.append(f"{n}:{prev}")
    return ",".join(out)


def main():
    data = []
    for room in ROOMS:
        path = os.path.join(SRC, room["file"])
        n = nbtlib.load(path)
        root = n.get("Schematic", n)
        W, H, L = int(root["Width"]), int(root["Height"]), int(root["Length"])
        if (W, H, L) != (24, 20, 24):
            print(f"  AVISO {room['id']}: {W}x{H}x{L} (esperado 24x20x24)")

        pal_raw = {int(v): str(k) for k, v in root["Blocks"]["Palette"].items()}
        raw = [int(v) for v in root["Blocks"]["Data"]]

        # paleta final (sem os remapeados para ar, sem duplicatas)
        names = []
        index = {}
        for i in sorted(pal_raw):
            name = remap(pal_raw[i])
            if name not in index:
                index[name] = len(names)
                names.append(name)
        air_raw = {i for i, s in pal_raw.items() if s.startswith("minecraft:air")}

        # ordem do arquivo: (y * L + z) * W + x  ->  mantemos igual no JS
        vals = []
        for v in raw:
            if v in air_raw:
                vals.append(index["minecraft:air"])
            else:
                vals.append(index[remap(pal_raw[v])])

        # mede air e o miolo
        cnt = {}
        for v in vals:
            cnt[v] = cnt.get(v, 0) + 1
        solido = len(vals) - cnt.get(index["minecraft:air"], 0)

        print(f"{room['id']}: {W}x{H}x{L}  paleta {len(names)}  solidos {solido}  "
              f"rle {len(rle(vals))} chars")
        data.append({
            "id": room["id"],
            "w": W, "h": H, "l": L,
            "floor": room["floor"],
            "palette": names,
            "rle": rle(vals),
            "solid": solido,
        })

    out = os.path.join(HERE, "rooms_data.json")
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    print(f"\nescrito {out} ({os.path.getsize(out)/1024:.1f} KB)")


if __name__ == "__main__":
    main()
