"""As 3 salas do andar 4 com as cenas do ponder coladas inteiras.

Por que refazer: a versao anterior montava a cadeia cinetica na mao (roda
d'agua, esteira, eixos espalhados) e ela nao fechava. O ponder do proprio
Create traz maquinas que funcionam; aqui a cena e' colada bloco a bloco e o
unico bloco inventado e' o motor, encostado no cogwheel grande da BORDA da
cena (o ponto por onde o Create injeta rotacao nos esquematicos).

O motor e' `create:creative_motor` (item de OP). Foi escolha deliberada: e' o
unico jeito de garantir rotacao sem agua corrente, que nao da' para validar
fora do jogo. Trocar por roda d'agua/moinho de vento e' uma edicao localizada.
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

# ---------------------------------------------------------------- validacao
_z = None
PROPS = {}


def _blockstates():
    global _z
    if _z is None:
        _z = zipfile.ZipFile(JAR)
    return _z


def _varre_ponder():
    """Propriedades REAIS de cada bloco, lidas dos esquematicos do Create."""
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


# ------------------------------------------------------------------ motores
MAQUINAS = ('mechanical_press', 'mechanical_saw', 'millstone',
            'mechanical_mixer', 'crushing_wheel', 'mechanical_drill')
MOTORES = []


def cola(s, nome, ox, oy, oz, moff, facing):
    """Cola a cena do ponder e poe o motor na borda, no eixo de entrada."""
    for (x, y, z, spec) in CENAS[nome]:
        s.m(ox + x, oz + z, spec, y=oy + y)
    mx, my, mz = ox + moff[0], oy + moff[1], oz + moff[2]
    s.m(mx, mz, 'create:creative_motor[facing=%s]' % facing, y=my)
    MOTORES.append([s.id, mx, my, mz, facing, nome])


def _axis(sp):
    if 'axis=' not in sp:
        return None
    return sp.split('axis=')[1].split(',')[0].split(']')[0]


def _eixo(sp):
    return ('shaft' in sp) or ('cogwheel' in sp)


def checa_motores(s):
    """Segue a cadeia do motor ate a maquina; falha se nao chegar."""
    erros = []
    grid = {}
    for (x, y, z, sp) in s.chao:
        grid[(x, y, z)] = sp
    dirs = {'north': (0, 0, -1), 'south': (0, 0, 1), 'west': (-1, 0, 0),
            'east': (1, 0, 0), 'up': (0, 1, 0), 'down': (0, -1, 0)}
    for (sid, mx, my, mz, facing, cena) in MOTORES:
        if sid != s.id:
            continue
        sp = grid.get((mx, my, mz), '')
        if not sp.startswith('create:creative_motor'):
            erros.append('%s: motor ausente em %d,%d,%d' % (cena, mx, my, mz))
            continue
        if ('facing=%s' % facing) not in sp:
            erros.append('%s: facing do motor errado' % cena)
            continue
        d = dirs[facing]
        ini = (mx + d[0], my + d[1], mz + d[2])
        if ini not in grid:
            erros.append('%s: motor nao encosta em nada' % cena)
            continue
        vis = {ini}
        fila = [ini]
        chegou = False
        while fila and not chegou:
            p = fila.pop()
            cur = grid.get(p, '')
            if any(k in cur for k in MAQUINAS):
                chegou = True
                break
            ax = _axis(cur)
            # 26 vizinhos: engrenagem grande engrena com a pequena na DIAGONAL.
            # So 6 vizinhos dava falso negativo em todas as cenas do ponder.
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
                        if any(k in nsp for k in MAQUINAS):
                            vis.add(n)
                            fila.append(n)
                            continue
                        if not (_eixo(cur) and _eixo(nsp)):
                            continue
                        nax = _axis(nsp)
                        colinear = bool(ax) and nax == ax and (
                            (ax == 'x' and dy == 0 and dz == 0 and abs(dx) == 1) or
                            (ax == 'y' and dx == 0 and dz == 0 and abs(dy) == 1) or
                            (ax == 'z' and dx == 0 and dy == 0 and abs(dz) == 1))
                        engrena = ('cogwheel' in cur) and ('cogwheel' in nsp)
                        if colinear or engrena:
                            vis.add(n)
                            fila.append(n)
        if not chegou:
            erros.append('%s: motor nao alcanca a maquina' % cena)
    return erros


# --------------------------------------------------------------------- salas
SALAS = []


def nova(*a, **kw):
    s = Sala(*a, **kw)
    SALAS.append(s)
    return s


def fecha_canais(s):
    """Mura todo fluido em y=1 que tenha vizinho vazio (roda DEPOIS das pecas)."""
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
cola(s, 'prensa', 5, 1, 5, (3, 0, 6), 'north')
cola(s, 'britador', 12, 1, 5, (1, 0, 6), 'north')
s.m(16, 16, 'create:item_vault[axis=x,large=false]', y=1)
s.m(17, 16, 'create:item_vault[axis=x,large=false]', y=1)
s.m(16, 15, 'minecraft:barrel[facing=up,open=false]', y=1)

# 2) MOENDA — moinho + misturador
s = nova('moenda', 3, mecanico=True, piso=PISO, piso2=PISO2, parede=PAREDE,
         filete=FILETE, teto='minecraft:polished_deepslate', altura=14, loot=LOOT)
cola(s, 'moinho', 5, 1, 5, (2, 0, 6), 'north')
cola(s, 'misturador', 12, 1, 5, (2, 0, 6), 'north')
s.m(16, 16, 'minecraft:chest[facing=west,type=single,waterlogged=false]', y=1)
s.m(17, 16, 'minecraft:barrel[facing=up,open=false]', y=1)

# 3) LAVOURA — serra + canteiro
s = nova('lavoura', 3, mecanico=True, piso='minecraft:coarse_dirt', piso2='minecraft:packed_mud',
         parede=PAREDE, filete=FILETE, teto='minecraft:polished_deepslate',
         altura=14, loot=LOOT)
cola(s, 'serra', 5, 1, 5, (1, 0, 6), 'north')
for z in range(12, 19):
    for x in range(7, 17):
        if x == 11 or z == 14:
            continue
        s.m(x, z, 'minecraft:farmland[moisture=7]', y=1)
        if (x + z) % 3 == 0:
            s.m(x, z, 'minecraft:wheat[age=7]', y=2)
        elif (x + z) % 3 == 1:
            s.m(x, z, 'minecraft:carrots[age=7]', y=2)
        else:
            s.m(x, z, 'minecraft:potatoes[age=7]', y=2)
for i in range(12, 19):
    if i != 14:
        s.m(11, i, 'minecraft:water[level=0]', y=1)
    s.m(i, 14, 'minecraft:water[level=0]', y=1)
s.m(17, 17, 'minecraft:chest[facing=west,type=single,waterlogged=false]', y=1)


# ---------------------------------------------------------------- serializa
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
