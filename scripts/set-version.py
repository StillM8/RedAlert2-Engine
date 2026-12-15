#!/usr/bin/env python3
"""Set or verify the project version in every place it appears.

The version lives in five files that are built by different toolchains, so
they drift apart easily. The release contract reads the Tauri configuration
and the crate manifest, while the web build reads the TypeScript constant
and the Android build reads its own Gradle default. A release in which those
disagree ships a product whose about box disagrees with its package.

    scripts/set-version.py 0.2.0-beta.1     # set the version everywhere
    scripts/set-version.py --check          # verify they all agree
    scripts/set-version.py --show           # print the current version
"""
from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]

# The version and the pattern that finds it, for each file.
VERSION_LOCATIONS: list[tuple[Path, str]] = [
    (ROOT / "redalert2" / "src" / "version.ts", r'(export const version: string = ")([^"]+)(";)'),
    (ROOT / "redalert2" / "package.json", r'("version"\s*:\s*")([^"]+)(")'),
    (ROOT / "redalert2" / "src-tauri" / "tauri.conf.json", r'("version"\s*:\s*")([^"]+)(")'),
    (ROOT / "redalert2" / "src-tauri" / "Cargo.toml", r'(^version\s*=\s*")([^"]+)(")'),
    # The lock file carries the crate's own version. Cargo refuses to build
    # with --locked when it disagrees with the manifest, so it is part of the
    # version rather than a build artefact.
    (ROOT / "redalert2" / "src-tauri" / "Cargo.lock", r'(name = "open-rts-engine-desktop"\nversion = ")([^"]+)(")'),
    (ROOT / "android" / "app" / "build.gradle.kts", r'(\.orElse\(")([^"]+)(")'),
]


def read_version(path: Path, pattern: str) -> str | None:
    text = path.read_text(encoding="utf-8")
    match = re.search(pattern, text, re.MULTILINE)
    return match.group(2) if match else None


def write_version(path: Path, pattern: str, version: str) -> bool:
    text = path.read_text(encoding="utf-8")
    updated, count = re.subn(pattern, lambda m: f"{m.group(1)}{version}{m.group(3)}", text, flags=re.MULTILINE)
    if count == 0:
        return False
    if updated != text:
        path.write_text(updated, encoding="utf-8")
    return True


def valid_version(value: str) -> bool:
    # A semantic version with an optional pre-release suffix.
    return bool(re.fullmatch(r"\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?", value))


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("version", nargs="?", help="the version to set")
    parser.add_argument("--check", action="store_true", help="verify that every file agrees")
    parser.add_argument("--show", action="store_true", help="print the current version")
    args = parser.parse_args()

    missing = [path for path, _ in VERSION_LOCATIONS if not path.exists()]
    if missing:
        for path in missing:
            print(f"error: {path} does not exist", file=sys.stderr)
        return 2

    versions = {path: read_version(path, pattern) for path, pattern in VERSION_LOCATIONS}
    distinct = {value for value in versions.values() if value is not None}

    if args.show:
        for path, value in versions.items():
            print(f"{path.relative_to(ROOT)}: {value}")
        return 0

    if args.check:
        if len(distinct) != 1 or None in distinct:
            print("The version does not agree everywhere:", file=sys.stderr)
            for path, value in versions.items():
                print(f"  {path.relative_to(ROOT)}: {value}", file=sys.stderr)
            return 1
        print(f"OK   every file agrees on {distinct.pop()}")
        return 0

    if not args.version:
        parser.error("a version is required, or use --check or --show")
    if not valid_version(args.version):
        print(f"error: '{args.version}' is not a valid version", file=sys.stderr)
        return 2

    for path, pattern in VERSION_LOCATIONS:
        if not write_version(path, pattern, args.version):
            print(f"error: could not set the version in {path}", file=sys.stderr)
            return 1
    print(f"Set the version to {args.version} in {len(VERSION_LOCATIONS)} files.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
