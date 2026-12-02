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
import os
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__))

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

    shutil.copy2(os.path.join(HERE, "dreammaze.js"),
                 os.path.join(target, "server_scripts", "dreammaze.js"))
    shutil.copy2(os.path.join(HERE, "dreammaze_boot.js"),
                 os.path.join(target, "startup_scripts", "dreammaze_boot.js"))
    # bilhete de expedicao agora aponta para o DreamMaze (backup fica no destino)
    tgt_ticket = os.path.join(target, "server_scripts", "expedition_ticket.js")
    if os.path.isfile(tgt_ticket):
        shutil.copy2(tgt_ticket, tgt_ticket + ".bak_deploy")
    shutil.copy2(os.path.join(HERE, "expedition_ticket.js"), tgt_ticket)

    n = sum(len(f) for _, _, f in os.walk(dst_data))
    print("  OK " + target + "  (" + str(n) + " arquivos de datapack + 3 scripts)")
    return True


def main():
    targets = sys.argv[1:] or TARGETS
    for t in targets:
        print("-> " + t)
        deploy(t)
    print("\nReinicie o servidor (dimensao nova so entra no registro no boot).")
    print("Depois: /dreammaze enter   |   /dreammaze leave   |   /dreammaze status")


if __name__ == "__main__":
    main()
