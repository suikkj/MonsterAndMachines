#!/usr/bin/env python3
"""preview2.py — desenha o labirinto v2 (mesmo gerador do jogo) para conferir a olho.

  python3.12 preview2.py   ->  preview_v2.png
      A: tile inteiro (1 bloco = 1 px) com o retangulo do zoom
      B: zoom 3x com as escadas
      C: corte vertical de 3 andares (laje, parede, furo da escada)
      D: legenda
"""
from PIL import Image, ImageDraw, ImageFont
import mirror

CELLS = mirror.CELLS
CELLP = 12
TILE = CELLS * CELLP
PLATE = 2
WALLH = 20
FPITCH = PLATE + WALLH
FLOORS = 10

BG = (14, 12, 11)
FREE = (206, 198, 184)
WALL = (120, 95, 70)
WALL2 = (86, 68, 51)
GOLD = (232, 178, 66)
PLATE_C = (70, 58, 46)
COL_C = (150, 128, 100)
TXT = (240, 234, 224)
DIM = (156, 148, 136)

TX, TZ, F = 1, -2, 3
W, H = 1300, 792


def stair_cells(tx, tz, f):
    if f >= FLOORS - 1:
        return []
    bits = mirror.make_bits(tx, tz, f)
    st = mirror.seed_of(tx, tz, f, 0x5EED) or 1
    out, tries = [], 0
    while len(out) < 6 and tries < 3000:
        tries += 1
        st = mirror.xs32(st)
        ci = st % CELLS
        st = mirror.xs32(st)
        cj = st % CELLS
        if mirror.degree(bits, ci, cj) > 2:
            continue
        if any(a == ci and b == cj for a, b in out):
            continue
        out.append([ci, cj])
    return out


