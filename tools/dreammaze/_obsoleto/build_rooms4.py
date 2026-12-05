"""As 27 salas novas — v2 (composicao com encaixe + loot por tema)."""
import io
import json

from room_lib2 import Sala, monta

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
    """Bau E barril com a tabela do tema."""
    return {'minecraft:chest': TEMAS[tema], 'minecraft:barrel': TEMAS[tema]}


def nova(*a, **kw):
    s = Sala(*a, **kw)
    SALAS.append(s)
    return s


CAIXA = 'minecraft:chest[facing=south,type=single,waterlogged=false]'
BARRIL = 'minecraft:barrel[facing=up,open=false]'

# ============================================================ 1o (pedra) ====
s = nova('recepcao', 0, piso='minecraft:polished_andesite', piso2='minecraft:stone_bricks',
         parede='minecraft:stone_bricks', filete='minecraft:chiseled_stone_bricks',
         teto='minecraft:smooth_stone', loot=L('escritorio'),
         tapete='minecraft:red_carpet')
s.linha(4, 5, 7, 1, 'rf:oak_desk[facing=north,left=false,right=false]')
s.m(6, 3, 'f:cash_register[facing=south,open=false]')
s.linha(4, 9, 3, 2, 'rf:oak_chair[facing=south,tucked=false]')
s.na_parede(1, 2, 6, 'sup:blackboard[facing=east]')
s.na_parede(1, 2, 14, 'f:curtain_red[facing=east,type=none,open=false]')
s.na_parede(1, 2, 17, 'f:curtain_red[facing=east,type=none,open=false]')
s.na_parede(1, 3, 20, 'sup:clock_block[facing=east,two_faced=false]')
s.m(20, 20, CAIXA); s.m(21, 20, CAIXA)
s.m(20, 3, 'minecraft:potted_fern')
s.m(3, 20, 'minecraft:potted_fern')

s = nova('triagem', 0, piso='minecraft:stone_bricks', piso2='minecraft:smooth_stone',
         parede='minecraft:stone_bricks', filete='minecraft:polished_andesite', loot=L('escritorio'))
for i, x in enumerate((3, 7, 17)):
    s.m(x, 5, 'minecraft:smooth_stone')
    s.m(x + 1, 5, 'minecraft:smooth_stone')
    s.m(x, 3, 'rf:oak_chair[facing=south,tucked=false]')
    s.na_parede(x, 2, 1, 'minecraft:glass_pane')
    s.na_parede(x + 1, 2, 1, 'minecraft:glass_pane')
s.no_teto(5, 11, 'minecraft:chain[axis=y]')
s.no_teto(9, 11, 'minecraft:chain[axis=y]')
s.no_teto(13, 11, 'minecraft:chain[axis=y]')
s.m(18, 18, 'sup:book_pile')
s.m(19, 18, 'sup:book_pile')
s.m(21, 3, CAIXA)

s = nova('deposito_malas', 0, piso='minecraft:cobblestone', piso2='minecraft:stone_bricks',
         parede='minecraft:stone_bricks', filete='minecraft:cobblestone', loot=L('arquivo'))
s.ret(3, 3, 4, 2, BARRIL)
s.ret(9, 3, 3, 2, BARRIL)
s.ret(3, 14, 3, 2, CAIXA)
s.ret(16, 3, 3, 2, 'minecraft:shulker_box[facing=up]')
s.na_parede(1, 2, 8, 'sup:item_shelf[facing=east]')
s.na_parede(1, 3, 8, 'sup:item_shelf[facing=east]')
s.m(20, 20, CAIXA)
s.m(2, 20, BARRIL)

# ======================================================= 2o (bookshelf) ====
s = nova('arquivo_morto', 1, piso='minecraft:oak_planks', piso2='minecraft:dark_oak_planks',
         parede='minecraft:bookshelf', filete='minecraft:dark_oak_planks', loot=L('arquivo'))
for z in (4, 8, 12, 16):
    s.m(3, z, 'hc:oak_cupboard[facing=south,type=1]')
    s.m(4, z, 'hc:oak_cupboard[facing=south,type=2]')
for z in (5, 9, 13, 17):
    s.m(20, z, 'hc:oak_cupboard[facing=north,type=1]')
