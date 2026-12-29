from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import hashlib
import importlib.util
import json
import os
import subprocess
import sys
import unittest

POLICY = Path(__file__).resolve().parents[1] / "release-publish.py"
spec = importlib.util.spec_from_file_location("release_publish", POLICY)
policy = importlib.util.module_from_spec(spec)
spec.loader.exec_module(policy)

TAG = "engine-v0.1.0-beta.test"
REPO = "fixture/engine"
VERSION = "0.1.0-beta.test"

# Never call real gh. Use the exact script command arguments against a tiny
# local bare git remote and a deterministic fake GitHub release API/CLI.
GH = r'''
import json, os, subprocess, sys
from pathlib import Path

a = sys.argv[1:]
state_file = Path(os.environ["MOCK_GH_STATE"])
state = json.loads(state_file.read_text())
remote = os.environ["MOCK_GH_REMOTE"]
trace = Path(os.environ["MOCK_GH_TRACE"])
with trace.open("a") as f: f.write(json.dumps(a)+"\n")

def save(): state_file.write_text(json.dumps(state))
def update(ref, sha, old=None):
    cmd = ["git","--git-dir",remote,"update-ref",ref,sha]
    if old is not None: cmd.append(old)
    return subprocess.run(cmd, capture_output=True).returncode
def die(msg): print(msg,file=sys.stderr);sys.exit(1)

if a[:2] == ["api","--paginate"]:
    if state.get("list_error"): die("injected listing failure")
    if state.get("move_during_list"):
        assert update("refs/tags/"+state["releases"][0],state["move_during_list"])==0
    for tag in state["releases"]: print(tag)
elif a[:3] == ["api","--method","POST"]:
    assert a[3] == "repos/fixture/engine/git/refs"
    ref = next(v[4:] for v in a if v.startswith("ref="))
    requested = next(v[4:] for v in a if v.startswith("sha="))
    if state.get("race"):
        sha = state["race"]
        assert update(ref,sha,"0"*40)==0
        die("injected reference exists")
    if update(ref,requested,"0"*40): die("reference exists")
    print(json.dumps({"ref":ref,"object":{"sha":requested}}))
elif a[:2] in (["release","create"],["release","edit"]):
    assert "--verify-tag" in a
    tag = a[2]
    if a[1]=="create":
        if tag in state["releases"]: die("release already exists")
        state["releases"].append(tag)
    elif tag not in state["releases"]: die("missing release")
    save()
    if state.get("move_after_edit"):
        assert update("refs/tags/"+tag,state["move_after_edit"])==0
elif a[:2] == ["release","upload"]:
    assert a[2] in state["releases"] and "--clobber" in a
else:
    die("unexpected mock gh arguments: "+repr(a))
'''


