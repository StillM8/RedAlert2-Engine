#!/usr/bin/env bash
# Run the exact Android ZIP staging helper on authored ZIPs using only Java.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
OUT="$(mktemp -d)"
trap 'rm -rf "$OUT"' EXIT
SOURCES=(
  "$ROOT/android/app/src/main/java/io/stillm8/rtsengine/ModZipExtractor.java"
  "$ROOT/android/tests/ModZipExtractorTest.java"
)
if command -v javac >/dev/null 2>&1; then
  javac --release 17 -d "$OUT" "${SOURCES[@]}"
else
  # Some Java runtime images retain jdk.compiler without the javac binary
  # or ct.sym history. Compile source/target 17 using that available compiler.
  java -m jdk.compiler/com.sun.tools.javac.Main -source 17 -target 17 -d "$OUT" "${SOURCES[@]}"
fi
java -cp "$OUT" io.stillm8.rtsengine.ModZipExtractorTest
