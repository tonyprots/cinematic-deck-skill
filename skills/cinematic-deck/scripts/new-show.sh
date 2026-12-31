#!/bin/bash
# A ready project of a show: new-show.sh <new folder>. Three finished example scenes, the engine, build, notes, public copy.
# MODULES=/path/node_modules links an installed three and esbuild instead of running npm install.
set -e
S="$(cd "$(dirname "$0")/.." && pwd)"
T=${1:?"usage: new-show.sh <new folder>"}
if [ -e "$T" ] || [ -L "$T" ]; then echo "$T already exists"; exit 1; fi
if [ -n "$MODULES" ]; then MODULES="$(cd "$MODULES" && pwd)"; fi
mkdir -p "$(dirname "$T")"
cp -R "$S/assets/starter" "$T"
T="$(cd "$T" && pwd)"
mkdir -p "$T/engine" "$T/tools/deck-checks"
cp "$S/assets"/show-*.js "$T/engine/"
for f in smooth-show floor-reflection scene-light surfaces hardware sculpt figure wardrobe scene-sound air soft-shadow weather see-through clear-water picture; do cp "$S/assets/$f.js" "$T/engine/"; done
cp -R "$S/licenses" "$T/licenses"
cp "$S/scripts/deck-checks"/{_deck.py,slot.sh,public.py,spare.py} "$T/tools/deck-checks/"
chmod +x "$T/release.sh" "$T/tools/deck-checks/slot.sh"
printf 'node_modules\ndist\n__pycache__\n' > "$T/.gitignore"
cd "$T"
if [ -n "$MODULES" ]; then ln -s "$MODULES" node_modules; else npm install --no-fund --no-audit; fi
unset PUBLIC OUT
node build.mjs; echo "Open $T/dist/index.html. Next: src/show.js (scenes and order), src/kit.js (materials and light), src/scenes/."
