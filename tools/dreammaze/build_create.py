"""As 3 salas do 4o andar com farms de Create.

Geometria tirada dos esquematicos do proprio Create (assets/create/ponder/*.nbt):
  crushing_wheel.nbt  -> par de rodas + controlador + funil de entrada
  water_wheel.nbt     -> roda d'agua com canal e eixo
  millstone.nbt       -> moinho sobre casing + funil de saida + engrenagem
  harvester.nbt       -> colheitadeira em chassis sobre a lavoura
  mechanical_press/pressing.nbt -> prensa sobre esteira com deposit
  fan/processing.nbt  -> ventilador com agua (lavagem)
Todos os estados sao conferidos contra assets/create/blockstates/*.json.
"""
import io
import json
import zipfile

from room_lib4 import Sala, monta

JAR = ('C:/Users/lucas/curseforge/minecraft/Instances/Ato 2 - Entre Monstros e '
       'Máquinas Official/mods/create-1.21.1-6.0.10.jar')

# ------------------------------------------------------------------ validacao
_z = None


def _blockstates():
    global _z
    if _z is None:
        _z = zipfile.ZipFile(JAR)
    return _z


PROPS = {}


def _varre_ponder():
    """Propriedades REAIS de cada bloco, lidas dos proprios esquematicos do Create."""
    global _z
    z = _blockstates()
    import gzip
    from create_nbt import le_nbt, spec as _spec
    for nome in z.namelist():
        if not (nome.startswith('assets/create/ponder/') and nome.endswith('.nbt')):
            continue
        raw = z.read(nome)
        if raw[:2] == bytes([31, 139]):
            raw = gzip.decompress(raw)
        try:
            d = le_nbt(raw)
        except Exception:
            continue
        for entrada in d.get('palette') or []:
            n = entrada.get('Name') or ''
            if not n.startswith('create:'):
                continue
            props = entrada.get('Properties') or {}
            PROPS.setdefault(n, {})
            for k, v in props.items():
                PROPS[n].setdefault(k, v)


def valida(spec):
    """Completa/valida 'create:block[a=b]' com as propriedades reais do bloco."""
    if not spec.startswith('create:'):
        return spec
    nome = spec.split('[')[0]
    props = {}
    if '[' in spec:
        for kv in spec[spec.index('[') + 1:spec.rindex(']')].split(','):
            k, v = kv.split('=')
            props[k] = v
    arq = 'assets/create/blockstates/%s.json' % nome.split(':')[1]
    z = _blockstates()
    if arq not in z.namelist():
        raise ValueError('bloco create inexistente: ' + nome)
    padrao = dict(PROPS.get(nome, {}))
    if not padrao:
        # bloco sem esquematico: pega as propriedades do blockstate (primeira variante)
        d = json.loads(z.read(arq))
        chaves = list((d.get('variants') or {}).keys())
        if chaves and chaves[0]:
            for kv in chaves[0].split(','):
                k, v = kv.split('=')
                padrao[k] = v
    for k, v in padrao.items():
        props.setdefault(k, v)
    # confere que as propriedades pedidas existem mesmo
    for k in props:
        if k not in padrao:
            raise ValueError('%s nao tem propriedade %s (tem: %s)' % (nome, k, ', '.join(padrao)))
    d = json.loads(z.read(arq))
    chaves = list((d.get('variants') or {}).keys())
    if props and chaves:
        ok = False
        for k in chaves:
            tem = {}
            if k:
                for kv in k.split(','):
                    a, b = kv.split('=')
                    tem[a] = b
            if all(props.get(a) == b for a, b in tem.items()):
                ok = True
                break
        if not ok:
            raise ValueError('estado invalido: %s (variantes: %s)' % (spec, ' | '.join(chaves[:3])))
    if not props:
        return nome
    return nome + '[' + ','.join('%s=%s' % (k, props[k]) for k in sorted(props)) + ']'


