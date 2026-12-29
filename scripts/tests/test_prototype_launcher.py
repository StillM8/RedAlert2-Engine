"""Real loopback static server checks using only authored marker files."""
from pathlib import Path
from tempfile import TemporaryDirectory
import http.client
import importlib.util
import json
import os
import shutil
import subprocess
import unittest

SCRIPTS = Path(__file__).resolve().parents[1]
SERVER = SCRIPTS / "prototype/serve.mjs"
RUNTIME = os.environ.get("RA2_PROTOTYPE_RUNTIME") or shutil.which("node") or shutil.which("bun")
spec = importlib.util.spec_from_file_location("package_prototype", SCRIPTS / "package-prototype.py")
package = importlib.util.module_from_spec(spec)
spec.loader.exec_module(package)


@unittest.skipUnless(RUNTIME, "Node or Bun runtime not installed")
class PrototypeLauncherTest(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        shutil.copyfile(SERVER, self.root / "serve.mjs")
        self.manifest = {"schema":1,"version":"0.1.0-beta.14","source_sha":"a"*40,"engine_only":True,"lan_relay_included":True}
        (self.root / "PROTOTYPE.json").write_text(json.dumps(self.manifest),encoding="utf-8")
        self.web = self.root / "web"
        self.web.mkdir()
        (self.web / "index.html").write_text("<!doctype html><title>authored engine marker</title>", encoding="utf-8")
        (self.web / "module.js").write_text("export const sample = 1;", encoding="utf-8")
        (self.web / "sample.wasm").write_bytes(b"\0asm")
        (self.web / "nested").mkdir()
        (self.web / "nested" / "marker.txt").write_text("marker", encoding="utf-8")
        (self.root / "outside.txt").write_text("outside private marker", encoding="utf-8")
        self.server = subprocess.Popen([RUNTIME, str(self.root / "serve.mjs"), "--port", "0", "--no-open"],
                                       cwd=self.temp.name, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        self.addCleanup(self.stop)
        url_line = self.server.stdout.readline().strip()
        self.assertTrue(url_line.startswith("PROTOTYPE_URL=http://127.0.0.1:"), url_line)
        self.port = int(url_line.split(":")[-1].rstrip("/"))
        self.assertIn(f"Prototype {self.manifest['version']} — source {self.manifest['source_sha']}",self.server.stdout.readline().strip())

    def stop(self):
        if self.server.poll() is None:
            self.server.terminate()
            try: self.server.wait(timeout=5)
            except subprocess.TimeoutExpired:
                self.server.kill()
                self.server.wait()
        self.server.stdout.close()
        self.server.stderr.close()

    def request(self, target, method="GET", host=None):
        conn = http.client.HTTPConnection("127.0.0.1", self.port, timeout=5)
        try:
            conn.request(method, target, headers={"Host":host} if host is not None else {})
            response=conn.getresponse()
            return response.status, dict(response.getheaders()), response.read()
        finally:
            conn.close()

    def test_loopback_document_and_wasm_are_isolated_not_cached(self):
        status, headers, body = self.request("/")
        self.assertEqual(status,200)
        self.assertIn(b"authored engine marker",body)
        self.assertEqual(headers["Cross-Origin-Opener-Policy"],"same-origin")
        self.assertEqual(headers["Cross-Origin-Embedder-Policy"],"require-corp")
        self.assertEqual(headers["Cross-Origin-Resource-Policy"],"same-origin")
        self.assertEqual(headers["Cache-Control"],"no-store")
        self.assertEqual(headers["X-Content-Type-Options"],"nosniff")
        status, headers, body = self.request("/sample.wasm?v=1")
        self.assertEqual(status,200)
        self.assertEqual(headers["Content-Type"],"application/wasm")
        self.assertEqual(body,b"\0asm")
        status, headers, body = self.request("/module.js",method="HEAD")
        self.assertEqual(status,200)
        self.assertIn("javascript",headers["Content-Type"])
        self.assertEqual(body,b"")

    def test_private_paths_directory_listing_and_wrong_host_never_serve(self):
        for target in ("/../outside.txt","/%2e%2e/outside.txt","/nested/%2e%2e/%2e%2e/outside.txt",
                       "/%5c..%5coutside.txt","/C:/outside.txt","/%2foutside.txt","/nested/","/nested"):
            with self.subTest(target=target):
                status,headers,body=self.request(target)
                self.assertIn(status,(400,403,404))
                self.assertNotIn(b"outside private marker",body)
        status,_,body = self.request("/",host="not-local.example")
        self.assertEqual(status,403)
        self.assertNotIn(b"authored engine marker",body)
        self.assertEqual(self.request("/missing/manifest.json")[0],404)
        self.assertEqual(self.request("/",method="POST")[0],405)

    def test_symlink_cannot_expose_outside_file(self):
        try:
            (self.web / "escape.txt").symlink_to(self.root / "outside.txt")
        except (OSError,NotImplementedError):
            self.skipTest("Local symlinks unavailable")
        status,_,body = self.request("/escape.txt")
        self.assertEqual(status,403)
        self.assertNotIn(b"outside private marker",body)

    def test_missing_or_malformed_manifest_never_starts(self):
        manifest_path=self.root / "PROTOTYPE.json"
        for data in (None, "{", json.dumps({**self.manifest,"source_sha":"short"})):
            with self.subTest(data=data):
                if data is None: manifest_path.unlink(missing_ok=True)
                else: manifest_path.write_text(data,encoding="utf-8")
                denied = subprocess.run([RUNTIME,str(self.root/"serve.mjs"),"--port","0","--no-open"],
                                        capture_output=True,text=True,timeout=10)
                self.assertNotEqual(denied.returncode,0)
                self.assertIn("prototype ZIP",denied.stderr)
                self.assertNotIn("PROTOTYPE_URL",denied.stdout)

    def test_port_collision_does_not_change_storage_origin(self):
        duplicate = subprocess.run([RUNTIME,str(self.root/"serve.mjs"),"--port",str(self.port),"--no-open"],
                                   capture_output=True,text=True,timeout=10)
        self.assertNotEqual(duplicate.returncode,0)
        self.assertIn("Port "+str(self.port)+" is already in use",duplicate.stderr)
        self.assertNotIn("PROTOTYPE_URL",duplicate.stdout)
        self.assertEqual(self.request("/")[0],200)


class PrototypeAssetPolicyTest(unittest.TestCase):
    def test_combined_mo_operator_cold_reopen_keeps_import_and_exact_origin(self):
        # Pure generated-text qualification: no owner installation or browser.
        # Both regular LAN and explicit offline staging should explain the
        # observed first-Home profile resolution boundary in the output ZIP.
        for include_lan in (True, False):
            with self.subTest(include_lan=include_lan):
                readme = " ".join(package.readme("a"*40, "0.1.0-beta.14", include_lan).split())
                self.assertIn("Exact source: " + "a"*40, readme)
                self.assertIn("first Home may still show stock RA2", readme)
                self.assertIn("close the browser session and stop the launcher with Ctrl+C", readme)
                self.assertIn("reopen the same launcher URL (same hostname and port) in the same browser profile", readme)
                self.assertIn("Do not clear site data or select the folder again", readme)
                self.assertIn("automatic detection can select Mental Omega from the installed files", readme)
                self.assertIn("Profile recognition is not a gameplay-parity guarantee", readme)
                self.assertIn("It contains no original RA2/YR/Mental Omega game installation or music", readme)

    def test_compiled_identity_must_match_source_exclusively(self):
        with TemporaryDirectory() as tmp:
            dist=Path(tmp);assets=dist / "assets";assets.mkdir();js=assets / "engine.js"
            sha="a"*40
            for content in ("no build identity", "portable:"+"b"*40,"development:"+sha,
                            f"portable:{sha} portable:"+"b"*40):
                with self.subTest(content=content),self.assertRaises(package.PackageError):
                    js.write_text(content,encoding="utf-8")
                    package.check_compiled_relay_identity([js],dist,sha)
            js.write_text(f"const id='portable:{sha}'",encoding="utf-8")
            package.check_compiled_relay_identity([js],dist,sha)

    def test_private_archive_and_media_paths_rejected(self):
        for name in ("res/general.csf","mod/test.mix","audio/song.mp3","music/track.wav","video/menu.bik",
                     "local-pack/other.txt","gameres-http/content.json","mo-test/rules.ini","archive.zip"):
            with self.subTest(name=name),self.assertRaises(package.PackageError):
                package.safe_content_name(name)
        for name in ("assets/generated.js","ffmpeg/ffmpeg-core.wasm","public/config.ini"):
            package.safe_content_name(name)


if __name__=="__main__":
    unittest.main()
