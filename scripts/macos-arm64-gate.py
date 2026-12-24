#!/usr/bin/env python3
"""Verify the exact macOS installer locally. Neither mode publishes an artifact."""
from __future__ import annotations
import argparse
import hashlib
import json
import os
import platform
import selectors
import plistlib
import re
import subprocess
import sys
import tempfile
from pathlib import Path

BUNDLE_ID = 'io.stillm8.rtsengine.desktop'
BINARY = 'open-rts-engine-desktop'
# These are maintainers' game-session attestations, not simulated tests.
PLAY_GATES = (
    'download_install_no_override', 'owned_ra2_import', 'owned_yr_import',
    'ra2_skirmish_outcome', 'yr_skirmish_outcome', 'campaign_progression',
    'cold_save_resume', 'input_audio_fullscreen', 'stable_session',
    'switch_profiles', 'upgrade_preserves_saves', 'asset_distribution_review',
    'advertised_features_review',
)


class GateError(ValueError):
    pass


def require(value, reason):
    if not value:
        raise GateError(reason)


def run(*cmd, capture=False):
    result = subprocess.run([str(x) for x in cmd], check=True,
                            stdout=subprocess.PIPE if capture else sys.stderr,
                            timeout=180)
    return result.stdout.decode().strip() if capture else None


def sha256(path):
    digest = hashlib.sha256()
    with path.open('rb') as inp:
        for block in iter(lambda: inp.read(2**20), b''):
            digest.update(block)
    return digest.hexdigest()


def identity(info, sha, distribution):
    require(info.get('CFBundleIdentifier') == BUNDLE_ID and
            info.get('CFBundleExecutable') == BINARY, 'Unexpected app identity')
    require(isinstance(sha, str) and re.fullmatch(r'[0-9a-f]{40}', sha) and
            info.get('OpenRTSSourceCommit') == sha, 'Wrong or missing source commit')
    version = info.get('OpenRTSProjectVersion', '')
    require(isinstance(version, str) and
            re.fullmatch(r'[0-9]+\.[0-9]+\.[0-9]+(?:-[0-9A-Za-z.-]+)?', version),
            'Missing or invalid project version')
    if distribution:
        require('-' not in version, 'Prerelease packages are not player-ready')
        require(info.get('CFBundleShortVersionString') == version, 'Release version mismatch')
    return version


def acceptance(data, sha, digest, version):
    require(isinstance(data, dict) and data.get('schema') == 1, 'Unsupported QA record')
    require((data.get('source_sha'), data.get('dmg_sha256'), data.get('version'))
            == (sha, digest, version), 'Playthrough evidence is for another artifact')
    require(data.get('architecture') == 'arm64', 'Playthrough was not on Apple Silicon')
    require(all(isinstance(data.get(k), str) and data[k].strip()
                for k in ('tester', 'mac_model', 'macos_version', 'test_date')),
            'Missing QA reviewer or Mac details')
    require(data.get('open_release_blockers') == [], 'Missing blocker review or unresolved blockers')
    gates = data.get('checks')
    require(isinstance(gates, dict) and set(gates) == set(PLAY_GATES), 'Missing/unrecognized QA criteria')
    for key in PLAY_GATES:
        value = gates[key]
        require(isinstance(value, dict) and value.get('result') == 'passed' and
                isinstance(value.get('observed'), str) and len(value['observed'].strip()) >= 12,
                'Missing observed playthrough evidence: ' + key)


