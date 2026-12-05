"""As 27 salas novas (3 por andar, junto com biblioteca/museu/festa)."""
import io
import json

from room_lib import Sala, monta

SALAS = []


def nova(*a, **kw):
    s = Sala(*a, **kw)
    SALAS.append(s)
    return s


# ============================================================ 1o (pedra) ====
s = nova('recepcao', 0, parede='minecraft:stone_bricks',
         piso='minecraft:polished_andesite', luz='minecraft:lantern',
         filete='minecraft:chiseled_stone_bricks')
s.bloco(4, 3, 6, 1, 'rf:oak_desk[facing=north,left=false,right=false]')
s.p(5, 2, 'f:cash_register[facing=south,open=false]')
s.p(7, 2, 'sup:blackboard[facing=south]')
s.linha(4, 8, 4, 2, 'rf:oak_chair[facing=north,tucked=false]', 'x')
s.p(11, 8, 'cl:teddy_bear[facing=north,waterlogged=false]')
s.p(18, 20, 'sup:doormat[facing=south]')
s.parede_p(1, 2, 12, 'f:curtain_red[facing=east,type=none,open=false]')
s.parede_p(22, 2, 12, 'f:curtain_red[facing=west,type=none,open=false]')
s.p(12, 18, 'minecraft:barrel[facing=up,open=false]')
s.p(13, 18, 'minecraft:barrel[facing=up,open=false]')

s = nova('triagem', 0, parede='minecraft:stone_bricks', piso='minecraft:stone_bricks',
         filete='minecraft:polished_andesite')
s.bloco(3, 4, 9, 1, 'minecraft:smooth_stone')          # balcão corrido
s.p(3, 3, 'minecraft:glass_pane')
s.p(7, 3, 'minecraft:glass_pane')
s.p(11, 3, 'minecraft:glass_pane')
s.linha(3, 7, 3, 3, 'rf:oak_chair[facing=south,tucked=false]', 'x')
s.p(18, 4, 'sup:clock_block[facing=west,two_faced=false]')
s.linha(2, 14, 4, 3, 'minecraft:chain[axis=y]', 'x')    # fila de cordas
s.p(20, 20, 'sup:book_pile')

s = nova('deposito_malas', 0, parede='minecraft:stone_bricks', piso='minecraft:cobblestone')
s.bloco(3, 3, 4, 3, 'minecraft:barrel[facing=up,open=false]')
s.bloco(9, 3, 4, 3, 'minecraft:shulker_box[facing=up]')
s.bloco(3, 10, 4, 3, 'minecraft:chest[facing=south,type=single,waterlogged=false]')
s.bloco(9, 10, 3, 3, 'minecraft:barrel[facing=up,open=false]')
s.p(16, 16, 'sup:item_shelf[facing=west]')
s.p(17, 16, 'sup:item_shelf[facing=west]')
s.p(18, 20, 'minecraft:composter')
s.p(2, 20, 'minecraft:cauldron')

# ======================================================= 2o (bookshelf) ====
s = nova('arquivo_morto', 1, parede='minecraft:bookshelf', piso='minecraft:oak_planks',
         luz='minecraft:lantern')
s.linha(2, 4, 5, 4, 'hc:oak_shelf[facing=south,shape=left,type=1]', 'z')
s.linha(20, 4, 5, 4, 'hc:oak_shelf[facing=south,shape=right,type=2]', 'z')
s.bloco(6, 2, 4, 1, 'cl:oak_bookshelf_cobweb')
s.bloco(6, 12, 4, 4, 'minecraft:barrel[facing=up,open=false]')
s.p(11, 8, 'sup:book_pile')
s.p(12, 9, 'sup:book_pile')
s.p(17, 17, 'sup:globe_sepia[facing=north]')
s.p(4, 18, 'minecraft:lectern[facing=south,has_book=false,powered=false]')

s = nova('leitura', 1, parede='minecraft:bookshelf', piso='minecraft:oak_planks')
s.bloco(5, 5, 5, 3, 'hc:oak_desk[color=black,facing=north,waterlogged=false]')
s.p(6, 8, 'rf:oak_chair[facing=north,tucked=false]')
s.p(9, 8, 'rf:oak_chair[facing=north,tucked=false]')
s.bloco(14, 14, 5, 3, 'hc:oak_desk[color=black,facing=south,waterlogged=false]')
s.p(15, 13, 'rf:oak_chair[facing=south,tucked=false]')
s.p(18, 13, 'rf:oak_chair[facing=south,tucked=false]')
s.p(5, 5, 'sup:book_pile')
s.p(14, 16, 'sup:book_pile')
s.parede_p(1, 2, 11, 'sup:blackboard[facing=east]')
s.p(11, 20, 'minecraft:lectern[facing=north,has_book=false,powered=false]')

