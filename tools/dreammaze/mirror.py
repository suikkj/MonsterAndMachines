#!/usr/bin/env python3
"""mirror.py — reimplementa o gerador do dreammaze.js em Python e compara bit a bit.

Se as duas implementacoes coincidem em N seeds, a analise em Python (conectividade,
becos, escadas) vale para o que o jogo constroi de verdade.

    node dump_bits.js dreammaze.js > bits.json && python3.12 mirror.py bits.json
"""
import json
import sys

M = 0xFFFFFFFF
CELLS = 32          # precisa casar com dreammaze.js (CELLS)
FOPS = 65          # % de becos que continuam fechados (braid: <65 continua)


def mul32(a, b):
    return (a * b) & M


def xs32(s):
    s &= M
    s ^= (s << 13) & M
    s ^= s >> 17
    s ^= (s << 5) & M
    return s & M


def mix32(h, v):
    return mul32((h ^ (v & M)) & M, 16777619)


def seed_of(tx, tz, f, salt):
    h = 0x811C9DC5
    h = mix32(h, tx)
    h = mix32(h, tz)
    h = mix32(h, f)
    h = mix32(h, salt)
    h = (h ^ (h >> 15)) & M
    return h & M


def degree(bits, i, j):
    d = 0
    if i > 0 and (bits[j * CELLS + i] & 1):
        d += 1
    if i < CELLS - 1 and (bits[j * CELLS + i + 1] & 1):
        d += 1
    if j > 0 and (bits[j * CELLS + i] & 2):
        d += 1
    if j < CELLS - 1 and (bits[(j + 1) * CELLS + i] & 2):
        d += 1
    return d


def make_bits(tx, tz, f):
    st = seed_of(tx, tz, f, 1) or 1
    n = CELLS * CELLS
    bits = [0] * n
    seen = [0] * n
    stack = [0]
    seen[0] = 1

    while stack:
        cur = stack[-1]
        i = cur % CELLS
        j = cur // CELLS
        o = []
        if i > 0 and not seen[cur - 1]:
            o.append(0)
        if i < CELLS - 1 and not seen[cur + 1]:
            o.append(1)
        if j > 0 and not seen[cur - CELLS]:
            o.append(2)
        if j < CELLS - 1 and not seen[cur + CELLS]:
            o.append(3)
        if not o:
            stack.pop()
            continue
        st = xs32(st)
        pick = o[st % len(o)]
        if pick == 0:
            bits[cur] |= 1
            nxt = cur - 1
        elif pick == 1:
            nxt = cur + 1
            bits[nxt] |= 1
        elif pick == 2:
            bits[cur] |= 2
            nxt = cur - CELLS
        else:
            nxt = cur + CELLS
            bits[nxt] |= 2
        seen[nxt] = 1
        stack.append(nxt)

    for j in range(CELLS):
        for i in range(CELLS):
            if degree(bits, i, j) != 1:
                continue
            st = xs32(st)
            if (st % 100) < FOPS:
                continue
            c = []
            if i > 0 and not (bits[j * CELLS + i] & 1):
                c.append(0)
            if i < CELLS - 1 and not (bits[j * CELLS + i + 1] & 1):
                c.append(1)
            if j > 0 and not (bits[j * CELLS + i] & 2):
                c.append(2)
            if j < CELLS - 1 and not (bits[(j + 1) * CELLS + i] & 2):
                c.append(3)
            if not c:
                continue
            st = xs32(st)
            op = c[st % len(c)]
            if op == 0:
                bits[j * CELLS + i] |= 1
            elif op == 1:
                bits[j * CELLS + i + 1] |= 1
            elif op == 2:
                bits[j * CELLS + i] |= 2
            else:
                bits[(j + 1) * CELLS + i] |= 2

    for j in range(CELLS):
        if (seed_of(tx, tz, j, 0xA11) & 3) == 0:
            bits[j * CELLS] |= 1
    for i in range(CELLS):
        if (seed_of(tx, tz, i, 0xB22) & 3) == 0:
            bits[i] |= 2
    return bits


def connected(bits):
    seen = [0] * (CELLS * CELLS)
    st = [0]
    seen[0] = 1
    n = 1
    while st:
        cur = st.pop()
        i, j = cur % CELLS, cur // CELLS
        nb = []
        if bits[j * CELLS + i] & 1:
            nb.append(j * CELLS + (i - 1) % CELLS)
        if bits[j * CELLS + (i + 1) % CELLS] & 1:
            nb.append(j * CELLS + (i + 1) % CELLS)
        if bits[j * CELLS + i] & 2:
            nb.append(((j - 1) % CELLS) * CELLS + i)
        if bits[((j + 1) % CELLS) * CELLS + i] & 2:
            nb.append(((j + 1) % CELLS) * CELLS + i)
        for x in nb:
            if not seen[x]:
                seen[x] = 1
                n += 1
                st.append(x)
    return n


def main():
    path = sys.argv[1] if len(sys.argv) > 1 else 'bits.json'
    data = json.load(open(path))
    bad = 0
    for case in data:
        tx, tz, f = case['tx'], case['tz'], case['f']
        mine = make_bits(tx, tz, f)
        theirs = case['bits']
        if mine != theirs:
            bad += 1
            diff = sum(1 for a, b in zip(mine, theirs) if a != b)
            print(f'  DIFERENTE tile {tx},{tz} andar {f}: {diff} celulas divergem')
        else:
            conn = connected(mine)
            print(f'  OK  tile {tx},{tz} andar {f}: identico ({conn}/{CELLS*CELLS} alcancaveis)')
    print()
    print('RESULTADO: ' + ('ESPELHO FIEL — a analise em Python vale para o jogo'
                          if bad == 0 else f'{bad} caso(s) divergentes'))
    return 0 if bad == 0 else 1


if __name__ == '__main__':
    sys.exit(main())
