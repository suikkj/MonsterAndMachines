#!/usr/bin/env python3
"""preview_rooms2.py — planta das duas salas: chao (y=0) + o que fica em cima (y=1)."""
import os
import json
from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
rooms = json.load(open(os.path.join(HERE, "rooms_data.json"), encoding="utf-8"))

CHAO = {
    "minecraft:smooth_quartz": (238, 234, 224),
    "minecraft:oak_planks": (178, 142, 88),
}
CIMA = [
    ("smooth_quartz", (222, 216, 204)),
    ("bookshelf", (146, 108, 62)),
    ("oak_planks", (168, 132, 80)),
    ("basalt", (62, 60, 66)),
    ("chain", (120, 120, 128)),
    ("chest", (206, 166, 74)),
    ("carpet", (150, 40, 52)),
    ("sofa", (44, 44, 50)),
    ("lantern", (250, 214, 120)),
    ("barrier", (128, 70, 150)),
    ("vending", (60, 150, 170)),
    ("door", (110, 160, 110)),
    ("enchanter", (90, 90, 220)),
]
CELL = 16
PAD = 12
LBL = 30

img = Image.new("RGB", (2 * (24 * CELL) + 3 * PAD, 24 * CELL + 2 * PAD + LBL + 46), (14, 14, 18))
d = ImageDraw.Draw(img)


def cor_cima(nome):
    base = nome.split("[")[0]
    for k, c in CIMA:
        if k in base:
            return c
    return (96, 96, 104)


for k, r in enumerate(rooms):
    pal = r["palette"]
    arr = []
    for part in r["rle"].split(","):
        c, v = part.split(":")
        arr += [int(v)] * int(c)
    ox = PAD + k * (24 * CELL + PAD)
    oy = PAD + LBL
    for z in range(24):
        for x in range(24):
            v0 = arr[(0 * 24 + z) * 24 + x]
            base = CHAO.get(pal[v0].split("[")[0], (70, 70, 76))
            d.rectangle([ox + x * CELL, oy + z * CELL,
                         ox + x * CELL + CELL - 1, oy + z * CELL + CELL - 1], fill=base)
            v1 = arr[(1 * 24 + z) * 24 + x]
            nome = pal[v1].split("[")[0]
            if nome == "minecraft:air":
                continue
            borda = (x in (0, 23) or z in (0, 23))
            c = (52, 64, 92) if borda else cor_cima(nome)
            d.rectangle([ox + x * CELL + 1, oy + z * CELL + 1,
                         ox + x * CELL + CELL - 3, oy + z * CELL + CELL - 3], fill=c)
    d.text((ox, PAD + 8), "%s  -  andar %d  -  24x24x20" % (r["id"], r["floor"] + 1), fill=(238, 238, 242))
    d.rectangle([ox - 2, oy - 2, ox + 24 * CELL, oy + 24 * CELL], outline=(90, 200, 140))

leg_y = PAD + LBL + 24 * CELL + 8
leg = [("parede da sala", (52, 64, 92)), ("chao (y=0)", (238, 234, 224)),
       ("estante", (146, 108, 62)), ("moveis", (44, 44, 50)),
       ("lanterna", (250, 214, 120)), ("cortina", (128, 70, 150))]
x = PAD
for nome, c in leg:
    d.rectangle([x, leg_y, x + 12, leg_y + 12], fill=c)
    d.text((x + 17, leg_y + 1), nome, fill=(210, 210, 218))
    x += 20 + 6 * len(nome)

out = os.path.join(HERE, "preview_rooms.png")
img.save(out)
print(out)
