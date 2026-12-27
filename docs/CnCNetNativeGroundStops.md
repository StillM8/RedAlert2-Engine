# Recorded ordinary ground Stop (bounded offline Move/Stop rehearsal)

This gate rehearses stopping an active fictional RTS unit's movement. A native
recording is evidence of recorded commands; this is not native stock replay
execution, scheduling parity, live packet data, or public crossplay.

## Exact pinned source

- [YRpp 5118a57 EventClass.h](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/EventClass.h)
  defines packed standard MEGAMISSION type 4 carrying Whom, Mission, gap,
  Target, Destination, Follow and PlanningState; formation type 5 has another
  layout. [The same revision's GeneralDefinitions.h](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/GeneralDefinitions.h)
  gives Mission::Stop=13, distinct from Sleep=0, Guard=5, and ordinary Move=2.
- [YRpp TargetClass.h 5118a57](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/TargetClass.h)
  defines default empty target (ID 0, RTTI 0), generic object Fetch_ID /
  Abstract RTTI 52 and separately encoded cell coordinates.
- [YRRP v1 c69d7d7 FrameWriter](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFrameCodec.cpp)
  writes the authored fixture. The same three exact Git blob identities
  recorded in [the Move gate](CnCNetNativeGroundMoves.md) were verified;
  the full original binary/installation is neither used nor required.

Only a standard, unplanned Mission::Stop with an independently matched
generic ordinary ground-mobile unit, and all Target, Destination and Follow
fields empty, is accepted. The native IDLE target event (type 6) is a separate
format and is deliberately **not** guessed to mean Stop. Formation, Sleep,
Guard, QMove, other missions, building rally reset, aircraft/naval behavior,
and any nonempty target or planning state are not mapped. We do not claim
that every stock Stop UI input is captured in this one supported variant.

## Local CLI

For a cleanly closed, verified multiplayer recording, independently supplied
exact generated map, and explicit observed bindings:

```sh
bun scripts/qualify-cncnet-replay.ts native-stop-plan match.yrrp bindings.json spawnmap.ini
```

The authored example only (IDs cannot be inferred by matching numbers in
a real installation):

```json
{
  "format":"ra2-native-ground-stops-1",
  "package":"Fixture 1.0",
  "map":"Native Stop relay",
  "seed":77,
  "houses":[{"stock":0,"engine":1},{"stock":1,"engine":0}],
  "objects":[{"stock":66051,"engine":1,"ordinaryGroundMover":true}]
}
```

The result contains captured/scheduled native frame numbers separately and
an explicit singleton SelectUnits then the existing unqueued no-target Stop
action. It does not execute either. A dedicated collection covers all
standard and formation Mission::Stop records independently of the ordinary
preview limit. Missing or duplicate independent bindings, unqualified roles,
unsupported Stop forms, map/package/seed mismatches, incompatible setup or
more than 1024 candidates fail closed with exit 2 and no partial plan.
Other events are counted, not inferred. This is not a general mixed replay
tape; no path or endpoint declared in the recording is opened.

## Authored mixed control

```sh
python3 scripts/fixtures/emit-yrrp-golden.py /path/to/pinned/yrpp-spawner --move-stop-orders
bun test src/test/network/CnCNetNativeStopPlan.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-cncnet-native-stop.ts
```

The writer emits authored ordinary Move and Stop records with capture/schedule
pairs (4,6) Move, (8,9) non-owner Stop, (17,18) owner Stop, (100,105) Move,
(108,109) non-owner Stop. Only in this explicit authored fixture do we use
those scheduled values as project updates, after independently binding house,
unit and ground destinations. Two separate collectors and planners receive
the same synthetic recording, with explicit independent bindings for each.

Actual MapFile, GameFactory, movement task and normal project action
factories advance 180 turns. An independent normal ActionsApi control
supplies the authored schedule without consuming native decoder output.
The compiled Chromium local file-input test compares 181 full project
observations and ten action payloads. The first non-owner Stop leaves the
MoveTask active. The owner Stop at project tick 18 cancels the active task
by tick 19 while its current tile step completes, then the unit stays
at (21,23) through tick 105 instead of reaching its original (29,25)
destination. A later explicitly bound Move resumes the unit to (22,20),
and the second non-owner Stop leaves its new task active. Both unrelated
preselected units remain still throughout. This verifies the project's own
cancellation, ownership guard and resumed movement, **not a stock-client
stopping position, processing phase or simulation outcome**.

Actual version-labelled stock recordings, matching state and command
phase/cohort observations, broader order semantics, and consenting mixed
client tests remain unqualified.
