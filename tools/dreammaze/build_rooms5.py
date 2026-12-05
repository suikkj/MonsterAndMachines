"""As 30 salas na room_lib4 — desenhadas nos quadrantes livres.

Geometria (lib4):
  - casca CHEIA; o pasteRoom abre as portas em ox+6 / ox+18
  - reservado: antecamara 3x4 de cada porta + cruz central de 3
  - livre: x/z em {1..4, 8..10, 14..16, 20..22} (16 quadrantes)
"""
import io
import json

from room_lib4 import Sala, monta

SALAS = []

TEMAS = {
    'escritorio': 'dreammaze:chests/escritorio',
    'arquivo': 'dreammaze:chests/arquivo',
    'mineracao': 'dreammaze:chests/mineracao',
    'cozinha': 'dreammaze:chests/cozinha',
    'enfermaria': 'dreammaze:chests/enfermaria',
    'brinquedo': 'dreammaze:chests/brinquedo',
    'quimico': 'dreammaze:chests/quimico',
    'santuario': 'dreammaze:chests/santuario',
}


def L(tema):
    return {'minecraft:chest': TEMAS[tema], 'minecraft:barrel': TEMAS[tema]}


def nova(*a, **kw):
    s = Sala(*a, **kw)
    SALAS.append(s)
    return s


# quadrantes livres: (x0, x1, z0, z1)
QX = [(1, 4), (8, 10), (14, 16), (20, 22)]
QZ = [(1, 4), (8, 10), (14, 16), (20, 22)]


def q(i, j):
    """Canto do quadrante i (x) e j (z)."""
    return QX[i][0], QZ[j][0]


def parede_n(s, x, y, z, spec):
    s.na_parede(x, y, z, spec)


# =========================================================== andar 1 =======
s = nova('recepcao', 0, piso='minecraft:polished_andesite', piso2='minecraft:stone_bricks',
         parede='minecraft:stone_bricks', filete='minecraft:chiseled_stone_bricks',
         teto='minecraft:smooth_stone', tapete='minecraft:red_carpet', loot=L('escritorio'))
# balcao 3x1 no quadrante NW + atendente atras
x0, z0 = q(0, 0)
s.mesa(x0, z0 + 1, 3, 1, 'rf:oak_desk[facing=north,left=false,right=false]')
s.m(x0 + 1, z0 + 3, 'rf:oak_chair[facing=north,tucked=false]')
s.m(x0 + 1, z0, 'f:cash_register[facing=south,open=false]')
# espera: 3 cadeiras no quadrante SW
x0, z0 = q(0, 2)
for i in range(3):
    s.m(x0 + i, z0 + 1, 'rf:oak_chair[facing=south,tucked=false]')
# quadro e relogio nas paredes
parede_n(s, 1, 2, 2, 'sup:blackboard[facing=east]')
parede_n(s, 1, 3, 15, 'sup:clock_block[facing=east,two_faced=false]')
# armazenamento no SE
x0, z0 = q(3, 3)
s.bau(x0, z0)
s.bau(x0 + 1, z0)
s.m(x0, z0 + 2, 'minecraft:potted_fern')

s = nova('triagem', 0, piso='minecraft:stone_bricks', piso2='minecraft:smooth_stone',
         parede='minecraft:stone_bricks', filete='minecraft:polished_andesite',
         tapete='minecraft:gray_carpet', loot=L('escritorio'))
for i, j in ((0, 0), (1, 0), (0, 1), (1, 1)):
    x0, z0 = q(i, j)
    s.mesa(x0, z0, 2, 1, 'minecraft:smooth_stone')
    s.m(x0, z0 + 2, 'rf:oak_chair[facing=north,tucked=false]')
for i in (0, 1):
    x0 = q(i, 0)[0]
    parede_n(s, x0, 2, 1, 'minecraft:glass_pane')
    parede_n(s, x0 + 1, 2, 1, 'minecraft:glass_pane')
x0, z0 = q(3, 2)
s.bau(x0, z0)
s.ret(x0, z0 + 2, 2, 1, 'sup:book_pile')

s = nova('deposito_malas', 0, piso='minecraft:cobblestone', piso2='minecraft:stone_bricks',
         parede='minecraft:stone_bricks', filete='minecraft:cobblestone', loot=L('arquivo'))
for i in range(4):
    for j in range(2):
        x0, z0 = q(i, j)
        s.ret(x0, z0, 2, 1, 'minecraft:barrel[facing=up,open=false]')
