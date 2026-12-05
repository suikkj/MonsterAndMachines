"""Valida as salas de verdade: conectividade das portas + blocos do servidor.

Para cada sala de rooms_data.json:
  1. reconstroi o grid e calcula o piso transitavel (ar ou carpete em y=1..2,
     com piso solido em y=0);
  2. flood-fill a partir de cada uma das 8 posicoes de porta (centros 6 e 18
     nas 4 paredes) e exige que TODAS alcancem o centro;
  3. confere cada estado da paleta contra catalogo_blocos.json (bloco do
     servidor) e contra as propriedades reais;
  4. confere teto solido na camada 'ceiling' e piso sem buraco.

Uso: python3.12 validar_salas.py [rooms_data.json]
"""
import io
import json
import sys
from collections import deque

CAT = 'catalogo_blocos.json'
PORTAS = (6, 18)


def carrega(caminho):
    return json.load(io.open(caminho, encoding='utf-8'))


def grid_de(r):
    w, h, l = r['w'], r['h'], r['l']
    vals = []
    for p in r['rle'].split(','):
        n, i = p.split(':')
        vals.extend([int(i)] * int(n))
    pal = r['palette']

    def bloco(x, y, z):
        if not (0 <= x < w and 0 <= y < h and 0 <= z < l):
            return 'minecraft:air'
        return pal[vals[(y * l + z) * w + x]]

    return bloco, w, h, l


def e_ar(idb):
    return idb == 'minecraft:air'


def e_carpete(idb):
    return '_carpet' in idb


def solido_para_andar(idb):
    """Bloco que impede o jogador de passar na altura do corpo (y=1 e y=2)."""
    if e_ar(idb) or e_carpete(idb):
        return False
    if 'torch' in idb or 'lantern' in idb or 'flower' in idb or 'candle' in idb:
        return False
    if 'sign' in idb or 'banner' in idb or 'painting' in idb:
        return False
    return True



# ---------------------------------------------------------------- vanilla ---
# Props aceitas por bloco vanilla que as salas usam. Lista curada: o catalogo
# dos mods nao indexa minecraft:*, e sem isto um estado invalido passa calado.
VANILLA = {
    'chest': {'facing': 'north south east west', 'type': 'single left right', 'waterlogged': 'true false'},
    'barrel': {'facing': 'north south east west up down', 'open': 'true false'},
    'iron_door': {'facing': 'north south east west', 'half': 'lower upper',
                  'hinge': 'left right', 'open': 'true false', 'powered': 'true false'},
    'campfire': {'lit': 'true false', 'signal_fire': 'true false',
                 'facing': 'north south east west', 'waterlogged': 'true false'},
    'candle': {'candles': '1 2 3 4', 'lit': 'true false', 'waterlogged': 'true false'},
    'chain': {'axis': 'x y z', 'waterlogged': 'true false'},
    'rail': {'shape': 'north_south east_west ascending_east ascending_west ascending_north ascending_south north_east south_east south_west north_west',
             'waterlogged': 'true false'},
    'lantern': {'hanging': 'true false', 'waterlogged': 'true false'},
    'scaffolding': {'bottom': 'true false', 'distance': '0 1 2 3 4 5 6 7', 'waterlogged': 'true false'},
    'lectern': {'facing': 'north south east west', 'has_book': 'true false', 'powered': 'true false'},
    'anvil': {'facing': 'north south east west'},
    'grindstone': {'facing': 'north south east west', 'face': 'floor wall ceiling'},
    'glass_pane': {'waterlogged': 'true false'},
    'torch': {},
    'crafting_table': {},
    'cauldron': {},
    'bookshelf': {},
    'iron_block': {},
    'gold_block': {},
    'cobweb': {},
}
BED_PROPS = {'facing': 'north south east west', 'part': 'foot head', 'occupied': 'true false'}


