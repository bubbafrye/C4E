#!/bin/zsh
set -euo pipefail
ROOT="/Users/jhf/Desktop/PROJ/C4E-search"
cd "$ROOT"
exec /usr/bin/python3 -m c4e.serve