# ========================================================== 3o (quartz) ====
s = nova('galeria', 2, parede='minecraft:smooth_quartz', piso='minecraft:smooth_quartz',
         filete='minecraft:quartz_pillar')
for x in (4, 8, 12, 16, 20):
    s.parede_p(x, 2, 1, 'sup:blackboard[facing=south]')
    s.parede_p(x, 2, 22, 'sup:blackboard[facing=north]')
for z in (5, 9, 13, 17):
    s.parede_p(1, 2, z, 'sup:blackboard[facing=east]')
    s.parede_p(22, 2, z, 'sup:blackboard[facing=west]')
s.linha(6, 11, 3, 4, 'hc:oak_bench[color=white,facing=south,shape=middle,waterlogged=false]', 'x')
s.p(12, 18, 'sup:globe_sepia[facing=north]')

s = nova('restauro', 2, parede='minecraft:smooth_quartz', piso='minecraft:smooth_quartz')
s.bloco(6, 6, 6, 3, 'hc:oak_desk[color=white,facing=north,waterlogged=false]')
s.p(7, 5, 'minecraft:anvil[facing=north]')
s.p(9, 5, 'minecraft:grindstone[facing=north]')
s.parede_p(1, 2, 6, 'sup:item_shelf[facing=east]')
s.parede_p(1, 3, 6, 'sup:item_shelf[facing=east]')
s.bloco(4, 14, 3, 3, 'minecraft:white_wool')
s.bloco(9, 14, 3, 3, 'minecraft:white_wool')
s.p(15, 18, 'sup:item_shelf[facing=north]')
s.p(17, 18, 'sup:item_shelf[facing=north]')

# ======================================================= 4o (deepslate) ====
s = nova('maquinas', 3, parede='minecraft:deepslate_bricks', piso='minecraft:deepslate_tiles',
         luz='minecraft:lantern', filete='minecraft:polished_deepslate')
s.bloco(4, 4, 3, 3, 'minecraft:blast_furnace[facing=north,lit=false]')
s.bloco(9, 4, 3, 3, 'minecraft:furnace[facing=north,lit=false]')
s.linha(4, 10, 6, 3, 'minecraft:copper_block', 'x')
s.bloco(4, 14, 6, 1, 'minecraft:iron_bars')
s.p(16, 6, 'sup:clock_block[facing=west,two_faced=false]')
s.p(17, 10, 'sup:cage')
s.linha(2, 18, 5, 4, 'minecraft:copper_grate[waterlogged=false]', 'x')

s = nova('servidores', 3, parede='minecraft:deepslate_bricks', piso='minecraft:polished_deepslate')
for x in (4, 8, 12, 16, 20):
    s.bloco(x, 3, 1, 3, 'minecraft:iron_block')
    s.p(x, 2, 'minecraft:redstone_lamp[lit=true]')
    s.p(x, 6, 'minecraft:redstone_lamp[lit=false]')
s.bloco(4, 10, 16, 1, 'minecraft:iron_bars')
s.p(4, 14, 'sup:cage')
s.p(20, 14, 'sup:cage')
s.p(11, 18, 'minecraft:lectern[facing=north,has_book=false,powered=false]')

s = nova('quimico', 3, parede='minecraft:deepslate_bricks', piso='minecraft:deepslate_tiles')
s.bloco(3, 3, 5, 3, 'minecraft:barrel[facing=up,open=false]')
s.bloco(10, 3, 4, 3, 'minecraft:cauldron')
s.p(15, 4, 'minecraft:brewing_stand')
s.p(17, 4, 'minecraft:brewing_stand')
s.linha(3, 12, 8, 2, 'sup:jar')
s.p(16, 12, 'minecraft:hopper[facing=down,enabled=true]')
s.bloco(4, 16, 5, 3, 'minecraft:tinted_glass')

# ========================================================== 5o (spruce) ====
s = nova('nicho', 4, parede='minecraft:spruce_planks', piso='minecraft:spruce_planks')
s.linha(2, 3, 3, 4, 'hc:oak_cupboard[facing=south,type=1]', 'x')
s.p(8, 4, 'cl:teddy_bear[facing=south,waterlogged=false]')
s.p(11, 4, 'cl:teddy_bear[facing=south,waterlogged=false]')
s.p(4, 12, 'minecraft:cobweb')
s.p(5, 12, 'minecraft:cobweb')
s.p(6, 13, 'minecraft:cobweb')
s.p(18, 18, 'minecraft:barrel[facing=up,open=false]')