def is_wall(bits, x, z):
    lx, lz = x % TILE, z % TILE
    ax, az = lx % CELLP, lz % CELLP
    if ax == 0:
        if az == 0:
            return True
        return (bits[(lz // CELLP) * CELLS + lx // CELLP] & 1) == 0
    if az == 0:
        return (bits[(lz // CELLP) * CELLS + lx // CELLP] & 2) == 0
    return False


def main():
    bits = mirror.make_bits(TX, TZ, F)
    stairs = [tuple(c) for c in stair_cells(TX, TZ, F)]

    img = Image.new("RGB", (W, H), BG)
    d = ImageDraw.Draw(img)
    try:
        fbig = ImageFont.truetype("C:/Windows/Fonts/segoeuib.ttf", 25)
        fmed = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 15)
        fsml = ImageFont.truetype("C:/Windows/Fonts/segoeui.ttf", 12)
        fmono = ImageFont.truetype("C:/Windows/Fonts/consola.ttf", 12)
    except Exception:
        fbig = fmed = fsml = fmono = ImageFont.load_default()

    d.text((26, 18), "DreamMaze v2 — labirinto procedural", font=fbig, fill=TXT)
    d.text((26, 50), f"tile {TX},{TZ}   ·   andar {F+1}/{FLOORS}   ·   {CELLS}×{CELLS} células de "
                     f"{CELLP} blocos (parede de 1)   ·   tile de {TILE}×{TILE} blocos",
           font=fmed, fill=DIM)

    # ------------------------------------------------ A: tile inteiro ----
    AX, AY = 26, 90
    A = Image.new("RGB", (TILE, TILE), FREE)
    pa = A.load()
    for z in range(TILE):
        for x in range(TILE):
            if is_wall(bits, x, z):
                pa[x, z] = WALL if ((x * 5 + z * 3) & 3) else WALL2
    da = ImageDraw.Draw(A)
    for ci, cj in stairs:
        ox, oz = ci * CELLP + 1, cj * CELLP + 1
        da.rectangle([ox - 1, oz - 1, ox + 4, oz + 4], fill=GOLD, outline=(40, 30, 16))
    img.paste(A, (AX, AY))
    d.rectangle([AX, AY, AX + TILE, AY + TILE], outline=(70, 60, 50))

    ci, cj = sorted(stairs)[0]
    CROP = 180
    ZOOM = 3
    x0 = max(0, min(TILE - CROP, ci * CELLP - CROP // 2))
    z0 = max(0, min(TILE - CROP, cj * CELLP - CROP // 2))
    d.rectangle([AX + x0, AY + z0, AX + x0 + CROP, AY + z0 + CROP], outline=GOLD, width=2)

    d.text((AX, AY + TILE + 10), "A · 1 tile inteiro = 384×384 blocos (24×24 chunks)", font=fmed, fill=TXT)
    d.text((AX, AY + TILE + 30), "dourado = as 6 escadas deste andar  ·  retângulo = área do zoom",
           font=fsml, fill=DIM)

    # bloco de numeros embaixo do painel A (aproveita a coluna esquerda)
    NY = AY + TILE + 62
    d.line([AX, NY - 8, AX + TILE, NY - 8], fill=(58, 50, 42))
    linhas = [
        ("10 andares", "22 por andar (laje 2 + parede 20)"),
        ("4.096 células", "parede 1 / corredor 5"),
        ("6 escadas", "mudam a cada andar"),
        ("tile de 384", "72% das paredes mudam"),
        ("paredes móveis", "1 abre/fecha a cada ~60 s"),
        ("e ainda", "sem mobs, sem voo, sem quebra"),
    ]
    for k, (a, b) in enumerate(linhas):
        yy = NY + k * 20
        d.text((AX, yy), a, font=fmed, fill=GOLD if k < 5 else DIM)
        d.text((AX + 132, yy + 1), b, font=fsml, fill=DIM)

    # ------------------------------------------------ B: zoom -----------
    BX, BY = AX + TILE + 26, AY
    B = Image.new("RGB", (CROP * ZOOM, CROP * ZOOM), FREE)
    pb = B.load()
    for z in range(CROP):
        for x in range(CROP):
            c = FREE
            if is_wall(bits, x0 + x, z0 + z):
                c = WALL if (((x0 + x) * 5 + (z0 + z) * 3) & 3) else WALL2
            for dx in range(ZOOM):
                for dz in range(ZOOM):
                    pb[x * ZOOM + dx, z * ZOOM + dz] = c
    db = ImageDraw.Draw(B)
    for ci2, cj2 in stairs:
        ox = (ci2 * CELLP + 1 - x0) * ZOOM
        oz = (cj2 * CELLP + 1 - z0) * ZOOM
        if -40 < ox < CROP * ZOOM and -40 < oz < CROP * ZOOM:
            db.rectangle([ox - 2, oz - 2, ox + 3 * ZOOM + 2, oz + 3 * ZOOM + 2], fill=GOLD,
                         outline=(40, 30, 16), width=2)
            db.line([ox + 5, oz + 5, ox + 3 * ZOOM - 1, oz + 3 * ZOOM - 1], fill=(70, 50, 22), width=1)
            db.line([ox + 3 * ZOOM - 1, oz + 5, ox + 5, oz + 3 * ZOOM - 1], fill=(70, 50, 22), width=1)
    img.paste(B, (BX, BY))
    d.rectangle([BX, BY, BX + CROP * ZOOM, BY + CROP * ZOOM], outline=(70, 60, 50))
    d.text((BX, BY + CROP * ZOOM + 10), f"B · zoom {ZOOM}×  ({CROP}×{CROP} blocos)", font=fmed, fill=TXT)
    d.text((BX, BY + CROP * ZOOM + 30), "corredor de 5, parede de 1 — escada no canto da célula",
           font=fsml, fill=DIM)

    # ------------------------------------------------ C: corte ----------
    CX, CY = BX + CROP * ZOOM + 26, AY
    SW = W - CX - 26
    SC = 5
    SEC_H = 3 * FPITCH * SC
    C = Image.new("RGB", (SW, SEC_H), (22, 19, 16))
    dc = ImageDraw.Draw(C)

    def py(block_y, origin):
        # block_y = y global; origin = andar base do corte (andar 0 do recorte)
        return SEC_H - (block_y - origin) * SC

    base = 0
    for fl in range(3):
        y0 = fl * FPITCH
        # laje do andar (2 blocos)
        dc.rectangle([0, py(y0 + FPITCH, base), SW, py(y0 + FPITCH - PLATE, base)], fill=PLATE_C)
        # paredes laterais (20 blocos)
        dc.rectangle([0, py(y0 + FPITCH, base), 2 * SC, py(y0 + PLATE, base)], fill=WALL)
        dc.rectangle([SW - 2 * SC, py(y0 + FPITCH, base), SW, py(y0 + PLATE, base)], fill=WALL)
    # escada em caracol no vao central: lajes de 0,5 em 0,5
    mid = SW // 2
    for n in range(3 * 44):
        yy = PLATE + 0.5 * n
        if yy > 3 * FPITCH:
            break
        wob = ((n // 8) % 2) * 2 * SC      # zig-zague para dentro/fora (perspectiva)
        x = mid - 3 * SC + wob
        y1 = py(yy + 0.5, base)
        dc.rectangle([x, y1, x + 4 * SC, y1 + max(2, SC // 2)], fill=GOLD)
        if n % 8 == 0 and n > 0:
            dc.rectangle([mid - SC, py(yy + 0.5, base) - 1, mid + SC, py(yy, base)], fill=COL_C)
    # furos nas lajes
    for fl in range(1, 4):
        yy = fl * FPITCH
        dc.rectangle([mid - 4 * SC, py(yy, base), mid + 4 * SC, py(yy - PLATE, base)], fill=(20, 17, 15))

    img.paste(C, (CX, CY))
    d.rectangle([CX, CY, CX + SW, CY + SEC_H], outline=(70, 60, 50))
    d.text((CX, CY + SEC_H + 10), "C · corte de 3 andares", font=fmed, fill=TXT)
    d.text((CX, CY + SEC_H + 30), "laje 2 + parede 20 = 22 por andar.", font=fsml, fill=DIM)
    d.text((CX, CY + SEC_H + 46), "Escada: furo de 3×3 que dá a volta", font=fsml, fill=DIM)
    d.text((CX, CY + SEC_H + 62), "na coluna central (44 lajes).", font=fsml, fill=DIM)

    # ------------------------------------------------ D: legenda --------
    LY = CY + SEC_H + 96
    d.text((CX, LY), "legenda", font=fmed, fill=TXT)
    for k, (label, col) in enumerate([("parede (1 bloco)", WALL), ("laje do andar", PLATE_C),
                                      ("escada / furo", GOLD), ("corredor (5 blocos)", FREE)]):
        yy = LY + 24 + k * 20
        d.rectangle([CX, yy, CX + 14, yy + 12], fill=col, outline=(70, 60, 50))
        d.text((CX + 22, yy - 1), label, font=fsml, fill=DIM)

    # ------------------------------------------------ rodape ------------
    fy = H - 58
    d.line([26, fy - 12, W - 26, fy - 12], fill=(58, 50, 42))
    d.text((26, fy), "gerador: PRNG 32 bits (sem Math.imul) · seed 1337 · cada (tile, andar) tem labirinto "
                     "próprio · 6,5% de becos · caminho mais longo ≈224 células", font=fmono, fill=DIM)
    d.text((26, fy + 18), "entrada em 215,215 (célula 35,35) · 10 andares · parede 20 · dimensão 224 de "
                          "altura · barreira invisível em y=220", font=fmono, fill=DIM)

    img.save("preview_v2.png")
    print("preview_v2.png", img.size)


if __name__ == "__main__":
    main()
