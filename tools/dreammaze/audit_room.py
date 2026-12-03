"""Auditoria independente da sala 'festa' (playroom).

Nao usa o JS do jogo: decodifica o RLE direto de rooms_data.json e confere
1) cada bloco da paleta existe MESMO nos jars do pack (com as propriedades)
2) os itens do loot existem
3) a sala e' fechada, tem portas, a piscina nao vaza e tudo e' alcancavel
"""
import io
import json
import os
import sys
import zipfile

MODS = r"C:/Users/lucas/curseforge/minecraft/Instances/Ato 2 - Entre Monstros e Máquinas Official/mods"
CACHE = 'jar_index.json'


def indexa_jars():
    if os.path.exists(CACHE):
        return json.load(io.open(CACHE, encoding='utf-8'))
    idx = {}
    for a in sorted(os.listdir(MODS)):
        if not a.endswith('.jar'):
            continue
        try:
            with zipfile.ZipFile(os.path.join(MODS, a)) as z:
                for n in z.namelist():
                    if n.startswith('assets/') and n.count('/') >= 3:
                        partes = n.split('/')
                        ns = partes[1]
                        idx.setdefault(ns, {})[n] = a
        except Exception:
            pass
    json.dump(idx, io.open(CACHE, 'w', encoding='utf-8'))
    return idx


def abre(jar):
    return zipfile.ZipFile(os.path.join(MODS, jar))


def valida_bloco(idx, spec):
    """Devolve (ok, mensagem). spec = 'ns:path[prop=val,prop=val]'."""
    base = spec.split('[')[0]
    if ':' not in base:
        return False, 'id sem namespace'
    ns, path = base.split(':', 1)
    props = {}
    if '[' in spec:
        dentro = spec[spec.index('[') + 1:spec.rindex(']')]
        for par in dentro.split(','):
            if '=' in par:
                k, v = par.split('=', 1)
                props[k.strip()] = v.strip()

    bs_path = 'assets/%s/blockstates/%s.json' % (ns, path)
    info = idx.get(ns, {}).get(bs_path)
    if not info:
        item = idx.get(ns, {}).get('assets/%s/models/item/%s.json' % (ns, path))
        if item:
            return False, 'existe so como ITEM (nao da para colocar como bloco)'
        return False, 'nao existe no pack (nem blockstate nem model de item)'

    with abre(info) as z:
        d = json.loads(z.read(bs_path).decode('utf-8', 'ignore'))
    variantes = list(d.get('variants', {}).keys())
    if 'multipart' in d:
        # multipart: junta as propriedades citadas nas conditions
        achou = set()
        for parte in d['multipart']:
            for cond in ([parte['when']] if isinstance(parte.get('when'), dict) else
                         (parte.get('when', {}).get('OR', []) if parte.get('when') else [])):
                for k, v in cond.items():
                    achou.add((k, v if isinstance(v, str) else str(v)))
        if not props:
            return True, 'multipart ok'
        ruins = [(k, v) for k, v in props.items() if (k, v) not in achou]
        if ruins:
            return False, 'propriedade invalida: ' + str(ruins)
        return True, 'multipart ok'

    if not props:
        return (True, 'bloco simples') if variantes != [] else (True, 'sem variantes')

    # achar ao menos uma variante que contenha TODAS as props pedidas
    for var in variantes:
        pares = dict(p.split('=') for p in var.split(',') if '=' in p)
        if all(pares.get(k) == v for k, v in props.items()):
            return True, 'variante ' + var
    # propriedade existe mas valor nao?
    for k, v in props.items():
        valores = set()
        for var in variantes:
            pares = dict(p.split('=') for p in var.split(',') if '=' in p)
            if k in pares:
                valores.add(pares[k])
        if k not in valores and not any(k in var for var in variantes):
            return False, 'bloco nao tem a propriedade "%s"' % k
        if valores and v not in valores:
            return False, 'valor "%s=%s" invalido (aceita: %s)' % (k, v, ', '.join(sorted(valores)))
    return False, 'combinacao de propriedades invalida'


