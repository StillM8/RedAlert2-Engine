#!/usr/bin/env python3
"""Bind the packaged Tauri app to its source commit before signing."""
import argparse
import json
from pathlib import Path
import plistlib
import re
import subprocess

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source_sha')
    args = parser.parse_args()
    root = Path(__file__).resolve().parents[1]
    head = subprocess.check_output(['git','rev-parse','HEAD'], cwd=root, text=True).strip()
    if not re.fullmatch(r'[0-9a-f]{40}', args.source_sha) or args.source_sha != head:
        raise SystemExit('Requested revision is not the checked-out commit')
    native = root / 'redalert2/src-tauri'
    target = native / 'Info.plist'
    if target.is_symlink():
        raise SystemExit('Refusing a symlinked Info.plist')
    with (native / 'tauri.conf.json').open() as config:
        version = json.load(config)['version']
    data = plistlib.loads(target.read_bytes()) if target.exists() else {}
    data.update(OpenRTSSourceCommit=head, OpenRTSProjectVersion=version)
    target.write_bytes(plistlib.dumps(data))
    print('Stamped Mac package:', head, version)

if __name__ == '__main__':
    main()