def completa(sala):
    """Passa a sala toda pelo validador (completa waterlogged etc)."""
    for lista in (sala.chao, sala.parede_p):
        for i, item in enumerate(lista):
            x, y, z, spec = item
            lista[i] = (x, y, z, valida(spec))


# ------------------------------------------------------------------- pecinhas
def esteira(s, x, y, z, n, facing='east'):
    """n blocos de esteira com start/pulley/end corretos."""
    for i in range(n):
        if i == 0:
            part = 'start'
        elif i == n - 1:
            part = 'end'
        elif i == n // 2:
            part = 'pulley'
        else:
            part = 'middle'
        s.m(x + i, z, 'create:belt[casing=false,facing=%s,part=%s,slope=horizontal]' % (facing, part), y=y)


def eixo(s, x, y, z, n, axis='x'):
    for i in range(n):
        if axis == 'x':
            s.m(x + i, z, 'create:shaft[axis=x,waterlogged=false]', y=y)
        elif axis == 'z':
            s.m(x, z + i, 'create:shaft[axis=z,waterlogged=false]', y=y)
        else:
            s.m(x, z, 'create:shaft[axis=y,waterlogged=false]', y=y + i)


def crusher(s, x, y, z):
    """Par de rodas + controlador + funil em cima (igual ao ponder)."""
    s.m(x - 1, z, 'create:crushing_wheel[axis=z]', y=y)
    s.m(x, z, 'create:crushing_wheel_controller[facing=down,valid=true]', y=y)
    s.m(x + 1, z, 'create:crushing_wheel[axis=z]', y=y)
    s.m(x - 1, z, 'create:large_cogwheel[axis=z,waterlogged=false]', y=y - 1)
    s.m(x + 1, z, 'create:large_cogwheel[axis=z,waterlogged=false]', y=y - 1)
    s.m(x, z, 'create:andesite_funnel[extracting=false,facing=up,powered=false]', y=y + 1)
    s.m(x, z, 'create:andesite_casing', y=y - 2)
    s.m(x, z, 'create:shaft[axis=y,waterlogged=false]', y=y + 2)


def prensa(s, x, y, z):
    """Prensa sobre deposit, com esteira e baú (pressing.nbt)."""
    s.m(x, z, 'create:andesite_casing', y=y)
    s.m(x, z, 'create:depot', y=y + 1)
    s.m(x, z, 'create:mechanical_press[facing=north]', y=y + 3)
    s.m(x, z, 'create:cogwheel[axis=z,waterlogged=false]', y=y + 2)
    s.m(x, z - 1, 'create:cogwheel[axis=z,waterlogged=false]', y=y + 4)
    s.m(x, z - 1, 'create:shaft[axis=z,waterlogged=false]', y=y + 3)
    s.m(x, z + 1, 'create:andesite_belt_funnel[facing=north,powered=false,shape=pushing]', y=y + 1)
    s.m(x, z + 2, 'minecraft:chest[facing=south,type=single,waterlogged=false]', y=y)


def roda_dagua(s, x, y, z):
    """Roda grande num canal de agua, eixo para fora."""
    for dz in (-1, 0, 1):
        s.m(x, z + dz, 'minecraft:water[level=0]', y=y - 1)
        s.m(x, z + dz, 'minecraft:stone_brick_wall[up=true,waterlogged=false]', y=y - 2)
    s.m(x, z, 'create:water_wheel[facing=west]', y=y)
    s.m(x, z - 1, 'create:shaft[axis=x,waterlogged=false]', y=y)
    s.m(x, z + 1, 'create:large_cogwheel[axis=y,waterlogged=false]', y=y + 1)


def ventilador_lavagem(s, x, y, z):
    """Ventilador soprando pela agua, com deposit na frente.

    A agua fica UM bloco acima do chao, entao precisa de apoio solido em
    (x-1, y) -- sem isso ela flutua e o auditor (com razao) reprova.
    """
    s.m(x, z, 'create:encased_fan[facing=west]', y=y)
    s.m(x, z, 'create:encased_fan[facing=west]', y=y + 1)
    s.m(x - 1, z, 'minecraft:stone_bricks', y=y)
    s.m(x - 1, z, 'minecraft:water[level=0]', y=y + 1)
    s.m(x - 2, z, 'create:depot', y=y)
    s.m(x + 1, z, 'create:cogwheel[axis=x,waterlogged=false]', y=y)
    s.m(x + 1, z, 'create:large_cogwheel[axis=x,waterlogged=false]', y=y + 1)