def main():
    idx = indexa_jars()
    salas = json.load(io.open('rooms_data.json', encoding='utf-8'))
    festa = [r for r in salas if r['id'] == 'festa'][0]

    W, H, L = festa['w'], festa['h'], festa['l']
    vals = []
    for parte in festa['rle'].split(','):
        c, v = parte.split(':')
        vals.extend([int(v)] * int(c))
    assert len(vals) == W * H * L, len(vals)

    def bloco(x, y, z):
        return vals[(y * L + z) * W + x]

    pal = festa['palette']
    falhas = 0

    print('=== 1) blocos da paleta (%d) ===' % len(pal))
    for i, spec in enumerate(pal):
        if spec == 'minecraft:air':
            continue
        if spec.startswith('minecraft:'):
            print('  OK     %-56s (vanilla)' % spec)
            continue
        ok, msg = valida_bloco(idx, spec)
        print('  %s %-56s %s' % ('OK    ' if ok else 'FALHA', spec, msg))
        if not ok:
            falhas += 1

    print('\n=== 2) itens do loot ===')
    lt = json.load(io.open('out/data/dreammaze/loot_table/chests/aniversario.json', encoding='utf-8'))
    for e in lt['pools'][0]['entries']:
        base = e['name']
        ns, path = base.split(':', 1)
        if ns == 'minecraft':
            print('  OK     %-42s (vanilla)' % base)
            continue
        tem = ('assets/%s/models/item/%s.json' % (ns, path)) in idx.get(ns, {})
        if not tem:
            tem = ('assets/%s/blockstates/%s.json' % (ns, path)) in idx.get(ns, {})
        print('  %s %-42s' % ('OK    ' if tem else 'FALHA', base))
        if not tem:
            falhas += 1

    print('\n=== 3) estrutura ===')
    # a) piso e teto
    buracos_piso = sum(1 for z in range(L) for x in range(W) if pal[bloco(x, 0, z)] == 'minecraft:air')
    buracos_teto = sum(1 for z in range(L) for x in range(W) if pal[bloco(x, 19, z)] == 'minecraft:air')
    print('  %s piso sem buraco (%d de 576 sao a piscina)' % ('OK    ' if buracos_piso <= 128 else 'FALHA', buracos_piso))
    print('  %s teto fechado (%d buracos)' % ('OK    ' if buracos_teto == 0 else 'FALHA', buracos_teto))
    if buracos_teto:
        falhas += 1

    # b) paredes: so pode haver ar nos 4 vaos (3 de largura x 4 de altura)
    vaos = set()
    for dx in range(10, 14):
        for y in range(1, 5):
            vaos.add((dx, y, 0)); vaos.add((dx, y, L - 1))
    for dz in range(10, 14):
        for y in range(1, 5):
            vaos.add((0, y, dz)); vaos.add((W - 1, y, dz))
    aberturas = []
    for y in range(1, 19):
        for x in range(W):
            for z in (0, L - 1):
                if pal[bloco(x, y, z)] == 'minecraft:air' and (x, y, z) not in vaos:
                    aberturas.append((x, y, z))
        for z in range(L):
            for x in (0, W - 1):
                if pal[bloco(x, y, z)] == 'minecraft:air' and (x, y, z) not in vaos:
                    aberturas.append((x, y, z))
    print('  %s parede sem furo fora das portas (%d)' % ('OK    ' if not aberturas else 'FALHA', len(aberturas)))
    if aberturas:
        falhas += 1
        print('        ex.:', aberturas[:4])

    portas_ok = sum(1 for (x, y, z) in vaos if pal[bloco(x, y, z)] == 'minecraft:air')
    print('  %s 4 vaos 4x4 abertos (%d/%d blocos de ar)' % ('OK    ' if portas_ok == len(vaos) else 'FALHA',
          portas_ok, len(vaos)))
    if portas_ok != len(vaos):
        falhas += 1

    # c) piscina: bolinhas so dentro do quadrado 8..15, e o anel em volta e' solido
    fora = []
    for y in (0, 1):
        for z in range(L):
            for x in range(W):
                idxp = bloco(x, y, z)
                nome = pal[idxp]
                eh_bola = nome.endswith('_concrete') and nome not in (
                    'minecraft:white_concrete', 'minecraft:pink_concrete', 'minecraft:light_blue_concrete')
                dentro = 8 <= x <= 15 and 8 <= z <= 15
                if eh_bola and not dentro:
                    fora.append((x, y, z))
    print('  %s bolinhas so dentro da piscina (%d fora)' % ('OK    ' if not fora else 'FALHA', len(fora)))
    if fora:
        falhas += 1

    vazamento = 0
    for z in range(7, 17):
        for x in range(7, 17):
            if 8 <= x <= 15 and 8 <= z <= 15:
                continue
            for y in (0, 1):
                if pal[bloco(x, y, z)] == 'minecraft:air':
                    vazamento += 1
    print('  %s piscina nao vaza (anel solido em y=0..1) (%d buracos)' % ('OK    ' if vazamento == 0 else 'FALHA', vazamento))
    if vazamento:
        falhas += 1

    # d) piscina: bolinhas em y=0, interior livre em y=1 (o jogador entra nela)
    buraco_piscina = sum(1 for z in range(8, 16) for x in range(8, 16)
                         if pal[bloco(x, 0, z)] == 'minecraft:air')
    ocupado = sum(1 for z in range(8, 16) for x in range(8, 16)
                  if pal[bloco(x, 1, z)] != 'minecraft:air')
    print('  %s piscina com bolinhas em y=0 (%d buracos)' %
          ('OK    ' if buraco_piscina == 0 else 'FALHA', buraco_piscina))
    print('  %s interior da piscina livre em y=1 (%d ocupados)' %
          ('OK    ' if ocupado == 0 else 'FALHA', ocupado))
    if buraco_piscina or ocupado:
        falhas += 1

    # e) alcance: flood fill no nivel dos pes (y=2)
    def solido(x, y, z):
        return pal[bloco(x, y, z)] != 'minecraft:air'

    visto = set()
    pilha = [(11, 1)]              # dentro do vao sul, no nivel dos pes
    while pilha:
        x, z = pilha.pop()
        if (x, z) in visto or not (0 <= x < W and 0 <= z < L):
            continue
        if solido(x, 1, z):
            continue
        visto.add((x, z))
        for dx, dz in ((1, 0), (-1, 0), (0, 1), (0, -1)):
            pilha.append((x + dx, z + dz))

    abertos = sum(1 for z in range(L) for x in range(W) if not solido(x, 1, z))
    # a piscina fica cercada pela borda de 1 bloco: e' alcancavel pulando
    borda = sum(1 for z in range(8, 16) for x in range(8, 16) if not solido(x, 1, z))
    print('  %s chao aberto alcancavel a partir da porta (%d de %d; piscina %d exige pulo)'
          % ('OK    ' if len(visto) >= abertos - borda else 'FALHA', len(visto), abertos, borda))
    if len(visto) < abertos - borda:
        falhas += 1
        print('        ilhado:', abertos - borda - len(visto), 'celulas')

    # f) apoio dos bolos
    sem_apoio = []
    for z in range(L):
        for x in range(W):
            for y in range(1, 19):
                nome = pal[bloco(x, y, z)]
                if nome.startswith('bakery:') and pal[bloco(x, y - 1, z)] == 'minecraft:air':
                    sem_apoio.append((x, y, z))
    print('  %s bolos apoiados (%d flutuando)' % ('OK    ' if not sem_apoio else 'FALHA', len(sem_apoio)))
    if sem_apoio:
        falhas += 1

    print('\nRESULTADO: %s' % ('SALA OK' if falhas == 0 else '%d PROBLEMA(S)' % falhas))
    return 1 if falhas else 0


sys.exit(main())
