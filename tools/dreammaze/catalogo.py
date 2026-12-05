"""Indexa os blocos dos mods do SERVIDOR (que e' o que existe em jogo).

Gera catalogo_blocos.json: {ns: {bloco: {prop: [valores...]}}}
So entram jars que estao na pasta mods do servidor.
"""
import io
import json
import os
import re
import zipfile

SERVER_MODS = 'Z:/f4ad73b0-0f2c-4580-8890-eff0e929a282/mods'
CLIENT_MODS = ('C:/Users/lucas/curseforge/minecraft/Instances/'
               'Ato 2 - Entre Monstros e Máquinas Official/mods')

NS_ALVO = ('refurbished_furniture', 'handcrafted', 'furniture', 'supplementaries',
           'cluttered', 'bakery', 'blocksyouneed_luna', 'decocraft', 'minecraft',
           'createdeco', 'letsdo', 'beachparty', 'vinery', 'farmersdelight',
           'mcwfurniture', 'mcw', 'design_n_decor', 'moa', 'chipped', 'festive_delight')


# so os jars que podem ter mobilia (abrir 566 jars por SMB leva minutos)
PADROES = ('furniture', 'handcraft', 'supplementar', 'clutter', 'bakery', 'luna',
           'decocraft', 'letsdo', 'beachparty', 'vinery', 'farmersdelight', 'mcw',
           'design', 'moa', 'chipped', 'festive', 'refurbish', 'decor', 'interior',
           'comforts', 'cozy', 'candle', 'doormat', 'lamp', 'stool', 'chair', 'table')


def jars(pasta, filtro=True):
    out = []
    try:
        for n in sorted(os.listdir(pasta)):
            if not n.lower().endswith('.jar'):
                continue
            if filtro and not any(p in n.lower() for p in PADROES):
                continue
            out.append(os.path.join(pasta, n))
    except OSError:
        pass
    return out


def props_do_blockstate(d):
    """{prop: set(valores)} a partir de variants/multipart."""
    p = {}

    def come(k):
        if not k:
            return
        for kv in k.split(','):
            if '=' not in kv:
                continue
            a, b = kv.split('=', 1)
            p.setdefault(a.strip(), set()).add(b.strip())

    for k in (d.get('variants') or {}):
        come(k)
    for parte in d.get('multipart') or []:
        w = parte.get('when')
        if isinstance(w, dict):
            for a, b in w.items():
                if a == 'OR' and isinstance(b, list):
                    for cond in b:
                        for x, y in cond.items():
                            p.setdefault(x, set()).add(str(y))
                elif isinstance(b, str):
                    p.setdefault(a, set()).add(b)
    return {k: sorted(v) for k, v in p.items()}


def main():
    srv = {os.path.basename(p) for p in jars(SERVER_MODS, False)}
    cli = {os.path.basename(p) for p in jars(CLIENT_MODS, False)}
    so_client = sorted(cli - srv)
    so_server = sorted(srv - cli)
    cat = {}
    jars_lidos = 0
    for caminho in jars(SERVER_MODS):
        try:
            z = zipfile.ZipFile(caminho)
        except Exception:
            continue
        nomes = z.namelist()
        achou = False
        for n in nomes:
            m = re.match(r'assets/([^/]+)/blockstates/(.+)\.json$', n)
            if not m:
                continue
            ns, bloco = m.group(1), m.group(2)
            if ns not in NS_ALVO:
                continue
            try:
                d = json.loads(z.read(n).decode('utf-8', 'ignore'))
            except Exception:
                continue
            cat.setdefault(ns, {})[bloco] = props_do_blockstate(d)
            achou = True
        if achou:
            jars_lidos += 1
        z.close()

    total = sum(len(v) for v in cat.values())
    io.open('catalogo_blocos.json', 'w', encoding='utf-8', newline='\n').write(
        json.dumps({'so_client': so_client, 'so_server': so_server, 'blocos': cat},
                   ensure_ascii=False, indent=1))

    print('jars do server: %d | jars lidos: %d' % (len(srv), jars_lidos))
    print('so no client: %d jars (blocos deles NAO existem no server)' % len(so_client))
    print('so no server: %d jars' % len(so_server))
    print('blocos indexados: %d' % total)
    for ns in sorted(cat):
        print('  %-22s %4d blocos' % (ns, len(cat[ns])))


if __name__ == '__main__':
    main()
