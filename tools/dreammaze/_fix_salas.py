"""Conserta paletas: propriedade invalida -> usa o estado padrao do bloco.

Achado pela auditoria: as salas antigas (biblioteca/museu) traziam do .schem
propriedades que o bloco nao tem (ex.: velvet_barrier[waterlogged=false]).
Em jogo isso virava ar (o parse falha), abrindo buraco na sala.
"""
import io
import json
import os
import sys
import zipfile

MODS = r"C:/Users/lucas/curseforge/minecraft/Instances/Ato 2 - Entre Monstros e Máquinas Official/mods"
idx = json.load(io.open('jar_index.json', encoding='utf-8'))
cache = {}


def props_validas(spec):
    base = spec.split('[')[0]
    ns, path = base.split(':', 1)
    if ns == 'minecraft':
        return None                       # vanilla: nao checavel aqui
    props = {}
    if '[' in spec:
        dentro = spec[spec.index('[') + 1:spec.rindex(']')]
        for par in dentro.split(','):
            if '=' in par:
                k, v = par.split('=', 1)
                props[k.strip()] = v.strip()
    if not props:
        return True
    bs = 'assets/%s/blockstates/%s.json' % (ns, path)
    jar = idx.get(ns, {}).get(bs)
    if not jar:
        return None if idx.get(ns, {}).get('assets/%s/models/item/%s.json' % (ns, path)) else None
    chave = (jar, bs)
    if chave not in cache:
        with zipfile.ZipFile(os.path.join(MODS, jar)) as z:
            cache[chave] = json.loads(z.read(bs).decode('utf-8', 'ignore'))
    d = cache[chave]
    var = list(d.get('variants', {}).keys())
    if 'multipart' in d:
        achou = set()
        for parte in d['multipart']:
            when = parte.get('when')
            conds = [when] if isinstance(when, dict) else (when.get('OR', []) if when else [])
            for cond in conds:
                for k, v in cond.items():
                    achou.add((k, v if isinstance(v, str) else str(v)))
        return all((k, v) in achou or k in {a[0] for a in achou} for k, v in props.items())
    if not var:
        return True
    for v in var:
        pares = dict(p.split('=') for p in v.split(',') if '=' in p)
        if all(pares.get(k) == val for k, val in props.items()):
            return True
    return False


def main():
    salas = json.load(io.open('rooms_data.json', encoding='utf-8'))
    mudou = 0
    for r in salas:
        nova = []
        for spec in r['palette']:
            ok = props_validas(spec)
            if ok is False:
                base = spec.split('[')[0]
                print('  %-12s %-58s -> %s' % (r['id'], spec[:56], base))
                nova.append(base)
                mudou += 1
            else:
                nova.append(spec)
        r['palette'] = nova
    if mudou:
        io.open('rooms_data.json', 'w', encoding='utf-8', newline='\n').write(
            json.dumps(salas, ensure_ascii=False, indent=1))
    print('\n%d spec(s) corrigidas' % mudou)
    return 0


sys.exit(main())