s.m(11, 4, 'sup:book_pile')
s.m(12, 5, 'sup:book_pile')
s.m(11, 18, 'sup:globe_sepia[facing=north]')
s.m(7, 20, BARRIL)
s.m(8, 20, BARRIL)

s = nova('leitura', 1, piso='minecraft:oak_planks', piso2='minecraft:spruce_planks',
         parede='minecraft:bookshelf', filete='minecraft:spruce_planks', loot=L('arquivo'),
         tapete='minecraft:gray_carpet')
s.ret(4, 5, 4, 2, 'hc:oak_desk[color=black,facing=north,waterlogged=false]')
s.linha(4, 8, 2, 2, 'rf:oak_chair[facing=north,tucked=false]')
s.ret(14, 15, 4, 2, 'hc:oak_desk[color=black,facing=south,waterlogged=false]')
s.linha(14, 13, 2, 2, 'rf:oak_chair[facing=south,tucked=false]')
s.m(11, 11, 'minecraft:lectern[facing=north,has_book=false,powered=false]')
s.m(6, 20, 'sup:book_pile')
s.m(18, 4, 'sup:book_pile')

# ========================================================== 3o (quartz) ====
s = nova('galeria', 2, piso='minecraft:smooth_quartz', piso2='minecraft:polished_andesite',
         parede='minecraft:smooth_quartz', filete='minecraft:quartz_pillar', loot=L('arquivo'))
for x in (4, 7, 13, 16, 19):
    s.na_parede(x, 2, 1, 'sup:blackboard[facing=south]')
    s.na_parede(x, 2, 22, 'sup:blackboard[facing=north]')
for z in (5, 9, 13, 17):
    s.na_parede(1, 2, z, 'sup:blackboard[facing=east]')
    s.na_parede(22, 2, z, 'sup:blackboard[facing=west]')
s.ret(10, 10, 4, 1, 'hc:oak_bench[color=white,facing=south,shape=middle,waterlogged=false]')
s.m(6, 18, 'sup:globe_sepia[facing=north]')
s.m(18, 6, 'sup:globe_sepia[facing=south]')

s = nova('restauro', 2, piso='minecraft:smooth_quartz', piso2='minecraft:smooth_stone',
         parede='minecraft:smooth_quartz', filete='minecraft:quartz_pillar', loot=L('escritorio'))
s.ret(6, 6, 5, 2, 'hc:oak_desk[color=white,facing=north,waterlogged=false]')
s.m(7, 4, 'minecraft:anvil[facing=north]')
s.m(9, 4, 'minecraft:grindstone[facing=north]')
s.ret(4, 15, 3, 2, 'minecraft:white_wool')
s.ret(9, 15, 3, 2, 'minecraft:white_wool')
s.na_parede(1, 2, 8, 'sup:item_shelf[facing=east]')
s.na_parede(1, 3, 8, 'sup:item_shelf[facing=east]')
s.m(19, 19, CAIXA)

# ======================================================= 4o (deepslate) ====
s = nova('maquinas', 3, piso='minecraft:deepslate_tiles', piso2='minecraft:polished_deepslate',
         parede='minecraft:deepslate_bricks', filete='minecraft:polished_deepslate',
         teto='minecraft:deepslate_tiles', loot=L('quimico'))
s.ret(4, 4, 2, 2, 'minecraft:blast_furnace[facing=north,lit=false]')
s.ret(8, 4, 2, 2, 'minecraft:furnace[facing=north,lit=false]')
s.linha(4, 9, 5, 2, 'minecraft:copper_block')
s.ret(4, 13, 6, 1, 'minecraft:iron_bars')
s.na_parede(1, 2, 6, 'sup:clock_block[facing=east,two_faced=false]')
s.m(17, 6, 'sup:cage')
s.m(18, 6, BARRIL)
s.m(3, 19, BARRIL)

s = nova('servidores', 3, piso='minecraft:polished_deepslate', piso2='minecraft:deepslate_tiles',
         parede='minecraft:deepslate_bricks', filete='minecraft:iron_block', loot=L('quimico'))
for x in (5, 9, 13, 17, 21):
    s.m(x, 4, 'minecraft:iron_block')
    s.m(x, 5, 'minecraft:iron_block')
    s.m(x, 6, 'minecraft:redstone_lamp[lit=true]')