x0, z0 = q(3, 3)
s.bau(x0, z0)
s.bau(x0 + 1, z0)
s.m(x0, z0 + 2, 'minecraft:barrel[facing=up,open=false]')

# =========================================================== andar 2 =======
s = nova('biblioteca', 1, piso='minecraft:oak_planks', piso2='minecraft:dark_oak_planks',
         parede='minecraft:bookshelf', filete='minecraft:dark_oak_planks',
         tapete='minecraft:brown_carpet',
         loot={'minecraft:chest': 'dreammaze:chests/biblioteca',
               'minecraft:barrel': 'dreammaze:chests/biblioteca'})
for z in (2, 9, 15, 21):
    s.estante(1, z)
for z in (3, 10, 16, 20):
    s.estante(22, z)
for i, j in ((1, 0), (2, 1)):
    x0, z0 = q(i, j)
    s.mesa(x0, z0, 2, 2, 'hc:oak_desk[color=black,facing=north,waterlogged=false]')
    s.m(x0, z0 + 2, 'rf:oak_chair[facing=north,tucked=false]')
    s.m(x0 + 1, z0 + 2, 'rf:oak_chair[facing=north,tucked=false]')
x0, z0 = q(3, 3)
s.bau(x0, z0)
s.bau(x0 + 1, z0)
s.bau(x0, z0 + 2)
s.m(x0 + 1, z0 + 2, 'sup:globe[facing=west]')

s = nova('arquivo_morto', 1, piso='minecraft:oak_planks', piso2='minecraft:spruce_planks',
         parede='minecraft:bookshelf', filete='minecraft:spruce_planks', loot=L('arquivo'))
for z in (1, 4, 8, 14, 20):
    s.estante(1, z, tipo=1)
for z in (2, 9, 10, 15, 21):
    s.estante(22, z, tipo=2)
x0, z0 = q(1, 2)
s.ret(x0, z0, 3, 1, 'hc:oak_cupboard[facing=south,type=1]')
x0, z0 = q(2, 3)
s.m(x0, z0, 'minecraft:barrel[facing=up,open=false]')
s.m(x0 + 1, z0, 'minecraft:barrel[facing=up,open=false]')

s = nova('leitura', 1, piso='minecraft:oak_planks', piso2='minecraft:spruce_planks',
         parede='minecraft:bookshelf', filete='minecraft:spruce_planks', tapete='minecraft:gray_carpet',
         loot=L('arquivo'))
x0, z0 = q(0, 0)
s.mesa(x0, z0, 3, 1, 'hc:oak_desk[color=black,facing=north,waterlogged=false]')
s.m(x0 + 1, z0 + 3, 'rf:oak_chair[facing=north,tucked=false]')
x0, z0 = q(2, 2)
s.mesa(x0, z0, 2, 2, 'hc:oak_desk[color=black,facing=south,waterlogged=false]')
s.m(x0, z0 + 3, 'rf:oak_chair[facing=north,tucked=false]')
x0, z0 = q(3, 1)
s.bau(x0, z0)
s.m(x0, z0 + 2, 'sup:book_pile')
s.m(x0 + 1, z0 + 2, 'sup:book_pile')

# =========================================================== andar 3 =======
s = nova('museu', 2, piso='minecraft:smooth_quartz', piso2='minecraft:polished_andesite',
         parede='minecraft:smooth_quartz', filete='minecraft:quartz_pillar',
         teto='minecraft:smooth_quartz', loot=L('arquivo'))
for i, j in ((0, 0), (3, 0), (0, 3), (3, 3)):
    x0, z0 = q(i, j)
    s.m(x0, z0, 'minecraft:chiseled_stone_bricks')
    s.m(x0, z0, 'minecraft:gold_block', y=2)
x0, z0 = q(1, 1)
s.ret(x0, z0, 3, 1, 'hc:oak_bench[color=white,facing=south,shape=middle,waterlogged=false]')
x0, z0 = q(2, 3)
s.bau(x0, z0)
s.bau(x0 + 1, z0)

s = nova('galeria', 2, piso='minecraft:smooth_quartz', piso2='minecraft:polished_andesite',
         parede='minecraft:smooth_quartz', filete='minecraft:quartz_pillar', loot=L('arquivo'))
for x in (2, 9, 15, 21):
    parede_n(s, x, 2, 1, 'sup:blackboard[facing=south]')
    parede_n(s, x, 2, 22, 'sup:blackboard[facing=north]')