class ReleasePublicationTests(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.remote = self.root / "origin.git"
        self.work = self.root / "work"
        self.work.mkdir()
        subprocess.run(["git","init","--bare",str(self.remote)], check=True, capture_output=True)
        self.git("init","-b","beta")
        self.git("config","user.name","Release fixture")
        self.git("config","user.email","fixture@example.invalid")
        self.git("remote","add","origin",str(self.remote))
        self.old = self.commit("old source")
        self.current = self.commit("new source")
        self.git("push","origin","HEAD:refs/heads/beta")
        self.assets=self.work/"release-assets"
        self.assets.mkdir()
        binary = self.assets/"fixture.apk"
        binary.write_bytes(b"authored artifact marker")
        (self.assets/"SHA256SUMS.txt").write_text(hashlib.sha256(binary.read_bytes()).hexdigest()+"  fixture.apk\n")
        self.notes = self.root/"notes.md"
        self.trace = self.root/"trace.jsonl"
        self.state = self.root/"state.json"
        self.state.write_text(json.dumps({"releases":[]}))
        bin_dir=self.root/"bin"
        bin_dir.mkdir()
        gh=bin_dir/"gh"
        gh.write_text(f"#!{sys.executable}\n{GH}")
        gh.chmod(0o700)
        self.environment=patch.dict(os.environ,{
            "PATH":str(bin_dir)+os.pathsep+os.environ["PATH"],
            "MOCK_GH_STATE":str(self.state),
            "MOCK_GH_REMOTE":str(self.remote),
            "MOCK_GH_TRACE":str(self.trace),
        })
        self.environment.start()
        self.previous_cwd=Path.cwd()
        os.chdir(self.work)
        self.addCleanup(self.temp.cleanup)
        self.addCleanup(self.environment.stop)
        self.addCleanup(os.chdir,self.previous_cwd)

    def git(self,*args):
        result=subprocess.run(["git",*args],cwd=self.work,text=True,check=True,capture_output=True)
        return result.stdout.strip()

    def commit(self,text):
        (self.work/"marker").write_text(text)
        self.git("add","marker")
        self.git("commit","-m",text)
        return self.git("rev-parse","HEAD")

    def tag(self,sha,*,annotated=False,name=TAG):
        if annotated:
            self.git("tag","-a",name,sha,"-m","authored tag")
        else:
            self.git("tag",name,sha)
        self.git("push","origin",f"refs/tags/{name}")

    def config(self,**kwargs):
        self.state.write_text(json.dumps({"releases":[],**kwargs}))

    def calls(self):
        return [json.loads(line) for line in self.trace.read_text().splitlines()] if self.trace.exists() else []

    def mutations(self):
        return [a for a in self.calls() if a[:3]==["api","--method","POST"] or a[:1]==["release"]]

    def publish(self,source=None):
        policy.publish(REPO,TAG,VERSION,source or self.current,True,self.assets,self.notes)

    def test_actual_local_lightweight_and_annotated_tag_resolution(self):
        self.assertFalse(policy.verify_remote_tag(TAG,self.current))
        with self.assertRaisesRegex(policy.ReleaseError,"no longer exists"):
            policy.verify_remote_tag(TAG,self.current,required=True)
        self.tag(self.current)
        self.assertTrue(policy.verify_remote_tag(TAG,self.current))
        with self.assertRaisesRegex(policy.ReleaseError,"not requested source"):
            policy.verify_remote_tag(TAG,self.old)
        self.tag(self.current,annotated=True,name="annotated")
        self.assertTrue(policy.verify_remote_tag("annotated",self.current))
        with self.assertRaisesRegex(policy.ReleaseError,"not requested source"):
            policy.verify_remote_tag("annotated",self.old)
        self.tag("annotated",annotated=True,name="nested")
        self.assertTrue(policy.verify_remote_tag("nested",self.current))

    def test_existing_old_tag_cannot_edit_or_overwrite_release(self):
        self.tag(self.old,annotated=True)
        self.config(releases=[TAG])
        with self.assertRaisesRegex(policy.ReleaseError,"Use a new version/tag"):
            self.publish()
        self.assertEqual(self.calls(),[])

    def test_existing_same_source_annotated_tag_rerun(self):
        self.tag(self.current,annotated=True)
        original=self.git("rev-parse",f"refs/tags/{TAG}")
        self.config(releases=[TAG])
        self.publish()
        calls=self.mutations()
        self.assertEqual([a[:2] for a in calls],[["release","edit"],["release","upload"]])
        self.assertIn("--verify-tag",calls[0])
        self.assertIn("--clobber",calls[1])
        self.assertEqual(self.git("ls-remote","origin",f"refs/tags/{TAG}").split()[0],original)

    def test_missing_tag_is_created_at_exact_source_before_release(self):
        self.publish()
        calls=self.mutations()
        self.assertEqual([a[:2] for a in calls],[["api","--method"],["release","create"],["release","upload"]])
        self.assertIn(f"sha={self.current}",calls[0])
        self.assertIn("--verify-tag",calls[1])
        self.assertEqual(calls[1][calls[1].index("--target")+1],self.current)
        self.assertTrue(policy.verify_remote_tag(TAG,self.current,required=True))
        note=self.notes.read_text()
        self.assertIn(self.current,note)
        self.assertIn("do not establish production signing",note)
        self.assertIn("not publisher identity",note)
        self.assertNotIn("The platform artifacts are signed",note)

    def test_missing_tag_but_existing_release_requires_maintainer_review(self):
        self.config(releases=[TAG])
        with self.assertRaisesRegex(policy.ReleaseError,"git tag is absent"):
            self.publish()
        self.assertEqual(self.mutations(),[])

    def test_confirmed_new_tag_race_same_source_is_safe(self):
        self.config(race=self.current)
        self.publish()
        self.assertEqual([a[:2] for a in self.mutations()],[["api","--method"],["release","create"],["release","upload"]])

    def test_new_tag_race_different_source_stops_before_release_creation(self):
        self.config(race=self.old)
        with self.assertRaisesRegex(policy.ReleaseError,"not requested source"):
            self.publish()
        self.assertEqual([a[:2] for a in self.mutations()],[["api","--method"]])

    def test_tag_moves_during_release_lookup_stops_before_edit(self):
        self.tag(self.current)
        self.config(releases=[TAG],move_during_list=self.old)
        with self.assertRaisesRegex(policy.ReleaseError,"not requested source"):
            self.publish()
        self.assertEqual(self.mutations(),[])

    def test_tag_moves_after_edit_stops_before_asset_upload(self):
        self.tag(self.current)
        self.config(releases=[TAG],move_after_edit=self.old)
        with self.assertRaisesRegex(policy.ReleaseError,"not requested source"):
            self.publish()
        self.assertEqual([a[:2] for a in self.mutations()],[["release","edit"]])

    def test_network_or_release_listing_failure_is_not_absence(self):
        self.git("remote","set-url","origin",str(self.root/"not-present"))
        with self.assertRaisesRegex(policy.ReleaseError,"Could not verify live release tag"):
            self.publish()
        self.assertEqual(self.calls(),[])
        self.git("remote","set-url","origin",str(self.remote))
        self.config(list_error=True)
        with self.assertRaisesRegex(policy.ReleaseError,"listing failure"):
            self.publish()
        self.assertEqual(self.mutations(),[])

    def test_wrong_download_bytes_cannot_publish(self):
        (self.assets/"fixture.apk").write_bytes(b"changed")
        with self.assertRaisesRegex(policy.ReleaseError,"checksum verification failed"):
            self.publish()
        self.assertEqual(self.calls(),[])

    def test_unexpected_assets_and_duplicate_release_records_do_not_publish(self):
        unexpected=self.assets/"unexpected.bin"
        unexpected.write_bytes(b"extra")
        with self.assertRaisesRegex(policy.ReleaseError,"do not match"):
            self.publish()
        self.assertEqual(self.calls(),[])
        unexpected.unlink()
        self.tag(self.current)
        self.config(releases=[TAG,TAG])
        with self.assertRaisesRegex(policy.ReleaseError,"More than one release"):
            self.publish()
        self.assertEqual(self.mutations(),[])

    def test_workflow_uses_trusted_policy_and_gates_all_publication_steps(self):
        workflow=(POLICY.parents[1]/".github/workflows/release.yml").read_text()
        prepare=workflow.split("  prepare:\n",1)[1].split("  validate:\n",1)[0]
        final=workflow.split("  release:\n",1)[1]
        self.assertEqual(prepare.count("if: steps.release.outputs.publish_release == 'true'"),2)
        self.assertIn("ref: ${{ github.workflow_sha }}",prepare)
        self.assertIn("python3 scripts/release-publish.py check",prepare)
        self.assertIn("if: needs.prepare.outputs.publish_release == 'true'",final)
        self.assertIn("ref: ${{ github.workflow_sha }}",final)
        self.assertIn("python3 scripts/release-publish.py publish",final)
        self.assertIn("cancel-in-progress: false",final)
        self.assertNotIn("secrets.",final)
        self.assertNotIn("gh release",final)

    def test_nonpublishing_rehearsal_has_no_git_or_gh_actions(self):
        with patch.object(sys,"argv",["release-publish.py","publish"]), patch.dict(os.environ,{"PUBLISH_RELEASE":"false"}), patch.object(policy,"run",side_effect=AssertionError("no command")):
            policy.main()
        self.assertEqual(self.calls(),[])

    def test_policy_checkout_must_match_workflow_revision(self):
        with patch.object(sys,"argv",["release-publish.py","publish"]), patch.dict(os.environ,{"PUBLISH_RELEASE":"true","RELEASE_POLICY_SHA":self.old}):
            with self.assertRaisesRegex(policy.ReleaseError,"policy checkout"):
                policy.main()
        self.assertEqual(self.calls(),[])

    def test_ambiguous_or_malformed_tag_listing_does_not_prove_absence(self):
        responses=(
            (2,f"{self.current}\trefs/tags/{TAG}\n"),
            (0,f"{self.current}\trefs/tags/{TAG}^{{}}\n"),
            (0,f"{self.current}\trefs/tags/{TAG}\n{self.old}\trefs/tags/{TAG}\n"),
            (0,f"{self.current}\trefs/tags/unrelated\n"),
        )
        for code,stdout in responses:
            with self.subTest(code=code,stdout=stdout),patch.object(policy,"run",side_effect=[
                subprocess.CompletedProcess([],0,"",""),subprocess.CompletedProcess([],code,stdout,"")]):
                with self.assertRaises(policy.ReleaseError):
                    policy.verify_remote_tag(TAG,self.current)


if __name__=="__main__":
    unittest.main()
