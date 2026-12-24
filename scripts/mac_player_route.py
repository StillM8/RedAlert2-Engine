"""QA-only UI route. The native adapter uses the *installed binary*, not WebDriver.

An adapter returns only visible, application-scoped labels (no field values, paths,
screenshots or unrelated windows). Nothing touches the shipped game. The same
state/controls can be contract-tested locally without calling it a Mac run.
"""
from __future__ import annotations

import re
import time


class RouteError(ValueError):
    pass


def norm(s):
    return ' '.join(s.replace('…', '...').split()).casefold()


def labels(s, kind):
    return {norm(x) for x in s.get(kind, [])}


def has(s, kind, *names):
    return all(norm(x) in labels(s, kind) for x in names)


def saved_rows(s):
    return [x for x in s.get('rows', []) if x.startswith('[SAVE] ')]


def expected_save(s, title):
    rows = saved_rows(s)
    return (len(rows) == 1 and
            re.fullmatch(r'\[SAVE\] ' + re.escape(title) + r' - [0-9]+min', rows[0]) is not None)


def score(s, title, outcome):
    return (has(s, 'text', outcome + '!', 'Map: ' + title, 'Kills', 'Losses') and
            not has(s, 'buttons', 'Save Game') and not saved_rows(s))


def run_route(probe, route, title=None, outcome=None, *, fixture=None, timeout=1800,
              clock=time.monotonic, wait=time.sleep, tell=None):
    """The caller owns preflight, artifact, adapter lifetime and fresh-account checks."""
    if route not in ('setup', 'fixture', 'skirmish'):
        raise RouteError('Unknown route')
    if route == 'skirmish':
        if not (isinstance(title, str) and 0 < len(title) <= 120 and title == title.strip()
                and title.isprintable() and title != 'Skirmish'):
            raise RouteError('Provide the exact displayed title of the named skirmish map')
        if outcome not in ('Victory', 'Defeat'):
            raise RouteError('Specify the expected displayed outcome')
    elif title is not None or outcome is not None:
        raise RouteError('Map/outcome apply to skirmish only')
    tell = tell or (lambda s: None)
    stop = clock() + timeout
    steps = []

    def read_screen(key, condition, reject=None):
        while clock() < stop:
            screen = probe('sample')
            if screen.get('web') and reject and reject(screen):
                raise RouteError('Unexpected player route at ' + key)
            if condition(screen):
                steps.append(key)
                return screen
            wait(.25)
        raise RouteError('No verified screen before timeout: ' + key)

    def action(key):
        # The native adapter fails unless the action is a unique enabled control.
        if probe(key).get('ok') is not True:
            raise RouteError('Native control did not accept: ' + key)

    get_pid = lambda: probe('start').get('pid')
    pid = get_pid()
    if type(pid) is not int or pid <= 0:
        raise RouteError('No native application PID')
    setup = lambda s: (s.get('web') is True and not s.get('panel') and
                       has(s, 'buttons', 'Select folder...', 'Select archive...') and
                       has(s, 'text', 'Locate original game assets'))
    read_screen('fresh-web-setup', setup)
    action('folder')
    read_screen('native-folder-panel', lambda s: s.get('panel') is True)
    action('cancel-folder')
    read_screen('cancel-returned-to-web-setup', setup)
    report = {'route': route, 'steps': steps, 'native_pids': [pid],
              'release_qualified': False, 'real_gameplay_parity': False}
    if route == 'setup':
        return report
    if route == 'fixture':
        if not fixture:
            raise RouteError('Private authored test folder was not supplied')
        action('folder')
        read_screen('second-native-folder-panel', lambda s: s.get('panel') is True)
        tell('In the open system picker choose ONLY this temporary, authored folder: ' + str(fixture))
        read_screen('missing-originals-reported', lambda s: s.get('missing_originals') is True)
        action('dismiss-import-error')
        read_screen('failed-import-returned-to-setup', setup)
        action('quit')
        pid2 = get_pid()
        if type(pid2) is not int or pid2 <= 0 or pid2 == pid:
            raise RouteError('Expected a genuinely new process after the failed import')
        report['native_pids'].append(pid2)
        read_screen('cold-start-still-needs-originals', setup)
        return report

    # No original data is bundled/staged by this script. Only the local tester
    # may select a licensed source in the ordinary platform folder chooser.
    tell('Import your own local game folder with Select folder. Wait at Home.')
    home = lambda s: (s.get('web') is True and has(s, 'buttons', 'Skirmish', 'Load Game')
                      and not s.get('panel'))
    read_screen('import-returned-to-home', home)
    action('skirmish')
    read_screen('skirmish-setup', lambda s: has(s, 'buttons', 'Start Game', 'Choose Map'))
    tell('Select "' + title + '" and play a 1v1 Short Game. Deploy the MCV and ' +
         'move a unit normally. Open the in-game menu after the yard is visible; do not click Save.')
    pause = lambda s: has(s, 'buttons', 'Save Game', 'Resume Mission', 'Abort Mission')
    read_screen('live-game-pause', pause)
    action('save')
    read_screen('save-acknowledged', lambda s: has(s, 'text', 'Game saved'))
    # Closing the app mid-game may create a background checkpoint. Leave this
    # first match normally so a cold auto-resume cannot pass for our manual save.
    tell('If the pause menu closed, open it again. The probe will leave the first match after saving.')
    read_screen('saved-game-pause', pause)
    action('abort-match')
    read_screen('leave-saved-game-confirmation', lambda s: has(s, 'buttons', 'Quit', 'Resume Mission'))
    action('confirm-quit-match')
    read_screen('first-match-abandoned', lambda s:
                has(s, 'text', 'Match abandoned', 'Map: ' + title, 'Kills', 'Losses'))
    action('quit')
    pid2 = get_pid()
    if type(pid2) is not int or pid2 <= 0 or pid2 == pid:
        raise RouteError('Cold restore must launch a different native process')
    report['native_pids'].append(pid2)
    read_screen('cold-home', home)
    action('load')
    row = read_screen('exact-saved-map', lambda s: (not home(s) and
                      has(s, 'buttons', 'Load Game') and expected_save(s, title)))
    report['save_label'] = saved_rows(row)[0]
    action('load')
    tell('When the saved match appears, verify the yard, unit position and credits. ' +
         'Open the in-game menu again; do not start a new match.')
    # A fresh skirmish cannot substitute for the selected saved game.
    read_screen('resumed-game-pause', pause, lambda s: has(s, 'buttons', 'Start Game', 'Choose Map') or home(s))
    action('resume')
    tell('Finish the actual match by playing to ' + outcome +
         '. For a short defeat, sell the last construction yard via the HUD. Do not quit to Score.')
    def wrong_end(s):
        return (has(s, 'buttons', 'Quit', 'Resume Mission') or has(s, 'text', 'Match abandoned') or
                has(s, 'buttons', 'Start Game', 'Choose Map') or home(s) or
                (has(s, 'text', 'Kills', 'Losses') and not score(s, title, outcome)))
    read_screen('score-for-saved-map', lambda s: score(s, title, outcome), wrong_end)
    report['observed_outcome'] = outcome
    report['map_title'] = title
    return report