def moinho(s, x, y, z):
    """Moinho sobre casing com funil de saida (millstone.nbt)."""
    s.m(x, z, 'create:andesite_casing', y=y)
    s.m(x, z, 'create:millstone', y=y + 1)
    s.m(x, z - 1, 'create:andesite_belt_funnel[facing=west,powered=false,shape=retracted]', y=y + 1)
    s.m(x + 1, z, 'create:cogwheel[axis=y,waterlogged=false]', y=y + 1)


def misturador(s, x, y, z):
    s.m(x, z, 'create:blaze_burner[blaze=smouldering]', y=y)
    s.m(x, z, 'create:basin[facing=north]', y=y + 1)
    s.m(x, z, 'create:mechanical_mixer', y=y + 2)
    s.m(x, z, 'create:shaft[axis=y,waterlogged=false]', y=y + 3)
    s.m(x + 1, z, 'create:cogwheel[axis=x,waterlogged=false]', y=y + 3)





def fecha_canais(s):
    """Mura todo fluido em y=1 que tenha vizinho vazio.

    Roda DEPOIS de todas as pecas: assim nao disputa celula com maquina, bau
    ou canteiro (o que fazia o monta descartar peca). Vizinho ja ocupado conta
    como contencao; antecamara nunca e' murada.
    """
    ocupado = set((x, y, z) for (x, y, z, _) in s.chao)
    ocupado |= set((x, y, z) for (x, y, z, _) in s.parede_p)
    fluidos = [(x, y, z) for (x, y, z, sp) in s.chao
               if 'water[level=0]' in sp or 'lava[level=0]' in sp]
    dentro = set((x, z) for (x, y, z) in fluidos)
    for (x, y, z) in fluidos:
        for ax, az in ((x + 1, z), (x - 1, z), (x, z + 1), (x, z - 1)):
            if (ax, az) in dentro:
                continue
            if ax <= 4 or ax >= 19 or az <= 4 or az >= 19:
                continue
            if (ax, y, az) in ocupado:
                continue
            s.m(ax, az, 'minecraft:stone_bricks', y=y)
            ocupado.add((ax, y, az))
            # muro acima do chao precisa de coluna ate y=1 (senao flutua)
            for yy in range(1, y):
                if (ax, yy, az) not in ocupado:
                    s.m(ax, az, 'minecraft:stone_bricks', y=yy)
                    ocupado.add((ax, yy, az))


# --------------------------------------------------------------------- salas
SALAS = []


def nova(*a, **kw):
    s = Sala(*a, **kw)
    SALAS.append(s)
    return s


PISO = 'minecraft:deepslate_tiles'
PISO2 = 'minecraft:polished_deepslate'
PAREDE = 'minecraft:deepslate_bricks'
FILETE = 'minecraft:polished_deepslate'
BARRIL = 'minecraft:barrel[facing=up,open=false]'
CAIXA = 'minecraft:chest[facing=south,type=single,waterlogged=false]'
LOOT = {'minecraft:chest': 'dreammaze:chests/mineracao',
        'minecraft:barrel': 'dreammaze:chests/mineracao'}

# 1) FERRARIA — cobble -> britador -> lavagem -> saida  (miolo x 5..18)
s = nova('ferraria', 3, mecanico=True, piso=PISO, piso2=PISO2, parede=PAREDE, filete=FILETE,
         teto='minecraft:polished_deepslate', altura=14, loot=LOOT)