def installed_player_route(app, route, map_title, outcome):
    """Private, optional, bounded. Never spawn a driver in the shipping app."""
    from mac_player_route import run_route
    # Use Swift shipped with the local developer tools. A stable, foreground QA
    # session must already permit Accessibility. Never prompt for/modify TCC.
    child = subprocess.Popen(['/usr/bin/xcrun', 'swift',
                              str(Path(__file__).with_name('macos-arm64-ui.swift')),
                              str(app), map_title or ''], stdin=subprocess.PIPE,
                             stdout=subprocess.PIPE, text=True, bufsize=1)
    def call(cmd):
        if child.poll() is not None:
            raise GateError('Native UI helper exited before ' + cmd)
        child.stdin.write(cmd + '\n')
        child.stdin.flush()
        # Guard against both Swift startup and a stalled native/AX service.
        with selectors.DefaultSelector() as selector:
            selector.register(child.stdout, selectors.EVENT_READ)
            if not selector.select(90 if cmd == 'start' else 30):
                raise GateError('Native UI helper timed out during ' + cmd)
        msg = child.stdout.readline(65536)
        require(msg.endswith('\n') and len(msg) < 65536, 'No bounded native UI response')
        obj = json.loads(msg)
        require(isinstance(obj, dict) and not obj.get('error'),
                'Native observation failed: ' + str(obj.get('error') if isinstance(obj, dict) else 'invalid response'))
        return obj
    try:
        fixture = None
        if route == 'fixture':
            fixture = app.parent.parent / 'authored-incomplete-folder'
            fixture.mkdir(mode=0o700)
            (fixture / 'QA-ONLY.txt').write_text('Authored test marker. Not game content.\n')
        result = run_route(call, route, map_title, outcome, fixture=fixture,
                           timeout={'setup':180, 'fixture':480, 'skirmish':45 * 60}[route],
                           tell=lambda message: print(message, file=sys.stderr, flush=True))
        require(call('quit').get('ok') is True, 'Final app did not quit normally')
        return result
    finally:
        # On an ordinary failed observation EOF also asks Swift to quit the exact
        # installed app it launched. It does not quit another engine/app instance.
        try:
            child.stdin.close()
        except BrokenPipeError:
            pass
        try:
            child.wait(timeout=18)
        except subprocess.TimeoutExpired:
            child.terminate()
            try:
                child.wait(timeout=4)
            except subprocess.TimeoutExpired:
                child.kill()
                child.wait()
        child.stdout.close()


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument('--mode', choices=['smoke', 'distribution'], default='smoke')
    ap.add_argument('--source-sha', required=True)
    ap.add_argument('--dmg', type=Path, required=True)
    ap.add_argument('--expected-sha256', required=True)
    ap.add_argument('--receipt', type=Path, required=True, help='New private output file (must not exist)')
    ap.add_argument('--acceptance', type=Path, help='Private human playthrough evidence (distribution only)')
    ap.add_argument('--team-id', help='Expected Developer ID team (distribution only)')
    ap.add_argument('--native-route', choices=('setup', 'fixture', 'skirmish'),
                    help='Optional exact installed-app UI evidence in smoke mode. No release qualification.')
    ap.add_argument('--map-title', help='Exact displayed English map title; skirmish route only')
    ap.add_argument('--expected-outcome', choices=('Victory', 'Defeat'), help='Skirmish route only')
    args = ap.parse_args()
    release = args.mode == 'distribution'
    require(sys.platform == 'darwin' and platform.machine() == 'arm64',
            'Requires a native Apple Silicon Mac; cross-builds/Rosetta are not playtests')
    require(run('/usr/sbin/sysctl', '-n', 'hw.optional.arm64', capture=True) == '1',
            'Apple Silicon hardware required')
    require(not args.receipt.exists(), 'Use a fresh receipt path')
    require(not args.dmg.is_symlink() and args.dmg.is_file(), 'Expected local disk image')
    digest = sha256(args.dmg)
    require(digest == args.expected_sha256, 'Disk image SHA-256 differs')
    if release:
        require(args.team_id and re.fullmatch('[A-Z0-9]{10}', args.team_id), 'Expected Developer ID team required')
        require(args.acceptance is not None, 'Actual playthrough evidence is required')
    require(not args.native_route or not release, 'Native UI smoke is not distribution acceptance')
    if args.native_route == 'skirmish':
        require(args.map_title and args.expected_outcome, 'Skirmish needs map title and expected result')
    else:
        require(args.map_title is None and args.expected_outcome is None, 'Map and outcome apply only to skirmish')
    # No deletion of an existing user profile, no disabling Gatekeeper or
    # clearing quarantine. The smoke launch WILL use this macOS user's app data.
    require(not (Path.home() / 'Library/Application Support' / BUNDLE_ID).exists(),
            'Use an unused macOS QA account, not an existing player profile')
    if args.native_route:
        # OPFS/storage can survive even when the native import directory is missing.
        leftovers = [Path.home() / 'Library' / kind / (BUNDLE_ID + suffix)
                     for kind, suffix in [('WebKit', ''), ('Containers', ''), ('Caches', ''),
                                           ('HTTPStorages', ''), ('Preferences', '.plist'),
                                           ('Saved Application State', '.savedState')]]
        require(not any(p.exists() for p in leftovers),
                'Existing WebKit/game profile; use a fresh English-language macOS QA account')
    image = str(args.dmg.resolve())
    run('/usr/bin/hdiutil', 'verify', image)
    if release:
        # Do not create/remove quarantine to make a test pass: use the file
        # obtained through the ordinary player download path in a new profile.
        require(bool(run('/usr/bin/xattr', '-p', 'com.apple.quarantine', image, capture=True)),
                'Final DMG must carry quarantine from an ordinary download')
        run('/usr/bin/xcrun', 'stapler', 'validate', image)
        run('/usr/sbin/spctl', '--assess', '--type', 'open', '--context', 'context:primary-signature', image)
    with tempfile.TemporaryDirectory(prefix='open-rts-mac-') as tmp:
        root = Path(tmp)
        mount = root / 'mounted'
        mount.mkdir()
        run('/usr/bin/hdiutil', 'attach', '-readonly', '-nobrowse', '-noautoopen',
            '-mountpoint', mount, image)
        try:
            apps = list(mount.glob('*.app'))
            require(len(apps) == 1 and not apps[0].is_symlink(), 'Expected one regular app in the mounted image')
            app = root / 'install' / apps[0].name
            app.parent.mkdir()
            run('/usr/bin/ditto', apps[0], app)
        finally:
            run('/usr/bin/hdiutil', 'detach', mount)
        # Validate the installed bytes, not the builder's unmounted sibling .app.
        run('/usr/bin/codesign', '--verify', '--deep', '--strict', app)
        with (app / 'Contents/Info.plist').open('rb') as fp:
            version = identity(plistlib.load(fp), args.source_sha, release)
        binary = app / 'Contents/MacOS' / BINARY
        require(run('/usr/bin/lipo', '-archs', binary, capture=True).split() == ['arm64'],
                'Expected a thin arm64 distribution')
        if release:
            sig = subprocess.run(['/usr/bin/codesign','-dv','--verbose=4',str(app)],
                                 check=True, capture_output=True, text=True, timeout=30).stderr
            require('Authority=Developer ID Application:' in sig and
                    'TeamIdentifier='+args.team_id in sig.splitlines(), 'Developer ID/team mismatch')
            run('/usr/sbin/spctl', '--assess', '--type', 'execute', app)
            with args.acceptance.open() as f:
                acceptance(json.load(f), args.source_sha, digest, version)
        ui_evidence = None
        if args.native_route:
            ui_evidence = installed_player_route(app, args.native_route, args.map_title, args.expected_outcome)
        else:
            run('/usr/bin/xcrun', 'swift', Path(__file__).with_name('macos-arm64-window.swift'), app)
    report = dict(schema=1, mode=args.mode, source_sha=args.source_sha, dmg_sha256=digest,
                  version=version, macos_version=platform.mac_ver()[0], architecture='arm64',
                  observed='installed copy launched a native window and quit normally',
                  distribution_checks=release, gameplay_attestation_reviewed=release)
    if ui_evidence is not None:
        report['observed'] = 'Exact installed copy: see observed native player-route milestones'
        report['player_route'] = ui_evidence
    # Never overwrite a prior failed/successful run's evidence.
    with open(args.receipt, 'x', opener=lambda path, flags: os.open(path, flags, 0o600)) as f:
        json.dump(report, f, indent=2)
        f.write('\n')
    print(json.dumps(report))


if __name__ == '__main__':
    try:
        main()
    except (OSError, ValueError, subprocess.SubprocessError) as e:
        sys.exit('Mac qualification did not pass: ' + str(e))
