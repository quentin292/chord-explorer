#!/usr/bin/env bash
# Régénère les images des maquettes avec Edge, une par variante, en parallèle.
cd "$(dirname "$0")" || exit 1
for v in "${@:-a b c}"; do for x in $v; do
  "/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe" --headless --disable-gpu --hide-scrollbars --user-data-dir="$(cygpath -w "${TMPDIR:-/tmp}/edge-$x")" --window-size=1440,900 --force-device-scale-factor=1.5 --virtual-time-budget=6000 --screenshot="$(cygpath -w "$PWD/maquette-$x.png")" "file:///$(cygpath -m "$PWD/maquettes.html")#$x" >/dev/null 2>&1 &
done; done; wait; ls -la maquette-*.png
