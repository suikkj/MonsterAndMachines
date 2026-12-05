#!/usr/bin/env bash
# ============================================================================
#  backup.sh — manda o DreamMaze para o GitHub (suikkj/MonsterAndMachines)
#
#  Uso:  ./backup.sh ["mensagem opcional"]
#
#  Faz um clone raso novo a cada execucao (nunca diverge), copia
#    - os arquivos que estao rodando no servidor (server/startup/data/assets)
#    - a pasta de ferramentas (tools/dreammaze)
#  e faz commit + push em main.
# ============================================================================
set -e

AQUI="$(cd "$(dirname "$0")" && { pwd -W 2>/dev/null || pwd; })"
# a URL leva o usuario de proposito: o GCM tem DUAS contas (DoceVenenoModa e
# suikkj) e, sem o usuario, abre um dialogo invisivel e o push trava no timeout.
REPO_URL="https://suikkj@github.com/suikkj/MonsterAndMachines.git"
WORK="${LOCALAPPDATA:-C:/Users/lucas/AppData/Local}/Temp/mm-backup-$$"
MSG="${1:-backup: dreammaze $(date '+%Y-%m-%d %H:%M')}"

echo ">> clonando $REPO_URL"
rm -rf "$WORK"
git clone -q --depth 1 "$REPO_URL" "$WORK"

echo ">> copiando arquivos"
MM_REPO="$WORK" python3.12 "$AQUI/_backup_to_repo.py"

cd "$WORK"
git config user.name "suikkj_"
git config user.email "lucasoliprogramador@gmail.com"
git add -A
if git diff --cached --quiet; then
  echo ">> nada mudou desde o ultimo backup"
else
  git commit -q -m "$MSG"
  echo ">> enviando"
  GIT_TERMINAL_PROMPT=0 timeout 180 git push -q origin main
  echo ">> OK: $(git log --oneline -1)"
fi

rm -rf "$WORK"
