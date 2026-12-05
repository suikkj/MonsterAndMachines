"""Biblioteca de salas v2 — composicao com regras de encaixe.

Diferencas da v1 (que gerou salas feias):
  - porta de verdade: vao 3x4 com moldura, em vez de buraco 4x4
  - rodape e coroa nas paredes; piso em padrao (borda + xadrez)
  - movel de parede exige PAREDE atras (senao e' descartado)
  - movel suspenso exige TETO em cima
  - movel de chao exige PISO embaixo e nao pode invadir a parede
  - uma celula recebe um movel so
"""
import random

W = H = 24
ALT = 20               # altura do volume que a sala ocupa (fixo: cabe na laje)
ALT_PADRAO = 11        # pe-direito: 10 de ar + teto. Acima disso enche de parede
PISO_Y = 0
MOVEL_Y = 1

NS = {
    'rf': 'refurbished_furniture', 'hc': 'handcrafted', 'f': 'furniture',
    'sup': 'supplementaries', 'cl': 'cluttered', 'bk': 'bakery',
    'luna': 'blocksyouneed_luna', 'dc': 'decocraft', 'mc': 'minecraft',
}


def full(spec):
    if ':' not in spec:
        return spec
    ns, resto = spec.split(':', 1)
    return NS.get(ns, ns) + ':' + resto


class Sala(object):
    def __init__(self, rid, floor, peso=1,
                 piso='minecraft:stone_bricks', piso2=None,
                 parede='minecraft:stone_bricks', filete=None,
                 teto='minecraft:stone_bricks', luz='minecraft:lantern',
                 loot=None, altura=ALT_PADRAO, tapete=None, mecanico=False):
        self.id = rid
        self.floor = floor
        self.peso = peso
        self.piso = piso
        self.piso2 = piso2 or piso
        self.parede = parede
        self.filete = filete or parede
        self.teto = teto
        self.luz = luz
        self.loot = loot or {}
        self.altura = max(6, min(ALT - 2, altura))
        self.tapete = tapete
        self.mecanico = mecanico
        self.chao = []       # (x, y, z, spec)
        self.parede_p = []   # (x, y, z, spec)
        self.susp = []       # (x, z, spec)
        self.poco = []       # (x, z, w, d, spec, y)
        self.descartados = []

    # ---------------------------------------------------------- colocacao --
    def m(self, x, z, spec, y=None):
        self.chao.append((x, y if y is not None else MOVEL_Y, z, full(spec)))
        return self

    def linha(self, x, z, n, passo, spec, eixo='x', y=None):
        for i in range(n):
            if eixo == 'x':
                self.m(x + i * passo, z, spec, y)
            else:
                self.m(x, z + i * passo, spec, y)
        return self

    def ret(self, x, z, w, d, spec, y=None):
        for dx in range(w):
            for dz in range(d):
                self.m(x + dx, z + dz, spec, y)
        return self

    def na_parede(self, x, y, z, spec):
        self.parede_p.append((x, y, z, full(spec)))
        return self

    def no_teto(self, x, z, spec):
        self.susp.append((x, z, full(spec)))
        return self

    def cama(self, x, z, facing='south', cor='white'):
        """facing = direcao que o pe' da cama aponta (head fica atras)."""
        dx, dz = {'north': (0, 1), 'south': (0, -1), 'east': (-1, 0), 'west': (1, 0)}[facing]
        self.m(x, z, 'minecraft:%s_bed[facing=%s,part=foot]' % (cor, facing))
        self.m(x + dx, z + dz, 'minecraft:%s_bed[facing=%s,part=head]' % (cor, facing))
        return self

    def mesa(self, x, z, w, d, tampo):
        for dx in range(w):
            for dz in range(d):
                self.m(x + dx, z + dz, tampo)
        return self


