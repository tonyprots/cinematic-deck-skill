#!/bin/bash
# A ready project of a show: new-show.sh <new folder>. Three finished example scenes, the engine, build, notes, public copy.
# MODULES=/path/node_modules links an installed three and esbuild instead of running npm install.
set -e; S="$(cd "$(dirname "$0")/.." && pwd)"; T=${1:?"usage: new-show.sh <new folder>"}; [ -e "$T" ] && { echo "$T already exists"; exit 1; }
mkdir -p "$(dirname "$T")"; cp -R "$S/assets/starter" "$T"; T="$(cd "$T" && pwd)"; mkdir "$T/engine"
for f in show-engine show-look show-seams show-text show-desk show-camera smooth-show floor-reflection scene-light surfaces hardware sculpt figure wardrobe scene-sound air soft-shadow clear-water picture; do cp "$S/assets/$f.js" "$T/engine/"; done
sed "s|__CHECKS__|$S/scripts/deck-checks|" "$S/assets/starter/release.sh" > "$T/release.sh"; chmod +x "$T/release.sh"; printf 'node_modules\ndist\n' > "$T/.gitignore"; cd "$T"
if [ -n "$MODULES" ]; then ln -s "$MODULES" node_modules; else npm install --no-fund --no-audit; fi
node build.mjs; echo "Open $T/dist/index.html. Next: src/show.js (scenes and order), src/kit.js (materials and light), src/scenes/."
