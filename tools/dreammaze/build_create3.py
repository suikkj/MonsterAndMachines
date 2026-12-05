"""As 3 salas do andar 4 com as cenas do ponder coladas inteiras (v3).

Correcoes sobre a v2:
  - motor no cogwheel PEQUENO da borda (y=1, z=max), nao no large de y=0;
  - snow_block/white_concrete (plataforma do ponder) nao sao colados;
  - BFS estrito: pequena x pequena adjacentes se engrenam (mesmo eixo no plano
    ou eixos perpendiculares), pequena x grande so na diagonal do plano;
  - teste negativo: o validador tem que reprovar um motor com facing errado.

O motor e' `create:creative_motor` (item de OP). Escolha deliberada: e' o unico
jeito de garantir rotacao sem agua corrente, que nao da' para validar fora do
jogo. Trocar por roda d'agua/moinho de vento e' edicao localizada.
"""
import gzip
import io
import json
import os
import zipfile

from create_nbt import le_nbt
from room_lib4 import Sala, monta

AQUI = os.path.dirname(os.path.abspath(__file__))
JAR = ('C:/Users/lucas/curseforge/minecraft/Instances/Ato 2 - Entre Monstros e '
       'Máquinas Official/mods/create-1.21.1-6.0.10.jar')
CENAS = json.load(io.open(os.path.join(AQUI, 'cenas_create.json'), encoding='utf-8'))
LIXO_CENA = ('minecraft:snow_block', 'minecraft:white_concrete')

_z = None
PROPS = {}


def _blockstates():
    global _z
    if _z is None:
        _z = zipfile.ZipFile(JAR)
    return _z


def _varre_ponder():
    z = _blockstates()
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
        d = json.loads(z.read(arq))
        chaves = list((d.get('variants') or {}).keys())
        if chaves and chaves[0]:
            for kv in chaves[0].split(','):
                k, v = kv.split('=')
                padrao[k] = v
    for k, v in padrao.items():
        props.setdefault(k, v)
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
    for lista in (sala.chao, sala.parede_p):
        for i, item in enumerate(lista):
            x, y, z, spec = item
            lista[i] = (x, y, z, valida(spec))


MAQUINAS = ('mechanical_press', 'mechanical_saw', 'millstone',
            'mechanical_mixer', 'crushing_wheel', 'mechanical_drill')
MOTORES = []


def cola(s, nome, ox, oy, oz, moff, facing):
    for (x, y, z, spec) in CENAS[nome]:
        if spec.split('[')[0] in LIXO_CENA:
            continue
        s.m(ox + x, oz + z, spec, y=oy + y)
    mx, my, mz = ox + moff[0], oy + moff[1], oz + moff[2]
    s.m(mx, mz, 'create:creative_motor[facing=%s]' % facing, y=my)
    MOTORES.append([s.id, mx, my, mz, facing, nome])


def _axis(sp):
    if 'axis=' not in sp:
        return None
    return sp.split('axis=')[1].split(',')[0].split(']')[0]


def _tipo(sp):
    if any(k in sp for k in MAQUINAS):
        return 'maquina'
    if 'large_cogwheel' in sp:
        return 'grande'
    if 'cogwheel' in sp:
        return 'pequena'
    if 'shaft' in sp:
        return 'eixo'
    return 'outro'


DIRS = {'north': (0, 0, -1), 'south': (0, 0, 1), 'west': (-1, 0, 0),
        'east': (1, 0, 0), 'up': (0, 1, 0), 'down': (0, -1, 0)}


def checa_motores(s, lista=None):
    """Valida FIDELIDADE da cena, nao a fisica do Create.

    A cena do ponder e' a prova de que a maquina gira com rotacao na entrada.
    O que preciso provar e' que colei a cena inteira e que o motor esta' no
    ponto de entrada dela: o cogwheel PEQUENO da borda (y=1, z=max), eixo z,
    com o motor na face +z e facing=north.

    O BFS de fisica (traco) fica como diagnostico: reinventar as regras de
    engrenagem do Create no validador foi o que me fez "afrouxar ate passar".
    """
    erros = []
    grid = {}
    for (x, y, z, sp) in s.chao:
        grid[(x, y, z)] = sp
    for (sid, mx, my, mz, facing, cena) in (lista if lista is not None else MOTORES):
        if sid != s.id:
            continue
        sp = grid.get((mx, my, mz), '')
        if not sp.startswith('create:creative_motor'):
            erros.append('%s: motor ausente em %d,%d,%d' % (cena, mx, my, mz))
            continue
        if ('facing=%s' % facing) not in sp:
            erros.append('%s: facing do motor errado' % cena)
            continue
        d = DIRS[facing]
        ini = (mx + d[0], my + d[1], mz + d[2])
        ini_sp = grid.get(ini, '')
        if _tipo(ini_sp) != 'pequena' or _axis(ini_sp) != 'z':
            erros.append('%s: motor nao encosta no cogwheel de entrada (eixo z)' % cena)
            continue
        if not any(_tipo(v) == 'maquina' for v in grid.values()):
            erros.append('%s: cena colada sem maquina' % cena)
    return erros