x0, z0 = q(1, 1)
s.ret(x0, z0, 3, 1, 'hc:oak_bench[color=white,facing=south,shape=middle,waterlogged=false]')
x0, z0 = q(2, 2)
s.m(x0, z0, 'sup:globe_sepia[facing=north]')
x0, z0 = q(3, 3)
s.bau(x0, z0)

s = nova('restauro', 2, piso='minecraft:smooth_quartz', piso2='minecraft:smooth_stone',
         parede='minecraft:smooth_quartz', filete='minecraft:quartz_pillar', loot=L('escritorio'))
x0, z0 = q(0, 0)
s.mesa(x0, z0, 3, 2, 'hc:oak_desk[color=white,facing=north,waterlogged=false]')
s.m(x0, z0 + 3, 'minecraft:anvil[facing=north]')
s.m(x0 + 2, z0 + 3, 'minecraft:grindstone[facing=north]')
x0, z0 = q(2, 2)
s.ret(x0, z0, 3, 2, 'minecraft:white_wool')
x0, z0 = q(3, 0)
s.bau(x0, z0)
parede_n(s, 1, 2, 10, 'sup:item_shelf[facing=east]')

# =========================================================== andar 5 =======
s = nova('nicho', 4, piso='minecraft:spruce_planks', piso2='minecraft:dark_oak_planks',
         parede='minecraft:spruce_planks', filete='minecraft:dark_oak_planks', loot=L('arquivo'))
x0, z0 = q(0, 0)
s.ret(x0, z0, 2, 1, 'hc:oak_cupboard[facing=south,type=1]')
s.m(x0 + 2, z0, 'cl:teddy_bear[facing=south,waterlogged=false]')
x0, z0 = q(2, 2)
s.m(x0, z0, 'cl:teddy_bear[facing=north,waterlogged=false]')
s.m(x0, z0 + 2, 'minecraft:cobweb')
s.m(x0 + 1, z0 + 2, 'minecraft:cobweb')
x0, z0 = q(3, 3)
s.m(x0, z0, 'minecraft:barrel[facing=up,open=false]')

s = nova('marionetes', 4, piso='minecraft:spruce_planks', piso2='minecraft:oak_planks',
         parede='minecraft:spruce_planks', filete='minecraft:oak_planks', loot=L('brinquedo'))
for i, j in ((0, 0), (0, 2), (3, 0), (3, 2)):
    x0, z0 = q(i, j)
    s.m(x0, z0, 'cl:teddy_bear[facing=east,waterlogged=false]')
    s.m(x0 + 1, z0, 'cl:teddy_bear[facing=east,waterlogged=false]')
for x in (2, 9, 15, 21):
    s.no_teto(x, 2, 'minecraft:chain[axis=y]')
x0, z0 = q(1, 1)
s.m(x0, z0, 'minecraft:crafting_table')
s.m(x0 + 1, z0, 'minecraft:barrel[facing=up,open=false]')

s = nova('elevador', 4, piso='minecraft:polished_andesite', piso2='minecraft:stone_bricks',
         parede='minecraft:spruce_planks', filete='minecraft:iron_block', loot=L('escritorio'))
x0, z0 = q(1, 1)
s.ret(x0, z0, 2, 1, 'minecraft:iron_block')
for meia, yy in (('lower', 1), ('upper', 2)):
    s.m(x0, z0 + 2, 'minecraft:iron_door[facing=south,half=%s,hinge=left,open=false]' % meia, y=yy)
    s.m(x0 + 1, z0 + 2, 'minecraft:iron_door[facing=south,half=%s,hinge=right,open=false]' % meia, y=yy)
x0, z0 = q(2, 2)
s.m(x0, z0, 'rf:oak_chair[facing=north,tucked=false]')
s.m(x0 + 1, z0, 'rf:oak_chair[facing=north,tucked=false]')
parede_n(s, 1, 3, 3, 'sup:clock_block[facing=east,two_faced=false]')

# =========================================================== andar 6 =======
s = nova('acampamento', 5, piso='minecraft:gravel', piso2='minecraft:coarse_dirt',
         parede='minecraft:stone', filete='minecraft:cobblestone', loot=L('mineracao'))
x0, z0 = q(0, 0)
s.ret(x0, z0, 2, 2, 'minecraft:campfire[lit=false]')
s.ret(x0 + 2, z0, 1, 3, 'minecraft:brown_wool')
x0, z0 = q(2, 2)
s.cama(x0, z0, 'east')
s.cama(x0, z0 + 2, 'east')
x0, z0 = q(3, 0)
s.m(x0, z0, 'minecraft:barrel[facing=up,open=false]')
s.m(x0 + 1, z0, 'minecraft:barrel[facing=up,open=false]')
s.m(x0, z0 + 2, 'minecraft:chest[facing=south,type=single,waterlogged=false]')