def monta(sala, seed=11):
    random.seed(seed + sum(ord(c) for c in sala.id))
    grade = [[[0 for _ in range(W)] for _ in range(H)] for _ in range(ALT)]
    pal = ['minecraft:air']

    def idx(spec):
        if spec in pal:
            return pal.index(spec)
        pal.append(spec)
        return len(pal) - 1

    i_air = 0
    i_piso = idx(full(sala.piso))
    i_piso2 = idx(full(sala.piso2))
    i_par = idx(full(sala.parede))
    i_fil = idx(full(sala.filete))
    i_teto = idx(full(sala.teto))
    i_luz = idx(full(sala.luz))
    CEU = sala.altura

    def poe(x, y, z, i, sobrescreve=True):
        if 0 <= x < W and 0 <= y < ALT and 0 <= z < H:
            if sobrescreve or grade[y][z][x] == i_air:
                grade[y][z][x] = i
                return True
        return False

    # ------------------------------------------------------------- casca ---
    for z in range(H):
        for x in range(W):
            borda = (x < 2 or x > W - 3 or z < 2 or z > H - 3)
            poe(x, PISO_Y, z, i_piso2 if borda else (i_piso if (x + z) % 2 == 0 else i_piso2))
    for y in range(1, ALT):
        for x in range(W):
            poe(x, y, 0, i_par); poe(x, y, H - 1, i_par)
        for z in range(H):
            poe(0, y, z, i_par); poe(W - 1, y, z, i_par)
    for x in range(W):
        for z in (0, H - 1):
            poe(x, 1, z, i_fil); poe(x, CEU - 1, z, i_fil)
    for z in range(H):
        for x in (0, W - 1):
            poe(x, 1, z, i_fil); poe(x, CEU - 1, z, i_fil)
    for z in range(H):
        for x in range(W):
            poe(x, CEU, z, i_luz if (x % 5 == 2 and z % 5 == 2) else i_teto)

    # ------------------------------------------------------------- portas --
    def porta(cx, cz, eixo):
        if eixo == 'z':
            for dx in range(-1, 2):
                for y in range(1, 5):
                    poe(cx + dx, y, cz, i_air)
                poe(cx + dx, 5, cz, i_fil)
            for y in range(1, 5):
                poe(cx - 2, y, cz, i_fil); poe(cx + 2, y, cz, i_fil)
        else:
            for dz in range(-1, 2):
                for y in range(1, 5):
                    poe(cx, y, cz + dz, i_air)
                poe(cx, 5, cz + dz, i_fil)
            for y in range(1, 5):
                poe(cx, y, cz - 2, i_fil); poe(cx, y, cz + 2, i_fil)

    porta(11, 0, 'z'); porta(11, H - 1, 'z')
    porta(0, 11, 'x'); porta(W - 1, 11, 'x')

    # ------------------------------------------------------------- moveis --
    ocupado = {}

    def livre(x, y, z):
        if not (1 <= x <= W - 2 and 1 <= z <= H - 2):
            return False
        return (x, y, z) not in ocupado

    if sala.tapete:
        i_tap = idx(full(sala.tapete))
        for dz in range(-3, 4):
            for dx in range(-3, 4):
                poe(11 + dx, 1, 11 + dz, i_tap)

    # pocos primeiro (piscina de bolinhas etc.)
    for (x, z, w, d, spec, y) in sala.poco:
        i = idx(spec)
        for dx in range(w):
            for dz in range(d):
                poe(x + dx, y, z + dz, i)

    for (x, y, z, spec) in sala.chao:
        if not livre(x, y, z):
            sala.descartados.append('ocupado: ' + spec)
            continue
        if y > 0 and not sala.mecanico and grade[y - 1][z][x] == i_air:
            sala.descartados.append('sem chao: ' + spec)
            continue
        poe(x, y, z, idx(spec))
        ocupado[(x, y, z)] = 1

    for (x, y, z, spec) in sala.parede_p:
        if x == 1:
            atras = (0, z)
        elif x == W - 2:
            atras = (W - 1, z)
        elif z == 1:
            atras = (x, 0)
        elif z == H - 2:
            atras = (x, H - 1)
        else:
            sala.descartados.append('parede solta: ' + spec)
            continue
        if grade[y][atras[1]][atras[0]] == i_air:
            sala.descartados.append('sem parede atras: ' + spec)
            continue
        if not livre(x, y, z):
            sala.descartados.append('ocupado (parede): ' + spec)
            continue
        poe(x, y, z, idx(spec))
        ocupado[(x, y, z)] = 1

    for (x, z, spec) in sala.susp:
        if grade[CEU][z][x] == i_air:
            sala.descartados.append('sem teto: ' + spec)
            continue
        if not livre(x, CEU - 1, z):
            sala.descartados.append('ocupado (teto): ' + spec)
            continue
        poe(x, CEU - 1, z, idx(spec))
        ocupado[(x, CEU - 1, z)] = 1

    vals = [grade[y][z][x] for y in range(ALT) for z in range(H) for x in range(W)]
    usados = sorted(set(vals))
    remap = {v: i for i, v in enumerate(usados)}
    paleta = [pal[v] for v in usados]
    vals = [remap[v] for v in vals]

    def rle(v):
        out, i = [], 0
        while i < len(v):
            j = i
            while j + 1 < len(v) and v[j + 1] == v[i]:
                j += 1
            out.append('%d:%d' % (j - i + 1, v[i]))
            i = j + 1
        return ','.join(out)

    return {
        'id': sala.id, 'w': W, 'h': ALT, 'l': H, 'floor': sala.floor,
        'ceiling': CEU,
        'mecanico': 1 if getattr(sala, 'mecanico', False) else 0,
        'peso': sala.peso, 'palette': paleta, 'rle': rle(vals),
        'solid': sum(1 for v in vals if paleta[v] != 'minecraft:air'),
        'loot': sala.loot,
        'descartados': sala.descartados,
    }