# gerador de cobblestone: pedra + lava + agua no nivel do chao
s.m(6, 6, 'minecraft:stone', y=1); s.m(7, 6, 'minecraft:stone', y=1); s.m(8, 6, 'minecraft:stone', y=1)
s.m(5, 7, 'minecraft:stone', y=1)
s.m(6, 7, 'minecraft:lava[level=0]', y=1); s.m(7, 7, 'minecraft:stone', y=1); s.m(8, 7, 'minecraft:water[level=0]', y=1)
s.m(9, 7, 'minecraft:stone', y=1)
s.m(6, 8, 'minecraft:stone', y=1); s.m(7, 8, 'minecraft:cobblestone', y=1); s.m(8, 8, 'minecraft:stone', y=1)
# broca em cima do cobblestone
s.m(7, 8, 'create:mechanical_drill[facing=down,waterlogged=false]', y=2)
s.m(7, 8, 'create:andesite_casing', y=3)
s.m(7, 8, 'create:cogwheel[axis=x,waterlogged=false]', y=4)
s.m(8, 8, 'create:shaft[axis=x,waterlogged=false]', y=4)
# esteira do gerador ate o britador (no chao)
esteira(s, 9, 1, 8, 3, 'east')
eixo(s, 6, 1, 5, 12, 'x')
s.m(18, 5, 'create:cogwheel[axis=y,waterlogged=false]', y=2)
crusher(s, 13, 3, 8)
# esteira de saida + lavagem
esteira(s, 12, 1, 10, 3, 'east')
ventilador_lavagem(s, 17, 1, 10)
# prensa + cofre de saida
prensa(s, 9, 1, 13)
s.m(10, 15, 'create:item_vault[axis=x,large=false]', y=1)
s.m(11, 15, 'create:item_vault[axis=x,large=false]', y=1)
# energia: roda d'agua no canal do canto sudoeste
roda_dagua(s, 6, 2, 16)
eixo(s, 8, 2, 16, 4, 'x')
s.m(12, 17, 'create:gearbox[axis=y]', y=1)
s.m(12, 17, 'create:large_cogwheel[axis=y,waterlogged=false]', y=2)
s.m(17, 17, CAIXA); s.m(16, 17, BARRIL)

# 2) MOENDA — roda grande, moinho, misturador, tanque
s = nova('moenda', 3, mecanico=True, piso=PISO, piso2=PISO2, parede=PAREDE, filete=FILETE,
         teto='minecraft:polished_deepslate', altura=14, loot=LOOT)
# canal de agua + roda grande (3 de comprimento, eixo x)
for dx in range(3):
    s.m(7 + dx, 6, 'create:large_water_wheel[axis=x,extension=true]', y=2)
eixo(s, 6, 1, 5, 6, 'x')
s.m(5, 5, 'create:cogwheel[axis=y,waterlogged=false]', y=1)
# linha de eixo ate as maquinas, sempre sobre casing
for x in range(6, 13):
    s.m(x, 9, 'create:andesite_casing', y=1)
for x in range(7, 13):
    s.m(x, 9, 'create:shaft[axis=x,waterlogged=false]', y=2)
s.m(6, 9, 'create:gearbox[axis=y]', y=2)
s.m(6, 9, 'create:large_cogwheel[axis=y,waterlogged=false]', y=3)
# moinho + esteira de entrada
moinho(s, 12, 1, 12)
esteira(s, 7, 1, 12, 4, 'east')
s.m(7, 12, 'create:andesite_belt_funnel[facing=east,powered=false,shape=retracted]', y=2)
# prensa + misturador + tanque
prensa(s, 15, 1, 12)
misturador(s, 15, 1, 16)
s.m(10, 16, 'create:fluid_tank[bottom=false,shape=plain,top=false]', y=1)
s.m(10, 17, 'create:fluid_tank[bottom=false,shape=plain,top=true]', y=2)
s.m(11, 16, 'create:basin[facing=north]', y=1)
s.m(17, 17, CAIXA); s.m(8, 17, BARRIL)

