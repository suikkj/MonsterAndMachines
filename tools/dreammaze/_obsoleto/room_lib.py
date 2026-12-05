"""Biblioteca de salas do DreamMaze.

Cada sala e' um dict e o construtor monta a caixa (24x24x20): piso, paredes com
filete, teto com luminarias, 4 portas 4x4 e os moveis. Ordem do array:
(y * l + z) * w + x  -- a mesma do pasteRoom.
"""
import json
import random

W = H = 24
ALT = 20
DOOR_Y = range(1, 5)          # vaos: y=1..4
PISO = 0                      # camada 0 = a laje do labirinto
MOVEIS = 1                    # camada 1 = em cima do piso

NS = {
    'rf': 'refurbished_furniture', 'hc': 'handcrafted', 'f': 'furniture',
    'sup': 'supplementaries', 'cl': 'cluttered', 'bk': 'bakery',
    'luna': 'blocksyouneed_luna', 'dc': 'decocraft', 'mc': 'minecraft',
}


def full(spec):
    """'sup:globe[facing=north]' -> 'supplementaries:globe[facing=north]'."""
    if ':' not in spec:
        return spec
    ns, resto = spec.split(':', 1)
    return NS.get(ns, ns) + ':' + resto


class Sala(object):
    def __init__(self, rid, floor, peso=1, parede='minecraft:stone_bricks',
                 piso='minecraft:stone_bricks', teto=None, luz='minecraft:lantern',
                 filete=None):
        self.id = rid
        self.floor = floor
        self.peso = peso
        self.parede = parede
        self.piso = piso
        self.teto = teto or parede
        self.luz = luz
        self.filete = filete
        self.props = []          # (x, z, spec)  -- y = MOVEIS
        self.parede_props = []   # (x, y, z, spec)
        self.teto_props = []     # (x, z, spec)
        self.poços = []          # (x, z, w, d, spec)  buraco no piso com bloco

    # ------------------------------------------------------------- moveis --
    def p(self, x, z, spec):
        self.props.append((x, z, full(spec)))
        return self

    def linha(self, x, z, n, passo, spec, eixo='x'):
        for i in range(n):
            if eixo == 'x':
                self.p(x + i * passo, z, spec)
            else:
                self.p(x, z + i * passo, spec)
        return self

    def bloco(self, x, z, w, d, spec):
        for dx in range(w):
            for dz in range(d):
                self.p(x + dx, z + dz, spec)
        return self

    def parede_p(self, x, y, z, spec):
        self.parede_props.append((x, y, z, full(spec)))
        return self

    def teto_p(self, x, z, spec):
        self.teto_props.append((x, z, full(spec)))
        return self


def monta(sala, seed=7):
    random.seed(seed + hash(sala.id) % 100000)
    grade = [[[0 for _ in range(W)] for _ in range(H)] for _ in range(ALT)]
    paleta = ['minecraft:air']

    def idx(spec):
        s = full(spec)
        if s in paleta:
            return paleta.index(s)
        paleta.append(s)
        return len(paleta) - 1

    AIR = 0
    piso_i = idx(sala.piso)
    parede_i = idx(sala.parede)
    teto_i = idx(sala.teto)
    luz_i = idx(sala.luz)
    filete_i = idx(sala.filete) if sala.filete else parede_i

    def poe(x, y, z, i, sobrescreve=True):
        if 0 <= x < W and 0 <= y < ALT and 0 <= z < H:
            if sobrescreve or grade[y][z][x] == AIR:
                grade[y][z][x] = i

    # piso (camada 0) e forro
    for z in range(H):
        for x in range(W):
            poe(x, 0, z, piso_i)
    # paredes
    for y in range(1, ALT - 1):
        cor = filete_i if y == 8 else parede_i
        for x in range(W):
            poe(x, y, 0, cor); poe(x, y, H - 1, cor)
        for z in range(H):
            poe(0, y, z, cor); poe(W - 1, y, z, cor)
    # teto (2 camadas, a de cima so pra fechar)
    # teto: UMA camada em ALT-2 (a ALT-1 fica ar, escondida sob a laje do andar)
    for z in range(H):
        for x in range(W):
            poe(x, ALT - 2, z, luz_i if (x % 4 == 2 and z % 4 == 2) else teto_i)
    # portas
    for dx in range(10, 14):
        for y in DOOR_Y:
            poe(dx, y, 0, AIR); poe(dx, y, H - 1, AIR)
    for dz in range(10, 14):
        for y in DOOR_Y:
            poe(0, y, dz, AIR); poe(W - 1, y, dz, AIR)

    # moveis
    for (x, z, spec) in sala.props:
        poe(x, MOVEIS, z, idx(spec))
    for (x, y, z, spec) in sala.parede_props:
        poe(x, y, z, idx(spec))
    for (x, z, spec) in sala.teto_props:
        poe(x, ALT - 3, z, idx(spec))
    # pocos (buraco no piso com bloco dentro: piscina de bolinhas, agua...)
    for (x, z, w, d, spec) in sala.poços:
        i = idx(spec)
        for dx in range(w):
            for dz in range(d):
                poe(x + dx, 0, z + dz, i)

    vals = [grade[y][z][x] for y in range(ALT) for z in range(H) for x in range(W)]
    usados = sorted(set(vals))
    remap = {v: i for i, v in enumerate(usados)}
    pal = [paleta[v] for v in usados]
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
        'peso': sala.peso, 'palette': pal, 'rle': rle(vals),
        'solid': sum(1 for v in vals if pal[v] != 'minecraft:air'),
    }
