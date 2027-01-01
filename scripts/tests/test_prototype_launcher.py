"""Real loopback static server checks using only authored marker files."""
from pathlib import Path
from tempfile import TemporaryDirectory
import http.client
import importlib.util
import json
import os
import shutil
import socket
import struct
import queue
import threading
import time
import signal
import base64
import subprocess
import unittest

SCRIPTS = Path(__file__).resolve().parents[1]
SERVER = SCRIPTS / "prototype/serve.mjs"
RUNTIME = os.environ.get("RA2_PROTOTYPE_RUNTIME") or shutil.which("node") or shutil.which("bun")
BUN = shutil.which("bun")
NODE = shutil.which("node")
RELAY_SCRIPTS = SCRIPTS.parent / "redalert2/scripts"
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


class LocalWire:
    """Actual loopback RFC 6455 client for inert relay admission tests."""
    def __init__(self, port, origin):
        self.sock = socket.create_connection(("127.0.0.1", port), timeout=3)
        self.sock.settimeout(3)
        self.buf = b""
        try:
            nonce = base64.b64encode(os.urandom(16)).decode()
            request = (f"GET /lan HTTP/1.1\r\nHost: 127.0.0.1:{port}\r\n"
                       f"Upgrade: websocket\r\nConnection: Upgrade\r\nOrigin: {origin}\r\n"
                       f"Sec-WebSocket-Key: {nonce}\r\nSec-WebSocket-Version: 13\r\n\r\n")
            self.sock.sendall(request.encode("ascii"))
            while b"\r\n\r\n" not in self.buf:
                block = self.sock.recv(4096)
                if not block:
                    raise AssertionError("No HTTP upgrade response")
                self.buf += block
                if len(self.buf) > 16384:
                    raise AssertionError("Oversized HTTP upgrade response")
            header, self.buf = self.buf.split(b"\r\n\r\n", 1)
            self.status = int(header.split(b" ", 2)[1])
        except BaseException:
            self.close()
            raise

    def close(self):
        self.sock.close()

    def read(self, n):
        while len(self.buf) < n:
            block = self.sock.recv(n - len(self.buf))
            if not block:
                raise EOFError("Relay socket closed")
            self.buf += block
        out, self.buf = self.buf[:n], self.buf[n:]
        return out

    def frame(self):
        head = self.read(2)
        opcode, length = head[0] & 15, head[1] & 127
        if head[1] & 128:
            raise AssertionError("Unexpected masked server frame")
        if length == 126:
            length = struct.unpack(">H", self.read(2))[0]
        elif length == 127:
            length = struct.unpack(">Q", self.read(8))[0]
        if length > 1024 * 1024:
            raise AssertionError("Unexpected oversized relay frame")
        return opcode, self.read(length)

    def send(self, message):
        data = json.dumps(message, separators=(",", ":")).encode()
        mask = os.urandom(4)
        if len(data) < 126:
            header = bytes([0x81, 0x80 | len(data)])
        else:
            header = bytes([0x81, 0xfe]) + struct.pack(">H", len(data))
        self.sock.sendall(header + mask + bytes(value ^ mask[i % 4] for i, value in enumerate(data)))

    def message(self):
        opcode, body = self.frame()
        if opcode != 1:
            raise AssertionError("Expected relay text frame")
        return json.loads(body)

    def closed(self):
        opcode, body = self.frame()
        if opcode != 8:
            raise AssertionError("Expected relay close frame before any welcome")
        return struct.unpack(">H", body[:2])[0]

    def auth(self, role, token, name, build):
        self.send({"type": "auth", "version": 2, "buildId": build, "role": role, "token": token,
                   "self": {"id": name, "name": name}})