# 3) LAVOURA — plantacao + colheitadeira + serraria
s = nova('lavoura', 3, mecanico=True, piso='minecraft:coarse_dirt', piso2='minecraft:packed_mud',
         parede=PAREDE, filete=FILETE, teto='minecraft:polished_deepslate',
         altura=14, loot=LOOT)
# canteiros com canal de agua em cruz
for z in range(9, 16):
    for x in range(7, 16):
        if x == 11 or z == 11:
            continue
        s.m(x, z, 'minecraft:farmland[moisture=7]', y=1)
        if (x + z) % 3 == 0:
            s.m(x, z, 'minecraft:wheat[age=7]', y=2)
        elif (x + z) % 3 == 1:
            s.m(x, z, 'minecraft:carrots[age=7]', y=2)
        else:
            s.m(x, z, 'minecraft:potatoes[age=7]', y=2)
# colheitadeira sobre chassis, na borda sul do canteiro
for x in range(6, 12):
    s.m(x, 17, 'create:linear_chassis[axis=y,sticky_bottom=false,sticky_top=false]', y=1)
for x in range(6, 10):
    s.m(x, 17, 'create:mechanical_harvester[facing=north]', y=2)
s.m(5, 17, 'create:mechanical_bearing[facing=up]', y=1)
s.m(12, 17, 'minecraft:chest[facing=west,type=single,waterlogged=false]', y=1)
# serraria: casing + serra + deployer + toras
s.m(16, 5, 'create:andesite_casing', y=1)
s.m(16, 5, 'create:mechanical_saw[axis_along_first=false,facing=down,flipped=false]', y=2)
s.m(16, 5, 'create:shaft[axis=y,waterlogged=false]', y=3)
s.m(15, 5, 'create:deployer[axis_along_first=false,facing=down]', y=2)
s.m(15, 5, 'create:andesite_casing', y=1)
s.m(16, 6, 'minecraft:oak_log[axis=y]', y=1)
s.m(16, 6, 'minecraft:oak_log[axis=y]', y=2)
s.m(16, 7, 'minecraft:oak_log[axis=y]', y=1)
s.m(14, 7, 'create:depot', y=1)
s.m(17, 17, CAIXA); s.m(17, 16, BARRIL)

# ------------------------------------------------------------------ serializa
if __name__ == '__main__':
    _varre_ponder()
    print('propriedades lidas de %d blocos do Create' % len(PROPS))
    erros = 0
    novos = []
    for s in SALAS:
        try:
            fecha_canais(s)
            completa(s)
            for (x, y, z, spec) in s.chao + [(a, b, c, d) for (a, b, c, d) in
                                            [(p[0], p[1], p[2], p[3]) for p in s.parede_p]] + \
                                         [(x, sala_y, z, sp) for (x, z, sp) in [] for sala_y in [0]]:
                if spec.startswith('create:'):
                    valida(spec)
        except ValueError as e:
            print('  ERRO em %s: %s' % (s.id, e))
            erros += 1
            continue
        d = monta(s)
        novos.append(d)
        if d['descartados']:
            print('  DESCARTE em %s: %s' % (s.id, '; '.join(d['descartados'][:4])))
            erros += 1
        print('  %-10s andar %2d  %5d solidos  %3d props  %s' %
              (d['id'], d['floor'] + 1, d['solid'],
               len(s.chao) + len(s.parede_p), 'ok' if not d['descartados'] else 'FALHA'))
    if erros:
        raise SystemExit('%d sala(s) com estado de bloco invalido' % erros)

    dados = json.load(io.open('rooms_data.json', encoding='utf-8'))
    ids = {d['id'] for d in novos} | {'maquinas', 'servidores', 'quimico'}
    dados = [d for d in dados if d['id'] not in ids]
    dados.extend(novos)
    dados.sort(key=lambda d: (d['floor'], d['id']))
    io.open('rooms_data.json', 'w', encoding='utf-8', newline='\n').write(
        json.dumps(dados, ensure_ascii=False, indent=1))
    if erros:
        raise SystemExit('ERRO: %d sala(s) com estado invalido' % erros)
    print('%d salas no total' % len(dados))
