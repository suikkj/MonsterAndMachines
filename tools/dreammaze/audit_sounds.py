"""Confere TODO id de som usado em horror.js/dreammaze.js contra os jars reais.

Fontes:
  - vanilla 1.21.1: assets/minecraft/sounds.json (o client jar do CurseForge vem
    sem assets, entao usa o universal do NeoForge que tiver mais eventos)
  - mods do pack: assets/<ns>/sounds.json
"""
import glob
import io
import json
import re
import sys
import zipfile

MODS = {
    'horror_element_mod': r"C:/Users/lucas/curseforge/minecraft/Instances/Ato 2 - Entre Monstros e Máquinas Official/mods/horror_element_mod-1.6.2-neoforge-1.21.1.jar",
    'discerning_the_eldritch': r"C:/Users/lucas/curseforge/minecraft/Instances/Ato 2 - Entre Monstros e Máquinas Official/mods/discerning_the_eldritch-1.4.6-1.21.jar",
}


def acha_vanilla():
    cands = glob.glob(r"C:/Users/lucas/curseforge/minecraft/Install/libraries/net/neoforged/neoforge/*/*-universal.jar")
    melhor, n = None, 0
    for c in cands:
        try:
            with zipfile.ZipFile(c) as z:
                if 'assets/minecraft/sounds.json' not in z.namelist():
                    continue
                d = json.loads(z.read('assets/minecraft/sounds.json').decode('utf-8', 'ignore'))
                if len(d) > n:
                    melhor, n = c, len(d)
        except Exception:
            pass
    return melhor, n


validos = set()
import os
cache = 'vanilla_sounds.json'
if os.path.exists(cache):
    d = json.loads(io.open(cache, encoding='utf-8').read())
    for k in d:
        validos.add('minecraft:' + k)
    print('vanilla: %d eventos  (cache local 1.21.1)' % len(d))
else:
    jar, qtd = acha_vanilla()
    if jar and qtd > 100:
        with zipfile.ZipFile(jar) as z:
            d = json.loads(z.read('assets/minecraft/sounds.json').decode('utf-8', 'ignore'))
            for k in d:
                validos.add('minecraft:' + k)
        print('vanilla: %d eventos  (%s)' % (qtd, jar))
    else:
        print('ATENCAO: sem lista vanilla (baixe vanilla_sounds.json)')

for ns, caminho in MODS.items():
    try:
        with zipfile.ZipFile(caminho) as z:
            nome = 'assets/%s/sounds.json' % ns
            if nome in z.namelist():
                d = json.loads(z.read(nome).decode('utf-8', 'ignore'))
                for k in d:
                    validos.add(ns + ':' + k)
                print('%s: %d eventos' % (ns, len(d)))
    except Exception as e:
        print('%s: NAO LIDO (%s)' % (ns, e))

falhas = 0
for arquivo in ('horror.js', 'dreammaze.js'):
    s = io.open(arquivo, encoding='utf-8').read()
    sons = set(m.group(1) for m in re.finditer(r"snd\([^;\n]{0,220}?'([a-z_]+:[a-z0-9_.]+)'", s))
    # ids usados em playSound / outros helpers
    for m in re.finditer(r"playSound\([^;]*?'([a-z_]+:[a-z0-9_.]+)'", s):
        sons.add(m.group(1))
    sons = set(u for u in sons if '.' in u.split(':', 1)[1])   # id de som sempre tem ponto
    print('\n%s: %d ids' % (arquivo, len(sons)))
    ruins = [u for u in sorted(sons) if u not in validos]
    for u in ruins:
        print('   X inexistente: %s' % u)
    if ruins:
        falhas += len(ruins)
    elif sons:
        print('   todos existem nos jars')

print('\nRESULTADO: %s' % ('TODOS OS SONS EXISTEM' if falhas == 0 else '%d SOM(NS) INEXISTENTE(S)' % falhas))
sys.exit(1 if falhas else 0)
