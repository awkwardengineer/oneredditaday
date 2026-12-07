#!/usr/bin/env bash
# Build a Chrome Web Store ZIP with runtime files only.
# Excludes: media/, docs/, scripts/, .git, _metadata, .claude, .cursor, README, etc.
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT_DIR="${ROOT}/dist"
VERSION="$(python3 -c "import json; print(json.load(open('${ROOT}/manifest.json'))['version'])")"
ZIP_PATH="${OUT_DIR}/oneredditaday-${VERSION}.zip"

mkdir -p "${OUT_DIR}"
rm -f "${ZIP_PATH}"

cd "${ROOT}"
zip -r "${ZIP_PATH}" \
  manifest.json \
  background.js \
  content.js \
  db.js \
  styles.css \
  background \
  icons \
  rules \
  -x "*.DS_Store" "**/.git/**" "**/_metadata/**"

echo "Wrote ${ZIP_PATH}"
unzip -l "${ZIP_PATH}"
