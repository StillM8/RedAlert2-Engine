#!/usr/bin/env python3
"""Record local build evidence without publishing or uploading package bytes."""
from __future__ import annotations

import argparse
import hashlib
import os
import plistlib
import stat
import struct
import subprocess
import zipfile
from pathlib import Path

CHUNK = 1024 * 1024
FORBIDDEN = {"general.csf", "generalmd.csf", "gameres-bundle", "local-pack"}


def check(condition: bool, explanation: str) -> None:
    if not condition:
        raise ValueError(explanation)


def regular(path: Path) -> None:
    check(not path.is_symlink() and path.is_file() and path.stat().st_size > 0,
          "Missing, empty, nonregular or symbolic-link output")


def directory(path: Path) -> None:
    check(not path.is_symlink() and path.is_dir(), "Missing or unsafe staging directory")


def one(root: Path, pattern: str) -> Path:
    items = sorted(root.glob(pattern))
    check(len(items) == 1, f"Expected exactly one output matching {pattern}")
    return items[0]


def forbidden(parts: tuple[str, ...], is_dir: bool) -> bool:
    names = [x.casefold() for x in parts]
    if any(x in FORBIDDEN or x.endswith(".mix") for x in names):
        return True
    # The deliberately empty GameRes placeholder is allowed, never content.
    return any(x == "gameres" and (i < len(names) - 1 or not is_dir)
               for i, x in enumerate(names))


def digest(path: Path) -> tuple[int, str]:
    regular(path)
    h = hashlib.sha256()
    size = 0
    with path.open("rb") as f:
        while chunk := f.read(CHUNK):
            h.update(chunk)
            size += len(chunk)
    check(size == path.stat().st_size, "Output changed while hashing")
    return size, h.hexdigest()


def tree_digest(root: Path) -> tuple[int, str]:
    directory(root)
    total = 0
    files = 0
    h = hashlib.sha256()
    for p in sorted(root.rglob("*")):
        rel = p.relative_to(root)
        check(not p.is_symlink(), "Unexpected symlink in staged tree")
        check(not forbidden(rel.parts, p.is_dir()), "Known local game content in staged tree")
        if p.is_dir():
            continue
        check(p.is_file(), "Nonregular staged file")
        # Some platform resource bundles intentionally contain an empty file;
        # include its exact size and empty hash rather than silently omit it.
        with p.open("rb") as f:
            sha = hashlib.sha256()
            size = 0
            while chunk := f.read(CHUNK):
                sha.update(chunk)
                size += len(chunk)
        check(size == p.stat().st_size, "Staged file changed while hashing")
        h.update(rel.as_posix().encode("utf-8") + b"\0" + str(size).encode("ascii") + b"\0" + sha.hexdigest().encode("ascii") + b"\n")
        total += size
        files += 1
    check(files > 0 and total > 0, "Empty staged tree")
    return total, h.hexdigest()


def verify_apk(apk: Path) -> None:
    regular(apk)
    with zipfile.ZipFile(apk) as z:
        names: set[str] = set()
        for r in z.infolist():
            path = r.filename
            parts = tuple(path.rstrip("/").split("/"))
            check(all(x not in ("", ".", "..") and "\\" not in x for x in parts),
                  "Unsafe APK entry")
            check(path not in names, "Duplicate APK entry")
            names.add(path)
            check(not stat.S_ISLNK(r.external_attr >> 16), "Unexpected APK symlink")
            check(not forbidden(parts, r.is_dir()), "Known local game content in APK")
        required = ("AndroidManifest.xml", "classes.dex", "assets/WebDist/index.html")
        check(all(name in names and z.getinfo(name).file_size > 0 for name in required), "Incomplete APK")
        check(z.testzip() is None, "APK archive CRC failed")


def verify_pe_x64(path: Path) -> None:
    regular(path)
    with path.open("rb") as f:
        check(f.read(2) == b"MZ", "Not a PE executable")
        f.seek(0x3C)
        pointer = f.read(4)
        check(len(pointer) == 4, "Truncated PE header")
        header = struct.unpack("<I", pointer)[0]
        check(64 <= header <= path.stat().st_size - 6, "Invalid PE offset")
        f.seek(header)
        check(f.read(6) == b"PE\0\0\x64\x86", "Expected x64 portable PE executable")


