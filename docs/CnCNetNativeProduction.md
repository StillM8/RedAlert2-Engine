# Recorded ordinary land structure Produce and Place (offline only)

This is a bounded replay-command projection, not a stock-client decoder,
native playback, reliability layer, or live CnCNet match. It does not open
network connections or read paths from a recording or its bindings.

## Exact source contract

[YRpp 5118a57 EventClass.h](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/EventClass.h)
(blob 4e46ee1a33d1ccb9d85b685831aea20b8388c52b) defines ordinary Produce
and Place payloads with signed 32-bit RTTI, heap ID and naval flag. Place
also has a CellStruct. The [same revision's GeneralDefinitions.h](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/GeneralDefinitions.h)
(blob 29b4868d8d8ca6040ca7fe67e074c7e00800dc0e) identifies Produce=14,
Place=11 and BuildingType=7; [GeneralStructures.h](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/GeneralStructures.h)
(blob 5848a6baa13def09e8eff2c6952d7e8ecbb1e9aa) defines CellStruct as a
pair of signed shorts. The native heap index is not the project index.

The [pinned YRRP v1 writer documentation c69d7d7](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/docs/replay-format.md)
(blob 820342c7fbb9fa1d23c86d2e111821d5f1dfb554) describes zero gameplay
event deltas, capture when commands are consumed, and distinct accepted
MEGAMISSION reordering; TotalFrames is the last frame written, not counts
of records. It also describes the optional TYPE statistics table's actual
native heap order, including added map types. Do not infer such order from
the project's INI numbering. This gate takes independently observed type
identity bindings; it neither reads that statistics table nor proves
original runtime state. The older installed 326e828 spawner and XNA
2.12.10 launcher are distinct from this replay writer.

## Read-only entry point

From `redalert2/`:

```sh
bun scripts/qualify-cncnet-replay.ts native-production-plan local.yrrp bindings.json generated-spawnmap.ini
```

Supply exact effective generated map bytes and an independently observed
manifest for this same match. The manifest format is
`ra2-native-ordinary-structures-1`; see the authored fixture binding
in `src/test/helpers/CnCNetNativeProductionScenario.ts`. Its structure is:

- package, map and seed exactly as recorded;
- recordedStart: the native game mode, object counter, seed, both RNG
  cursors, all 250 RNG words and recorded speed, independently observed;
- houses: a complete one-to-one mapping of native house number, canonical
  project PlayerList index and matching human player name; no AI or observers;
- types: one-to-one native BuildingType RTTI 7, heap index, exact stable
  rules name, independently observed project Building internal index,
  and affirmative ordinaryLandStructures role;
- cells: explicit independently observed ordinary ground placement
  coordinates, each with ordinaryGround=true.

Numeric identities cannot be assumed equal. Only a clean recording
beginning at native frame zero, with final written frame matching the
header, exact generated map, complete matching startup/manifest, at most
1024 native events and one zero-delta supported order per frame is
accepted in this slice. Real writer recordings may be sparse between
observations; this gate does not infer tick equivalence or state coverage.

Every event must be ordinary, non-naval BuildingType Produce or Place.
Suspend, Abandon, other orders, network/control events and unknown
extensions are rejected; they are not silently omitted. Side-channel,
selection-trigger, dropped-house, unknown and changing/later speed
frame blocks are rejected. One valid single-byte tag4 at frame zero
identical to the native header speed is permitted as a redundant startup
observation. The pinned [frame writer reset](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFrameCodec.cpp#L201-L209)
sets the last speed to -1 and [writes tag4](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFrameCodec.cpp#L314-L319)
on [the first captured speed](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplaySystem.cpp#L596-L630).
Playback [initializes both speed fields from the header](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplaySystem.cpp#L1417-L1428)
and [applies tag4 from each recorded frame](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplaySystem.cpp#L1186-L1192).
Thus an exact repeated value at frame zero introduces no new recorded
speed change. Reject duplicates, malformed values, out-of-range header
or block, and any tag4 away from frame zero (even the same value).
This is not a converter of native/project speed indices or frame phases. In the pinned [ReplaySystem.cpp](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplaySystem.cpp)
(blob 67cd14c2abb66abca28a2a7aadcad1953d4b74c3), the tag5 selection-trigger
input can execute attached SelectedByPlayer trigger actions before frame
logic, including changes of house or team creation. It is therefore
different from the inert recorded selection view (tag2). No trigger
projection is provided. Known bounded view/observation blocks can be present and are validated
but not executed or used as native simulation proof. Existing general
recording inspection and its permissive preview are unchanged. Exit 2
means no supported complete plan; no partial plan is printed. The CLI
emits named bound order evidence with separate native capture and
scheduled frames, not engine action bytes.

A separate fixture-only preparation seam verifies named canonical human
houses, actual loaded project rules/internal IDs and ordinary production
category plus map cells, in a fresh ordinary local world before any
project action byte is exposed. It does not equate native and engine RNG,
map-generation procedures, or runtime phases. It accepts only
independently identified ordinary land Structures, with no naval,
Armory, factory, upgrade, free-unit, superweapon, extension-profile or
other special production routing asserted. Normal game actions, not the
binder, determine actual availability, payment and placement legality.

## Qualification

The authored reference byte streams are reproducible with the existing
pinned public C++ writer extraction, not a game executable:

```sh
python3 scripts/fixtures/emit-yrrp-golden.py /path/to/pinned/yrpp-spawner --production-place-orders
python3 scripts/fixtures/emit-yrrp-golden.py /path/to/pinned/yrpp-spawner --production-place-controls
python3 scripts/fixtures/emit-yrrp-golden.py /path/to/pinned/yrpp-spawner --production-place-selection-trigger
bun test src/test/network/CnCNetNativeProductionBaseline.test.ts src/test/network/CnCNetNativeProductionPlan.test.ts
```

The two positive/control synthetic tapes and separate tag5 rejection tape have placeholder state-checksum observations;
they are not actual stock-client recordings. The tag5 tape keeps the same
Produce/Place commands but inserts a writer-authored selection-trigger at
frame80. Ordinary inspection still displays the orders; strict planning
rejects the recording with no partial CLI plan. Native heap42 is explicitly
bound to project PLANT index1, native house3 to canonical project Blue
slot1. Ordinary project action factories, GameFactory, LAN action queue,
serializer/parser, deterministic local in-memory transport and project
replay manager execute the explicitly chosen authored schedule (not
general native-to-project tick alignment). The independent oracle uses
the normal ActionsApi, not the native projection. All 181 observations
per world and every ordered project action payload match, including
cold project replay.

Blue starts with $1000, buys an ordinary $120 building at authored tick10,
holds the fully paid Ready ticket with $880 and no object, and places the
single building at tick120. No second charge. The no-ticket Amber
attempt, premature own attempt, and occupied own-yard attempt in the
separate synthetic control all leave the paid ticket/owner/ledger intact;
only the legal placement creates Blue PLANT#5 at [19,22]. The controls
are authored, not evidence of which input patterns the native UI emits.

Actual stock-game heap identities, version-specific generated setup and
comparison of independently observed execution phases, input ordering,
funds, placement, object creation, RNG and native gameplay remain open.
Private consenting mixed-client matches and permitted real transport
remain separately unqualified. No native binaries, original maps,
artwork, music, public lobby or credentials were needed for this gate.
