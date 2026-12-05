"""room_lib4 — salas coerentes com a geometria REAL do pasteRoom.

Diferencas que importam:
  1. O pasteRoom escava as portas em ox+6 e ox+18 (3 de largura, y0+1..y0+4).
     A casca aqui e' CHEIA: quem abre o vao e' o JS, so onde a aresta do
     labirinto esta aberta. Nenhum vao de desenho cai em parede macica.
  2. Circulacao garantida: cruz central de 3 + corredor de 3 ligando cada
     porta a cruz. Mobilia so nos quadrantes.
  3. Movel de parede exige parede atras; movel de chao exige piso; suspenso
     exige teto. O que nao encaixa e' descartado (e reportado).
  4. Facing automatico (cadeira olha para dentro, estante pela parede).
  5. Lanterna pendurada (hanging=true) ABAIXO do teto solido, nunca no lugar
     do teto.
  6. Sala-maquina (Create) nao aplica a regra de circulacao.
"""
import random

W = H = 24
ALT = 20
ALT_PADRAO = 11
PISO_Y = 0
MOVEL_Y = 1

PORTAS = (6, 18)          # centros reais usados pelo pasteRoom
LARG = 3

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


def faixa(x, z):
    """True se (x,z) e' circulacao: nao pode receber movel."""
    if 11 <= x <= 13:                 # cruz vertical
        return True
    if 11 <= z <= 13:                 # cruz horizontal
        return True
    # So a ANTECAMARA de cada porta (3 de largura x 4 de profundidade).
    # Reservar a grade inteira comia 65% do piso; o miolo fica livre e a
    # conectividade e' conferida por flood-fill no auditor.
    for c in PORTAS:
        a, b = c - 1, c + 1
        if a <= z <= b and x <= 4:          # oeste
            return True
        if a <= z <= b and x >= 19:         # leste
            return True
        if a <= x <= b and z <= 4:          # norte
            return True
        if a <= x <= b and z >= 19:         # sul
            return True
    # anel central de 1 bloco: garante que o miolo nao fica fechado
    if 11 <= x <= 13 or 11 <= z <= 13:
        return True
    return False