s.ret(4, 12, 16, 1, 'minecraft:iron_bars')
s.m(6, 16, 'sup:cage')
s.m(18, 16, 'sup:cage')
s.m(11, 19, 'minecraft:lectern[facing=north,has_book=false,powered=false]')

s = nova('quimico', 3, piso='minecraft:deepslate_tiles', piso2='minecraft:polished_deepslate',
         parede='minecraft:deepslate_bricks', filete='minecraft:copper_block', loot=L('quimico'))
s.ret(3, 3, 3, 2, BARRIL)
s.ret(8, 3, 2, 2, 'minecraft:cauldron')
s.m(12, 4, 'minecraft:brewing_stand')
s.m(14, 4, 'minecraft:brewing_stand')
s.linha(4, 12, 6, 2, 'sup:jar')
s.m(17, 12, 'minecraft:hopper[facing=down,enabled=true]')
s.ret(4, 17, 4, 2, 'minecraft:tinted_glass')
s.m(19, 19, CAIXA)

# ========================================================== 5o (spruce) ====
s = nova('nicho', 4, piso='minecraft:spruce_planks', piso2='minecraft:dark_oak_planks',
         parede='minecraft:spruce_planks', filete='minecraft:dark_oak_planks', loot=L('arquivo'),
         tapete='minecraft:brown_carpet')
s.m(3, 3, 'hc:oak_cupboard[facing=south,type=1]')
s.m(4, 3, 'hc:oak_cupboard[facing=south,type=2]')
s.m(8, 4, 'cl:teddy_bear[facing=south,waterlogged=false]')
s.m(11, 4, 'cl:teddy_bear[facing=south,waterlogged=false]')
s.m(4, 12, 'minecraft:cobweb')
s.m(5, 12, 'minecraft:cobweb')
s.m(6, 13, 'minecraft:cobweb')
s.m(18, 18, BARRIL)

s = nova('marionetes', 4, piso='minecraft:spruce_planks', piso2='minecraft:oak_planks',
         parede='minecraft:spruce_planks', filete='minecraft:oak_planks', loot=L('brinquedo'))
for z in (4, 8, 12, 16):
    s.m(4, z, 'cl:teddy_bear[facing=east,waterlogged=false]')
    s.m(8, z, 'cl:teddy_bear[facing=east,waterlogged=false]')
    s.m(20, z, 'cl:teddy_bear[facing=west,waterlogged=false]')
for x in (5, 7, 9, 17, 19):
    s.no_teto(x, 5, 'minecraft:chain[axis=y]')
s.m(12, 12, 'minecraft:crafting_table')
s.m(13, 12, BARRIL)

s = nova('elevador', 4, piso='minecraft:polished_andesite', piso2='minecraft:stone_bricks',
         parede='minecraft:spruce_planks', filete='minecraft:iron_block', loot=L('escritorio'))
s.ret(10, 9, 4, 1, 'minecraft:iron_block')
s.ret(10, 15, 4, 1, 'minecraft:iron_block')
s.m(11, 10, 'minecraft:iron_door[facing=south,half=lower,hinge=left,open=false]')
s.m(12, 10, 'minecraft:iron_door[facing=south,half=lower,hinge=right,open=false]')
s.m(11, 11, 'minecraft:iron_door[facing=south,half=upper,hinge=left,open=false]')
s.m(12, 11, 'minecraft:iron_door[facing=south,half=upper,hinge=right,open=false]')
s.na_parede(1, 3, 6, 'sup:clock_block[facing=east,two_faced=false]')
s.m(10, 17, 'rf:oak_chair[facing=north,tucked=false]')
s.m(13, 17, 'rf:oak_chair[facing=north,tucked=false]')

# ========================================================== 6o (caverna) ==
s = nova('acampamento', 5, piso='minecraft:gravel', piso2='minecraft:coarse_dirt',
         parede='minecraft:stone', filete='minecraft:cobblestone', loot=L('mineracao'))
