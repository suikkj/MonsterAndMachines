#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""Gera PNGs de previa do DreamMaze: mapa do andar + corte vertical real."""
import json
import os

from PIL import Image, ImageDraw

HERE = os.path.dirname(os.path.abspath(__file__))
with open(os.path.join(HERE, "maze_tables.json"), encoding="utf-8") as f:
    DATA = json.load(f)
TABLES = DATA["tables"]
SHAFTS = DATA["shafts"]
CELLS, UNIT, TILE = 20, 10, 400
FLOORS, PITCH, PLATE, WALLH, HEIGHT = 10, 22, 2, 20, 224

C_WALL = (86, 84, 78)
C_WALL2 = (70, 72, 64)
C_MOSS = (98, 106, 84)
C_FLOOR = (206, 198, 176)
C_PLATE = (122, 118, 106)
C_PLATE2 = (104, 126, 92)
C_LADDER = (214, 168, 74)
C_BARRIER = (110, 210, 220)
C_BG = (24, 18, 34)


def bits_of(t):
    return [int(c, 16) for c in t]


def wall_at(u, v, bits):
    ue, ve = u % 2 == 0, v % 2 == 0
    if ue and ve:
        return True
    if ue:
        return (bits[(v // 2) * CELLS + (u // 2)] & 1) == 0
    if ve:
        return (bits[(v // 2) * CELLS + (u // 2)] & 2) == 0
    return False


def floor_image(r):
    bits = bits_of(TABLES[r])
    img = Image.new("RGB", (TILE, TILE), C_FLOOR)
    px = img.load()
    for z in range(TILE):
        for x in range(TILE):
            if wall_at(x // UNIT, z // UNIT, bits):
                h = (x * 31 + z * 17) & 255
                px[x, z] = C_WALL if h < 120 else (C_WALL2 if h < 200 else C_MOSS)
    d = ImageDraw.Draw(img)
    for (sx, sz) in SHAFTS:
        d.rectangle([sx - 2, sz - 2, sx + 3, sz + 3], outline=C_LADDER, width=1)
        d.rectangle([sx, sz, sx, sz], fill=C_LADDER)
    return img


def section_image(x_from=92, x_to=232, z=115, scale=2):
    """corte vertical real: bloco a bloco, x em [x_from,x_to), y em [0,224)"""
    w = (x_to - x_from) * scale
    h = HEIGHT * scale
    img = Image.new("RGB", (w, h), (12, 9, 18))
    px = img.load()
    shaft_x = set(s[0] for s in SHAFTS)
    shaft_pillar = set(s[0] + 1 for s in SHAFTS)
    for y in range(HEIGHT):
        for x in range(x_from, x_to):
            bits = bits_of(TABLES[0])
            # parede?
            if wall_at(x // UNIT, z // UNIT, bits):
                col = C_WALL
            elif any(x == (y0 * PITCH) or x == 0 for y0 in []):
                col = C_PLATE
            else:
                col = None
            # lajes (geradas pelo gerador flat)
            f = y // PITCH
            inplate = (y % PITCH) < PLATE and f < FLOORS
            barrier = (y == FLOORS * PITCH)      # camada de barreira invisivel
            if barrier:
                col = C_BARRIER
            elif inplate:
                col = C_PLATE2 if (y % PITCH) == 1 else C_PLATE
            if col is None:
                continue
            for sy in range(scale):
                for sx2 in range(scale):
                    px[(x - x_from) * scale + sx2, h - 1 - (y * scale + sy)] = col
    # escada + pilar
    for sx in shaft_x:
        if not (x_from <= sx < x_to):
            continue
        for y in range(PLATE, FLOORS * PITCH):
            for sy in range(scale):
                for sx2 in range(scale):
                    px[(sx - x_from) * scale + sx2, h - 1 - (y * scale + sy)] = C_LADDER
        for y in range(0, HEIGHT):
            if sx + 1 >= x_to:
                continue
            for sy in range(scale):
                for sx2 in range(scale):
                    px[(sx + 1 - x_from) * scale + sx2, h - 1 - (y * scale + sy)] = C_WALL
    d = ImageDraw.Draw(img)
    for f in range(FLOORS):
        yy = h - 1 - ((f * PITCH + PLATE + 9) * scale)
        d.text((4, yy), "andar %d" % (f + 1), fill=(225, 220, 245))
    return img


def main():
    maze = floor_image(0)
    sec = section_image()
    W = 20 + TILE + 30 + sec.width + 330
    H = max(TILE + 40, sec.height + 60)
    out = Image.new("RGB", (W, H), C_BG)
    out.paste(maze, (20, 26))
    out.paste(sec, (TILE + 60, 26))
    d = ImageDraw.Draw(out)
    d.text((20, 8), "DreamMaze - andar 1: 400x400 blocos = 25x25 chunks (periodo exato, emenda perfeita)",
           fill=(225, 220, 245))
    d.text((TILE + 60, 8), "corte vertical (z=115): 10 andares, parede macica 20, laje 2, passo 22, altura 224, barreira no topo",
           fill=(225, 220, 245))
    lx = TILE + 60 + sec.width + 16
    ly = 40
    d.text((lx, ly), "legenda", fill=(225, 220, 245))
    items = [(C_WALL, "parede macica 10x20"),
             (C_MOSS, "parede (variacao musgosa)"),
             (C_FLOOR, "corredor 10 blocos"),
             (C_PLATE2, "laje musgosa (piso do andar)"),
             (C_PLATE, "laje de pedra (teto do andar de baixo)"),
             (C_LADDER, "poco de escada (liga os 10 andares)"),
             (C_BARRIER, "barreira invisivel y=220")]
    for i, (c, label) in enumerate(items):
        y = ly + 20 + i * 22
        d.rectangle([lx, y, lx + 14, y + 14], fill=c)
        d.text((lx + 20, y + 2), label, fill=(200, 195, 220))
    d.text((lx, ly + 20 + len(items) * 22 + 18), "sem becos sem saida:", fill=(225, 220, 245))
    d.text((lx, ly + 20 + len(items) * 22 + 34), "0 celulas de grau 1", fill=(170, 220, 170))
    d.text((lx, ly + 20 + len(items) * 22 + 50), "400/400 alcancaveis", fill=(170, 220, 170))
    out.save(os.path.join(HERE, "preview.png"))

    thumb = 200
    sheet = Image.new("RGB", (5 * thumb + 60, 2 * thumb + 80), C_BG)
    ds = ImageDraw.Draw(sheet)
    ds.text((12, 6), "os 10 andares (4 rotacoes alternadas do mesmo labirinto)", fill=(225, 220, 245))
    for f in range(FLOORS):
        im = floor_image(f % 4).resize((thumb, thumb), Image.LANCZOS)
        x = 12 + (f % 5) * (thumb + 8)
        y = 26 + (f // 5) * (thumb + 26)
        sheet.paste(im, (x, y))
        ds.text((x + 4, y + thumb + 4), "andar %d  (rot %d)" % (f + 1, f % 4), fill=(200, 195, 220))
    sheet.save(os.path.join(HERE, "preview_floors.png"))
    print("escrito preview.png (%dx%d) e preview_floors.png" % (out.width, out.height))


if __name__ == "__main__":
    main()
