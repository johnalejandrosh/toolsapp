#!/usr/bin/env bash
# Construye el Alpine de la Terminal (v86) y lo deja en public/linux.
# Requiere Docker solo aquí: en ejecución todo es WebAssembly en el navegador.
set -euo pipefail
cd "$(dirname "$0")"
ROOT=$(cd .. && pwd)
CACHE=.cache
VARIANT=terminal
SRC=.
OUT="$ROOT/public/linux"
TAG=toolbox/alpine-v86

command -v docker >/dev/null || { echo "Falta Docker"; exit 1; }
docker info >/dev/null 2>&1 || { echo "Docker no está corriendo: abre Docker Desktop"; exit 1; }
mkdir -p "$CACHE" "$OUT"

# Contexto: Dockerfile + archivos del sistema + tu config de tmux (la misma que sirve /tmux/install.sh)
CTX="$CACHE/ctx-$VARIANT"
rm -rf "$CTX" && mkdir -p "$CTX/dotfiles"
cp -R "$SRC/Dockerfile" "$SRC/rootfs" "$CTX/"
cp -R shared "$CTX/shared"
cp "$ROOT/dotfiles/tmux/tmux.conf" "$CTX/dotfiles/" && cp -R "$ROOT/dotfiles/tmux/scripts" "$CTX/dotfiles/"

TZ_NAME=$(readlink /etc/localtime 2>/dev/null | sed 's#.*/zoneinfo/##' || true)
docker build "$CTX" --platform linux/386 --build-arg TZ="${TZ_NAME:-UTC}" --tag "$TAG"
NAME="toolbox-$VARIANT-export"
docker rm -f "$NAME" >/dev/null 2>&1 || true
docker create --platform linux/386 --name "$NAME" "$TAG" >/dev/null
docker export "$NAME" -o "$CACHE/rootfs-$VARIANT.tar"
docker rm "$NAME" >/dev/null
# Sin /.dockerenv: si no, OpenRC cree que corre en Docker y no arranca udev ni devfs
# (el tar de macOS ignora --delete, así que se filtra con Python)
python3 - "$CACHE/rootfs-$VARIANT.tar" <<'PY'
import sys, tarfile, os
src = sys.argv[1]; tmp = src + ".tmp"
with tarfile.open(src) as a, tarfile.open(tmp, "w", format=tarfile.GNU_FORMAT) as b:
    for m in a:
        if m.name.lstrip("./") == ".dockerenv":
            continue
        b.addfile(m, a.extractfile(m) if m.isreg() else None)
os.replace(tmp, src)
PY

# Herramientas de v86 (Python + zstandard en un entorno aislado)
if [ ! -x "$CACHE/venv/bin/python" ]; then
  python3 -m venv "$CACHE/venv" && "$CACHE/venv/bin/pip" install -q zstandard
fi
rm -rf "$OUT/flat" && mkdir -p "$OUT/flat"
"$CACHE/venv/bin/python" tools/fs2json.py --zstd --out "$OUT/fs.json" "$CACHE/rootfs-$VARIANT.tar"
"$CACHE/venv/bin/python" tools/copy-to-sha256.py --zstd "$CACHE/rootfs-$VARIANT.tar" "$OUT/flat" >/dev/null

# Emulador: mismo build para el snapshot (Node) y el navegador, si no el estado no es compatible
mkdir -p "$ROOT/public/v86"
cp "$ROOT/node_modules/v86/build/v86.wasm" "$ROOT/node_modules/v86/build/libv86.mjs" "$ROOT/public/v86/"

# Snapshot con el sistema ya arrancado: en el navegador aparece en segundos
node snapshot.mjs
echo "Listo: $(du -sh "$OUT" | cut -f1) en ${OUT#$ROOT/}"