s.ret(4, 4, 3, 2, 'minecraft:campfire[lit=false]')
s.ret(9, 3, 4, 4, 'minecraft:brown_wool')
s.m(4, 12, BARRIL)
s.m(5, 12, BARRIL)
s.m(17, 8, 'minecraft:lantern[hanging=true]')
s.cama(17, 12, 'south')
s.cama(20, 12, 'south')
s.na_parede(1, 2, 18, 'sup:item_shelf[facing=east]')
s.m(11, 19, CAIXA)

s = nova('escavacao', 5, piso='minecraft:gravel', piso2='minecraft:cobblestone',
         parede='minecraft:stone', filete='minecraft:cobblestone', loot=L('mineracao'))
s.ret(4, 4, 3, 3, 'minecraft:scaffolding')
s.ret(9, 4, 3, 3, 'minecraft:scaffolding')
s.linha(4, 10, 4, 1, 'minecraft:rail[shape=east_west]')
s.linha(8, 10, 5, 1, 'minecraft:rail[shape=east_west]')
s.m(6, 10, 'minecraft:chest_minecart', y=2)
s.m(16, 6, 'minecraft:torch')
s.m(16, 16, 'minecraft:torch')
s.ret(14, 14, 3, 2, 'minecraft:cobblestone')
s.m(20, 20, BARRIL)

s = nova('santuario', 5, piso='minecraft:chiseled_stone_bricks', piso2='minecraft:polished_deepslate',
         parede='minecraft:stone', filete='minecraft:chiseled_stone_bricks',
         luz='minecraft:candle[candles=4,lit=true]', loot=L('santuario'))
s.ret(10, 8, 4, 2, 'minecraft:chiseled_stone_bricks', y=1)
s.m(11, 9, 'minecraft:gold_block', y=2)
s.m(9, 7, 'minecraft:candle[candles=1,lit=true]')
s.m(14, 7, 'minecraft:candle[candles=1,lit=true]')
s.m(9, 11, 'minecraft:candle[candles=1,lit=true]')
s.m(14, 11, 'minecraft:candle[candles=1,lit=true]')
s.m(6, 16, 'sup:jar')
s.m(8, 16, 'sup:jar')
s.m(17, 17, 'minecraft:cauldron')
s.ret(11, 14, 2, 4, 'minecraft:red_carpet')

# ============================================================ 7o (pedra) ===
s = nova('sala_espera', 6, piso='minecraft:stone_bricks', piso2='minecraft:polished_andesite',
         parede='minecraft:stone_bricks', filete='minecraft:polished_andesite', loot=L('escritorio'),
         tapete='minecraft:cyan_carpet')
s.linha(4, 6, 4, 2, 'rf:oak_chair[facing=north,tucked=false]')
s.linha(4, 10, 4, 2, 'rf:oak_chair[facing=south,tucked=false]')
s.m(16, 6, 'minecraft:iron_door[facing=south,half=lower,hinge=left,open=false]')
s.m(17, 6, 'minecraft:iron_door[facing=south,half=lower,hinge=right,open=false]')
s.m(16, 7, 'minecraft:iron_door[facing=south,half=upper,hinge=left,open=false]')
s.m(17, 7, 'minecraft:iron_door[facing=south,half=upper,hinge=right,open=false]')
s.na_parede(1, 2, 6, 'sup:blackboard[facing=east]')
s.m(6, 16, 'sup:book_pile')
s.m(7, 16, 'sup:book_pile')
s.na_parede(1, 3, 3, 'sup:clock_block[facing=east,two_faced=false]')

s = nova('enfermaria', 6, piso='minecraft:light_gray_concrete', piso2='minecraft:white_concrete',
         parede='minecraft:white_concrete', filete='minecraft:light_gray_concrete',
         teto='minecraft:white_concrete', loot=L('enfermaria'))
for z in (5, 6, 15, 16):
    if z in (5, 15):
        s.cama(5, z, 'east')
    s.na_parede(1, 2, z, 'f:curtain_white[facing=east,type=none,open=false]')
s.ret(15, 4, 1, 6, 'minecraft:glass_pane')
s.m(20, 16, 'minecraft:cauldron')
s.m(19, 16, BARRIL)
s.m(13, 13, 'sup:item_shelf[facing=north]')

s = nova('provas', 6, piso='minecraft:stone_bricks', piso2='minecraft:oak_planks',
         parede='minecraft:stone_bricks', filete='minecraft:oak_planks', loot=L('escritorio'),
         tapete='minecraft:white_carpet')
