"""Copia o DreamMaze (deployado + ferramentas) para o clone do repo de backup."""
import os
import shutil

SRC = r"C:\Users\lucas\Desktop\Kubejs Server\_tools\dreammaze"
REPO = os.environ.get("MM_REPO") or r"C:/Users/lucas/AppData/Local/hermes/cache/scratch/mm-backup"
SERVER = r"\\100.94.47.19\minecraft\f4ad73b0-0f2c-4580-8890-eff0e929a282\kubejs"

IGNORAR = {
    'dump.json', 'dump_4x4.json', 'bits.json', 'lamp_preview.png',
    '_chk_left.png', '_chk_right.png',
    # caches regeneraveis: sozinhos somavam ~36 MB e travavam o push.
    # regenerar com: python catalogo.py  /  python audit_salas.py
    'jar_index.json', 'catalogo_blocos.json',
}
IGNORAR_EXT = ('.bak_fine', '.bak_f56', '.bak_paint', '.bak_fire', '.bak_v3', '.bak_rooms',
               '.bak_chests', '.bak_plan', '.pyc', '.log')


def copiar_arvore(origem, destino, filtro=None):
    n = 0
    for raiz, dirs, arqs in os.walk(origem):
        dirs[:] = [d for d in dirs if d not in ('__pycache__', '.git', 'node_modules')]
        rel = os.path.relpath(raiz, origem)
        for a in arqs:
            if a in IGNORAR or a.endswith(IGNORAR_EXT):
                continue
            if filtro and not filtro(a):
                continue
            dst_dir = os.path.join(destino, rel) if rel != '.' else destino
            os.makedirs(dst_dir, exist_ok=True)
            shutil.copy2(os.path.join(raiz, a), os.path.join(dst_dir, a))
            n += 1
    return n


# 1) ferramentas de desenvolvimento
n1 = copiar_arvore(SRC, os.path.join(REPO, 'tools', 'dreammaze'))
print('tools/dreammaze:', n1, 'arquivos')

# 2) arquivos que estao rodando no servidor
deploy = [
    (os.path.join(SERVER, 'server_scripts', 'dreammaze.js'), 'server_scripts/dreammaze.js'),
    (os.path.join(SERVER, 'server_scripts', 'dreammaze_horror.js'), 'server_scripts/dreammaze_horror.js'),
    (os.path.join(SERVER, 'startup_scripts', 'dreammaze_boot.js'), 'startup_scripts/dreammaze_boot.js'),
    (os.path.join(SERVER, 'startup_scripts', 'dreammaze_lamp.js'), 'startup_scripts/dreammaze_lamp.js'),
]
n2 = 0
for origem, rel in deploy:
    if not os.path.exists(origem):
        print('  FALTA:', origem)
        continue
    dst = os.path.join(REPO, rel.replace('/', os.sep))
    os.makedirs(os.path.dirname(dst), exist_ok=True)
    shutil.copy2(origem, dst)
    n2 += 1
    print('  ok:', rel, os.path.getsize(dst), 'bytes')

# 3) datapack + assets do servidor
n3 = copiar_arvore(os.path.join(SERVER, 'data', 'dreammaze'), os.path.join(REPO, 'data', 'dreammaze'))
n4 = copiar_arvore(os.path.join(SERVER, 'assets', 'dreammaze'), os.path.join(REPO, 'assets', 'dreammaze'))
print('data/dreammaze:', n3, '| assets/dreammaze:', n4)
print('TOTAL copiado:', n1 + n2 + n3 + n4)
