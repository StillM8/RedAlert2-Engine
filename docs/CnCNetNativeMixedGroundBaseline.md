# Mixed strict native-format ordinary ground rehearsal: baseline / proposed scope

Private fixture-only work on exact B45 `976fd155b2bb0e16ab36f0a0b5901ce78868640e` /
`bf5b372ac67e33f796964937017bf63b49305324`. No implementation in this
batch. Existing production-only strict gate is correct to fail closed when
the input includes an ordinary movement event. Existing individually
projected Move orders are intentionally incomplete evidence, not a complete
plan. The actionable gap is that no strict complete tape can represent even
an ordinary human participant buying/holding/placing a structure while
moving an already-existing ordinary ground infantry.

## Pinned source

- [Public replay writer c69d7d7](https://github.com/11EJDE11/yrpp-spawner/tree/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay)
  FrameCodec.cpp blob b9ef68b08ee6058e39e0c61bc88970c986da8bc8,
  FrameCodec.h de0d6f188cf016bc56ba8bce319b559c8771eaff, ReplayFormat.h
  6223fa3434c81ce405a2eb5c864fe51fcc135db4. The fixture compiles only the
  exact existing public write path and an authored C++ driver, no native game.
- [YRpp EventClass.h 5118a57](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/EventClass.h)
  blob 4e46ee1a33d1ccb9d85b685831aea20b8388c52b: standard MEGAMISSION
  Whom, mission byte, gap, Target, Destination, Follow, PlanningState
  versus formation variant; Produce/Place have RTTI/heap/naval and Place cell.
- [GeneralDefinitions](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/GeneralDefinitions.h)
  blob 29b4868d8d8ca6040ca7fe67e074c7e00800dc0e and
  [TargetClass](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/TargetClass.h)
  blob ca8674c9e41d978c54e211b7deec461f9d2b6468 establish
  generic Abstract=52, Cell=11, BuildingType=7, native cell X+1000Y,
  and zero/zero null references, not engine IDs.
- [Replay format c69d7d7](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/docs/replay-format.md)
  blob 820342c7fbb9fa1d23c86d2e111821d5f1dfb554; writer captures consumed
  events and frame delta. No general native/project timing assumed.
  [ReplaySystem.cpp](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplaySystem.cpp)
  blob 67cd14c2abb66abca28a2a7aadcad1953d4b74c3 shows tag5 selection
  triggers can execute gameplay actions and are not inert selection views.
  These exact public pinned blob identities were independently read via
  GitHub connector. No runtime binary, public CnCNet lobby or owner's data.

## Authored baseline

New fixture map/rules define three actual ordinary unarmed SCOUT infantry,
two structures and one ordinary $120 PLANT. Independently authored normal
ActionsApi sequence uses Blue Buy t10, selected explicit-ground Move t30,
Place t120, selected Move t140, with separate premature/no-ticket/occupied
placement and foreign-owner motion controls. Source writer tapes separately
encode native house3 → canonical Blue1, native BuildingType heap42 →
named PLANT engine index1, and native generic handle66051 mapped to the
independently observed actual initial Blue SCOUT#3 at [22,21]. Blue/Amber
decoy IDs are #4 and #5; IDs are intentionally distinct.
The file header is an authored setup with placeholder CRCs, NOT an observed
native world. Actual project LAN serializer/parser, turn manager, local
in-memory transport and cold project command replay compare full traces.
Baseline tests also exercise existing accepted Move subset, which omits
the paid production and leaves a materially different project world. An
actually different loaded decoy can satisfy a loose numeric role assertion
because that binder has no fresh world context. The original strict
production-only gate is intentionally unchanged. The test suite asks
whether a mixed plan is absent, not whether native gameplay matches.
The independent local first execution passed 12 tests, 248 assertions.
Actual Blue scout moved [22,21] → [23,22] → [22,22]; both decoys remained
unchanged. The complete project action oracle pays $120, holds Ready
without a building, and places one Blue PLANT#8 at [19,22] t120; the loose Move-only plan keeps the
same scout observations but has $1000, no paid ticket and no PLANT.
All 181 observations per normal world match cold project replay, with
a separate loose-only world and foreign-owner no-op. The exact frozen
fixture independently rechecks the startup identity before binding.

## Narrow next step proposal, not yet implemented

Add a separate strict mixed collection and binder/rehearsal route; never
widen existing production-only or loose inspection output. Share the exact
known observation block validation, input size limits and clean complete
first/header-last coverage. Require one event per frame, native zero delta,
all events retained; only land BuildingType Produce/Place and standard
MEGAMISSION Move=2, planning=0, empty Target and Follow, generic unit handle,
explicit bounded ordinary ground destination. Reject any other command,
formation, lifecycle, selection trigger, unknown/speed/side channel block
or ambiguous/missing identity for the full plan (no partially printed plan
or action bytes). Require exact setup/map and recordedStart manifest fields,
complete explicit named human house identities and named building
type/heap/internal index/cell proof as B45. Add independent native handle,
engine object ID, exact rules name, actual initial owner and exact startup
cell for a live selectable ordinary foot infantry; do not assume numeric
equality or derive stock heap/handles from project lists. In fresh ordinary
loaded Game independently match actual actor, owner, initial tile, ground
zone, actual ordinary locomotor/infantry route, selected human and basic
finite positive ground terrain speed; hold special deploy/engineer,
air/naval/bridge/ramp/cliff, transport/link/garrison, extension-only routes,
other object categories and unknown/foreign actors. Query only; expose no
project bytes until every order and actual-world manifest validation passes.

For exact supported fixture schedule use existing project factory payloads
(Produce/Place and singleton SelectUnits+explicit unqueued ground Move)
through the real project LAN and cold ReplayTurnManager. Normal ActionsApi,
not native decoder, supplies the oracle. Maintain original source record
metadata; never schedule an actual public match or infer native tick
equivalence. Native/stock crossplay, real stock recording identities,
transport, mixed-client determinism and broader orders remain unqualified.