for z in (5, 9, 13):
    s.linha(5, z, 4, 3, 'rf:oak_desk[facing=north,left=false,right=false]')
s.na_parede(1, 2, 4, 'sup:blackboard[facing=east]')
s.na_parede(1, 3, 4, 'sup:blackboard[facing=east]')
s.m(18, 18, 'sup:book_pile')
s.m(19, 18, 'sup:book_pile')
s.m(2, 20, 'minecraft:lectern[facing=north,has_book=false,powered=false]')

# =========================================================== 8o (rosa) =====
s = nova('brinquedoteca', 7, piso='minecraft:white_wool', piso2='minecraft:pink_wool',
         parede='minecraft:pink_concrete', filete='minecraft:light_blue_concrete',
         teto='minecraft:white_concrete', loot=L('brinquedo'))
for dx in range(6):
    for dz in range(6):
        s.m(9 + dx, 9 + dz, 'minecraft:%s_concrete' % ['red', 'yellow', 'blue', 'lime'][(dx + dz) % 4], y=0)
for x in range(9, 15):
    s.m(x, 8, 'minecraft:white_concrete')
    s.m(x, 15, 'minecraft:white_concrete')
for z in range(8, 16):
    s.m(8, z, 'minecraft:white_concrete')
    s.m(15, z, 'minecraft:white_concrete')
s.m(4, 4, 'luna:balloon_pink')
s.m(4, 5, 'luna:balloon_light_blue')
s.m(19, 19, 'luna:balloon_yellow')
s.m(20, 4, 'cl:teddy_bear[facing=south,waterlogged=false]')
s.m(3, 20, 'cl:teddy_bear[facing=north,waterlogged=false]')
s.m(17, 3, 'dc:balloon_arch_a_pastel[facing=south]')

s = nova('copa', 7, piso='minecraft:light_gray_concrete', piso2='minecraft:white_concrete',
         parede='minecraft:white_concrete', filete='minecraft:pink_concrete',
         teto='minecraft:white_concrete', loot=L('cozinha'))
s.ret(5, 5, 4, 2, 'bk:iron_table')
s.linha(5, 8, 2, 3, 'bk:iron_bench')
s.m(6, 5, 'bk:strawberry_cake', y=2)
s.m(8, 5, 'bk:chocolate_cake', y=2)
s.m(5, 3, 'bk:breadbox')
s.m(3, 16, BARRIL)
s.m(4, 16, BARRIL)
s.m(20, 20, CAIXA)

# ============================================================ 9o (pedra) ===
s = nova('bercario', 8, piso='minecraft:white_wool', piso2='minecraft:pink_wool',
         parede='minecraft:light_blue_wool', filete='minecraft:pink_wool', loot=L('brinquedo'))
for z in (4, 10, 16):
    s.cama(5, z, 'east')
s.no_teto(11, 11, 'minecraft:chain[axis=y]')
s.m(3, 8, 'luna:balloon_white')
s.m(3, 9, 'luna:balloon_pink')
s.m(20, 5, 'cl:teddy_bear[facing=west,waterlogged=false]')
s.m(20, 19, 'cl:teddy_bear[facing=west,waterlogged=false]')
s.m(12, 20, BARRIL)

s = nova('dormitorio', 8, piso='minecraft:oak_planks', piso2='minecraft:spruce_planks',
         parede='minecraft:stone_bricks', filete='minecraft:spruce_planks', loot=L('cozinha'),
         tapete='minecraft:gray_carpet')
for z in (4, 7, 10, 13, 16, 19):
    s.cama(4, z, 'east')
for z in (4, 9, 14, 19):
    s.m(20, z, 'hc:oak_cupboard[facing=west,type=1]')
s.m(12, 20, BARRIL)
s.m(13, 20, BARRIL)

s = nova('aula', 8, piso='minecraft:oak_planks', piso2='minecraft:spruce_planks',
         parede='minecraft:stone_bricks', filete='minecraft:oak_planks', loot=L('escritorio'),
         tapete='minecraft:brown_carpet')
for z in (5, 9, 13, 17):
    s.linha(4, z, 4, 3, 'rf:oak_desk[facing=north,left=false,right=false]')
