import sys
from pathlib import Path
import unittest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
from mac_player_route import RouteError, run_route

MAP = 'Bridge Test (2)'
SETUP = dict(web=True, buttons=['Select folder…', 'Select archive...'], text=['Locate original game assets'])
PANEL = dict(web=True, panel=True)
HOME = dict(web=True, buttons=['Skirmish', 'Load Game'])
LOBBY = dict(web=True, buttons=['Start Game', 'Choose Map'])
PAUSE = dict(web=True, buttons=['Save Game', 'Abort Mission', 'Resume Mission'])
TOAST = dict(web=True, text=['Game saved'])
QUIT_CONFIRM = dict(web=True, buttons=['Quit', 'Resume Mission'])
ABANDONED = dict(web=True, text=['Map: ' + MAP, 'Kills', 'Losses', 'Match abandoned'])
SAVED = dict(web=True, buttons=['Load Game', 'Back'], rows=['[SAVE] Bridge Test (2) - 1min'])
SCORE = dict(web=True, text=['Map: ' + MAP, 'Kills', 'Losses', 'Defeat!'])
SETUP_SEQ = [('start', {'pid':41}), ('sample',SETUP), ('folder',{'ok':True}),
             ('sample',PANEL), ('cancel-folder',{'ok':True}), ('sample',SETUP)]
OK = {'ok':True}
GAME_SEQ = SETUP_SEQ + [('sample',HOME),('skirmish',OK),('sample',LOBBY),('sample',PAUSE),
                        ('save',OK),('sample',TOAST),('sample',PAUSE),('abort-match',OK),
                        ('sample',QUIT_CONFIRM),('confirm-quit-match',OK),('sample',ABANDONED),
                        ('quit',OK),('start',{'pid':42}),
                        ('sample',HOME),('load',OK),('sample',SAVED),('load',OK),('sample',PAUSE),
                        ('resume',OK),('sample',SCORE)]
FIXTURE_SEQ = SETUP_SEQ + [('folder',OK),('sample',PANEL),('sample',{'missing_originals':True}),
                           ('dismiss-import-error',OK),('sample',SETUP),('quit',OK),
                           ('start',{'pid':42}),('sample',SETUP)]


class Scripted:
    """Authored UI contracts only, not recordings or evidence of native gameplay."""
    def __init__(self, seq, stall=None):
        self.seq = list(seq)
        self.stall = stall
        self.now = 0
    def cmd(self, cmd):
        if not self.seq and cmd == 'sample' and self.stall is not None:
            return self.stall
        expected, result = self.seq.pop(0)
        if cmd != expected:
            raise AssertionError(f'{cmd} attempted instead of {expected}')
        return result
    def run(self, route='skirmish'):
        def delay(d):
            self.now += d
        return run_route(self.cmd, route, MAP if route == 'skirmish' else None,
                         'Defeat' if route == 'skirmish' else None, fixture='temporary invented files',
                         timeout=2, clock=lambda: self.now, wait=delay)


class PlayerRouteTests(unittest.TestCase):
    def test_setup_from_installed_window_and_real_picker(self):
        check = Scripted(SETUP_SEQ)
        report = check.run('setup')
        self.assertEqual(check.seq, [])
        self.assertEqual(report['steps'], ['fresh-web-setup','native-folder-panel','cancel-returned-to-web-setup'])
        self.assertFalse(report['release_qualified'])
    def test_authored_incomplete_import_rejected_over_cold_launch(self):
        check = Scripted(FIXTURE_SEQ)
        report = check.run('fixture')
        self.assertEqual(report['native_pids'], [41,42])
        self.assertEqual(report['steps'][-1], 'cold-start-still-needs-originals')
    def test_named_save_cold_load_pause_and_map_score(self):
        check = Scripted(GAME_SEQ)
        report = check.run()
        self.assertFalse(check.seq)
        self.assertEqual(report['save_label'], '[SAVE] Bridge Test (2) - 1min')
        self.assertEqual(report['native_pids'], [41,42])
        self.assertEqual(report['observed_outcome'], 'Defeat')
        self.assertFalse(report['real_gameplay_parity'])
    def test_empty_native_window_cannot_pass(self):
        with self.assertRaisesRegex(RouteError, 'fresh-web-setup'):
            Scripted(SETUP_SEQ[:1], {}).run('setup')
    def test_web_dialog_cannot_substitute_for_the_platform_picker(self):
        with self.assertRaisesRegex(RouteError, 'native-folder-panel'):
            Scripted(SETUP_SEQ[:3], SETUP).run('setup')
    def test_incomplete_folder_dismiss_or_reload_is_not_an_import_failure_observation(self):
        with self.assertRaisesRegex(RouteError, 'missing-originals-reported'):
            Scripted(FIXTURE_SEQ[:8], SETUP).run('fixture')
    def test_same_process_cannot_pose_as_cold_restart(self):
        with self.assertRaisesRegex(RouteError,'different native process'):
            Scripted(GAME_SEQ[:GAME_SEQ.index(('start',{'pid':42}))]+[('start',{'pid':41})]).run()
    def test_other_map_old_duplicate_and_automatic_slots_do_not_count(self):
        for rows in [['[SAVE] Another map - 1min'],['[SAVE] Bridge Test (2) - 1min'] * 2,
                     ['[AUTO] Bridge Test (2) - 1min'],['[SAVE] Bridge Test 2 - 1min']]:
            with self.subTest(rows=rows), self.assertRaisesRegex(RouteError,'exact-saved-map'):
                Scripted(GAME_SEQ[:GAME_SEQ.index(('sample',SAVED))],dict(SAVED,rows=rows)).run()
    def test_wrong_end_screen_or_score_from_different_map_fails(self):
        for text in (['Defeat!'],['Kills','Losses','Victory!', 'Map: ' + MAP],
                     ['Kills','Losses','Defeat!', 'Map: Another']):
            with self.subTest(text=text),self.assertRaisesRegex(RouteError,'score-for-saved-map'):
                Scripted(GAME_SEQ[:-1],dict(SCORE,text=text)).run()
    def test_score_reached_via_quit_is_never_a_genuine_finish(self):
        for stale in (dict(web=True,buttons=['Quit','Resume Mission']),
                      dict(web=True,text=['Match abandoned']),
                      dict(web=True,buttons=['Skirmish','Load Game'])):
            with self.subTest(stale=stale), self.assertRaisesRegex(RouteError,'Unexpected player route'):
                Scripted(GAME_SEQ[:-1],stale).run()
    def test_must_leave_first_match_before_relaunch(self):
        with self.assertRaisesRegex(RouteError,'first-match-abandoned'):
            Scripted(GAME_SEQ[:GAME_SEQ.index(('sample',ABANDONED))],SCORE).run()
    def test_new_lobby_cannot_stand_in_for_restored_match(self):
        with self.assertRaisesRegex(RouteError,'Unexpected player route'):
            Scripted(GAME_SEQ[:-3],LOBBY).run()
    def test_unavailable_control_is_not_a_successful_click(self):
        with self.assertRaisesRegex(RouteError,'folder'):
            Scripted(SETUP_SEQ[:2]+[('folder',{'ok':False})]).run('setup')
    def test_save_not_acknowledged_means_do_not_quit_relaunch(self):
        with self.assertRaisesRegex(RouteError,'save-acknowledged'):
            Scripted(GAME_SEQ[:11],PAUSE).run()


if __name__ == '__main__':
    unittest.main()
