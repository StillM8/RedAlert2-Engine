#!/usr/bin/env python3
"""Reject known local game-content paths in an extracted frontend staging tree.

This is a narrow denylist, not a license scan or proof that an artifact is safe.
Run it on the actual staging directory before packaging; separately inspect the
final APK/archive/binary and verify rights for all other bundled material.
"""
from __future__ import annotations

import argparse
import os
import sys
from pathlib import Path


def find_suspects(root: Path) -> list[str]:
    result: list[str] = []
    def fail_on_error(error: OSError) -> None:
        raise error

    for directory, dirs, files in os.walk(root, followlinks=False, onerror=fail_on_error):
        for name in sorted(dirs + files):
            path = Path(directory, name)
            relative = path.relative_to(root).as_posix()
            lower = name.casefold()
            if path.is_symlink():
                result.append(f"{relative} (symlink; inspect its target separately)")
            elif lower in {"general.csf", "generalmd.csf"} or lower.endswith(".mix"):
                result.append(relative)
            elif path.is_dir() and lower in {"gameres-bundle", "local-pack"}:
                result.append(f"{relative}/ (local resource bundle)")
    return result


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("staging_dir", type=Path, help="extracted frontend staging directory")
    args = parser.parse_args()
    root = args.staging_dir
    if root.is_symlink() or not root.is_dir():
        print(f"error: staging directory missing or symlink: {root}", file=sys.stderr)
        return 2
    try:
        findings = find_suspects(root)
    except OSError as error:
        print(f"error: unable to inspect staging directory: {error}", file=sys.stderr)
        return 2
    if findings:
        print("Known or potentially local game assets detected; do not distribute without review:", file=sys.stderr)
        for item in findings:
            print(f"  {item}", file=sys.stderr)
        return 1
    print(f"No known local game asset paths detected in {root}; this is not a licensing clearance.")
    return 0


if __name__ == "__main__":
    sys.exit(main())
