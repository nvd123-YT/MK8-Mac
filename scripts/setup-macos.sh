#!/bin/sh
set -eu

ROOT=$(CDPATH= cd -- "$(dirname -- "$0")/.." && pwd)
BREW=$(command -v brew || true)
if [ -z "$BREW" ] && [ -x /opt/homebrew/bin/brew ]; then BREW=/opt/homebrew/bin/brew; fi
if [ -z "$BREW" ] && [ -x /usr/local/bin/brew ]; then BREW=/usr/local/bin/brew; fi
if [ -z "$BREW" ]; then
    printf '%s\n' "Homebrew is required for the macOS build tools." \
        "Install Homebrew first, then run Tools again." >&2
    exit 1
fi
export MK8_BREW="$BREW"
export PATH="$(dirname "$BREW"):$PATH"
"$BREW" install python@3.12
PYTHON=$("$BREW" --prefix python@3.12)/bin/python3.12
exec "$PYTHON" "$ROOT/scripts/setup-macos.py"
