# Recorded ordinary object-target Attack (bounded offline fictional RTS rehearsal)

This is an additional native game-order projection for a **fictional authored
Red Alert-style game fixture**, not a native playback simulator, live packet
encoder, public lobby connection or stock-client timing/combat parity claim.

## Exact source contract

- [YRpp 5118a57 EventClass.h](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/EventClass.h)
  defines standard packed MEGAMISSION type 4 with Whom, Mission, gap,
  Target, Destination, Follow and PlanningState, distinct from formation
  type 5. [GeneralDefinitions.h at the same revision](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/GeneralDefinitions.h)
  defines Mission::Attack=1 and Abstract=52 (generic object handle).
- [TargetClass.h at 5118a57](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/TargetClass.h)
  distinguishes generic object Fetch_ID from a cell coordinate. The generic
  handle does **not** supply target tile coordinates. The default empty
  target is ID=0, RTTI=0. For the project's ordinary object-target action
  layout, a separately observed stationary ground target's map cell must
  be supplied along with its independently matched object ID.
- The fixture is produced by the pinned public
  [c69d7d7 C++ frame writer](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFrameCodec.cpp).
  That replay implementation is distinct from the older installed YR
  spawner; the same three exact source blob identities listed in
  [the ground Move gate](CnCNetNativeGroundMoves.md) were verified.

Only standard unplanned Mission::Attack with two distinct explicit generic
object handles, empty Destination and empty Follow is accepted. The caller
must identify an ordinary ground attacker and a stationary non-bridge ground
target, not a moving unit or cell target. Formation, planned/queued, follow,
forced/cell-target attacks, moving/air/naval/special-target behavior and other
missions are outside this gate. A mere numeric ID does not establish role,
ownership, target position, or comparable game state.

## Local CLI

```sh
bun scripts/qualify-cncnet-replay.ts native-attack-plan match.yrrp bindings.json spawnmap.ini
```

Supply the exact generated map bytes separately and explicit independently
observed bindings. Example from the synthetic fixture only:

```json
{
  "format":"ra2-native-target-attacks-1",
  "package":"Fixture 1.0",
  "map":"Native target relay",
  "seed":77,
  "houses":[{"stock":0,"engine":1},{"stock":1,"engine":0}],
  "attackers":[{"stock":66051,"engine":6,"ordinaryGroundAttacker":true}],
  "targets":[
    {"stock":131844,"engine":1,"stationaryGroundTarget":true,"x":27,"y":22},
    {"stock":131845,"engine":2,"stationaryGroundTarget":true,"x":26,"y":25}
  ]
}
```

The read-only plan emits a singleton selection and the existing ordinary
unqueued project object Attack action for each selected native order. It
preserves captured and scheduled native frames separately; neither is an
assumed project tick. A dedicated collection observes every type 4/5
Mission::Attack independently of the browser's short preview. More than
1024 candidates, unclean/incomplete or unverified multiplayer recording,
missing, duplicate or overlapping identities, invalid target cells, differing
generated map bytes, or unsupported Attack variants result in exit 2 and no
partial plan. Other events are counted, not interpreted. No paths or endpoints
from the recording are opened.

## Independent authored qualification

```sh
python3 scripts/fixtures/emit-yrrp-golden.py /path/to/pinned/yrpp-spawner --attack-orders
bun test src/test/network/CnCNetNativeAttackPlan.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-cncnet-native-attack.ts
```

The upstream writer's three author-generated records use capture/scheduled
pairs (4,6), (44,47), (100,105). They are **not an installed-game recording**.
The first belongs to the wrong house; the next two select differing explicit
stationary object targets. The fictional map uses actual MapFile, GameFactory,
standard object selection, AttackOrder, project simulation tasks, authored
health values and real 180-turn updates. An independent normal ActionsApi
control supplies equivalent player actions without consuming the native
writer bytes or the native planner. The local Chromium gate separately
selects the YRRP file, generated map, and binding JSON.

All 181 observations and six serialized action payloads must match the
independent project control. Fixture results: both target objects start at
2000 health; no shot or damage occurs through the non-owner's order. The
first selected target reaches 1967, then remains stable while the second
selected target reaches 1956 (seven authored in-game shot events total);
the unrelated target remains at 2000 and the unrelated units stay still.
These are project-only fixture observations and **not native stock combat
results**. Native force/cell/planned/formation/other target semantics,
independent true stock recording identity and state observations, and
consenting mixed-client tests remain unqualified.
