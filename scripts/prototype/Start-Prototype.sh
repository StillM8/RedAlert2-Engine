#!/bin/sh
set -eu
ROOT=$(CDPATH= cd "$(dirname "$0")" && pwd)
if command -v bun >/dev/null 2>&1; then
    exec bun "$ROOT/serve.mjs" "$@"
fi
if command -v node >/dev/null 2>&1; then
    exec node "$ROOT/serve.mjs" "$@"
fi
echo "Bun or Node.js 18+ was not found. Install one yourself; no software was downloaded." >&2
echo "See README-PROTOTYPE.txt." >&2
exit 1
