#!/usr/bin/env python3
"""Serve a game installation over HTTP with permissive CORS.

The engine reads the content that is served rather than from the local disk,
so the same installation can be used from a browser, a phone or a test
harness. The CORS header is what lets the page read the manifest.

The installation is linked in rather than copied, so the walk has to follow
the links to find what is inside the directories.

    python3 scripts/serve-installation.py /tmp/mo-serve 4321
"""
import http.server
import json
import os
import socketserver
import sys
from pathlib import Path

ROOT = Path(sys.argv[1] if len(sys.argv) > 1 else "/tmp/mo-serve")
PORT = int(sys.argv[2] if len(sys.argv) > 2 else 4321)


class Handler(http.server.SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(ROOT), **kwargs)

    def end_headers(self):
        self.send_header("Access-Control-Allow-Origin", "*")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def log_message(self, fmt, *args):
        pass


def build_manifest():
    """The list of the files the server offers.

    The installation's directories are linked in rather than copied, so the
    walk has to follow the links to find what is inside them.
    """
    names = []
    for path in sorted(ROOT.rglob("*")):
        if path.is_file():
            names.append(str(path.relative_to(ROOT)).replace(os.sep, "/"))
            continue
        if path.is_dir():
            for inner in sorted(path.rglob("*")):
                if inner.is_file():
                    names.append(str(inner.relative_to(ROOT)).replace(os.sep, "/"))
    # The engine reads the manifest as an object with a "files" list.
    (ROOT / "manifest.json").write_text(json.dumps({"files": names}, indent=1))
    return len(names)


if __name__ == "__main__":
    count = build_manifest()
    print(f"serving {count} files from {ROOT} on port {PORT}", flush=True)
    socketserver.TCPServer.allow_reuse_address = True
    with socketserver.TCPServer(("127.0.0.1", PORT), Handler) as httpd:
        httpd.serve_forever()
