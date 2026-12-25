#!/bin/bash
# Everything that is handed over, built together: the working copy, the public copy, the spare deck. Stops at the first flag.
set -e
cd "$(dirname "$0")"
C=${CHECKS:-"$PWD/tools/deck-checks"}
if [ -z "$PY" ] && [ -z "$VIRTUAL_ENV" ] && [ -x "$HOME/.venvs/playwright/bin/python" ]; then PY="$HOME/.venvs/playwright/bin/python"; fi
PY=${PY:-python3}
check() { "$C/slot.sh" "$PY" -I "$C/$1.py" "${@:2}"; }
unset PUBLIC OUT
node build.mjs
PUBLIC=1 node build.mjs
working="$PWD/dist/index.html"
public="$PWD/dist/public.html"
DECK="$working" PUBLIC="$public" check public
DECK="$working" NOTES=1 check spare "$PWD/dist/spare-presenter.html"
DECK="$public" NOTES=0 check spare "$PWD/dist/spare-public.html"
echo "For the audience: dist/public.html and dist/spare-public.html only."
