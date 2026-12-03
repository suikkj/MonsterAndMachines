import io

p = 'build_data.py'
s = io.open(p, encoding='utf-8').read()

antigo = """    # 10 pisos (stone + moss + 20 de ar). SEM teto solido no topo: no lugar dele
    # uma camada de BARREIRA invisivel em y=220 (deixa o ceu visivel, nao deixa
    # ninguem subir/ficar em cima das paredes).
    layers = []
    for k in range(FLOORS):
        layers.append({"block": "minecraft:stone_bricks", "height": 1})
        layers.append({"block": "minecraft:moss_block", "height": 1})
        layers.append({"block": "minecraft:air", "height": WALLH})
    layers.append({"block": "minecraft:barrier", "height": 1})
    total = sum(l["height"] for l in layers)
    assert total <= HEIGHT, "lajes nao cabem na altura: %d > %d" % (total, HEIGHT)"""

novo = """    # O gerador flat comeca a empilhar em MIN_Y, nao em 0. Como o labirinto e'
    # construido em Y ABSOLUTO (andar f = f*FPITCH), tudo tem que ficar alinhado
    # com essa grade. Com min_y=-64 sao 64 blocos de folga: 42 de ar + a laje do
    # esgoto (-22/-21) + 20 de ar, e so entao o ciclo dos andares a partir de 0.
    # Sem essa folga as lajes caem 64 blocos abaixo e o corredor enche de pedra.
    FOLGA = 0 - MIN_Y                      # 64
    assert FOLGA == (FOLGA - 2 - WALLH) + 2 + WALLH, "folga do gerador flat invalida"
    layers = [
        {"block": "minecraft:air", "height": FOLGA - 2 - WALLH},   # -64 .. -23
        {"block": "minecraft:stone_bricks", "height": 1},          # -22 (piso do esgoto)
        {"block": "minecraft:moss_block", "height": 1},            # -21
        {"block": "minecraft:air", "height": WALLH},               # -20 .. -1
    ]
    for k in range(FLOORS):
        layers.append({"block": "minecraft:stone_bricks", "height": 1})
        layers.append({"block": "minecraft:moss_block", "height": 1})
        layers.append({"block": "minecraft:air", "height": WALLH})
    layers.append({"block": "minecraft:barrier", "height": 1})
    total = sum(l["height"] for l in layers)
    assert total <= HEIGHT, "lajes nao cabem na altura: %d > %d" % (total, HEIGHT)

    # confere em que Y cada laje cai de verdade (o bug do min_y passou batido)
    y = MIN_Y
    lajes = []
    for cam in layers:
        if cam["block"] in ("minecraft:stone_bricks", "minecraft:barrier"):
            lajes.append(y)
        y += cam["height"]
    esperado = [MIN_Y + FOLGA - 2] + [f * FPITCH for f in range(FLOORS)] + [FLOORS * FPITCH]
    assert lajes == esperado, "lajes fora da grade: %s != %s" % (lajes[:4], esperado[:4])
    log("gerador flat: %d camadas, laje do esgoto em %d, andares de 0 a %d, barreira em %d"
        % (len(layers), lajes[0], lajes[-2], lajes[-1]))"""

assert s.count(antigo) == 1
s = s.replace(antigo, novo)
io.open(p, 'w', encoding='utf-8', newline='\n').write(s)
print('build_data: gerador flat alinhado com min_y')
