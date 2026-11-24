import importlib.util
import tempfile
import unittest
from unittest.mock import patch
from pathlib import Path

MODULE = Path(__file__).resolve().parents[1] / "check-release-assets.py"
spec = importlib.util.spec_from_file_location("check_release_assets", MODULE)
checker = importlib.util.module_from_spec(spec)
spec.loader.exec_module(checker)


class ReleaseAssetGuardTest(unittest.TestCase):
    def test_clean_directory_and_known_assets_case_insensitively(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "index.html").write_text("engine")
            self.assertEqual(checker.find_suspects(root), [])
            (root / "GENERALMD.CSF").write_bytes(b"test")
            (root / "nested").mkdir()
            (root / "nested" / "overlay.MIX").write_bytes(b"test")
            (root / "local-pack").mkdir()
            findings = checker.find_suspects(root)
            self.assertIn("GENERALMD.CSF", findings)
            self.assertIn("nested/overlay.MIX", findings)
            self.assertIn("local-pack/ (local resource bundle)", findings)

    def test_scan_error_fails_closed(self):
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(checker.os, "walk", side_effect=PermissionError("denied")):
                with patch("sys.argv", ["check-release-assets.py", directory]):
                    self.assertEqual(checker.main(), 2)

    def test_symlinks_are_not_followed_or_silently_accepted(self):
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            (root / "linked").symlink_to(root / "absent")
            self.assertTrue(any("linked (symlink" in item for item in checker.find_suspects(root)))


if __name__ == "__main__":
    unittest.main()