s = nova('escavacao', 5, piso='minecraft:gravel', piso2='minecraft:cobblestone',
         parede='minecraft:stone', filete='minecraft:cobblestone', loot=L('mineracao'))
x0, z0 = q(0, 0)
s.ret(x0, z0, 2, 2, 'minecraft:scaffolding')
x0, z0 = q(0, 2)
s.ret(x0, z0, 3, 1, 'minecraft:rail[shape=east_west]')
s.m(x0 + 1, z0 + 2, 'minecraft:rail[shape=east_west]')
x0, z0 = q(2, 2)
s.ret(x0, z0, 2, 2, 'minecraft:cobblestone')
s.m(x0, z0 + 3, 'minecraft:torch')
x0, z0 = q(3, 3)
s.m(x0, z0, 'minecraft:barrel[facing=up,open=false]')

s = nova('santuario', 5, piso='minecraft:chiseled_stone_bricks', piso2='minecraft:polished_deepslate',
         parede='minecraft:stone', filete='minecraft:chiseled_stone_bricks',
         luz='minecraft:lantern[hanging=true]', loot=L('santuario'))
x0, z0 = q(1, 1)
s.ret(x0, z0, 3, 1, 'minecraft:chiseled_stone_bricks')
s.m(x0 + 1, z0, 'minecraft:gold_block', y=2)
for dx, dz in ((0, -1), (2, -1), (0, 1), (2, 1)):
    s.m(x0 + dx, z0 + dz, 'minecraft:candle[candles=1,lit=true]')
x0, z0 = q(3, 3)
s.m(x0, z0, 'minecraft:cauldron')
s.m(x0 + 1, z0, 'sup:jar')
s.m(x0 + 2, z0, 'sup:jar')

# =========================================================== andar 7 =======
s = nova('sala_espera', 6, piso='minecraft:stone_bricks', piso2='minecraft:polished_andesite',
         parede='minecraft:stone_bricks', filete='minecraft:polished_andesite',
         tapete='minecraft:cyan_carpet', loot=L('escritorio'))
x0, z0 = q(0, 0)
for i in range(3):
    s.m(x0 + i, z0, 'rf:oak_chair[facing=south,tucked=false]')
x0, z0 = q(0, 2)
for i in range(3):
    s.m(x0 + i, z0 + 2, 'rf:oak_chair[facing=north,tucked=false]')
x0, z0 = q(2, 1)
s.m(x0, z0, 'minecraft:iron_door[facing=south,half=lower,hinge=left,open=false]')
s.m(x0, z0, 'minecraft:iron_door[facing=south,half=upper,hinge=left,open=false]', y=2)
parede_n(s, 1, 2, 3, 'sup:blackboard[facing=east]')
parede_n(s, 1, 3, 10, 'sup:clock_block[facing=east,two_faced=false]')

s = nova('enfermaria', 6, piso='minecraft:light_gray_concrete', piso2='minecraft:white_concrete',
         parede='minecraft:white_concrete', filete='minecraft:light_gray_concrete',
         teto='minecraft:white_concrete', loot=L('enfermaria'))
for j in (0, 1, 2):
    x0, z0 = q(0, j)
    s.cama(x0, z0, 'east')
x0, z0 = q(3, 0)
s.ret(x0, z0, 1, 3, 'minecraft:glass_pane')
x0, z0 = q(2, 2)
s.m(x0, z0, 'minecraft:cauldron')
s.m(x0 + 1, z0, 'minecraft:barrel[facing=up,open=false]')
parede_n(s, 1, 2, 2, 'f:curtain_white[facing=east,type=none,open=false]')

s = nova('provas', 6, piso='minecraft:stone_bricks', piso2='minecraft:oak_planks',
         parede='minecraft:stone_bricks', filete='minecraft:oak_planks',
         tapete='minecraft:white_carpet', loot=L('escritorio'))
for j in (0, 1, 2):
    x0, z0 = q(1, j)
    s.mesa(x0, z0, 3, 1, 'rf:oak_desk[facing=north,left=false,right=false]')
    s.m(x0, z0 + 2, 'rf:oak_chair[facing=north,tucked=false]')
parede_n(s, 1, 2, 2, 'sup:blackboard[facing=east]')
x0, z0 = q(3, 3)
s.m(x0, z0, 'minecraft:lectern[facing=north,has_book=false,powered=false]')

