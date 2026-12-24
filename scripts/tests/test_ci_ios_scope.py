from pathlib import Path
import json
import os
import subprocess
import sys
from tempfile import TemporaryDirectory
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from ci_ios_scope import evaluate, git_paths, manual_matches, requires_ios

BETA = "refs/heads/beta"
MAIN = "refs/heads/main"
A, B = "a" * 40, "b" * 40


class IosScopeTests(unittest.TestCase):
    def test_only_known_shared_beta_paths_defer(self):
        paths = [
            "redalert2/src/game/Weapon.ts",
            "redalert2/src/test/helpers/OpenTransportScenario.ts",
            "redalert2/scripts/qualify-open-transport.ts",
            "docs/OPEN_TRANSPORT_WEAPON_GATE.md",
            "scripts/check-integrated-engine.sh",
        ]
        self.assertFalse(requires_ios("push", BETA, paths))
        for sensitive in [
            "ios/project.yml", "ios/Resources/Info.plist",
            "redalert2/src/shell/iosSeed.ts", "redalert2/src-tauri/Cargo.lock",
            "redalert2/src/data/vfs/HttpDirectory.ts", "redalert2/src/gui/Screen.ts",
            "redalert2/public/res/locale/en-US.json", "redalert2/package.json",
            "redalert2/bun.lock", "redalert2/vite.config.ts",
            ".github/workflows/ci.yml", "scripts/set-version.py", "VERSION",
            "redalert2/src/game/embedded.bin", "unknown-path",
        ]:
            self.assertTrue(requires_ios("push", BETA, paths + [sensitive]), sensitive)

    def test_unknown_range_empty_and_release_facing_events_require_check(self):
        for paths in [None, []]:
            self.assertTrue(requires_ios("push", BETA, paths))
        shared = ["redalert2/src/game/Weapon.ts"]
        for event, ref in [("push", MAIN), ("pull_request", BETA), ("workflow_dispatch", BETA)]:
            self.assertTrue(requires_ios(event, ref, shared))
        for event in [{}, {"before": A, "after": A}, {"before": "0"*40, "after": B}]:
            self.assertTrue(evaluate("push", BETA, B, event, Path("."))[0])

    def test_manual_exact_commit_cannot_be_silently_swapped(self):
        valid = {"inputs": {"expected_sha": B}}
        self.assertTrue(manual_matches(valid, BETA, B))
        self.assertTrue(manual_matches(valid, MAIN, B))
        self.assertTrue(evaluate("workflow_dispatch", BETA, B, valid, Path("."))[0])
        for event, ref in [
            ({"inputs": {"expected_sha": A}}, BETA),
            ({"inputs": {"expected_sha": "beta"}}, BETA),
            ({"inputs": {}}, BETA), (valid, "refs/tags/v1"),
        ]:
            with self.assertRaises(ValueError):
                evaluate("workflow_dispatch", ref, B, event, Path("."))

    def test_whole_git_range_includes_earlier_platform_change_and_rename(self):
        with TemporaryDirectory() as root_str:
            root = Path(root_str)
            def git(*args):
                return subprocess.check_output(["git", *args], cwd=root, text=True)
            def commit(path, value):
                file = root / path
                file.parent.mkdir(parents=True, exist_ok=True)
                file.write_text(value)
                git("add", "--", path)
                git("commit", "-qm", value)
                return git("rev-parse", "HEAD").strip()
            git("init", "-q")
            git("config", "user.name", "Test")
            git("config", "user.email", "fixture@local.invalid")
            base = commit("docs/start.md", "base")
            platform = commit("ios/project.yml", "platform")
            final = commit("redalert2/src/game/Weapon.ts", "simulation")
            self.assertCountEqual(git_paths(base, final, root), ["ios/project.yml", "redalert2/src/game/Weapon.ts"])
            self.assertTrue(requires_ios("push", BETA, git_paths(base, final, root)))
            self.assertFalse(requires_ios("push", BETA, git_paths(platform, final, root)))
            git("mv", "ios/project.yml", "docs/moved.md")
            git("commit", "-qm", "move")
            moved = git("rev-parse", "HEAD").strip()
            self.assertCountEqual(git_paths(final, moved, root), ["ios/project.yml", "docs/moved.md"])
            self.assertTrue(requires_ios("push", BETA, git_paths(final, moved, root)))
            for first, second in [(A,moved),(moved,base),("0"*40,moved)]:
                self.assertIsNone(git_paths(first, second, root))
            # Exercise the real CI script interface with a checked-out SHA,
            # event JSON, and temporary Actions output/summary files.
            script = Path(__file__).resolve().parents[1] / "ci_ios_scope.py"
            event_file, output, summary = (root / n for n in ("event.json","output","summary"))
            event_file.write_text(json.dumps({"before":final,"after":moved}))
            env = {**os.environ, "GITHUB_EVENT_NAME":"push","GITHUB_REF":BETA,
                   "GITHUB_SHA":moved,"GITHUB_WORKSPACE":str(root),
                   "GITHUB_OUTPUT":str(output),"GITHUB_STEP_SUMMARY":str(summary),
                   "GITHUB_EVENT_PATH":str(event_file)}
            subprocess.run([sys.executable,str(script)],env=env,cwd=root,check=True,capture_output=True)
            self.assertEqual(output.read_text(),"required=true\n")
            self.assertIn(moved,summary.read_text())
            output.unlink(); summary.unlink()
            latest = commit("docs/transport.md", "docs")
            event_file.write_text(json.dumps({"before":moved,"after":latest}))
            env["GITHUB_SHA"] = latest
            subprocess.run([sys.executable,str(script)],env=env,cwd=root,check=True,capture_output=True)
            self.assertEqual(output.read_text(),"required=false\n")
            self.assertIn("deferred, not passed",summary.read_text())
            output.unlink(); summary.unlink()
            env["GITHUB_EVENT_NAME"]="workflow_dispatch"
            event_file.write_text(json.dumps({"inputs":{"expected_sha":latest}}))
            subprocess.run([sys.executable,str(script)],env=env,cwd=root,check=True,capture_output=True)
            self.assertEqual(output.read_text(),"required=true\n")
            self.assertIn("manual exact-source",summary.read_text())



if __name__ == "__main__":
    unittest.main()