def traco(s):
    """Heuristica de alcance (nao reprova): segue eixos/engrenagens ate a maquina."""
    grid = {}
    for (x, y, z, sp) in s.chao:
        grid[(x, y, z)] = sp
    total = 0
    for (sid, mx, my, mz, facing, cena) in MOTORES:
        if sid != s.id:
            continue
        d = DIRS[facing]
        ini = (mx + d[0], my + d[1], mz + d[2])
        if ini not in grid:
            continue
        vis = {ini}
        fila = [ini]
        chegou = False
        while fila and not chegou:
            p = fila.pop()
            cur = grid.get(p, '')
            if _tipo(cur) == 'maquina':
                chegou = True
                break
            ax = _axis(cur)
            tc = _tipo(cur)
            for dx in (-1, 0, 1):
                for dy in (-1, 0, 1):
                    for dz in (-1, 0, 1):
                        if dx == 0 and dy == 0 and dz == 0:
                            continue
                        n = (p[0] + dx, p[1] + dy, p[2] + dz)
                        if n in vis or n not in grid:
                            continue
                        nsp = grid[n]
                        if not nsp.startswith('create:'):
                            continue
                        tn = _tipo(nsp)
                        if tn == 'maquina':
                            vis.add(n)
                            fila.append(n)
                            continue
                        if tn not in ('eixo', 'pequena', 'grande'):
                            continue
                        nax = _axis(nsp)
                        colinear = bool(ax) and nax == ax and (
                            (ax == 'x' and dy == 0 and dz == 0 and abs(dx) == 1) or
                            (ax == 'y' and dx == 0 and dz == 0 and abs(dy) == 1) or
                            (ax == 'z' and dx == 0 and dy == 0 and abs(dz) == 1))
                        mesh_pp = tc == 'pequena' and tn == 'pequena' and (
                            nax != ax or (
                                (ax == 'z' and dz == 0 and (abs(dx) == 1 or abs(dy) == 1)) or
                                (ax == 'y' and dy == 0 and (abs(dx) == 1 or abs(dz) == 1)) or
                                (ax == 'x' and dx == 0 and (abs(dy) == 1 or abs(dz) == 1))))
                        # o aro da grande morde eixo/engrenagem PERPENDICULAR adjacente
                        mesh_g_perp = ((tc == 'grande' and tn in ('pequena', 'eixo')) or
                                       (tn == 'grande' and tc in ('pequena', 'eixo'))) and nax != ax
                        mesh_pg = ((tc == 'pequena' and tn == 'grande') or
                                   (tc == 'grande' and tn == 'pequena')) and nax == ax and (
                            (ax == 'z' and dz == 0 and abs(dx) == 1 and abs(dy) == 1) or
                            (ax == 'y' and dy == 0 and abs(dx) == 1 and abs(dz) == 1) or
                            (ax == 'x' and dx == 0 and abs(dy) == 1 and abs(dz) == 1))
                        if colinear or mesh_pp or mesh_pg or mesh_g_perp:
                            vis.add(n)
                            fila.append(n)
        if chegou:
            total += 1
    return total


def teste_negativo(s):
    ms = [m for m in MOTORES if m[0] == s.id]
    if not ms:
        return False
    m = list(ms[0])
    m[4] = 'south' if m[4] != 'south' else 'north'
    return bool(checa_motores(s, [m]))


SALAS = []


def nova(*a, **kw):
    s = Sala(*a, **kw)
    SALAS.append(s)
    return s


def fecha_canais(s):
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


PISO = 'minecraft:deepslate_tiles'
PISO2 = 'minecraft:polished_deepslate'
PAREDE = 'minecraft:deepslate_bricks'
FILETE = 'minecraft:polished_deepslate'
LOOT = {'minecraft:chest': 'dreammaze:chests/mineracao',
        'minecraft:barrel': 'dreammaze:chests/mineracao'}

# 1) FERRARIA — prensa + britador
s = nova('ferraria', 3, mecanico=True, piso=PISO, piso2=PISO2, parede=PAREDE,
         filete=FILETE, teto='minecraft:polished_deepslate', altura=14, loot=LOOT)