# =========================================================== andar 8 =======
s = nova('festa', 7, piso='minecraft:white_wool', piso2='minecraft:pink_wool',
         parede='minecraft:pink_concrete', filete='minecraft:light_blue_concrete',
         teto='minecraft:white_concrete',
         loot={'minecraft:chest': 'dreammaze:chests/aniversario',
               'minecraft:barrel': 'dreammaze:chests/aniversario'})
# piscina de bolinhas 4x4 num quadrante
x0, z0 = q(2, 2)
for dx in range(3):
    for dz in range(3):
        s.m(x0 + dx, z0 + dz, 'minecraft:%s_concrete' % ['red', 'yellow', 'blue', 'lime'][(dx + dz) % 4], y=0)
for dx in range(3):
    s.m(x0 + dx, z0 + 3, 'minecraft:white_concrete')
# mesa de bolo
x0, z0 = q(0, 0)
s.ret(x0, z0, 2, 2, 'minecraft:white_concrete')
s.m(x0, z0, 'bk:strawberry_cake', y=2)
s.m(x0 + 1, z0, 'bk:chocolate_cake', y=2)
for x in (2, 9, 15, 21):
    s.no_teto(x, 4, 'sup:bunting_pink[axis=x]')
x0, z0 = q(3, 3)
s.bau(x0, z0)
s.bau(x0 + 1, z0)

s = nova('brinquedoteca', 7, piso='minecraft:white_wool', piso2='minecraft:pink_wool',
         parede='minecraft:pink_concrete', filete='minecraft:light_blue_concrete',
         teto='minecraft:white_concrete', loot=L('brinquedo'))
x0, z0 = q(1, 1)
for dx in range(3):
    for dz in range(3):
        s.m(x0 + dx, z0 + dz, 'minecraft:%s_concrete' % ['red', 'yellow', 'blue'][(dx + dz) % 3], y=0)
x0, z0 = q(0, 0)
s.m(x0, z0, 'luna:balloon_pink')
s.m(x0 + 1, z0, 'luna:balloon_light_blue')
x0, z0 = q(3, 3)
s.m(x0, z0, 'cl:teddy_bear[facing=north,waterlogged=false]')
s.m(x0 + 1, z0, 'cl:teddy_bear[facing=north,waterlogged=false]')
s.m(x0, z0 + 2, 'luna:balloon_yellow')

s = nova('copa', 7, piso='minecraft:light_gray_concrete', piso2='minecraft:white_concrete',
         parede='minecraft:white_concrete', filete='minecraft:pink_concrete',
         teto='minecraft:white_concrete', loot=L('cozinha'))
x0, z0 = q(0, 0)
s.mesa(x0, z0, 3, 2, 'bk:iron_table')
s.m(x0 + 1, z0 - 1 if z0 > 1 else z0 + 3, 'rf:oak_chair[facing=south,tucked=false]')
s.m(x0, z0, 'bk:strawberry_cake', y=2)
s.m(x0 + 2, z0, 'bk:chocolate_cake', y=2)
x0, z0 = q(3, 0)
s.ret(x0, z0, 1, 2, 'minecraft:barrel[facing=up,open=false]')
x0, z0 = q(3, 3)
s.bau(x0, z0)

# =========================================================== andar 9 =======
s = nova('bercario', 8, piso='minecraft:white_wool', piso2='minecraft:pink_wool',
         parede='minecraft:light_blue_wool', filete='minecraft:pink_wool', loot=L('brinquedo'))
for j in (0, 1, 2):
    x0, z0 = q(0, j)
    s.cama(x0, z0, 'east', 'pink')
x0, z0 = q(3, 0)
s.m(x0, z0, 'luna:balloon_white')
s.m(x0, z0 + 2, 'luna:balloon_pink')
s.m(x0 + 1, z0, 'cl:teddy_bear[facing=west,waterlogged=false]')
s.no_teto(12, 12, 'minecraft:chain[axis=y]')

s = nova('dormitorio', 8, piso='minecraft:oak_planks', piso2='minecraft:spruce_planks',
         parede='minecraft:stone_bricks', filete='minecraft:spruce_planks',
         tapete='minecraft:gray_carpet', loot=L('cozinha'))
for j in (0, 1, 2):
    x0, z0 = q(0, j)
    s.cama(x0, z0, 'east')
for j in (0, 1, 2):
    x0, z0 = q(3, j)
    s.cama(x0 + 1, z0, 'west')
