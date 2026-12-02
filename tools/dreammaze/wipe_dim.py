#!/usr/bin/env python3
"""wipe_dim.py — apaga as chunks da dimensao dreammaze (geometria antiga).

A dimensao muda de forma (v1: parede de 10 / corredor de 10 ; v2: parede de 1 /
corredor de 5). Chunk antigo + chunk novo no mesmo lugar = labirinto quebrado,
entao o mundo da dimensao precisa nascer de novo.

    python3.12 wipe_dim.py            # mostra o que vai apagar
    python3.12 wipe_dim.py --force    # apaga

O servidor PRECISA estar parado. Se estiver rodando, o Windows/SMB recusa ou o
servidor reescreve os arquivos no proximo save.
"""
import os
import shutil
import sys
import time

SHARES = [
    r"//100.94.47.19/minecraft/f4ad73b0-0f2c-4580-8890-eff0e929a282/world/dimensions/dreammaze",
    r"C:/Users/lucas/Desktop/Kubejs Server/world/dimensions/dreammaze",
]


def size_of(path):
    total = 0
    files = 0
    for root, _, fs in os.walk(path):
        for f in fs:
            try:
                total += os.path.getsize(os.path.join(root, f))
                files += 1
            except OSError:
                pass
    return files, total


def main():
    force = "--force" in sys.argv
    did = 0
    for p in SHARES:
        if not os.path.isdir(p):
            print(f"  (nao existe) {p}")
            continue
        files, total = size_of(p)
        print(f"  {p}\n    {files} arquivos, {total/1e6:.1f} MB")
        if not force:
            continue
        backup = p + ".old_" + time.strftime("%Y%m%d_%H%M%S")
        try:
            os.rename(p, backup)
            print(f"    -> movido para {backup} (apague quando confirmar que o novo labirinto esta bom)")
            did += 1
        except OSError as e:
            print(f"    FALHOU: {e}\n    o servidor provavelmente esta rodando — pare o servidor e tente de novo")
    if not force:
        print("\n(dry-run) use --force para apagar. Servidor parado, por favor.")
    return 0 if did or not force else 1


if __name__ == "__main__":
    sys.exit(main())