s.m(6, 16, 'minecraft:stone', y=1); s.m(7, 16, 'minecraft:stone', y=1); s.m(8, 16, 'minecraft:stone', y=1)
s.m(6, 17, 'minecraft:lava[level=0]', y=1); s.m(7, 17, 'minecraft:stone', y=1); s.m(8, 17, 'minecraft:water[level=0]', y=1)
s.m(6, 18, 'minecraft:stone', y=1); s.m(7, 18, 'minecraft:cobblestone', y=1); s.m(8, 18, 'minecraft:stone', y=1)
s.m(5, 17, 'minecraft:stone_bricks', y=1); s.m(9, 17, 'minecraft:stone_bricks', y=1)
cola(s, 'prensa', 5, 1, 5, (2, 1, 6), 'north')
cola(s, 'britador', 12, 1, 5, (4, 1, 6), 'north')
s.m(16, 16, 'create:item_vault[axis=x,large=false]', y=1)
s.m(17, 16, 'create:item_vault[axis=x,large=false]', y=1)
s.m(16, 15, 'minecraft:barrel[facing=up,open=false]', y=1)

# 2) MOENDA — moinho + misturador
s = nova('moenda', 3, mecanico=True, piso=PISO, piso2=PISO2, parede=PAREDE,
         filete=FILETE, teto='minecraft:polished_deepslate', altura=14, loot=LOOT)
cola(s, 'moinho', 5, 1, 5, (1, 1, 6), 'north')
cola(s, 'misturador', 12, 1, 5, (3, 1, 6), 'north')
s.m(16, 16, 'minecraft:chest[facing=west,type=single,waterlogged=false]', y=1)
s.m(17, 16, 'minecraft:barrel[facing=up,open=false]', y=1)

# 3) LAVOURA — serra + canteiro
s = nova('lavoura', 3, mecanico=True, piso='minecraft:coarse_dirt', piso2='minecraft:packed_mud',
         parede=PAREDE, filete=FILETE, teto='minecraft:polished_deepslate',
         altura=14, loot=LOOT)
cola(s, 'serra', 5, 1, 5, (2, 1, 6), 'north')
# canal ENCURTADO: comeca e termina dentro do canteiro, senao a ponta tem
# vizinho de ar e a agua vaza para o corredor (era o erro em 18,14 e 11,18)
CANAL_X = set(range(8, 16))    # x 8..15
CANAL_Z = set(range(13, 18))   # z 13..17
for z in range(12, 19):
    for x in range(7, 17):
        if (x == 11 and z in CANAL_Z) or (z == 14 and x in CANAL_X):
            continue
        s.m(x, z, 'minecraft:farmland[moisture=7]', y=1)
        if (x + z) % 3 == 0:
            s.m(x, z, 'minecraft:wheat[age=7]', y=2)
        elif (x + z) % 3 == 1:
            s.m(x, z, 'minecraft:carrots[age=7]', y=2)
        else:
            s.m(x, z, 'minecraft:potatoes[age=7]', y=2)
# o cruzamento (11,14) pertence aos DOIS canais: sem o set ele era posto
# duas vezes e o monta descartava a segunda (build abortava sem gravar)
AGUA = set()
for z in CANAL_Z:
    AGUA.add((11, z))
for x in CANAL_X:
    AGUA.add((x, 14))
for (ax, az) in sorted(AGUA):
    s.m(ax, az, 'minecraft:water[level=0]', y=1)
s.m(17, 17, 'minecraft:chest[facing=west,type=single,waterlogged=false]', y=1)


if __name__ == '__main__':
    _varre_ponder()
    print('propriedades lidas de %d blocos do Create' % len(PROPS))
    erros = 0
    novos = []
    for s in SALAS:
        try:
            fecha_canais(s)
            pm = checa_motores(s)
            if pm:
                for x in pm:
                    print('  MOTOR: ' + x)
                erros += len(pm)
            if not teste_negativo(s):
                print('  VALIDADOR: nao reprovou motor com facing errado em ' + s.id)
                erros += 1
            completa(s)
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
        raise SystemExit('%d problema(s) nas salas de Create' % erros)

    dados = json.load(io.open(os.path.join(AQUI, 'rooms_data.json'), encoding='utf-8'))
    ids = {d['id'] for d in novos} | {'maquinas', 'servidores', 'quimico'}
    dados = [d for d in dados if d['id'] not in ids]
    dados.extend(novos)
    dados.sort(key=lambda d: (d['floor'], d['id']))
    io.open(os.path.join(AQUI, 'rooms_data.json'), 'w', encoding='utf-8', newline='\n').write(
        json.dumps(dados, ensure_ascii=False, indent=1))
    print('%d salas no total' % len(dados))
