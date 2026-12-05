#!/usr/bin/env bash
set -euo pipefail
node --test infrastructure/test/*.test.mjs
for s in infrastructure/*.mjs infrastructure/tools/*.mjs; do node --check "$s"; done
python3 infrastructure/tools/build.py site
python3 infrastructure/tools/verify.py
temp=$(mktemp)
trap 'rm -f "$temp"' EXIT
find site/infrastructure -type f -exec sha256sum {} + | sort > "$temp"
python3 infrastructure/tools/build.py site
find site/infrastructure -type f -exec sha256sum {} + | sort | diff -u "$temp" -
