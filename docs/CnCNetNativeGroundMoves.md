# Recorded ordinary ground Move (bounded offline rehearsal)

This gate interprets a single useful native mission variant with explicit
independently observed mappings. It does not queue anything into an existing
game, act on a public lobby, or assert stock pathfinding, execution timing,
packet compatibility or crossplay.

## Pinned source contract

- [YRpp 5118a57 EventClass.h](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/EventClass.h):
  the packed standard MEGAMISSION command (type 4) carries Whom, Mission,
  a gap byte, Target, Destination, Follow, and PlanningState. Formation
  type 5 has different fields; its movement is not projected.
- [YRpp GeneralDefinitions.h, 5118a57](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/GeneralDefinitions.h):
  Mission::Move=2, generic Abstract=52, Cell=11. These are native values,
  not project ActionType or OrderType IDs.
- [YRpp TargetClass.h, 5118a57](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/TargetClass.h)
  documents the generic object's Fetch_ID and cell target encoding
  X+1000*Y, unpacked using remainder/division by 1000. The null
  TargetClass is ID=0, RTTI=0. [MapClass.h](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/MapClass.h)
  defines native grid stride 512 and maximum 0x40000 cells, a different
  concept from TargetClass encoding. Coordinates exceeding 511 fail closed.
- Recorded framing follows the same [c69d7d7 public frame writer](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFrameCodec.cpp),
  not a live packet decoder. This writer version is distinct from the
  earlier installed yr-patches 326e828 launcher.

Only standard, unplanned (PlanningState 0), non-follow Move with **empty**
Target and an explicit Cell Destination is supported. Generic object handles
must be independently bound to known ordinary ground movers. Every destination
must be independently identified as an ordinary ground cell: a cell target alone
does not encode a bridge level, altitude, terrain passability or object
identity. The engine action explicitly uses ground mode, not automatic bridge
selection. Formation, queued/planned, follow, other mission, target-object,
air/naval/bridge or unidentified move behavior is not asserted.

## Local CLI

For a clean, verified multiplayer recording and independently supplied exact
generated map bytes:

```sh
bun scripts/qualify-cncnet-replay.ts native-move-plan match.yrrp bindings.json spawnmap.ini
```

Example from the authored fixture (never use these IDs as defaults for a
different actual match):

```json
{
  "format": "ra2-native-ground-moves-1",
  "package": "Fixture 1.0",
  "map": "Native move relay",
  "seed": 77,
  "houses": [{"stock":0,"engine":1},{"stock":1,"engine":0}],
  "objects": [{"stock":66051,"engine":1,"ordinaryGroundMover":true}],
  "groundCells": [
    {"x":21,"y":21,"ordinaryGround":true},
    {"x":23,"y":23,"ordinaryGround":true},
    {"x":22,"y":20,"ordinaryGround":true}
  ]
}
```

The local plan preserves original captured and scheduled frame numbers,
stock/engine house/object IDs, and encoded native cell, but does not process
orders or assume a native frame equals a project update. Every order emits
a singleton SelectUnits action and a nonqueued explicit-ground Move action
with the correct project wire layout. A dedicated collection scans all
standard and formation Mission::Move events, independently of ordinary UI
preview saturation. More than 1024 candidates, unclean/incomplete recordings,
missing or duplicated bindings, unknown move variants, package/map/seed
mismatch and differing generated maps produce exit 2 and no partial plan.
Other events are counted rather than interpreted; success is not a complete
action tape. The caller must independently establish object/house identities
and cell suitability; this CLI never opens paths named by the recording.

## Independent qualification

The public writer fixture's three authored native standard Move records are
reproducible with:

```sh
python3 scripts/fixtures/emit-yrrp-golden.py /path/to/pinned/yrpp-spawner --move-orders
bun test src/test/network/CnCNetNativeMovePlan.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-cncnet-native-move.ts
```

The emitter extracts the original public C++ write method bodies at c69d7d7.
Reference Git blob SHA1 identities used in the local gate:
ReplayFrameCodec.cpp b9ef68b08ee6058e39e0c61bc88970c986da8bc8,
ReplayFrameCodec.h de0d6f188cf016bc56ba8bce319b559c8771eaff,
ReplayFormat.h 6223fa3434c81ce405a2eb5c864fe51fcc135db4.
No proprietary assets or native executable is used. The recorded input is
authored, not extracted from a running stock game. Its capture/schedule
pairs are (4,6), (44,47), (100,105); it deliberately includes a wrong-owner
order. The separate container uses ordinary raw DEFLATE.

The compiled Chromium test supplies this recording, generated map and bindings
through local file inputs. In an isolated fixture, project factory actions are
applied at the authored schedule; actual MapFile, GameFactory, object
ownership, map coordinates and movement tasks execute 180 turns. The independently
authored control uses the ordinary project ActionsApi, not the recorder decoder.
All 181 project observations and six serialized action payloads must match.
The Blue scout moves (20,22)→(21,21), rejects the non-owner's attempted move
to (23,23), then moves (21,21)→(22,20). The two independently preselected
unrelated units remain at (24,22) and (26,24) for every observation. The
browser gate uses local loopback only with no third-party request or page error.

No native-game path or timing result is compared. Real stock recording,
stock object IDs, appropriate state-phase alignment, matched positions,
additional command variants, and consenting private mixed-client parity
tests are still required.
