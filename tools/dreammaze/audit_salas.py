"""Valida TODAS as salas contra os jars do pack + invariantes estruturais."""
import io
import json
import os
import sys
import zipfile

MODS = r"C:/Users/lucas/curseforge/minecraft/Instances/Ato 2 - Entre Monstros e Máquinas Official/mods"
CACHE = 'jar_index.json'
VANILLA_EXTRA = {  # blocos vanilla que eu uso com props: (props permitidas e valores)
}


def indexa():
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
                        p = n.split('/')
                        idx.setdefault(p[1], {})[n] = a
        except Exception:
            pass
    json.dump(idx, io.open(CACHE, 'w', encoding='utf-8'))
    return idx


def valida(idx, spec, cache_bs):
    base = spec.split('[')[0]
    ns, path = base.split(':', 1)
    props = {}
    if '[' in spec:
        dentro = spec[spec.index('[') + 1:spec.rindex(']')]
        for par in dentro.split(','):
            if '=' in par:
                k, v = par.split('=', 1)
                props[k.strip()] = v.strip()
    bs = 'assets/%s/blockstates/%s.json' % (ns, path)
    jar = idx.get(ns, {}).get(bs)
    if not jar:
        if idx.get(ns, {}).get('assets/%s/models/item/%s.json' % (ns, path)):
            return False, 'so item'
        return None, 'vanilla/nao checavel'
    chave = (jar, bs)
    if chave not in cache_bs:
        with zipfile.ZipFile(os.path.join(MODS, jar)) as z:
            cache_bs[chave] = json.loads(z.read(bs).decode('utf-8', 'ignore'))
    if ns == 'create':
        # o json de blockstate lista so parte das propriedades (o estado real,
        # como o Create serializa nos esquematicos, tem waterlogged etc).
        # A validacao de estado do Create e' feita em build_create3.valida().
        return True, 'ok (validado no build)'
    d = cache_bs[chave]
    variantes = list(d.get('variants', {}).keys())
    if 'multipart' in d:
        achou = set()
        for parte in d['multipart']:
            when = parte.get('when')
            conds = [when] if isinstance(when, dict) else (when.get('OR', []) if when else [])
            for cond in conds:
                for k, v in cond.items():
                    achou.add((k, v if isinstance(v, str) else str(v)))
        ruins = [(k, v) for k, v in props.items() if (k, v) not in achou and k not in {a[0] for a in achou}]
        return (not ruins), ('props ok' if not ruins else 'prop invalida %s' % ruins)
    if not props:
        return True, 'ok'
    for var in variantes:
        pares = dict(p.split('=') for p in var.split(',') if '=' in p)
        if all(pares.get(k) == v for k, v in props.items()):
            return True, 'ok'
    # diagnostico
    for k, v in props.items():
        valores = set()
        for var in variantes:
            pares = dict(p.split('=') for p in var.split(',') if '=' in p)
            if k in pares:
                valores.add(pares[k])
        if not valores:
            return False, 'nao tem property "%s"' % k
        if v not in valores:
            return False, '"%s=%s" invalido (aceita %s)' % (k, v, ','.join(sorted(valores))[:60])
    return False, 'combinacao invalida'