s.na_parede(1, 2, 6, 'sup:blackboard[facing=east]')
s.na_parede(1, 3, 6, 'sup:blackboard[facing=east]')
s.m(19, 20, 'minecraft:lectern[facing=north,has_book=false,powered=false]')
s.m(20, 4, 'sup:globe[facing=west]')

# ============================================================ 10o (topo) ===
s = nova('escritorio', 9, piso='minecraft:dark_oak_planks', piso2='minecraft:spruce_planks',
         parede='minecraft:stone_bricks', filete='minecraft:polished_deepslate', loot=L('escritorio'),
         tapete='minecraft:black_carpet')
s.ret(5, 5, 5, 2, 'rf:oak_desk[facing=north,left=false,right=false]')
s.m(7, 4, 'rf:computer[facing=south,powered=true]')
s.m(8, 9, 'rf:oak_chair[facing=north,tucked=false]')
s.na_parede(1, 3, 4, 'sup:clock_block[facing=east,two_faced=false]')
s.m(19, 19, 'sup:globe_sepia[facing=north]')
s.m(3, 19, 'sup:cage')
s.ret(15, 10, 3, 1, 'minecraft:bookshelf')
s.m(20, 20, CAIXA)

s = nova('mapa', 9, piso='minecraft:dark_oak_planks', piso2='minecraft:spruce_planks',
         parede='minecraft:stone_bricks', filete='minecraft:polished_deepslate', loot=L('escritorio'),
         tapete='minecraft:blue_carpet')
for x in (4, 7, 13, 16, 19):
    s.na_parede(x, 2, 1, 'sup:blackboard[facing=south]')
    s.na_parede(x, 3, 1, 'sup:blackboard[facing=south]')
s.ret(4, 12, 6, 2, 'hc:oak_desk[color=black,facing=north,waterlogged=false]')
s.m(5, 11, 'sup:book_pile')
s.m(10, 11, 'sup:book_pile')
s.m(19, 18, 'sup:globe[facing=west]')
s.m(3, 20, BARRIL)

s = nova('sacada', 9, piso='minecraft:polished_andesite', piso2='minecraft:smooth_stone',
         parede='minecraft:stone_bricks', filete='minecraft:polished_deepslate', loot=L('escritorio'))
s.ret(2, 2, 20, 1, 'minecraft:glass')
s.linha(4, 6, 5, 3, 'minecraft:oak_fence')
s.m(11, 8, 'rf:oak_chair[facing=north,tucked=false]')
s.m(4, 4, 'sup:globe_sepia[facing=south]')
s.m(20, 4, 'sup:globe_sepia[facing=south]')
s.m(12, 18, BARRIL)

# ================================================ as tres que ja existiam ====
# Refeitas na mesma lib para nao ficarem com bloco flutuando nem layout torto.
s = nova('biblioteca', 1, piso='minecraft:oak_planks', piso2='minecraft:dark_oak_planks',
         parede='minecraft:bookshelf', filete='minecraft:dark_oak_planks',
         loot={'minecraft:chest': 'dreammaze:chests/biblioteca',
               'minecraft:barrel': 'dreammaze:chests/biblioteca'})
for z in (3, 6, 9, 12, 15, 18):
    s.m(3, z, 'hc:oak_cupboard[facing=south,type=1]')
for z in (4, 7, 10, 13, 16, 19):
    s.m(20, z, 'hc:oak_cupboard[facing=north,type=2]')
s.ret(8, 5, 4, 2, 'hc:oak_desk[color=black,facing=north,waterlogged=false]')
s.linha(8, 8, 2, 2, 'rf:oak_chair[facing=north,tucked=false]')
s.ret(11, 15, 4, 2, 'hc:oak_desk[color=black,facing=south,waterlogged=false]')
s.linha(11, 13, 2, 2, 'rf:oak_chair[facing=south,tucked=false]')
s.m(11, 11, 'minecraft:lectern[facing=north,has_book=false,powered=false]')
s.m(6, 11, 'sup:book_pile')
s.m(17, 11, 'sup:book_pile')
s.m(6, 20, CAIXA)
s.m(7, 20, CAIXA)
s.m(18, 20, CAIXA)
s.m(11, 3, 'sup:globe[facing=south]')

