"""Gera a sala 'festa' (playroom de aniversario) e injeta em rooms_data.json.

Inspirada nas Playrooms (Two Pixels UG): piso acarpetado, parede acolchoada,
piscina de bolinhas central, guirlanda/balao, mesa de bolo, bichos de pelucia.
Ordem do array: (y * l + z) * w + x  -- igual ao pasteRoom do template.
"""
import io
import json
import random

W = H = 24
ALT = 20
SALA_FLOOR = 7          # 8o andar (0 = 1o)

# ------------------------------------------------------------------ paleta --
BOLAS = [
    'minecraft:red_concrete', 'minecraft:orange_concrete', 'minecraft:yellow_concrete',
    'minecraft:lime_concrete', 'minecraft:green_concrete', 'minecraft:cyan_concrete',
    'minecraft:light_blue_concrete', 'minecraft:blue_concrete', 'minecraft:purple_concrete',
    'minecraft:magenta_concrete', 'minecraft:pink_concrete', 'minecraft:white_concrete',
]
PALETA = [
    'minecraft:air',                        # 0
    'minecraft:smooth_quartz',              # 1 piso base
    'minecraft:white_concrete',             # 2 parede de cima / teto / borda da piscina
    'minecraft:pink_concrete',              # 3 parede acolchoada
    'minecraft:light_blue_concrete',        # 4 filete
    'minecraft:sea_lantern',                # 5 luminaria
    'minecraft:white_wool',                 # 6 carpete claro
    'minecraft:pink_wool',                  # 7 carpete rosa
    'supplementaries:bunting_pink[axis=x]',        # 8
    'supplementaries:bunting_white[axis=x]',       # 9
    'supplementaries:bunting_yellow[axis=x]',      # 10
    'supplementaries:bunting_light_blue[axis=z]',  # 11
    'decocraft:balloon_arch_a_pastel[facing=south]',  # 12
    'blocksyouneed_luna:balloon_pink',      # 13
    'blocksyouneed_luna:balloon_white',     # 14
    'blocksyouneed_luna:balloon_light_blue',# 15
    'bakery:strawberry_cake',               # 16
    'bakery:chocolate_cake',                # 17
    'bakery:bundt_cake',                    # 18
    'bakery:apple_cupcake_block',           # 19
    'cluttered:teddy_bear[facing=south,waterlogged=false]',   # 20
    'cluttered:garland_starry[facing=south,offset=center,waterlogged=false]',  # 21
    'minecraft:chest',                      # 22
]
for i, b in enumerate(BOLAS):
    PALETA.append(b)                        # 23..  bolinhas
BOLA0 = 23

random.seed(20261203)
grade = [[[0 for _ in range(W)] for _ in range(H)] for _ in range(ALT)]   # [y][z][x]


def poe(x, y, z, idx, sobrescreve=False):
    if not (0 <= x < W and 0 <= y < ALT and 0 <= z < H):
        return
    if not sobrescreve and grade[y][z][x] != 0:
        return
    grade[y][z][x] = idx