s = nova('marionetes', 4, parede='minecraft:spruce_planks', piso='minecraft:spruce_planks')
for z in (4, 8, 12, 16):
    s.p(4, z, 'cl:teddy_bear[facing=east,waterlogged=false]')
    s.p(8, z, 'cl:teddy_bear[facing=east,waterlogged=false]')
    s.p(20, z, 'cl:teddy_bear[facing=west,waterlogged=false]')
for x in (5, 7, 9, 17, 19):
    s.teto_p(x, 5, 'minecraft:chain[axis=y]')
s.p(12, 12, 'minecraft:crafting_table')
s.p(13, 12, 'minecraft:barrel[facing=up,open=false]')

s = nova('elevador', 4, parede='minecraft:spruce_planks', piso='minecraft:polished_andesite')
s.bloco(10, 10, 4, 4, 'minecraft:iron_block')
s.p(11, 10, 'minecraft:iron_door[facing=south,half=lower,hinge=left,open=false]')
s.p(12, 10, 'minecraft:iron_door[facing=south,half=lower,hinge=right,open=false]')
s.p(11, 11, 'minecraft:iron_door[facing=south,half=upper,hinge=left,open=false]')
s.p(12, 11, 'minecraft:iron_door[facing=south,half=upper,hinge=right,open=false]')
s.parede_p(11, 2, 9, 'sup:clock_block[facing=north,two_faced=false]')
s.p(10, 16, 'rf:oak_chair[facing=north,tucked=false]')
s.p(13, 16, 'rf:oak_chair[facing=north,tucked=false]')

# ========================================================== 6o (caverna) ==
s = nova('acampamento', 5, parede='minecraft:stone', piso='minecraft:gravel')
s.bloco(4, 4, 4, 3, 'minecraft:campfire[lit=false]')
s.bloco(9, 4, 4, 4, 'minecraft:brown_wool')
s.p(4, 12, 'minecraft:barrel[facing=up,open=false]')
s.p(5, 12, 'minecraft:barrel[facing=up,open=false]')
s.p(16, 6, 'minecraft:lantern[hanging=true]')
s.p(16, 10, 'minecraft:white_bed[facing=north,part=foot]')
s.p(16, 11, 'minecraft:white_bed[facing=north,part=head]')
s.p(19, 10, 'minecraft:white_bed[facing=north,part=foot]')
s.p(19, 11, 'minecraft:white_bed[facing=north,part=head]')
s.p(11, 18, 'sup:item_shelf[facing=north]')

s = nova('escavacao', 5, parede='minecraft:stone', piso='minecraft:gravel')
s.bloco(4, 4, 3, 3, 'minecraft:scaffolding')
s.bloco(9, 4, 3, 3, 'minecraft:scaffolding')
s.bloco(4, 10, 3, 1, 'minecraft:rail[shape=east_west]')
s.bloco(7, 10, 6, 1, 'minecraft:rail[shape=east_west]')
s.p(6, 10, 'minecraft:chest_minecart')
s.p(16, 6, 'minecraft:torch')
s.p(16, 16, 'minecraft:torch')
s.bloco(14, 14, 3, 3, 'minecraft:cobblestone')

s = nova('santuario', 5, parede='minecraft:stone', piso='minecraft:chiseled_stone_bricks',
         luz='minecraft:candle[candles=4,lit=true]')
s.bloco(10, 8, 4, 3, 'minecraft:chiseled_stone_bricks')
s.bloco(11, 9, 2, 1, 'minecraft:gold_block')
s.p(9, 7, 'minecraft:candle[candles=1,lit=true]')
s.p(14, 7, 'minecraft:candle[candles=1,lit=true]')
s.p(9, 11, 'minecraft:candle[candles=1,lit=true]')
s.p(14, 11, 'minecraft:candle[candles=1,lit=true]')
s.p(6, 16, 'sup:jar')
s.p(8, 16, 'sup:jar')
s.p(17, 17, 'minecraft:cauldron')

# ============================================================ 7o (pedra) ===
s = nova('sala_espera', 6, parede='minecraft:stone_bricks', piso='minecraft:stone_bricks',
         filete='minecraft:polished_andesite')
