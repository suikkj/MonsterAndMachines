"""Le esquematicos .nbt (ponder scenes do Create) e mostra paleta + posicoes."""
import gzip
import io
import json
import struct
import sys
import zipfile

TAG_END, TAG_BYTE, TAG_SHORT, TAG_INT, TAG_LONG, TAG_FLOAT, TAG_DOUBLE = 0, 1, 2, 3, 4, 5, 6
TAG_BYTE_ARRAY, TAG_STRING, TAG_LIST, TAG_COMPOUND, TAG_INT_ARRAY, TAG_LONG_ARRAY = 7, 8, 9, 10, 11, 12


class R(object):
    def __init__(self, b):
        self.b, self.i = b, 0

    def u1(self):
        v = self.b[self.i]; self.i += 1; return v

    def i1(self):
        v = struct.unpack_from('>b', self.b, self.i)[0]; self.i += 1; return v

    def i2(self):
        v = struct.unpack_from('>h', self.b, self.i)[0]; self.i += 2; return v

    def i4(self):
        v = struct.unpack_from('>i', self.b, self.i)[0]; self.i += 4; return v

    def i8(self):
        v = struct.unpack_from('>q', self.b, self.i)[0]; self.i += 8; return v

    def f4(self):
        v = struct.unpack_from('>f', self.b, self.i)[0]; self.i += 4; return v

    def f8(self):
        v = struct.unpack_from('>d', self.b, self.i)[0]; self.i += 8; return v

    def s(self):
        n = struct.unpack_from('>H', self.b, self.i)[0]; self.i += 2
        v = self.b[self.i:self.i + n].decode('utf-8', 'replace'); self.i += n
        return v


def payload(r, t):
    if t == TAG_BYTE: return r.i1()
    if t == TAG_SHORT: return r.i2()
    if t == TAG_INT: return r.i4()
    if t == TAG_LONG: return r.i8()
    if t == TAG_FLOAT: return r.f4()
    if t == TAG_DOUBLE: return r.f8()
    if t == TAG_BYTE_ARRAY:
        n = r.i4(); v = list(r.b[r.i:r.i + n]); r.i += n; return v
    if t == TAG_STRING: return r.s()
    if t == TAG_LIST:
        et = r.u1(); n = r.i4()
        return [payload(r, et) for _ in range(n)]
    if t == TAG_COMPOUND:
        d = {}
        while True:
            tt = r.u1()
            if tt == TAG_END:
                return d
            nome = r.s()
            d[nome] = payload(r, tt)
    if t == TAG_INT_ARRAY:
        n = r.i4(); v = [r.i4() for _ in range(n)]; return v
    if t == TAG_LONG_ARRAY:
        n = r.i4(); v = [r.i8() for _ in range(n)]; return v
    raise ValueError('tag %d' % t)


def le_nbt(dados):
    r = R(dados)
    t = r.u1()
    r.s()
    return payload(r, t)


def abre(jar, nome):
    z = zipfile.ZipFile(jar)
    raw = z.read('assets/create/ponder/' + nome)
    if raw[:2] == b'\x1f\x8b':
        raw = gzip.decompress(raw)
    return le_nbt(raw)


def spec(entrada):
    nome = entrada.get('Name', '?')
    props = entrada.get('Properties') or {}
    if not props:
        return nome
    return nome + '[' + ','.join('%s=%s' % (k, v) for k, v in sorted(props.items())) + ']'


def mostra(jar, nome):
    d = abre(jar, nome)
    size = d.get('size') or [0, 0, 0]
    pal = [spec(p) for p in (d.get('palette') or [])]
    blocos = d.get('blocks') or []
    print('=== %s  %dx%dx%d  %d blocos  %d estados' % (nome, size[0], size[1], size[2], len(blocos), len(pal)))
    for p in pal:
        print('    ' + p)
    return d


if __name__ == '__main__':
    jar = sys.argv[1]
    for nome in sys.argv[2:]:
        mostra(jar, nome)