s = nova('museu', 2, piso='minecraft:smooth_quartz', piso2='minecraft:polished_andesite',
         parede='minecraft:smooth_quartz', filete='minecraft:quartz_pillar',
         teto='minecraft:smooth_quartz', loot=L('arquivo'))
# pedestais (o paintMuseum poe os quadros nas 4 paredes por cima disso)
for (x, z) in ((6, 6), (17, 6), (6, 17), (17, 17)):
    s.m(x, z, 'minecraft:chiseled_stone_bricks')
    s.m(x, z, 'minecraft:gold_block', y=2)
s.ret(10, 10, 4, 1, 'hc:oak_bench[color=white,facing=south,shape=middle,waterlogged=false]')
s.ret(10, 13, 4, 1, 'hc:oak_bench[color=white,facing=north,shape=middle,waterlogged=false]')
s.m(4, 20, CAIXA)
s.m(19, 20, CAIXA)
s.m(11, 3, 'sup:globe_sepia[facing=south]')

s = nova('festa', 7, piso='minecraft:white_wool', piso2='minecraft:pink_wool',
         parede='minecraft:pink_concrete', filete='minecraft:light_blue_concrete',
         teto='minecraft:white_concrete',
         loot={'minecraft:chest': 'dreammaze:chests/aniversario',
               'minecraft:barrel': 'dreammaze:chests/aniversario'})
# piscina de bolinhas: 8x8 afundada 1 + borda
for dx in range(8):
    for dz in range(8):
        s.m(8 + dx, 8 + dz, 'minecraft:%s_concrete' % ['red', 'yellow', 'blue', 'lime', 'cyan', 'magenta'][(dx * 3 + dz) % 6], y=0)
for x in range(8, 16):
    s.m(x, 7, 'minecraft:white_concrete')
    s.m(x, 16, 'minecraft:white_concrete')
for z in range(7, 17):
    s.m(7, z, 'minecraft:white_concrete')
    s.m(16, z, 'minecraft:white_concrete')
# guirlanda pendurada no teto
for x in (6, 11, 16):
    for z in (5, 11, 17):
        s.no_teto(x, z, 'sup:bunting_pink[axis=x]')
        s.no_teto(x + 1, z, 'sup:bunting_white[axis=x]')
# mesa de bolo + presentes
s.ret(19, 3, 2, 3, 'minecraft:white_concrete')
s.m(19, 3, 'bk:strawberry_cake', y=2)
s.m(19, 5, 'bk:chocolate_cake', y=2)
s.m(20, 4, 'bk:apple_cupcake_block', y=2)
s.m(3, 3, 'dc:balloon_arch_a_pastel[facing=south]')
s.m(3, 20, 'cl:teddy_bear[facing=north,waterlogged=false]')
s.m(20, 20, 'cl:teddy_bear[facing=west,waterlogged=false]')
s.m(2, 12, 'luna:balloon_pink')
s.m(21, 12, 'luna:balloon_yellow')
s.m(12, 20, CAIXA)
s.m(13, 20, CAIXA)

# ================================================================ serializa =
if __name__ == '__main__':
    novas = []
    total_desc = 0
    for s in SALAS:
        d = monta(s)
        novas.append(d)
        desc = d.pop('descartados')
        total_desc += len(desc)
        print('  %-14s andar %2d  %5d solidos  %2d props  %s' %
              (d['id'], d['floor'] + 1, d['solid'], len(s.chao) + len(s.parede_p) + len(s.susp),
               ('descartados: ' + '; '.join(desc[:2])) if desc else ''))
    print('\ntotal descartado por falta de encaixe: %d' % total_desc)

    dados = json.load(io.open('rooms_data.json', encoding='utf-8'))
    if isinstance(dados, dict):
        dados = list(dados.values())
    ids = {d['id'] for d in novas}
    dados = [d for d in dados if d['id'] not in ids]
    for d in dados:
        d.setdefault('peso', 1)
    dados.extend(novas)
    io.open('rooms_data.json', 'w', encoding='utf-8', newline='\n').write(
        json.dumps(dados, ensure_ascii=False, indent=1))
    print('%d salas no total' % len(dados))