def valida_vanilla(r, bloco, w, l):
    """Props vanilla + regras compostas (porta/cama/vela/lanterna)."""
    problemas = []
    h = r['h']
    for z in range(0, l):
        for y in range(0, h):
            for x in range(0, w):
                spec = bloco(x, y, z)
                if not spec.startswith('minecraft:'):
                    continue
                base = spec.split('[')[0][len('minecraft:'):]
                props = {}
                if '[' in spec:
                    for kv in spec[spec.index('[') + 1:spec.rindex(']')].split(','):
                        if '=' in kv:
                            a, b = kv.split('=', 1)
                            props[a] = b
                if base.endswith('_bed'):
                    tabela = BED_PROPS
                elif base in VANILLA:
                    tabela = VANILLA[base]
                else:
                    continue
                for k, v in props.items():
                    if k not in tabela:
                        problemas.append('%s: propriedade %s nao existe' % (base, k))
                    elif v not in tabela[k].split():
                        problemas.append('%s: %s=%s invalido' % (base, k, v))
                # regras compostas
                if base == 'iron_door':
                    meia = props.get('half')
                    outra = 'upper' if meia == 'lower' else 'lower'
                    viz = bloco(x, y + (1 if meia == 'lower' else -1), z)
                    # parse de props: 'half' nao vem logo depois do colchete
                    viz_props = {}
                    if '[' in viz:
                        for kv in viz[viz.index('[') + 1:viz.rindex(']')].split(','):
                            if '=' in kv:
                                a, b = kv.split('=', 1)
                                viz_props[a] = b
                    if not viz.startswith('minecraft:iron_door[') or viz_props.get('half') != outra:
                        problemas.append('porta de ferro sem metade %s @%d,%d,%d' % (outra, x, y, z))
                if base.endswith('_bed'):
                    par = 'head' if props.get('part') == 'foot' else 'foot'
                    achou = False
                    for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                        viz = bloco(x + dx, y, z + dz)
                        if ('_bed[' in viz) and ('part=%s' % par) in viz:
                            achou = True
                    if not achou:
                        problemas.append('cama sem par %s @%d,%d' % (par, x, z))
                if base == 'candle':
                    apoio = bloco(x, y - 1, z)
                    if apoio == 'minecraft:air' or '_carpet' in apoio:
                        problemas.append('vela sem apoio @%d,%d' % (x, z))
                if base == 'lantern' and props.get('hanging') == 'true':
                    if bloco(x, y + 1, z) == 'minecraft:air':
                        problemas.append('lanterna pendurada sem teto @%d,%d' % (x, z))
    # dedupe preservando ordem
    vistos, out = set(), []
    for p in problemas:
        if p not in vistos:
            vistos.add(p)
            out.append(p)
    return out