# ------------------------------------------------------------------ piso ----
for z in range(H):
    for x in range(W):
        poe(x, 0, z, 1, True)
        poe(x, 1, z, 6 if ((x // 2 + z // 2) % 2 == 0) else 7, True)

# ------------------------------------------------------------- piscina ------
PX0, PX1, PZ0, PZ1 = 8, 15, 8, 15          # 8x8
for z in range(PZ0, PZ1 + 1):
    for x in range(PX0, PX1 + 1):
        poe(x, 0, z, BOLA0 + random.randrange(len(BOLAS)), True)
        poe(x, 1, z, BOLA0 + random.randrange(len(BOLAS)), True)
        poe(x, 2, z, 0, True)              # interior vazio
# borda da piscina (y=2, anel em volta)
for x in range(PX0 - 1, PX1 + 2):
    for z in range(PZ0 - 1, PZ1 + 2):
        if PX0 - 1 <= x <= PX1 + 1 and PZ0 - 1 <= z <= PZ1 + 1:
            dentro = (PX0 <= x <= PX1) and (PZ0 <= z <= PZ1)
            if not dentro:
                poe(x, 2, z, 2, True)

# ------------------------------------------------------------------ paredes -
for y in range(1, ALT - 1):
    cor = 3 if y <= 8 else (4 if y == 9 else 2)
    for x in range(W):
        poe(x, y, 0, cor, True)
        poe(x, y, H - 1, cor, True)
    for z in range(H):
        poe(0, y, z, cor, True)
        poe(W - 1, y, z, cor, True)

# ------------------------------------------------------------------ portas --
# a sala ocupa 2x2 celulas, entao as faces sul (z=23) e leste (x=23) dao em
# corredor; norte/oeste dao na parede da celula vizinha (ficam de enfeite).
for dx in range(10, 14):
    for y in range(2, 6):
        poe(dx, y, 0, 0, True)
        poe(dx, y, H - 1, 0, True)
for dz in range(10, 14):
    for y in range(2, 6):
        poe(0, y, dz, 0, True)
        poe(W - 1, y, dz, 0, True)

# -------------------------------------------------------------------- teto --
for z in range(H):
    for x in range(W):
        poe(x, ALT - 1, z, 5 if (x % 4 == 2 and z % 4 == 2) else 2, True)

# --------------------------------------------------------------- guirlanda --
cores = [8, 9, 10, 11]
for n, z in enumerate((5, 11, 17)):
    for x in range(2, 22):
        poe(x, 15, z, cores[(x + n) % 4], True)
for n, x in enumerate((5, 11, 17)):
    for z in range(2, 22):
        poe(x, 15, z, cores[(z + n + 2) % 4], True)

# -------------------------------------------------------- arcos de balao ----
poe(4, 2, 4, 12, True)
poe(19, 2, 19, 12, True)

# ----------------------------------------------------------- baloes soltos --
for (x, z, y) in [(2, 6, 6), (3, 6, 7), (2, 7, 7), (21, 6, 6), (21, 7, 7),
                  (2, 17, 6), (3, 17, 7), (21, 17, 6), (21, 16, 7)]:
    poe(x, y, z, 13 + random.randrange(3), True)

# --------------------------------------------------------- mesa de bolo -----
for z in range(2, 5):
    for x in range(19, 22):
        poe(x, 2, z, 2, True)            # tampo
poe(19, 3, 2, 16, True)
poe(20, 3, 2, 17, True)
poe(21, 3, 2, 18, True)
poe(20, 3, 4, 19, True)
poe(19, 3, 4, 19, True)

# ------------------------------------------------------------- pelucias -----
poe(3, 2, 20, 20, True)
poe(20, 2, 20, 20, True)
poe(12, 2, 21, 20, True)

# ------------------------------------------------------------- presentes ----
poe(2, 2, 2, 22, True)
poe(21, 2, 21, 22, True)
poe(2, 2, 21, 22, True)

# -------------------------------------------------------------- guirlanda ---
for x in (7, 13, 19):
    poe(x, 7, 1, 21, True)

# ------------------------------------------------------------- deslocamento -
# O pasteRoom poe o ry=0 EXATAMENTE na laje do labirinto (o chao do corredor).
# Entao a sala tem que comecar no ry=0: sem isso o piso fica 1 bloco acima do
# corredor e o jogador precisa pular para entrar. Desloca tudo 1 para baixo e
# repete o teto, mantendo os 20 de altura.
grade2 = [[[0 for _ in range(W)] for _ in range(H)] for _ in range(ALT)]
for _y in range(ALT - 1):
    grade2[_y] = grade[_y + 1]
grade2[ALT - 1] = [list(linha) for linha in grade[ALT - 1]]
grade = grade2

# ------------------------------------------------------------- serializa ----
vals = []
for y in range(ALT):
    for z in range(H):
        for x in range(W):
            vals.append(grade[y][z][x])

usados = sorted(set(vals))
remap = {v: i for i, v in enumerate(usados)}
paleta = [PALETA[v] for v in usados]
vals = [remap[v] for v in vals]


def rle(v):
    out = []
    i = 0
    while i < len(v):
        j = i
        while j + 1 < len(v) and v[j + 1] == v[i]:
            j += 1
        out.append('%d:%d' % (j - i + 1, v[i]))
        i = j + 1
    return ','.join(out)


sala = {
    'id': 'festa',
    'w': W, 'h': ALT, 'l': H,
    'floor': SALA_FLOOR,
    'palette': paleta,
    'rle': rle(vals),
    'solid': sum(1 for v in vals if paleta[v] != 'minecraft:air'),
    'loot': {'minecraft:chest': 'dreammaze:chests/aniversario'},
}

dados = json.load(io.open('rooms_data.json', encoding='utf-8'))
if isinstance(dados, dict):
    dados = list(dados.values())
dados = [d for d in dados if d['id'] != 'festa'] + [sala]
io.open('rooms_data.json', 'w', encoding='utf-8', newline='\n').write(
    json.dumps(dados, ensure_ascii=False, indent=1))

print('sala festa: %d blocos solidos, rle %d chars, %d blocos na paleta' %
      (sala['solid'], len(sala['rle']), len(paleta)))
print('andar:', SALA_FLOOR, '(indice) =', SALA_FLOOR + 1, 'o andar')

# ------------------------------------------------------------- conferencia --
vista = {0: '.', 1: '#', 2: 'W', 3: 'P', 4: 'b', 5: '*', 6: 'w', 7: 'r', 8: 'g',
         9: 'g', 10: 'g', 11: 'g', 12: 'A', 13: 'o', 14: 'o', 15: 'o',
         16: 'C', 17: 'C', 18: 'C', 19: 'c', 20: 'T', 21: 'G', 22: '$'}
print('\nvista de cima (y=2):')
for z in range(H):
    linha = ''
    for x in range(W):
        v = grade[2][z][x]
        linha += vista.get(v, 'B' if v >= BOLA0 else '?')
    print('   ', linha)
print('\ncorte (x=11), y de 19 a 0:')
for y in range(ALT - 1, -1, -1):
    linha = ''
    for z in range(H):
        v = grade[y][z][11]
        linha += vista.get(v, 'B' if v >= BOLA0 else '?')
    print('   %2d %s' % (y, linha))
