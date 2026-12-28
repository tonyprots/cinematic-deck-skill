#!/bin/bash
# Everything that is handed over, built together: the working copy, the public copy, the spare deck. Stops at the first flag.
set -e
cd "$(dirname "$0")"
C=${CHECKS:-"$PWD/tools/deck-checks"}
if [ -z "$PY" ] && [ -z "$VIRTUAL_ENV" ] && [ -x "$HOME/.venvs/playwright/bin/python" ]; then PY="$HOME/.venvs/playwright/bin/python"; fi
PY=${PY:-python3}
unset PUBLIC OUT
node build.mjs
PUBLIC=1 node build.mjs
DECK="$PWD/dist/index.html" PUBLIC="$PWD/dist/public.html" "$C/slot.sh" "$PY" -IB "$C/spare.py" --release
echo "For the audience: dist/public.html and dist/spare-public.html only."
