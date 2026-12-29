#!/usr/bin/env bash
# Simulate the release workflow's validation and packaging contract locally.
#
# This mirrors the checks the release workflow performs, so a broken
# precondition is caught here rather than in CI:
#   - the version resolves from tauri.conf.json and matches Cargo.toml
#   - the tag scheme accepts that version
#   - the frontend builds and passes the asset guard
#   - the artifact names the checksum job expects are the ones the packaging
#     jobs produce
#   - the CI artifact upload names match the download patterns
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
WEB="$ROOT/redalert2"
# The checks below read paths that are relative to the repository root, so
# the script runs from there whatever directory it was invoked from.
cd "$ROOT"
fail=0
note() { printf '  %s\n' "$*"; }
ok()   { printf '  OK   %s\n' "$*"; }
bad()  { printf '  FAIL %s\n' "$*"; fail=1; }

echo "== release pipeline simulation"

VERSION="$(python3 -c 'import json; print(json.load(open("redalert2/src-tauri/tauri.conf.json"))["version"])')"
note "resolved version: $VERSION"

CARGO_VERSION="$(python3 -c '
import re
for line in open("redalert2/src-tauri/Cargo.toml"):
    m = re.match(r"^version\s*=\s*\"([^\"]+)\"", line)
    if m:
        print(m.group(1)); break
')"
if [[ "$CARGO_VERSION" == "$VERSION" ]]; then
    ok "Cargo.toml version matches ($CARGO_VERSION)"
else
    bad "Cargo.toml version $CARGO_VERSION != $VERSION"
fi

ENGINE_VERSION="$(python3 -c '
import re
print(re.search(r"\"([0-9][^\"]*)\"", open("redalert2/src/version.ts").read()).group(1))
')"
if [[ "$ENGINE_VERSION" == "$VERSION" ]]; then
    ok "engine version.ts matches ($ENGINE_VERSION)"
else
    bad "engine version.ts $ENGINE_VERSION != $VERSION"
fi

# Tag scheme accepted by the prepare job.
if grep -q 'ra2-v\${VERSION}' "$ROOT/.github/workflows/release.yml" &&
   grep -q 'engine-v\${VERSION}' "$ROOT/.github/workflows/release.yml"; then
    ok "the prepare job accepts both ra2-v and engine-v tags for this version"
else
    bad "the prepare job tag scheme does not cover this version"
fi

# Every file that carries the version agrees on it.
if python3 "$ROOT/scripts/set-version.py" --check >/dev/null 2>&1; then
    ok "every file agrees on the version"
else
    bad "the version does not agree everywhere"
    python3 "$ROOT/scripts/set-version.py" --check || true
fi

# A release that cannot be signed still has to say so in its notes, and the
# workflow must have a way to publish one.
if grep -q 'allow_unsigned' "$ROOT/.github/workflows/release.yml"; then
    ok "the release workflow can publish an unsigned release when asked"
else
    bad "the release workflow has no way to publish an unsigned release"
fi
if grep -q 'do not establish production signing for every artifact' "$ROOT/scripts/release-publish.py"; then
    ok "release notes qualify signing evidence rather than infer it from secrets"
else
    bad "release notes lack an explicit signing-evidence boundary"
fi

# Exercise the exact write boundary using local Git refs and a fake gh.
if python3 -m unittest discover -s "$ROOT/scripts/tests" -p 'test_release_publish.py' >/dev/null 2>&1; then
    ok "release publication rejects stale/mismatched tags without writing"
else
    bad "release publication safety contract tests failed"
    python3 -m unittest discover -s "$ROOT/scripts/tests" -p 'test_release_publish.py' -v || true
fi

# The artifact names the checksum job requires.
required=(
    "Open-RTS-Engine-\${RELEASE_VERSION}-android.apk"
    "Open-RTS-Engine-\${RELEASE_VERSION}-DEVELOPMENT-\${GITHUB_RUN_NUMBER}-android.apk"
    "Open-RTS-Engine-\${RELEASE_VERSION}-windows-x64-portable.exe"
    "Open-RTS-Engine-\${RELEASE_VERSION}-windows-x64-setup.exe"
    "Open-RTS-Engine-\${RELEASE_VERSION}-macOS-\${ARCH}.dmg"
    "Open-RTS-Engine-\${RELEASE_VERSION}-macOS-\${ARCH}.app.zip"
    "Open-RTS-Engine-\${RELEASE_VERSION}-linux-x64.AppImage"
    "Open-RTS-Engine-\${RELEASE_VERSION}-linux-x64.deb"
    "Open-RTS-Engine-\${RELEASE_VERSION}-linux-x64.rpm"
    "Open-RTS-Engine-\${RELEASE_VERSION}-linux-x64.tar.gz"
)
for artifact in "${required[@]}"; do
    if grep -qF "$artifact" "$ROOT/.github/workflows/release.yml"; then
        ok "release workflow produces $artifact"
    else
        bad "release workflow never produces $artifact"
    fi
done

# Every upload artifact name must match the download pattern the checksum and
# publish jobs glob.
upload_names="$(grep -A 3 'uses: actions/upload-artifact' "$ROOT/.github/workflows/release.yml" | grep -oE 'name: [a-z0-9-]+' | sed 's/name: //' | sort -u)"
for name in $upload_names; do
    if [[ "$name" == openrts-* ]]; then
        ok "upload artifact $name matches the openrts-* download pattern"
    else
        note "upload artifact $name is not part of the openrts-* download set"
    fi
done

# The Rust binary the packaging jobs look for.
BINARY_NAME="$(python3 -c '
import re
text = open("redalert2/src-tauri/Cargo.toml").read()
print(re.search(r"^name\s*=\s*\"([^\"]+)\"", text, re.M).group(1))
')"
note "rust binary: $BINARY_NAME"
for path in "release/${BINARY_NAME}.exe" "Contents/MacOS/${BINARY_NAME}" "release/${BINARY_NAME}"; do
    if grep -qF "$path" "$ROOT/.github/workflows/release.yml"; then
        ok "release workflow locates the binary at $path"
    else
        bad "release workflow does not locate the binary at $path"
    fi
done

# No retail string table may reach the frontend.
if (cd "$WEB" && bun run build >/dev/null 2>&1); then
    ok "frontend production build succeeds"
else
    bad "frontend production build failed"
fi
if python3 "$ROOT/scripts/check-release-assets.py" "$WEB/dist" >/dev/null 2>&1; then
    ok "release asset guard passes on the built frontend"
else
    bad "release asset guard rejected the built frontend"
    python3 "$ROOT/scripts/check-release-assets.py" "$WEB/dist" || true
fi

if [[ "$fail" -eq 0 ]]; then
    echo "== release pipeline simulation PASSED"
else
    echo "== release pipeline simulation FAILED"
fi
exit "$fail"