class Sala(object):
    def __init__(self, rid, floor, peso=1,
                 piso='minecraft:stone_bricks', piso2=None,
                 parede='minecraft:stone_bricks', filete=None,
                 teto='minecraft:stone_bricks', luz='minecraft:lantern[hanging=true]',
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
        self.chao = []
        self.parede_p = []
        self.susp = []
        self.poco = []
        self.descartados = []

    # ---------------------------------------------------------- primitivas --
    def m(self, x, z, spec, y=None):
        self.chao.append((x, y if y is not None else MOVEL_Y, z, full(spec)))
        return self

    def na_parede(self, x, y, z, spec):
        self.parede_p.append((x, y, z, full(spec)))
        return self

    def no_teto(self, x, z, spec):
        self.susp.append((x, z, full(spec)))
        return self

    def ret(self, x, z, w, d, spec, y=None):
        for dx in range(w):
            for dz in range(d):
                self.m(x + dx, z + dz, spec, y)
        return self

    def linha(self, x, z, n, spec, eixo='x', y=None):
        for i in range(n):
            if eixo == 'x':
                self.m(x + i, z, spec, y)
            else:
                self.m(x, z + i, spec, y)
        return self

    def para_dentro(self, x, z):
        eixo_x = 'east' if x < 12 else 'west'
        eixo_z = 'south' if z < 12 else 'north'
        if abs(x - 12) < abs(z - 12):
            return eixo_z
        return eixo_x

    def cadeira(self, x, z, para=None, spec='rf:oak_chair'):
        f = para or self.para_dentro(x, z)
        return self.m(x, z, '%s[facing=%s,tucked=false]' % (spec, f))

    def mesa(self, x, z, w, d, tampo, cadeiras=0, spec_cadeira='rf:oak_chair'):
        for dx in range(w):
            for dz in range(d):
                self.m(x + dx, z + dz, tampo)
        if cadeiras:
            for i in range(min(w, cadeiras)):
                self.cadeira(x + i, z - 1, 'south', spec_cadeira)
            resto = cadeiras - w
            for i in range(max(0, min(w, resto))):
                self.cadeira(x + i, z + d, 'north', spec_cadeira)
        return self

    def cama(self, x, z, facing='south', cor='white'):
        # facing aponta do pe' para a cabeca: head = foot + facing
        dx, dz = {'north': (0, -1), 'south': (0, 1), 'east': (1, 0), 'west': (-1, 0)}[facing]
        self.m(x, z, 'minecraft:%s_bed[facing=%s,part=foot]' % (cor, facing))
        self.m(x + dx, z + dz, 'minecraft:%s_bed[facing=%s,part=head]' % (cor, facing))
        return self

    def estante(self, x, z, spec='hc:oak_cupboard', tipo=1):
        if x <= 1:
            f = 'east'
        elif x >= W - 2:
            f = 'west'
        elif z <= 1:
            f = 'south'
        elif z >= H - 2:
            f = 'north'
        else:
            self.descartados.append('estante solta: %d,%d' % (x, z))
            return self
        return self.m(x, z, '%s[facing=%s,type=%d]' % (spec, f, tipo))

    def bau(self, x, z, spec='minecraft:chest'):
        return self.m(x, z, '%s[facing=%s,type=single,waterlogged=false]' % (spec, self.para_dentro(x, z)))

    def tapete_area(self, x, z, w, d, cor='red'):
        for dx in range(w):
            for dz in range(d):
                self.m(x + dx, z + dz, 'minecraft:%s_carpet' % cor, y=1)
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
            poe(x, y, 0, i_par)
            poe(x, y, H - 1, i_par)
        for z in range(H):
            poe(0, y, z, i_par)
            poe(W - 1, y, z, i_par)
    for x in range(W):
        for z in (0, H - 1):
            poe(x, 1, z, i_fil)
            poe(x, CEU - 1, z, i_fil)
    for z in range(H):
        for x in (0, W - 1):
            poe(x, 1, z, i_fil)
            poe(x, CEU - 1, z, i_fil)
    # teto solido + lanterna PENDURADA (hanging=true) um bloco abaixo
    for z in range(H):
        for x in range(W):
            poe(x, CEU, z, i_teto)
    for z in range(2, H - 2, 5):
        for x in range(2, W - 2, 5):
            poe(x, CEU - 1, z, i_luz)

    # ------------------------------------------------------------- moveis --
    ocupado = {}

    def livre(x, z, y):
        if not (1 <= x <= W - 2 and 1 <= z <= H - 2):
            return False
        return (x, y, z) not in ocupado

    for (x, z, w, d, spec, y) in sala.poco:
        i = idx(spec)
        for dx in range(w):
            for dz in range(d):
                poe(x + dx, y, z + dz, i)

    if sala.tapete:
        i_tap = idx(full(sala.tapete))
        for dz in range(-2, 3):
            for dx in range(-2, 3):
                poe(12 + dx, 1, 12 + dz, i_tap)

    for (x, y, z, spec) in sala.chao:
        if not sala.mecanico and faixa(x, z):
            sala.descartados.append('na circulacao: %s @%d,%d' % (spec, x, z))
            continue
        if not livre(x, z, y):
            sala.descartados.append('ocupado: %s @%d,%d' % (spec, x, z))
            continue
        if y > 0 and not sala.mecanico and grade[y - 1][z][x] == i_air:
            sala.descartados.append('sem chao: %s' % spec)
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
            sala.descartados.append('parede solta: %s' % spec)
            continue
        if grade[y][atras[1]][atras[0]] == i_air:
            sala.descartados.append('sem parede atras: %s' % spec)
            continue
        if not sala.mecanico and faixa(x, z):
            sala.descartados.append('na circulacao (parede): %s' % spec)
            continue
        if not livre(x, z, y):
            sala.descartados.append('ocupado (parede): %s' % spec)
            continue
        poe(x, y, z, idx(spec))
        ocupado[(x, y, z)] = 1

    for (x, z, spec) in sala.susp:
        if grade[CEU][z][x] == i_air:
            sala.descartados.append('sem teto: %s' % spec)
            continue
        if not livre(x, z, CEU - 1):
            sala.descartados.append('ocupado (teto): %s' % spec)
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
        'mecanico': 1 if sala.mecanico else 0,
        'peso': sala.peso, 'palette': paleta, 'rle': rle(vals),
        'solid': sum(1 for v in vals if paleta[v] != 'minecraft:air'),
        'loot': sala.loot,
        'descartados': sala.descartados,
    }
