#!/bin/sh
set -eu
ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
PYTHON=$(command -v python3 || true)
if [ -z "$PYTHON" ]; then
    printf '%s\n' "Python 3 is unavailable. Install Apple's Xcode Command Line Tools, then run Tools again." >&2
    exit 1
fi
exec "$PYTHON" "$ROOT/scripts/setup-macos.py"