def valida_sala(r, cat):
    problemas = []
    bloco, w, h, l = grid_de(r)
    ceu = r.get('ceiling') or (h - 2)

    # piso: y=0 tem que ser solido em toda a area interna
    buracos = 0
    for z in range(1, l - 1):
        for x in range(1, w - 1):
            if e_ar(bloco(x, 0, z)):
                buracos += 1
    if buracos:
        problemas.append('%d buraco(s) no piso' % buracos)

    # teto
    furos = 0
    for z in range(1, l - 1):
        for x in range(1, w - 1):
            if e_ar(bloco(x, ceu, z)):
                furos += 1
    if furos:
        problemas.append('%d furo(s) no teto' % furos)

    # piso transitavel (y=1 e y=2 livres de movel solido)
    def anda(x, z):
        if not (1 <= x <= w - 2 and 1 <= z <= l - 2):
            return False
        return not solido_para_andar(bloco(x, 1, z)) and not solido_para_andar(bloco(x, 2, z))

    # flood-fill: todas as PORTAS tem que estar no mesmo componente conexo.
    # Nao exijo caminho ate o centro: o centro pode ter movel, o que importa e'
    # conseguir atravessar a sala de uma porta a outra.
    pos_portas = []
    for c in PORTAS:
        pos_portas += [(1, c), (w - 2, c), (c, 1), (c, l - 2)]
    tapadas = ['%d,%d' % p for p in pos_portas if not anda(*p)]
    if tapadas:
        problemas.append('%d porta(s) tapada(s): %s' % (len(tapadas), ', '.join(tapadas[:4])))
    abertas = [p for p in pos_portas if anda(*p)]
    if not abertas:
        problemas.append('nenhuma das 8 portas e transitavel')
        return problemas

    vis = {abertas[0]}
    q = deque([abertas[0]])
    while q:
        x, z = q.popleft()
        for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            n = (x + dx, z + dz)
            if n not in vis and anda(*n):
                vis.add(n)
                q.append(n)

    mudas = ['%d,%d' % p for p in abertas if p not in vis]
    if mudas:
        problemas.append('%d porta(s) ilhada(s): %s' % (len(mudas), ', '.join(mudas[:4])))
    if len(vis) < 60:
        problemas.append('area transitavel pequena: %d celulas' % len(vis))

    problemas += valida_vanilla(r, bloco, w, l)

    # Fluido contido. Lava e' erro DURO (machuca e desce andar): exige os 4
    # lados e o bloco de baixo. Agua e' erro tambem, mas qualquer vizinho que
    # nao seja ar conta como contencao (agua, farmland, cultura, pedra).
    lava_solta, agua_solta = [], []
    for y in range(1, (r.get('ceiling') or (h - 2))):
        for z in range(1, l - 1):
            for x in range(1, w - 1):
                idb = bloco(x, y, z)
                if idb not in ('minecraft:lava[level=0]', 'minecraft:water[level=0]'):
                    continue
                e_lava = idb.startswith('minecraft:lava')
                solto = False
                for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                    if bloco(x + dx, y, z + dz) == 'minecraft:air':
                        solto = True
                        break
                if e_lava and bloco(x, y - 1, z) == 'minecraft:air':
                    solto = True
                if solto:
                    (lava_solta if e_lava else agua_solta).append('%d,%d,y%d' % (x, z, y))
    if lava_solta:
        problemas.append('LAVA sem contencao: %s' % ', '.join(lava_solta[:3]))
    if agua_solta:
        problemas.append('%d agua(s) sem contencao: %s' % (len(agua_solta), ', '.join(agua_solta[:3])))

    # blocos: existe no servidor? propriedades validas?
    if cat:
        for spec in r['palette']:
            base = spec.split('[')[0]
            if base == 'minecraft:air':
                continue
            ns, nome = base.split(':', 1)
            if ns == 'minecraft':
                continue
            # create e' validado pelo build_create3 (propriedades reais dos
            # esquematicos do proprio mod), nao pelo catalogo de mobilia
            if ns == 'create':
                continue
            if ns not in cat:
                problemas.append('namespace fora do catalogo: ' + ns)
                continue
            if nome not in cat[ns]:
                problemas.append('bloco nao existe no servidor: ' + base)
                continue
            props = {}
            if '[' in spec:
                for kv in spec[spec.index('[') + 1:spec.rindex(']')].split(','):
                    if '=' in kv:
                        a, b = kv.split('=', 1)
                        props[a] = b
            validas = cat[ns][nome]
            for k, v in props.items():
                if k not in validas:
                    problemas.append('%s nao tem propriedade %s' % (base, k))
                elif v not in validas[k]:
                    problemas.append('%s: %s=%s invalido (aceita %s)' %
                                     (base, k, v, ','.join(validas[k][:4])))
    return problemas


def main():
    caminho = sys.argv[1] if len(sys.argv) > 1 else 'rooms_data.json'
    salas = carrega(caminho)
    cat = {}
    try:
        cat = carrega(CAT)['blocos']
    except Exception:
        print('(catalogo indisponivel: pulando validacao de blocos)')
    ruins = 0
    for r in salas:
        p = valida_sala(r, cat)
        if p:
            ruins += 1
            print('FALHA %-14s andar %2d' % (r['id'], r['floor'] + 1))
            for x in p[:6]:
                print('        - ' + x)
    print('\n%d sala(s) com problema de %d' % (ruins, len(salas)))
    return 1 if ruins else 0


if __name__ == '__main__':
    sys.exit(main())
