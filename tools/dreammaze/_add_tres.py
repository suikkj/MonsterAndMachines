"""Acrescenta biblioteca, museu e festa ao build_rooms4 (mesma lib, mesma qualidade)."""
import io

p = 'build_rooms4.py'
s = io.open(p, encoding='utf-8').read()

marca = "# ================================================================ serializa ="
assert s.count(marca) == 1

NOVAS = """# ================================================ as tres que ja existiam ====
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

""" + marca

s = s.replace(marca, NOVAS)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('biblioteca, museu e festa adicionadas ao build_rooms4')