def main():
    idx = indexa()
    salas = json.load(io.open('rooms_data.json', encoding='utf-8'))
    cache_bs = {}
    problemas = 0
    for r in salas:
        W, H, L = r['w'], r['h'], r['l']
        vals = []
        for p in r['rle'].split(','):
            c, v = p.split(':')
            vals.extend([int(v)] * int(c))
        pal = r['palette']
        err = []
        if len(vals) != W * H * L:
            err.append('rle %d != volume %d' % (len(vals), W * H * L))
        usados = set(vals)
        if len(usados) != len(pal):
            err.append('paleta com indice orfao (%d usados / %d)' % (len(usados), len(pal)))
        # blocos: so os modded precisam existir; vanilla e' confiado
        ruins = []
        for spec in pal:
            if spec == 'minecraft:air' or spec.startswith('minecraft:'):
                continue
            okv, msg = valida(idx, spec, cache_bs)
            if okv is False:
                ruins.append('%s (%s)' % (spec, msg))
        if ruins:
            err.append('%d bloco(s): %s' % (len(ruins), '; '.join(ruins[:3])))

        def bloco(x, y, z):
            return pal[vals[(y * L + z) * W + x]]

        # PORTAS: a casca e' CHEIA de proposito; quem abre o vao e' o pasteRoom
        # (y0+1..y0+4 -> camadas 1..4 da sala, 3 de largura, centros 6 e 18).
        # O auditor antigo contava aberturas no perimetro e reprovava as 30.
        # O que importa agora:
        #   a) a casca existe em toda a faixa do vao (senao o carve nao tem o
        #      que escavar e a porta fica um nicho cego);
        #   b) a antecamara atras do vao esta livre (senao a porta abre em movel).
        PORTAS = (6, 18)
        falhas_porta = []
        for c in PORTAS:
            for (px, pz, dx, dz) in ((0, c, 1, 0), (W - 1, c, -1, 0),
                                     (c, 0, 0, 1), (c, L - 1, 0, -1)):
                # a) casca solida nas 4 alturas do vao
                for y in range(1, 5):
                    if bloco(px, y, pz) == 'minecraft:air':
                        falhas_porta.append('casca vazada em %d,%d y%d' % (px, pz, y))
                # b) antecamara 3x4 livre (a partir da parede para dentro)
                for d in range(1, 5):
                    for s in (-1, 0, 1):
                        ax = px + dx * d + (s if dz else 0)
                        az = pz + dz * d + (s if dx else 0)
                        if not (0 <= ax < W and 0 <= az < L):
                            continue
                        for y in (1, 2):
                            if bloco(ax, y, az) != 'minecraft:air':
                                falhas_porta.append('antecamara obstruida em %d,%d y%d' % (ax, az, y))
        if falhas_porta:
            err.append('%d problema(s) de porta: %s' % (len(falhas_porta), falhas_porta[0]))
        # casca sem furo fora das janelas de vidro (vidro nao conta como ar)
        furos = 0
        for y in range(1, H - 1):
            for x in range(W):
                for z in (0, L - 1):
                    if bloco(x, y, z) == 'minecraft:air': furos += 1
            for z in range(L):
                for x in (0, W - 1):
                    if bloco(x, y, z) == 'minecraft:air': furos += 1
        if furos:
            err.append('%d furo(s) na casca' % furos)
        # teto fechado (a camada do teto real da sala)
        CEU_T = r.get('ceiling') or (H - 2)
        buracos_teto = 0
        for z in range(1, L - 1):
            for x in range(1, W - 1):
                if bloco(x, CEU_T, z) == 'minecraft:air':
                    buracos_teto += 1
        if buracos_teto:
            err.append('teto com %d buracos' % buracos_teto)
        # moveis flutuantes: no interior, todo bloco precisa de apoio (piso,
        # teto, ou parede a 1 bloco de distancia)
        CEU = r.get('ceiling') or (H - 2)
        def apoio(x, y, z):
            if bloco(x, y - 1, z) != 'minecraft:air':
                return True
            if bloco(x, y + 1, z) != 'minecraft:air':
                return True
            if x == 1 and bloco(0, y, z) != 'minecraft:air':
                return True
            if x == W - 2 and bloco(W - 1, y, z) != 'minecraft:air':
                return True
            if z == 1 and bloco(x, y, 0) != 'minecraft:air':
                return True
            if z == H - 2 and bloco(x, y, H - 1) != 'minecraft:air':
                return True
            return False

        flutuando = []
        for y in range(1, CEU - 1):
            for z in range(1, H - 1):
                for x in range(1, W - 1):
                    if bloco(x, y, z) == 'minecraft:air':
                        continue
                    # maquina de Create e' suspensa de proposito (eixos, engrenagens)
                    if bloco(x, y, z).startswith('create:'):
                        continue
                    if not apoio(x, y, z):
                        flutuando.append('%d,%d,%d' % (x, y, z))
        if flutuando:
            err.append('%d bloco(s) flutuando (ex: %s)' % (len(flutuando), flutuando[0]))

        # piso: so os pocos podem ser ar
        ar_piso = sum(1 for z in range(L) for x in range(W) if bloco(x, 0, z) == 'minecraft:air')
        if ar_piso > 64:
            err.append('piso com %d blocos de ar' % ar_piso)

        if err:
            problemas += 1
            print('FALHA %-14s andar %d: %s' % (r['id'], r['floor'] + 1, ' | '.join(err)))
        else:
            print('OK    %-14s andar %d  %d solidos' % (r['id'], r['floor'] + 1, r['solid']))

    print('\nRESULTADO: %s' % ('TODAS AS %d SALAS OK' % len(salas) if not problemas else '%d SALA(S) COM PROBLEMA' % problemas))
    return 1 if problemas else 0


sys.exit(main())
