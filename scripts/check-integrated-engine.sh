#!/usr/bin/env bash
# Local, non-publishing gate for this engine. Run after "bun install --frozen-lockfile"
# in redalert2/. Operates on an existing checkout; it never installs data or joins a lobby.
set -euo pipefail
root=$(cd "$(dirname "$0")/.." && pwd)
cd "$root/redalert2"
port=${RA2_QUALIFY_PORT:-4380}
preview=${RA2_QUALIFY_PREVIEW_PORT:-4381}
for p in "$port" "$preview"; do
  [[ $p =~ ^[1-9][0-9]{0,4}$ ]] && ((10#$p <= 65535)) || { echo "Invalid TCP port: $p" >&2; exit 2; }
done
[[ $port != "$preview" ]] || { echo "Dev and preview ports must differ" >&2; exit 2; }
for binary in bun node python3 curl; do command -v "$binary" >/dev/null || { echo "Missing $binary" >&2; exit 2; }; done
[[ -r node_modules/vite/bin/vite.js ]] || { echo "Install redalert2's locked dependencies first" >&2; exit 2; }
logs=$(mktemp -d "${TMPDIR:-/tmp}/ra2-integration.XXXXXX"); echo "Test logs: $logs"
server=
stop_server() { if [[ -n "$server" ]]; then kill "$server" 2>/dev/null || true; wait "$server" 2>/dev/null || true; fi; server=; }
trap stop_server EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
run() { local name=$1; shift; echo "Checking $name"; if "$@" > "$logs/$name.log" 2>&1; then tail -4 "$logs/$name.log"; else tail -50 "$logs/$name.log" >&2; return 1; fi; }
start_server() {
  local mode=$1 target=$2 probe=$3
  export RA2_PLAYTEST_URL="http://127.0.0.1:$target"
  local -a sub=(); [[ $mode == dev ]] || sub=(preview)
  RA2_HTTP=1 RA2_BROWSER_QA=1 node node_modules/vite/bin/vite.js ${sub[@]+"${sub[@]}"} --host 127.0.0.1 --port "$target" --strictPort >"$logs/$mode-vite.log" 2>&1 &
  server=$!
  local n
  for ((n=0; n<120; n++)); do
    if ! kill -0 "$server" 2>/dev/null; then cat "$logs/$mode-vite.log" >&2; return 1; fi
    if curl --max-time 2 -fsS "$RA2_PLAYTEST_URL$probe" >/dev/null 2>&1; then
      # A pre-existing server must not stand in for our failing strict-port process.
      if grep -Fq "127.0.0.1:$target/" "$logs/$mode-vite.log" && kill -0 "$server" 2>/dev/null; then return 0; fi
    fi
    sleep .25
  done
  cat "$logs/$mode-vite.log" >&2; return 1
}
unset RA2_GAMERES_HTTP_URL TAURI_DEV_HOST TAURI_ENV_PLATFORM
run unit bun run test
run replay-oracle bun scripts/qualify-cncnet-replay.ts
run mac-release-contracts python3 -B -m unittest discover -s "$root/scripts/tests" -p test_macos_release_gate.py -v
run mac-player-route-contracts python3 -B -m unittest discover -s "$root/scripts/tests" -p test_mac_player_route.py -v
run typecheck bun run typecheck:entry
run e2e-typecheck bun run typecheck:e2e
run build bun run build
run staging python3 "$root/scripts/check-release-assets.py" dist
run plain-dist-boot bun scripts/qualify-clean-boot.ts
run desktop-bridge-error bun scripts/qualify-clean-boot.ts --desktop-bridge-error
run directory-fallback bun scripts/qualify-clean-boot.ts --directory-fallback
# Independent compiled authored fixture: normal game input, selection, commands, win.
run match-controls bun scripts/qualify-match-controls.ts
run sidebar-pointer bun scripts/qualify-sidebar-pointer.ts
run mo-map-source bun scripts/qualify-mo-map-source.ts
start_server dev "$port" "/@react-refresh"
for gate in first-run menu-input owned-art-import mod-archive engineer-lobby branching-campaign theme-playback skirmish-backdrop mod-prerequisite elite-garrison open-transport; do
  run "$gate" bun "scripts/qualify-$gate.ts"
done
run mod-capabilities bun scripts/qualify-mod-capabilities.ts
run lazy-audio-bag bun scripts/check-lazy-audio-bag.ts
run audio-lifecycle bun scripts/qualify-audio-lifecycle.ts
stop_server
start_server preview "$preview" "/"
run compiled-first-run bun scripts/qualify-first-run.ts
# Exercise the public web app entry without owned files and without public CnCNet traffic.
# The directory requests in this test are fulfilled by local synthetic responses.
run compiled-cncnet env -u PLAYTEST_RETAIL_DIR PLAYTEST_URL="$RA2_PLAYTEST_URL/" bun scripts/playtest-cncnet.ts
echo "PASS: regression, replay oracle, Mac evidence contracts, build, staging, development journeys including declarative mod import and capability diagnostics, scaled sidebar pointer, lazy sound-container import, silent Web Audio lifecycle, silent theme playback, score results, stock-YR authored backdrop, authored mod prerequisites, elite garrison and open-transport combat, served MO map identity, compiled match controls, plain static boot, compiled first run and CnCNet inspector. Evidence: $logs"
