#!/usr/bin/env sh
# Baixa os IWADs livres do Freedoom (licença BSD) para wads/.
set -eu
VERSION="${FREEDOOM_VERSION:-0.13.0}"
DIR="$(cd "$(dirname "$0")/.." && pwd)/wads"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

mkdir -p "$DIR"
curl -fsSL -o "$TMP/freedoom.zip" \
  "https://github.com/freedoom/freedoom/releases/download/v${VERSION}/freedoom-${VERSION}.zip"
unzip -q -o "$TMP/freedoom.zip" -d "$TMP"
cp "$TMP/freedoom-${VERSION}/freedoom1.wad" "$TMP/freedoom-${VERSION}/freedoom2.wad" "$DIR/"
cp "$TMP/freedoom-${VERSION}/COPYING.txt" "$DIR/FREEDOOM-COPYING.txt"
echo "Freedoom ${VERSION} instalado em $DIR"
