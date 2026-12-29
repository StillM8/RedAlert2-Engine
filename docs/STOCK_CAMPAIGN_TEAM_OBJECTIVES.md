# Stock campaign objective team scripts

A stock campaign can recruit a team that moves to an authored destination,
then signals mission progress using ScriptType's ordinary boolean variable
instructions. The existing team runner admitted only actions 3, 4, 8, 20, 39
and 50. Unknown instructions deliberately held the **whole** program rather
than skipping ahead. Consequently a valid reinforcement with action 12
(Set Global), 38 (Clear Global), or 40 (Clear Local) could spawn but stay at
its entry point, never reaching an authored objective or victory.

The numeric identifiers are independently documented in the pinned CnCNet
WorldAlteringEditor
[ScriptActions.ini](https://github.com/CnCNet/WorldAlteringEditor/blob/3c1863d31cde808d34f7db24badc3688868832ae/src/TSMapEditor/Config/Default/ScriptActions.ini).
This is an editor format reference, not evidence of native simulation parity.

## Scope

- Newly launched explicit offline single-human stock campaigns record
  `stockTeamObjectiveScripts: true` in their game options.
- Action 12 sets a stock global flag, 38 clears a stock global flag
  (slots 0–49), and 40 clears a stock local flag (slots 0–99). They call
  the same variable operations as authored ordinary trigger actions, once
  per team instruction/tick. Existing action 39 remains unchanged.
- Unmarked historical recordings, network scopes, Phobos integer variables,
  NPatch editions, and unsupported/malformed instructions stay held. An
  explicit historical resume retains its recorded marker (including absence);
  new normal/retry/next launches record the current interpretation.
- Active runs containing any of these three instructions must match the
  independently replayed authored program, member IDs, program cursor and
  last order tick before strict checkpoint restore. The same exact
  member/order witness used by stock absolute-cell scripts is reused; no
  checkpoint envelope or unrelated active-task support is introduced.

## Authored qualification

The independently authored relay mission uses the actual player's tagged
selection to request ordinary reinforcement action 7. Initial trigger actions
set global 8/local 33. The team moves to [24,23], then sets global 7 (or
alternate-route flag 1), clears global 8, clears local 33, and sets local 8.
Victory requires **all four** authored variable conditions. On the exact
pre-change 9bec575 base the previously supported movement+set-local control
won at tick 113, while adding the stock objective instructions held the
team at [19,19] through tick 120 (no victory). Actual shipping Chromium
baseline reproduces that stall through tick 160 in all three variants, while
the fixed source cold-restores the moving reinforcement at tick 40 and matches
76 subsequent turns through victory at tick 116 for each variant. The new stock cell and waypoint
programs reach their destination and execute each signal at a distinct turn,
ending in victory at tick 116; flag 1 really selects the alternate mission.
Chromium 147.0.7727.0: 3/3, 228 exact continued ticks with matching hashes,
actual Next Mission button selects the matching destination. 247 focused and
adjacent tests passed (3,744 assertions); both TypeScript entry and e2e passed.

Tests: `StockTeamObjectiveScripts.test.ts` and the campaign launch contract
exercise actual movement, legal/invalid/legacy profiles, strict cold
continuation and the independent observer replay at multiple cursors, plus
atomic rejection of modified program/member data. The shipping browser
gate `redalert2/scripts/qualify-stock-team-objective-scripts.ts` exercises
real GameScreen selection, manual OPFS save, fresh-page LoadGameScreen cold
continuation, and actual ScoreScreen Next Mission navigation using only
authored content; view rendering seams are asset-free.

This does not qualify stock retail mission playthroughs, additional script
actions, non-stock team scripts, native executable behavior, or previously
unsupported active checkpoint states.
