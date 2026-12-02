#!/usr/bin/env python3
"""rhino_check.py — roda o dreammaze.js no Rhino REAL do KubeJS (dev.latvian.mods.rhino).

O Rhino do KubeJS NAO e o do navegador: `var` e BLOCK-SCOPED (declarar dentro de
while/if e usar depois do bloco da ReferenceError) e modo estrito barra variavel
implicita. Testar so no Node nao pega nada disso.

    python3.12 rhino_check.py            # compila (1a vez) e roda o sweep

Sai com codigo != 0 se alguma checagem falhar. Requer java + javac no PATH.
"""
import os
import shutil
import subprocess
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
CACHE = os.path.expanduser("~/AppData/Local/hermes/cache/scratch/rhino")
JAR_SRC = [
    "//100.94.47.19/minecraft/f4ad73b0-0f2c-4580-8890-eff0e929a282/mods/rhino-2101.2.7-build.85.jar",
]


def run(argv, cwd=None):
    # lista de argumentos, sem shell: nada aqui vem de entrada do usuario
    r = subprocess.run(argv, cwd=cwd, text=True,
                       stdout=subprocess.PIPE, stderr=subprocess.STDOUT)
    return r.returncode, (r.stdout or "")


def main():
    os.makedirs(CACHE, exist_ok=True)
    jar = os.path.join(CACHE, "rhino.jar")
    if not os.path.exists(jar):
        src = next((p for p in JAR_SRC if os.path.exists(p)), None)
        if not src:
            print("jar do Rhino nao encontrado; rode com o share montado")
            return 2
        shutil.copy2(src, jar)
        print(f"jar copiado: {jar}")

    # fontes ficam junto deste script
    for f in ("RhinoRun.java", "rhino_sweep.js"):
        shutil.copy2(os.path.join(HERE, f), os.path.join(CACHE, f))
    shutil.copy2(os.path.join(HERE, "dreammaze.js"), os.path.join(CACHE, "dreammaze.js"))

    rc, out = run(["javac", "-cp", "rhino.jar", "RhinoRun.java"], cwd=CACHE)
    if rc != 0:
        print("javac falhou:\n" + out)
        return 2

    rc, out = run(["java", "-cp", ".;rhino.jar", "RhinoRun", "dreammaze.js", "rhino_sweep.js"], cwd=CACHE)
    print(out.strip())
    if "0 falhas" not in out:
        print("\n>>> RHINO REPROVOU")
        return 1
    print("\n>>> RHINO OK")
    return 0


if __name__ == "__main__":
    sys.exit(main())