s.linha(4, 6, 4, 2, 'rf:oak_chair[facing=north,tucked=false]', 'x')
s.linha(4, 10, 4, 2, 'rf:oak_chair[facing=south,tucked=false]', 'x')
s.p(16, 6, 'minecraft:iron_door[facing=south,half=lower,hinge=left,open=false]')
s.p(17, 6, 'minecraft:iron_door[facing=south,half=lower,hinge=right,open=false]')
s.p(16, 7, 'minecraft:iron_door[facing=south,half=upper,hinge=left,open=false]')
s.p(17, 7, 'minecraft:iron_door[facing=south,half=upper,hinge=right,open=false]')
s.parede_p(1, 2, 11, 'sup:blackboard[facing=east]')
s.p(6, 16, 'sup:book_pile')
s.p(7, 16, 'sup:book_pile')
s.p(20, 3, 'sup:clock_block[facing=west,two_faced=false]')

s = nova('enfermaria', 6, parede='minecraft:white_concrete', piso='minecraft:light_gray_concrete',
         luz='minecraft:lantern')
for z in (5, 10, 15):
    s.p(5, z, 'minecraft:white_bed[facing=east,part=foot]')
    s.p(6, z, 'minecraft:white_bed[facing=east,part=head]')
    s.p(4, z, 'f:curtain_white[facing=west,type=none,open=false]')
s.bloco(15, 4, 3, 6, 'minecraft:glass_pane')
s.p(20, 16, 'minecraft:cauldron')
s.p(19, 16, 'minecraft:barrel[facing=up,open=false]')
s.p(13, 13, 'sup:item_shelf[facing=north]')

s = nova('provas', 6, parede='minecraft:stone_bricks', piso='minecraft:stone_bricks')
for z in (5, 9, 13):
    s.linha(5, z, 4, 3, 'rf:oak_desk[facing=north,left=false,right=false]', 'x')
s.parede_p(1, 2, 4, 'sup:blackboard[facing=east]')
s.parede_p(1, 3, 4, 'sup:blackboard[facing=east]')
s.p(18, 18, 'sup:book_pile')
s.p(19, 18, 'sup:book_pile')
s.p(2, 20, 'minecraft:lectern[facing=north,has_book=false,powered=false]')

# =========================================================== 8o (rosa) =====
s = nova('brinquedoteca', 7, parede='minecraft:pink_concrete', piso='minecraft:white_wool',
         filete='minecraft:light_blue_concrete')
s.poços.append((8, 8, 6, 6, 'minecraft:red_concrete'))
s.poços.append((8, 8, 6, 6, 'minecraft:yellow_concrete'))
s.bloco(6, 6, 1, 9, 'minecraft:white_concrete')
s.bloco(15, 6, 1, 9, 'minecraft:white_concrete')
s.p(4, 4, 'luna:balloon_pink')
s.p(4, 5, 'luna:balloon_light_blue')
s.p(19, 19, 'luna:balloon_yellow')
s.p(20, 4, 'cl:teddy_bear[facing=south,waterlogged=false]')
s.p(3, 20, 'cl:teddy_bear[facing=north,waterlogged=false]')
s.p(17, 3, 'dc:balloon_arch_a_pastel[facing=south]')

s = nova('copa', 7, parede='minecraft:white_concrete', piso='minecraft:light_gray_concrete')
s.bloco(5, 5, 6, 2, 'bk:iron_table')
s.linha(5, 8, 3, 2, 'bk:iron_bench', 'x')
s.p(6, 5, 'bk:strawberry_cake')
s.p(8, 5, 'bk:chocolate_cake')
s.p(10, 5, 'bk:apple_cupcake_block')
s.p(17, 4, 'bk:breadbox')
s.p(18, 4, 'bk:kitchen_sink')
s.p(3, 16, 'minecraft:barrel[facing=up,open=false]')
s.p(4, 16, 'minecraft:barrel[facing=up,open=false]')

# ============================================================ 9o (pedra) ===
s = nova('bercario', 8, parede='minecraft:light_blue_wool', piso='minecraft:white_wool',
         filete='minecraft:pink_wool')
for z in (4, 10, 16):
    s.p(5, z, 'minecraft:white_bed[facing=east,part=foot]')
    s.p(6, z, 'minecraft:white_bed[facing=east,part=head]')
