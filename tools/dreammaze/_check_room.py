"""_check_room.py — compara a tabela RLE (rooms_data.json) com o .schem original.

Se o decoder estiver errado, o jogo cola com buracos. Aqui a comparacao e bloco a
bloco, e no fim imprime um corte da sala para conferir a olho.
"""
import json
import os
import nbtlib
from collections import Counter

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(os.path.expanduser("~"), "AppData", "Local", "hermes", "attachments")
FILES = {"biblioteca": "BibliotecaLab-2.schem", "museu": "Museu-2.schem"}

rooms = {r["id"]: r for r in json.load(open(os.path.join(HERE, "rooms_data.json"), encoding="utf-8"))}

for rid, fname in FILES.items():
    root = nbtlib.load(os.path.join(SRC, fname))
    root = root.get("Schematic", root)
    W, H, L = int(root["Width"]), int(root["Height"]), int(root["Length"])
    pal_raw = {int(v): str(k) for k, v in root["Blocks"]["Palette"].items()}
    raw = [int(v) for v in root["Blocks"]["Data"]]

    r = rooms[rid]
    arr = []
    for part in r["rle"].split(","):
        c, v = part.split(":")
        arr += [int(v)] * int(c)
    print("=" * 70)
    print(f"{rid}: RLE decodificado {len(arr)} blocos (esperado {W*H*L})")
    assert len(arr) == W * H * L, "TAMANHO ERRADO"

    # compara nome a nome
    dif = 0
    exemplos = []
    for k in range(len(arr)):
        nome_rle = r["palette"][arr[k]].split("[")[0]
        nome_src = pal_raw[raw[k]].split("[")[0]
        if nome_src == "minecraft:air":
            esperado = "minecraft:air"
        elif nome_src.startswith("framedblocks:framed_door") or nome_src == "decocraft:animated":
            esperado = "minecraft:air"
        else:
            esperado = nome_src
        if nome_rle != esperado:
            dif += 1
            if len(exemplos) < 5:
                y, zz, xx = k // (L * W), (k // W) % L, k % W
                exemplos.append(f"({xx},{y},{zz}) rle={nome_rle} src={nome_src}")
    print(f"  divergencias: {dif}")
    for e in exemplos:
        print("   ", e)

    # quantos blocos o jogo vai colocar (nao-ar)
    solidos = sum(1 for v in arr if r["palette"][v].split("[")[0] != "minecraft:air")
    print(f"  solidos que o jogo cola: {solidos}")

    # corte em y=1 e y=2 para ver paredes/buraco
    def corte(y):
        idx = {i: n for i, n in enumerate(r["palette"])}
        out = []
        for z in range(L):
            row = ""
            for x in range(W):
                v = arr[(y * L + z) * W + x]
                nome = r["palette"][v].split("[")[0]
                row += "." if nome == "minecraft:air" else "#"
            out.append(row)
        return out
    print("  y=1:")
    for row in corte(1):
        print("   ", row)
