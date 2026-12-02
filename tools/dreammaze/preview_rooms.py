#!/usr/bin/env python3
"""preview_rooms.py — desenha a planta (y=1) das duas salas para conferencia."""
import os
import json
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
rooms = json.load(open(os.path.join(HERE, "rooms_data.json"), encoding="utf-8"))

CORES = {
    "minecraft:air": (18, 18, 22),
    "minecraft:smooth_quartz": (238, 232, 220),
    "minecraft:bookshelf": (150, 112, 66),
    "minecraft:oak_planks": (170, 136, 84),
    "minecraft:chain": (90, 90, 96),
    "pastel:polished_basalt": (58, 56, 62),
    "minecraft:chest": (190, 150, 70),
}
PAD = 10
CELL = 14


def cor(nome):
    if nome in CORES:
        return CORES[nome]
    base = nome.split("[")[0]
    if base in CORES:
        return CORES[base]
    h = abs(hash(base))
    return (70 + h % 120, 70 + (h // 7) % 120, 70 + (h // 13) % 120)


W = 2 * (24 * CELL) + 3 * PAD
H = 24 * CELL + 2 * PAD + 26
img = Image.new("RGB", (W, H), (12, 12, 16))
d = ImageDraw.Draw(img)

for k, r in enumerate(rooms):
    pal = r["palette"]
    arr = []
    for part in r["rle"].split(","):
        c, v = part.split(":")
        arr += [int(v)] * int(c)
    ox = PAD + k * (24 * CELL + PAD)
    oy = PAD + 26
    for z in range(24):
        for x in range(24):
            v = arr[(1 * 24 + z) * 24 + x]
            d.rectangle([ox + x * CELL, oy + z * CELL, ox + x * CELL + CELL - 2, oy + z * CELL + CELL - 2],
                        fill=cor(pal[v]))
    d.text((ox, PAD + 8), r["id"] + "  (andar " + str(r["floor"] + 1) + ")  24x24x20", fill=(235, 235, 240))
    d.rectangle([ox - 2, oy - 2, ox + 24 * CELL, oy + 24 * CELL], outline=(90, 200, 140))

out = os.path.join(HERE, "preview_rooms.png")
img.save(out)
print(out)