s.teto_p(11, 11, 'minecraft:chain[axis=y]')
s.p(3, 8, 'luna:balloon_white')
s.p(3, 9, 'luna:balloon_pink')
s.p(20, 5, 'cl:teddy_bear[facing=west,waterlogged=false]')
s.p(20, 19, 'cl:teddy_bear[facing=west,waterlogged=false]')
s.p(12, 20, 'minecraft:barrel[facing=up,open=false]')

s = nova('dormitorio', 8, parede='minecraft:stone_bricks', piso='minecraft:oak_planks')
for z in (4, 7, 10, 13, 16, 19):
    s.p(4, z, 'minecraft:white_bed[facing=east,part=foot]')
    s.p(5, z, 'minecraft:white_bed[facing=east,part=head]')
for z in (4, 9, 14, 19):
    s.p(20, z, 'hc:oak_cupboard[facing=west,type=1]')
s.p(12, 20, 'minecraft:barrel[facing=up,open=false]')
s.p(13, 20, 'minecraft:barrel[facing=up,open=false]')

s = nova('aula', 8, parede='minecraft:stone_bricks', piso='minecraft:oak_planks')
for z in (5, 9, 13, 17):
    s.linha(4, z, 4, 3, 'rf:oak_desk[facing=north,left=false,right=false]', 'x')
s.parede_p(1, 2, 11, 'sup:blackboard[facing=east]')
s.parede_p(1, 3, 11, 'sup:blackboard[facing=east]')
s.p(19, 20, 'minecraft:lectern[facing=north,has_book=false,powered=false]')
s.p(20, 4, 'sup:globe[facing=west]')

# ============================================================ 10o (topo) ===
s = nova('escritorio', 9, parede='minecraft:stone_bricks', piso='minecraft:dark_oak_planks',
         filete='minecraft:polished_deepslate')
s.bloco(5, 5, 6, 3, 'rf:oak_desk[facing=north,left=false,right=false]')
s.p(7, 4, 'rf:computer[facing=south,powered=true]')
s.p(8, 9, 'rf:oak_chair[facing=north,tucked=false]')
s.parede_p(20, 2, 4, 'sup:clock_block[facing=west,two_faced=false]')
s.p(19, 19, 'sup:globe_sepia[facing=north]')
s.p(3, 19, 'sup:cage')
s.bloco(15, 10, 3, 3, 'minecraft:bookshelf')

s = nova('mapa', 9, parede='minecraft:stone_bricks', piso='minecraft:dark_oak_planks')
for x in range(5, 20, 5):
    for z in range(3, 8, 5):
        s.parede_p(x, 2, 1, 'sup:blackboard[facing=south]')
s.bloco(4, 12, 8, 2, 'hc:oak_desk[color=black,facing=north,waterlogged=false]')
s.p(5, 11, 'sup:book_pile')
s.p(10, 11, 'sup:book_pile')
s.p(19, 18, 'sup:globe[facing=west]')
s.p(3, 20, 'minecraft:barrel[facing=up,open=false]')

s = nova('sacada', 9, parede='minecraft:stone_bricks', piso='minecraft:polished_andesite')
s.bloco(2, 2, 20, 1, 'minecraft:glass')
s.linha(4, 6, 5, 3, 'minecraft:oak_fence', 'x')
s.p(11, 8, 'rf:oak_chair[facing=north,tucked=false]')
s.p(4, 4, 'sup:globe_sepia[facing=south]')
s.p(20, 4, 'sup:globe_sepia[facing=south]')
s.p(12, 18, 'minecraft:barrel[facing=up,open=false]')

# ================================================================ serializa =
if __name__ == '__main__':
    novas = []
    for s in SALAS:
        d = monta(s)
        novas.append(d)
        print('  %-14s andar %2d  peso %d  %5d solidos  rle %5d' %
              (d['id'], d['floor'] + 1, d['peso'], d['solid'], len(d['rle'])))

    dados = json.load(io.open('rooms_data.json', encoding='utf-8'))
    if isinstance(dados, dict):
        dados = list(dados.values())
    ids_novos = {d['id'] for d in novas}
    dados = [d for d in dados if d['id'] not in ids_novos]
    for d in dados:
        d.setdefault('peso', 1)
    dados.extend(novas)
    io.open('rooms_data.json', 'w', encoding='utf-8', newline='\n').write(
        json.dumps(dados, ensure_ascii=False, indent=1))

    por_andar = {}
    for d in dados:
        por_andar.setdefault(d['floor'], []).append(d['id'])
    print('\n%d salas no total' % len(dados))
    for f in sorted(por_andar):
        print('  andar %2d: %s' % (f + 1, ', '.join(por_andar[f])))
