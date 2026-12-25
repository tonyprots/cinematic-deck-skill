#!/bin/bash
# Everything that is handed over, built together: the working copy, the public copy, the spare deck. Stops at the first flag.
set -e; cd "$(dirname "$0")"; C=${CHECKS:-__CHECKS__}; PY=${PY:-$HOME/.venvs/playwright/bin/python}
node build.mjs; PUBLIC=1 node build.mjs; export DECK=$PWD/dist/index.html
PUBLIC=$PWD/dist/public.html "$C/slot.sh" "$PY" -I "$C/public.py"; NOTES=0 "$C/slot.sh" "$PY" -I "$C/spare.py" "$PWD/dist/spare.html"
