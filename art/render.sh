#!/bin/sh
# Re-renders the sign and the service objects into frontend/src/assets (about 20 minutes on a laptop).
# Needs Blender 5.3 (set BLENDER=/path/to/blender), ImageMagick, Python 3 with numpy and Pillow,
# and `npm ci` done in frontend/ (the brand font comes from there).
set -eu
cd "$(dirname "$0")"
mkdir -p out
r() { "${BLENDER:-blender}" -b --python-exit-code 1 -P "$@" >>out/render.log 2>&1 || { tail -20 out/render.log; exit 1; }; }
r items.py -- out="$PWD/out/item" w=1000 h=750 s=40
for shot in "port w=960 h=800" "land w=1600 h=1000"; do
  name=${shot%% *}
  # shellcheck disable=SC2086
  r sign.py -- out="$PWD/out/$name" ${shot#* } s=48 shot="$name" only=passes
  # shellcheck disable=SC2086
  r sign.py -- out="$PWD/out/$name-height.png" ${shot#* } shot="$name" only=height
done
python3 export.py out ../frontend/src/assets