@unittest.skipUnless(RUNTIME, "Node or Bun runtime not installed")
class PrototypeLanHostLauncherTest(unittest.TestCase):
    def setUp(self):
        self.temp = TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.root = Path(self.temp.name)
        shutil.copyfile(SERVER, self.root / "serve.mjs")
        for name in ("lan-relay.ts", "lan-relay-protocol.ts"):
            shutil.copyfile(RELAY_SCRIPTS / name, self.root / name)
        self.manifest = {"schema": 1, "version": "0.1.0-beta.15", "source_sha": "a"*40,
                         "engine_only": True, "lan_relay_included": True}
        self.write_manifest()
        (self.root / "web").mkdir()
        (self.root / "web/index.html").write_text("<!doctype html><title>authored LAN marker</title>", encoding="utf-8")

    def write_manifest(self):
        (self.root / "PROTOTYPE.json").write_text(json.dumps(self.manifest), encoding="utf-8")

    @staticmethod
    def free_port():
        with socket.socket() as s:
            s.bind(("127.0.0.1", 0))
            return s.getsockname()[1]

    def command(self, runtime, *args):
        return [runtime, str(self.root / "serve.mjs"), "--port", "0", "--no-open", *args]

    def denied(self, *args, runtime=RUNTIME, env=None, message=None):
        p = subprocess.run(self.command(runtime, *args), cwd=self.temp.name, env=env,
                           capture_output=True, text=True, timeout=20)
        self.assertNotEqual(p.returncode, 0)
        self.assertNotIn("PROTOTYPE_URL", p.stdout)
        self.assertTrue("RA2-LAN-1:" not in p.stdout, "Invitation output before verified readiness")
        if message:
            self.assertIn(message, p.stderr)
        return p

    def stop(self, p):
        if p.poll() is None:
            p.terminate()
            try:
                p.wait(timeout=8)
            except subprocess.TimeoutExpired:
                p.kill()
                p.wait()
        p.stdout.close()
        p.stderr.close()

    def start(self, runtime, port, *args):
        p = subprocess.Popen(self.command(runtime, "--lan-host", "127.0.0.1", "--relay-port", str(port), *args),
                             cwd=self.temp.name, stdout=subprocess.PIPE, stderr=subprocess.PIPE, text=True)
        self.addCleanup(self.stop, p)
        lines = queue.Queue()
        def reader():
            for line in p.stdout:
                lines.put(line.strip())
            lines.put(None)
        threading.Thread(target=reader, daemon=True).start()
        startup = []
        end = time.monotonic() + 15
        while time.monotonic() < end:
            try:
                line = lines.get(timeout=max(0.1, end-time.monotonic()))
            except queue.Empty:
                break
            if line is None:
                break
            startup.append(line)
            if line.startswith("LAN_RELAY_READY="):
                break
        # Do not echo invitation codes on an assertion failure.
        ready = next((l for l in startup if l.startswith("LAN_RELAY_READY=")), None)
        self.assertIsNotNone(ready, "Integrated launcher did not report verified relay startup")
        self.assertEqual(json.loads(ready.split("=", 1)[1]), {
            "buildId": "portable:"+self.manifest["source_sha"], "listen": "127.0.0.1", "port": port})
        url = next((l.split("=", 1)[1] for l in startup if l.startswith("PROTOTYPE_URL=")), None)
        self.assertIsNotNone(url, "No verified portable URL")
        host = next((l.rsplit(":", 1)[1] for l in startup if l.startswith("RA2-LAN-1:host:")), None)
        guest = next((l.rsplit(":", 1)[1] for l in startup if l.startswith("RA2-LAN-1:guest:")), None)
        self.assertTrue(bool(host and guest and host != guest and len(host) == len(guest) == 32), "Missing distinct role tokens")
        return p, url.rstrip("/"), host, guest

    def wire(self, port, origin, status=101):
        peer = LocalWire(port, origin)
        self.addCleanup(peer.close)
        self.assertEqual(peer.status, status)
        return peer

    def test_invalid_opt_in_never_starts_default_or_relay(self):
        bad = [
            ("--lan-host",), ("--lan-host", "0.0.0.0"), ("--lan-host", "8.8.8.8"),
            ("--lan-host", "192.168.1.255"), ("--lan-host", "127.0.0.2"),
            ("--lan-host", "192.168.001.2"), ("--lan-host", "localhost"),
            ("--lan-host", "127.0.0.1", "--lan-host", "127.0.0.1"),
            ("--relay-port", "4001"), ("--lan-origin", "http://127.0.0.1:4002"),
        ]
        for value in ("0", "80", "04001", "65536"):
            bad.append(("--lan-host", "127.0.0.1", "--relay-port", value))
        for value in ("*", "https://127.0.0.1:4002", "http://example.com:4002", "http://tauri.localhost:4002",
                      "http://localhost:4002/", "http://localhost:04002", "http://localhost:80"):
            bad.append(("--lan-host", "127.0.0.1", "--lan-origin", value))
        for args in bad:
            with self.subTest(args=args):
                self.denied(*args)

    def test_opt_in_requires_lan_package_and_regular_relay_files(self):
        self.manifest["lan_relay_included"] = False
        self.write_manifest()
        self.denied("--lan-host", "127.0.0.1", message="offline-only")
        self.manifest["lan_relay_included"] = True
        self.write_manifest()
        (self.root/"lan-relay-protocol.ts").unlink()
        self.denied("--lan-host", "127.0.0.1", message="relay scripts are missing or invalid")

    @unittest.skipUnless(NODE, "Node not installed")
    def test_node_host_without_bun_is_actionable_and_fail_closed(self):
        env = {**os.environ, "PATH": str(self.root)}
        self.denied("--lan-host", "127.0.0.1", runtime=NODE, env=env,
                    message="Bun is required for --lan-host")

    @unittest.skipUnless(BUN, "Bun not installed")
    def test_actual_relay_port_collision_fails_closed(self):
        with socket.socket() as occupied:
            occupied.bind(("127.0.0.1", 0))
            occupied.listen()
            port = occupied.getsockname()[1]
            self.denied("--lan-host", "127.0.0.1", "--relay-port", str(port), runtime=BUN,
                        message="relay could not start")
            # The launcher must not kill or close a process/socket on its port.
            with socket.create_connection(("127.0.0.1", port), timeout=3):
                pass
    @unittest.skipUnless(BUN, "Bun not installed")
    def test_actual_unavailable_private_address_fails_closed(self):
        with socket.socket() as check:
            try:
                check.bind(("192.168.254.254", 0))
            except OSError:
                self.denied("--lan-host", "192.168.254.254", "--relay-port", str(self.free_port()),
                            runtime=BUN, message="relay could not start")
            else:
                self.skipTest("Explicit test private address happens to be locally bindable")

    @unittest.skipUnless(BUN, "Bun not installed")
    @unittest.skipIf(os.name == "nt", "POSIX child lifecycle test; Windows Ctrl+C needs a real console qualification")
    def test_actual_host_nondefault_origin_auth_and_owned_child_cleanup(self):
        runtimes = [BUN] + ([NODE] if NODE and NODE != BUN else [])
        for runtime in runtimes:
            with self.subTest(runtime=Path(runtime).name):
                port = self.free_port()
                # Actual two-process launcher and relay; no stub of the child.
                guest_origin = "http://localhost:4002"
                p, origin, host_token, guest_token = self.start(runtime, port, "--lan-origin", guest_origin)
                origin_port = int(origin.rsplit(":", 1)[1])
                self.assertNotEqual(origin_port, 4000)
                conn = http.client.HTTPConnection("127.0.0.1", origin_port, timeout=3)
                try:
                    conn.request("GET", "/")
                    response = conn.getresponse()
                    self.assertEqual(response.status, 200)
                    self.assertIn(b"authored LAN marker", response.read())
                finally:
                    conn.close()
                denied_port = 4003 if origin_port != 4003 else 4004
                self.wire(port, f"http://127.0.0.1:{denied_port}", status=403)
                self.wire(port, "https://appassets.androidplatform.net", status=403)
                build = "portable:" + self.manifest["source_sha"]
                early = self.wire(port, guest_origin)
                early.auth("guest", guest_token, "Early", build)
                self.assertEqual(early.closed(), 1008)
                wrong_build = self.wire(port, origin)
                wrong_build.auth("host", host_token, "Wrong", "portable:"+"b"*40)
                self.assertEqual(wrong_build.closed(), 1008)
                wrong_token = self.wire(port, origin)
                invalid_token = ("1" if host_token[0] == "0" else "0") + host_token[1:]
                wrong_token.auth("host", invalid_token, "WrongToken", build)
                self.assertEqual(wrong_token.closed(), 1008)
                host = self.wire(port, origin)
                host.auth("host", host_token, "Blue", build)
                self.assertEqual(host.message()["type"], "welcome")
                spoof = self.wire(port, guest_origin)
                spoof.auth("guest", guest_token, "Spoof", build)
                self.assertEqual(spoof.message()["type"], "welcome")
                self.assertEqual(host.message()["type"], "members")
                spoof.send({"type": "app", "payload": {"type": "state-sync"}})
                self.assertEqual(spoof.closed(), 1008)
                self.assertEqual(len(host.message()["members"]), 1)
                guest = self.wire(port, guest_origin)
                guest.auth("guest", guest_token, "Amber", build)
                self.assertEqual(guest.message()["type"], "welcome")
                self.assertEqual(len(host.message()["members"]), 2)
                guest.send({"type": "chat", "text": "authored local chat", "from": {"id": "Blue"}})
                self.assertEqual(host.message()["from"]["name"], "Amber")
                self.assertEqual(guest.message()["text"], "authored local chat")
                host.send({"type": "app", "payload": {"type": "start-game"}})
                self.assertEqual(guest.message()["payload"]["type"], "start-game")
                late = self.wire(port, guest_origin)
                late.auth("guest", guest_token, "Late", build)
                self.assertEqual(late.closed(), 1008)
                p.send_signal(signal.SIGINT if runtime == BUN else signal.SIGTERM)
                p.wait(timeout=8)
                self.assertEqual(p.returncode, 0)
                for target in (port, origin_port):
                    with self.assertRaises(OSError):
                        socket.create_connection(("127.0.0.1", target), timeout=1).close()
                self.stop(p)

    @unittest.skipUnless(BUN, "Bun not installed")
    def test_wrong_child_startup_identity_never_announces_or_prints_codes(self):
        # Authored test child, not the real relay. Demonstrates the supervisor
        # refuses a wrong token-free readiness identity and withholds output.
        (self.root/"lan-relay.ts").write_text(
            'console.log("RA2-LAN-1:host:127.0.0.1:4001:"+"0".repeat(32));\n'
            'console.log("LAN_RELAY_READY="+JSON.stringify({buildId:"portable:"+"b".repeat(40),listen:"127.0.0.1",port:4001}));\n'
            'setInterval(()=>{},1000);\n', encoding="utf-8")
        self.denied("--lan-host", "127.0.0.1", runtime=BUN, message="unexpected startup identity")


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

    def test_opt_in_lan_host_guide_preserves_exact_local_origin_and_offline_default(self):
        lan = package.readme("a"*40, "0.1.0-beta.15", True)
        offline = package.readme("a"*40, "0.1.0-beta.15", False)
        self.assertIn("bun serve.mjs --lan-host 192.168.1.2", lan)
        self.assertIn("--lan-origin http://127.0.0.1:4002", lan)
        self.assertIn("bun lan-relay.ts --listen 192.168.1.2 --port 4001", lan)
        self.assertIn("The relay uses plaintext private-network WebSocket traffic", lan)
        self.assertNotIn("--lan-host", offline)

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
