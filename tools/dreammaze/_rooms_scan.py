import nbtlib
import sys
from collections import Counter

PATH = r"C:\Users\lucas\AppData\Local\hermes\attachments"


def load(p):
    n = nbtlib.load(p)
    root = n.get("Schematic", n)
    W, H, L = int(root["Width"]), int(root["Height"]), int(root["Length"])
    pal = {int(v): k for k, v in root["Blocks"]["Palette"].items()}
    data = [int(v) for v in root["Blocks"]["Data"]]
    be = root["Blocks"].get("BlockEntities") or []
    return W, H, L, pal, data, be


def idx(x, y, z, W, L):
    return (y * L + z) * W + x


for name in ("Museu.schem", "BibliotecaLab.schem"):
    W, H, L, pal, data, be = load(PATH + "\\" + name)
    air = {i for i, s in pal.items() if s.startswith("minecraft:air")}
    print("=" * 78)
    print(f"{name}: {W} x {H} x {L} = {W*H*L} blocos | paleta {len(pal)} | block entities {len(be)}")
    print("\npaleta (nome -> quantos blocos):")
    cnt = Counter(data)
    for i, s in sorted(pal.items(), key=lambda kv: -cnt.get(kv[0], 0)):
        print(f"   {cnt.get(i,0):5d}  {s}")
    print("\npor camada y (blocos nao-ar):")
    for y in range(H):
        n = sum(1 for z in range(L) for x in range(W) if data[idx(x, y, z, W, L)] not in air)
        bar = "#" * int(40 * n / (W * L))
        print(f"   y={y:2d}  {n:5d}  {bar}")
    # mapa do chao e do corte central
    print("\nplanta em y=1 ('.'=ar, letra=paleta):")
    letters = "0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ"
    for z in range(L):
        row = ""
        for x in range(W):
            v = data[idx(x, 1, z, W, L)]
            row += "." if v in air else letters[v % 36]
        print("   " + row)
    print("\nblock entities (tipo -> quantos):")
    for k, v in Counter(str(e["Id"]) for e in be).most_common():
        print(f"   {v:4d}  {k}")
    print()