x0, z0 = q(2, 0)
s.m(x0, z0, 'minecraft:barrel[facing=up,open=false]')
s.m(x0 + 1, z0, 'minecraft:barrel[facing=up,open=false]')

s = nova('aula', 8, piso='minecraft:oak_planks', piso2='minecraft:spruce_planks',
         parede='minecraft:stone_bricks', filete='minecraft:oak_planks',
         tapete='minecraft:brown_carpet', loot=L('escritorio'))
for j in (0, 1, 2):
    x0, z0 = q(1, j)
    s.mesa(x0, z0, 3, 1, 'rf:oak_desk[facing=north,left=false,right=false]')
parede_n(s, 1, 2, 2, 'sup:blackboard[facing=east]')
x0, z0 = q(3, 3)
s.m(x0, z0, 'sup:globe[facing=west]')
s.m(x0 + 1, z0, 'minecraft:lectern[facing=north,has_book=false,powered=false]')

# ========================================================== andar 10 =======
s = nova('escritorio', 9, piso='minecraft:dark_oak_planks', piso2='minecraft:spruce_planks',
         parede='minecraft:stone_bricks', filete='minecraft:polished_deepslate',
         tapete='minecraft:black_carpet', loot=L('escritorio'))
x0, z0 = q(0, 0)
s.mesa(x0, z0, 3, 2, 'rf:oak_desk[facing=north,left=false,right=false]')
s.m(x0 + 1, z0, 'rf:computer[facing=south,powered=true]', y=2)
s.m(x0 + 1, z0 + 3, 'rf:oak_chair[facing=north,tucked=false]')
x0, z0 = q(2, 2)
s.ret(x0, z0, 3, 1, 'minecraft:bookshelf')
x0, z0 = q(3, 0)
s.bau(x0, z0)
parede_n(s, 1, 3, 2, 'sup:clock_block[facing=east,two_faced=false]')

s = nova('mapa', 9, piso='minecraft:dark_oak_planks', piso2='minecraft:spruce_planks',
         parede='minecraft:stone_bricks', filete='minecraft:polished_deepslate',
         tapete='minecraft:blue_carpet', loot=L('escritorio'))
for x in (2, 9, 15, 21):
    parede_n(s, x, 2, 1, 'sup:blackboard[facing=south]')
    parede_n(s, x, 3, 1, 'sup:blackboard[facing=south]')
x0, z0 = q(1, 2)
s.mesa(x0, z0, 3, 2, 'hc:oak_desk[color=black,facing=north,waterlogged=false]')
x0, z0 = q(3, 3)
s.m(x0, z0, 'sup:globe[facing=west]')
s.m(x0 + 1, z0, 'minecraft:barrel[facing=up,open=false]')

s = nova('sacada', 9, piso='minecraft:polished_andesite', piso2='minecraft:smooth_stone',
         parede='minecraft:stone_bricks', filete='minecraft:polished_deepslate', loot=L('escritorio'))
x0, z0 = q(0, 0)
s.ret(x0, z0, 3, 1, 'minecraft:glass')
s.m(x0, z0 + 2, 'rf:oak_chair[facing=south,tucked=false]')
x0, z0 = q(3, 0)
s.m(x0, z0, 'sup:globe_sepia[facing=south]')
s.m(x0, z0 + 2, 'minecraft:barrel[facing=up,open=false]')
x0, z0 = q(3, 3)
s.m(x0, z0, 'minecraft:potted_fern')

# ================================================================ serializa =
if __name__ == '__main__':
    novos = []
    total_desc = 0
    for s in SALAS:
        d = monta(s)
        desc = d.pop('descartados')
        total_desc += len(desc)
        novos.append(d)
        print('  %-14s andar %2d  %5d solidos  %2d props  %s' %
              (d['id'], d['floor'] + 1, d['solid'],
               len(s.chao) + len(s.parede_p) + len(s.susp),
               ('DESCARTADO: ' + '; '.join(desc[:2])) if desc else ''))
    print('\ndescartados por encaixe: %d' % total_desc)

    dados = json.load(io.open('rooms_data.json', encoding='utf-8'))
    ids = {d['id'] for d in novos}
    dados = [d for d in dados if d['id'] not in ids]
    dados.extend(novos)
    dados.sort(key=lambda d: (d['floor'], d['id']))
    io.open('rooms_data.json', 'w', encoding='utf-8', newline='\n').write(
        json.dumps(dados, ensure_ascii=False, indent=1))
    print('%d salas no total' % len(dados))
