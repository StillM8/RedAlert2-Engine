"""Fast source/evidence contracts for the nonpublishing main build workflow."""
from __future__ import annotations
import importlib.util
import os
import plistlib
import re
import struct
import tempfile
import unittest
from unittest import mock
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPT = ROOT / "scripts/main-native-evidence.py"
spec = importlib.util.spec_from_file_location("main_native_evidence", SCRIPT)
m = importlib.util.module_from_spec(spec)
spec.loader.exec_module(m)
SHA = "ab" * 20


class EvidenceContract(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        self.root = Path(self.tmp.name)

    def put(self, name, data=b"fixture"):
        p = self.root / name
        p.parent.mkdir(parents=True, exist_ok=True)
        p.write_bytes(data)
        return p

    def test_web_summary_exact_sha_and_hash(self):
        self.put("index.html")
        self.put("res/asset.json", b"{}")
        a = m.build_summary("web", self.root, SHA)
        self.assertIn(SHA, a)
        self.assertIn("package bytes are not uploaded", a)
        self.assertRegex(a, r"\| Web dist \(tree hash\) \| 9 \| `[0-9a-f]{64}` \|")
        self.put("res/asset.json", b"[]")
        self.assertNotEqual(a, m.build_summary("web", self.root, SHA))
        with self.assertRaises(ValueError):
            m.build_summary("web", self.root, "main")

    def test_missing_empty_or_game_content_tree_refuses(self):
        with self.assertRaises(ValueError):
            m.outputs("web", self.root)
        self.put("index.html", b"")
        with self.assertRaises(ValueError):
            m.outputs("web", self.root)
        self.put("index.html")
        self.put("nested/GENERAL.CSF")
        with self.assertRaises(ValueError):
            m.tree_digest(self.root)

    @unittest.skipIf(os.name == "nt", "Symlink fixture requires POSIX")
    def test_symlink_refused(self):
        p = self.put("index.html")
        (self.root / "redirect").symlink_to(p)
        with self.assertRaises(ValueError):
            m.tree_digest(self.root)

    def test_windows_requires_x64_and_one_setup(self):
        header = bytearray(128)
        header[:2] = b"MZ"
        header[60:64] = struct.pack("<I", 64)
        header[64:70] = b"PE\0\0\x64\x86"
        path = self.put("open-rts-engine-desktop.exe", header)
        self.put("bundle/nsis/setup.exe")
        self.assertEqual(len(m.outputs("windows", self.root)), 2)
        self.put("bundle/nsis/extra.exe")
        with self.assertRaises(ValueError):
            m.outputs("windows", self.root)
        (self.root / "bundle/nsis/extra.exe").unlink()
        header[68:70] = b"\x4c\x01"
        path.write_bytes(header)
        with self.assertRaises(ValueError):
            m.outputs("windows", self.root)

    def test_apk_requires_actual_engine_and_no_owner_content(self):
        apk = self.root / "app-debug.apk"
        with zipfile.ZipFile(apk, "w") as z:
            for name in ("AndroidManifest.xml", "classes.dex", "assets/WebDist/index.html"):
                z.writestr(name, b"fixture")
            z.writestr("assets/GameRes/", b"")
        self.assertIn("Android development APK", m.build_summary("android", self.root, SHA))
        with zipfile.ZipFile(apk, "a") as z:
            z.writestr("assets/GameRes/hidden.dat", b"fixture")
        with self.assertRaises(ValueError):
            m.outputs("android", self.root)

    def test_macos_requires_exact_embedded_source_commit(self):
        app = "bundle/macos/Open RTS Engine.app/Contents/"
        self.put(app + "MacOS/open-rts-engine-desktop")
        self.put("bundle/dmg/package.dmg")
        plist = self.put(app + "Info.plist", plistlib.dumps({}))
        with self.assertRaises(ValueError):
            m.build_summary("macos", self.root, SHA)
        plist.write_bytes(plistlib.dumps({"OpenRTSSourceCommit": "cd" * 20}))
        with self.assertRaises(ValueError):
            m.build_summary("macos", self.root, SHA)
        plist.write_bytes(plistlib.dumps({"OpenRTSSourceCommit": SHA}))
        self.assertIn("macOS application (tree hash)", m.build_summary("macos", self.root, SHA))
        with self.assertRaises(ValueError):
            m.outputs("macos", self.root)

    def test_ios_refuses_device_app_and_requires_engine(self):
        app = "RA2.app/"
        self.put(app + "RA2")
        self.put(app + "WebDist/index.html")
        f = self.put(app + "Info.plist", plistlib.dumps({"CFBundleExecutable": "RA2", "CFBundleSupportedPlatforms": ["iPhoneSimulator"]}))
        with mock.patch.object(m.subprocess, "check_output", return_value="arm64 x86_64\n") as lipo:
            self.assertIn("Unsigned iOS simulator app, arm64+x86_64", m.build_summary("ios", self.root, SHA))
            lipo.assert_called_once_with(["xcrun", "lipo", "-archs", str(self.root / app / "RA2")], text=True, timeout=15)
        for wrong in ("x86_64\n", "arm64\n", "x86_64 arm64 arm64e\n", "arm64 arm64\n"):
            with mock.patch.object(m.subprocess, "check_output", return_value=wrong):
                with self.assertRaises(ValueError):
                    m.outputs("ios", self.root)
        f.write_bytes(plistlib.dumps({"CFBundleExecutable": "RA2", "CFBundleSupportedPlatforms": ["iPhoneOS"]}))
        with mock.patch.object(m.subprocess, "check_output") as lipo:
            with self.assertRaises(ValueError):
                m.outputs("ios", self.root)
            lipo.assert_not_called()


class WorkflowContract(unittest.TestCase):
    def test_main_push_no_upload_signing_release_or_coalescing(self):
        workflow = (ROOT / ".github/workflows/main-native-compile.yml").read_text()
        self.assertIn("on:\n  push:\n    branches: [main]", workflow)
        self.assertNotRegex(workflow, r"(?m)^(?:concurrency|pull_request|workflow_dispatch):")
        self.assertIn("permissions:\n  contents: read", workflow)
        for value in ("secrets.", "upload-artifact", "download-artifact", "contents: write", "release-publish", "continue-on-error:", "self-hosted"):
            self.assertNotIn(value, workflow)
        self.assertEqual(workflow.count("persist-credentials: false"), 4)
        self.assertEqual(workflow.count("ref: ${{ github.sha }}"), 4)
        self.assertEqual(workflow.count("if: github.event.repository.private == false"), 4)
        self.assertEqual(workflow.count("uses: ./.github/actions/main-local-frontend"), 4)
        self.assertEqual(workflow.count(" -- --locked"), 3)
        self.assertIn("macOS Apple Silicon (Intel cross-compile)", workflow)
        self.assertIn('[[ "$(uname -m)" == x86_64 ]]', workflow)
        self.assertIn('[[ "$(lipo -archs "$BINARY")" == "$ARCH" ]]', workflow)
        self.assertNotRegex(workflow, r"(?m)^\s*runner: macos-15\s*$|^\s*runs-on: macos-15\s*$")
        self.assertIn('ARCHS="arm64 x86_64" ONLY_ACTIVE_ARCH=NO', workflow)
        self.assertIn("-sdk iphonesimulator", workflow)
        self.assertIn("DEVELOPER_DIR: /Applications/Xcode_16.4.app/Contents/Developer", workflow)
        self.assertIn("scripts/stamp-macos-release.py", workflow)
        self.assertLess(workflow.index("scripts/stamp-macos-release.py"), workflow.index("--bundles app,dmg -- --locked"))
        for token in ("windows-2025", "macos-15-intel", "macos-15", "ubuntu-22.04",
                      "x86_64-pc-windows-msvc", "x86_64-unknown-linux-gnu",
                      "aarch64-apple-darwin", "x86_64-apple-darwin",
                      "--bundles nsis", "--bundles appimage,deb,rpm", "--bundles app,dmg",
                      "assembleDebug", "apksigner", "iOS Simulator", "CODE_SIGNING_ALLOWED=NO",
                      "scripts/main-native-evidence.py"):
            self.assertIn(token, workflow)

    def test_same_runner_build_guards_and_identity(self):
        composite = (ROOT / ".github/actions/main-local-frontend/action.yml").read_text()
        for token in ("git rev-parse HEAD", "$GITHUB_SHA", "git status --porcelain", "bun install --frozen-lockfile",
                      "bun run build", "test -s dist/index.html", "check-release-assets.py dist"):
            self.assertIn(token, composite)
        self.assertLess(composite.index("bun run build"), composite.index("check-release-assets.py dist"))
        self.assertNotIn("upload-artifact", composite)


if __name__ == "__main__":
    unittest.main()
