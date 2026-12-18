#!/bin/zsh
set -euo pipefail
ROOT="/Users/jhf/Desktop/PROJ/C4E-search"
cd "$ROOT"
/usr/bin/python3 -m c4e.run >> "$ROOT/output/run.log" 2>&1