def verify_universal_ios_simulator(executable: Path) -> None:
    regular(executable)
    # The runner's CPU alone does not establish the cross-compiled slice.
    arches = subprocess.check_output(
        ["xcrun", "lipo", "-archs", str(executable)], text=True, timeout=15
    ).split()
    check(len(arches) == 2 and set(arches) == {"arm64", "x86_64"},
          "Expected exactly arm64 and x86_64 iOS simulator executable slices")


def outputs(kind: str, root: Path, expected_source_sha: str | None = None) -> list[tuple[str, Path, bool]]:
    directory(root)
    if kind == "web":
        regular(root / "index.html")
        return [("Web dist (tree hash)", root, True)]
    if kind == "windows":
        portable = root / "open-rts-engine-desktop.exe"
        verify_pe_x64(portable)
        return [("Windows x64 executable", portable, False),
                ("NSIS setup EXE", one(root, "bundle/nsis/*.exe"), False)]
    if kind == "linux":
        return [("Linux x64 executable", root / "open-rts-engine-desktop", False),
                ("AppImage", one(root, "bundle/appimage/*.AppImage"), False),
                ("DEB", one(root, "bundle/deb/*.deb"), False),
                ("RPM", one(root, "bundle/rpm/*.rpm"), False)]
    if kind == "macos":
        app = one(root, "bundle/macos/*.app")
        directory(app)
        regular(app / "Contents/MacOS/open-rts-engine-desktop")
        plist = app / "Contents/Info.plist"
        regular(plist)
        with plist.open("rb") as f:
            info = plistlib.load(f)
        check(isinstance(expected_source_sha, str) and len(expected_source_sha) == 40
              and all(x in "0123456789abcdef" for x in expected_source_sha),
              "Expected exact packaged macOS source SHA")
        check(info.get("OpenRTSSourceCommit") == expected_source_sha,
              "Packaged macOS source commit does not match the checked-out main SHA")
        return [("macOS application (tree hash)", app, True),
                ("DMG", one(root, "bundle/dmg/*.dmg"), False)]
    if kind == "android":
        apk = one(root, "*.apk")
        verify_apk(apk)
        return [("Android development APK", apk, False)]
    if kind == "ios":
        app = one(root, "*.app")
        directory(app)
        regular(app / "Info.plist")
        with (app / "Info.plist").open("rb") as f:
            info = plistlib.load(f)
        executable = info.get("CFBundleExecutable")
        check(isinstance(executable, str) and Path(executable).name == executable, "Invalid simulator executable")
        check("iPhoneSimulator" in info.get("CFBundleSupportedPlatforms", []), "Not an iOS simulator app")
        verify_universal_ios_simulator(app / executable)
        regular(app / "WebDist/index.html")
        return [("Unsigned iOS simulator app, arm64+x86_64 (tree hash)", app, True)]
    raise ValueError("Unknown platform kind")


def build_summary(kind: str, root: Path, sha: str) -> str:
    check(len(sha) == 40 and all(x in "0123456789abcdef" for x in sha), "Expected exact source SHA")
    lines = [f"### Exact main build: {kind}", f"- Source: `{sha}`",
             "- Local runner validation only; package bytes are not uploaded or released.", "",
             "| Output | Bytes | SHA-256 |", "| --- | ---: | --- |"]
    for name, path, is_tree in outputs(kind, root, sha):
        size, hashed = tree_digest(path) if is_tree else digest(path)
        lines.append(f"| {name} | {size} | `{hashed}` |")
    lines += ["", "Tree hashes are ordered relative UTF-8 path, byte length and file digest records.",
              "No physical-device, runtime, production signing or redistribution qualification is implied.", ""]
    return "\n".join(lines)


def main() -> int:
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("kind", choices=["web", "windows", "linux", "macos", "android", "ios"])
    p.add_argument("output", type=Path)
    args = p.parse_args()
    try:
        summary = build_summary(args.kind, args.output, os.environ.get("GITHUB_SHA", ""))
        path = Path(os.environ["GITHUB_STEP_SUMMARY"])
        with path.open("a", encoding="utf-8") as f:
            f.write(summary)
        print(summary)
    except (ValueError, KeyError, OSError, zipfile.BadZipFile, plistlib.InvalidFileException, subprocess.SubprocessError) as exc:
        p.exit(1, f"Build evidence refused: {exc}\n")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
