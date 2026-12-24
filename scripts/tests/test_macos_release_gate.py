import importlib.util
from pathlib import Path
import unittest

path = Path(__file__).resolve().parents[1] / 'macos-arm64-gate.py'
spec = importlib.util.spec_from_file_location('macos_gate', path)
gate = importlib.util.module_from_spec(spec)
spec.loader.exec_module(gate)
COMMIT, DIGEST, VERSION = '1' * 40, 'b' * 64, '1.2.3'


class MacReleaseContract(unittest.TestCase):
    def info(self):
        return dict(CFBundleIdentifier=gate.BUNDLE_ID, CFBundleExecutable=gate.BINARY,
                    CFBundleShortVersionString=VERSION, OpenRTSProjectVersion=VERSION,
                    OpenRTSSourceCommit=COMMIT)

    def record(self):
        return dict(schema=1, source_sha=COMMIT, dmg_sha256=DIGEST, version=VERSION,
                    architecture='arm64', tester='synthetic unit test', mac_model='fixture',
                    macos_version='15.0', test_date='2026-12-23', open_release_blockers=[],
                    checks={key:dict(result='passed',observed='Unit-test fixture, not real evidence.')
                            for key in gate.PLAY_GATES})

    def test_valid_identity(self):
        self.assertEqual(gate.identity(self.info(), COMMIT, True), VERSION)

    def test_wrong_binary_id_source_and_version_fail(self):
        for key in self.info():
            with self.subTest(key=key), self.assertRaises(gate.GateError):
                gate.identity(dict(self.info(), **{key:'wrong'}), COMMIT, True)

    def test_prerelease_only_accepts_smoke(self):
        info = dict(self.info(), OpenRTSProjectVersion='1.2.3-beta.14')
        self.assertEqual(gate.identity(info, COMMIT, False), '1.2.3-beta.14')
        with self.assertRaisesRegex(gate.GateError, 'Prerelease'):
            gate.identity(info, COMMIT, True)

    def test_well_formed_attestation(self):
        gate.acceptance(self.record(), COMMIT, DIGEST, VERSION)

    def test_requires_exact_artifact_and_mac_details(self):
        for key in ['source_sha','dmg_sha256','version','architecture','tester','test_date',
                    'mac_model','macos_version','open_release_blockers','schema']:
            with self.subTest(key=key), self.assertRaises(gate.GateError):
                gate.acceptance(dict(self.record(), **{key:''}), COMMIT, DIGEST, VERSION)

    def test_all_play_gates_have_individual_observations(self):
        for key in gate.PLAY_GATES:
            for value in [None, {'result':'passed','observed':''}, {'result':'not tested','observed':'unknown'}]:
                data = self.record()
                if value is None:
                    del data['checks'][key]
                else:
                    data['checks'][key] = value
                with self.subTest(key=key, value=value), self.assertRaises(gate.GateError):
                    gate.acceptance(data, COMMIT, DIGEST, VERSION)

    def test_requires_zero_release_blockers(self):
        with self.assertRaisesRegex(gate.GateError,'blockers'):
            gate.acceptance(dict(self.record(), open_release_blockers=['no real YR launch']), COMMIT, DIGEST, VERSION)

if __name__ == '__main__':
    unittest.main()
