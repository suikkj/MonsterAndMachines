"""Gera as texturas 16x16 da lampada do DreamMaze (PNG RGBA, sem dependencia)."""
import os, struct, zlib

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "dreammaze", "textures", "block")


def png(path, px):
    h = len(px)
    w = len(px[0])
    raw = b''
    for row in px:
        raw += b'\x00' + b''.join(struct.pack('BBBB', *c) for c in row)

    def chunk(tag, data):
        c = struct.pack('>I', len(data)) + tag + data
        return c + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    ihdr = struct.pack('>IIBBBBB', w, h, 8, 6, 0, 0, 0)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n')
        f.write(chunk(b'IHDR', ihdr))
        f.write(chunk(b'IDAT', zlib.compress(raw, 9)))
        f.write(chunk(b'IEND', b''))


def lamina(on):
    QUEIMADO = ((2, 2), (3, 2), (2, 3), (12, 12))
    px = []
    for y in range(16):
        row = []
        for x in range(16):
            borda = x == 0 or y == 0 or x == 15 or y == 15
            canto = (x < 2 or x > 13) and (y < 2 or y > 13)
            if borda:
                row.append((43, 43, 43, 255) if not canto else (32, 32, 32, 255))
                continue
            d = min(abs(y - 5), abs(y - 10))     # distancia dos dois tubos
            if d == 0:
                c = (255, 214, 120, 255) if on else (112, 108, 103, 255)
            elif d == 1:
                c = (255, 248, 205, 255) if on else (86, 83, 79, 255)
            else:
                c = (236, 226, 186, 255) if on else (62, 60, 57, 255)
            if (not on) and ((x, y) in QUEIMADO):
                c = (30, 29, 28, 255)
            row.append(c)
        px.append(row)
    return px


os.makedirs(OUT, exist_ok=True)
png(os.path.join(OUT, 'lamp_on.png'), lamina(True))
png(os.path.join(OUT, 'lamp_off.png'), lamina(False))
print('texturas geradas em', OUT)
