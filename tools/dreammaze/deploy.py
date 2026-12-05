#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Copia o DreamMaze (datapack + scripts) para uma ou mais pastas kubejs/.

  python3.12 deploy.py                 # espelho local + servidor ao vivo
  python3.12 deploy.py <dir_kubejs>... # alvos especificos

Nao toca em nada fora de:
  <kubejs>/data/dreammaze/
  <kubejs>/server_scripts/dreammaze.js
  <kubejs>/startup_scripts/dreammaze_boot.js
"""
import hashlib
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))

# (arquivo local, subpasta no destino, nome no destino)
# O horror.js NAO estava nesta lista: os deploys anteriores nunca o copiaram e a
# divergencia entre local e servidor passou despercebida por varias rodadas.
SCRIPTS = [
    ("dreammaze.js", "server_scripts", "dreammaze.js"),
    ("horror.js", "server_scripts", "dreammaze_horror.js"),
    ("dreammaze_boot.js", "startup_scripts", "dreammaze_boot.js"),
    ("expedition_ticket.js", "server_scripts", "expedition_ticket.js"),
]


def md5(caminho):
    h = hashlib.md5()
    with open(caminho, "rb") as f:
        for bloco in iter(lambda: f.read(1 << 20), b""):
            h.update(bloco)
    return h.hexdigest()

TARGETS = [
    r"C:/Users/lucas/Desktop/Kubejs Server/kubejs",
    r"//100.94.47.19/minecraft/f4ad73b0-0f2c-4580-8890-eff0e929a282/kubejs",
]


def deploy(target):
    if not os.path.isdir(target):
        print("  IGNORADO (nao existe): " + target)
        return False
    src_data = os.path.join(HERE, "out", "data", "dreammaze")
    dst_data = os.path.join(target, "data", "dreammaze")
    if os.path.isdir(dst_data):
        shutil.rmtree(dst_data)
    shutil.copytree(src_data, dst_data)

    ok = True
    for local, sub, nome in SCRIPTS:
        origem = os.path.join(HERE, local)
        if not os.path.isfile(origem):
            print("  FALTA o local: " + origem)
            ok = False
            continue
        destino = os.path.join(target, sub, nome)
        os.makedirs(os.path.dirname(destino), exist_ok=True)
        if os.path.isfile(destino):
            shutil.copy2(destino, destino + ".bak_deploy")
        shutil.copy2(origem, destino)
        a, b = md5(origem), md5(destino)
        if a != b:
            ok = False
        print("  %-22s %s  %s" % (nome, a[:12], "ok" if a == b else "DIVERGIU"))

    n = sum(len(f) for _, _, f in os.walk(dst_data))
    print("  %s %s  (%d arquivos de datapack)" % ("OK" if ok else "FALHA", target, n))
    return ok


def main():
    targets = sys.argv[1:] or TARGETS
    for t in targets:
        print("-> " + t)
        deploy(t)
    print("\nReinicie o servidor (dimensao nova so entra no registro no boot).")
    print("Depois: /dreammaze enter   |   /dreammaze leave   |   /dreammaze status")


if __name__ == "__main__":
    main()
