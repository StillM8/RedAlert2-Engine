# Compare a native CnCNet recording locally

A replay-capable Yuri's Revenge spawner can store its *effective* match setup inside a recording. A lobby's original map fingerprint is not enough: game options may change the `spawnmap.ini` actually handed to the game. The default view reads only that setup. **Inspect recorded orders** separately opens the local event stream. Neither mode plays the replay, executes its commands, or contacts CnCNet.

1. In a compatible, unmodified installation that you own, enable its recording option and finish a private local game or skirmish. Use its Replays directory. Recording support, directory and extension are package-specific. Do not assume every RA2, YR, Mental Omega or Reborn release generates this format.
2. Open **Home → CnCNet → Native recording**. Without game assets, start the engine's web build and open `/?tool=cncnet`, then choose **Native recording**. Select a finished recording (`.yrpl` or `.yrrp`); the file signature, not the extension, determines support. You do not need to upload or share the file.
3. Inspect the declared package/version, mode, map, seed, recorder/ordered player slots and whether the recording closed cleanly. The clean header gives the **index of the last recorded frame** and nominal speed, not the number of nonempty records or measured performance. An incomplete recording does not get an invented duration.
4. Select a second recording of the **same match** for a setup comparison. For accepted multiplayer launch files this includes local/remote roster and game options, the file lists declared by each recorder, and the exact embedded map bytes. If a part is absent, ambiguous or unsupported, it is marked **not checked**. Different events, game durations or who stopped recording first can coexist with matching setup.
5. If you saved that launch's generated `spawnmap.ini`, compare it directly, without transcoding line endings. Campaigns can load a map from installed archives and have no embedded map. To check the *original* map file, use the separate **Match files** tab.

6. Choose **Inspect recorded orders** to read the frame stream on demand. The list shows the physical record frame, issuing house, order, raw object/type identifiers and, if different, the scheduled execution frame. For example, a hypothetical deploy order recorded at 130 may be scheduled for 129. Such a row is **not** a claim that deployment succeeded. The first 64 decoded orders are previewed; totals include the full stream within the inspection limits.

## Command line

From `redalert2/`, all operations below are local and read-only on the input files:

```sh
bun scripts/qualify-cncnet-replay.ts native-setup "/private/replays/first.yrpl"
bun scripts/qualify-cncnet-replay.ts native-setup "/private/replays/first.yrpl" "/private/replays/second.yrpl"
bun scripts/qualify-cncnet-replay.ts native-events "/private/replays/first.yrrp"
bun test src/test/network/CnCNetNativeEvents.test.ts src/test/network/CnCNetNativeReplay.test.ts src/test/network/CnCNetNativeReplayCLI.test.ts
```

A one-file inspection exits 0 on a readable supported setup. For a pair, 0 means the compared setup agrees, 1 means different or not fully comparable, 2 means unreadable or unsupported. The CLI deliberately prints no player names or network endpoints. The browser shows names only locally. Do not publish raw replays, map contents or spawn files unless you have permission.

## Scope and provenance

- The decoder follows [XNA’s YRRP reader](https://github.com/CnCNet/xna-cncnet-client/blob/e0a70632eb48ef3b21a1f2ad9853e6f9b5527761/DXMainClient/Domain/YRReplayGame.cs) and [recording lifecycle](https://github.com/CnCNet/xna-cncnet-client/blob/e0a70632eb48ef3b21a1f2ad9853e6f9b5527761/DXMainClient/Domain/ReplayManager.cs). It recognizes the 12-byte prefix, reads the v1 little-endian header, skips additive header fields, and validates exact raw-DEFLATE lengths for the embedded INI and map. Setup inspection never reads the event tail. A later version is explicitly unsupported.
- [The launcher's tracked-file contract](https://github.com/CnCNet/xna-cncnet-client/blob/e0a70632eb48ef3b21a1f2ad9853e6f9b5527761/DXMainClient/Domain/ReplayFileHashes.cs) pairs relative names with declared digests. We compare those declarations across recordings, ignoring ordering and name casing. We **do not** open paths from a recording, verify an installed executable, or certify a client's integrity. Unknown or missing manifests remain unchecked. If there is no fully parsed multiplayer launch (for example a campaign) we do not equate two matches just because their labels agree.
- Limits: 64 KiB header, 32 MiB per stored embedded block, 256 KiB decoded launch settings, and 32 MiB decoded map. A larger valid recording can still be inspected in setup-only mode because its events are skipped; an oversized embedded block is rejected.
- The automated fixtures are authored from the published layout with a separate compressor. They include different recorder perspectives and equal original map fingerprints with unequal effective map bytes. They are **not** a stock capture. No original game binary, mod asset, public lobby traffic or player recording is required or distributed.
- Next: validate the reader against a version-labelled real recording on the owner's machine, then obtain normalized original orders and comparable per-turn observations. See [the replay qualification guide](CnCNetReplayParity.md). Matching startup data is not stock simulation parity or public-network support.

## Recorded events: exact scope

The frame inspector is pinned to the public [recording format](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/docs/replay-format.md) and [C++ frame codec](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFrameCodec.cpp) from the spawner pinned by [CnCNet’s replay-package pull request](https://github.com/CnCNet/cncnet-yr-client-package/pull/1039). Packed action layouts and target fields follow its pinned [YRpp EventClass](https://github.com/11EJDE11/YRpp/blob/5118a574aca42f9aa0404d317393843bb0c1852a/EventClass.h), not a guessed project replay or tunnel format. Earlier pre-release writers may report the same version with a different layout.

- Parses sparse frame increments, inline state-sample positions, length-tagged blocks, signed relative scheduled-frame numbers, vanilla event lengths, compact FrameInfo and known spawner event sizes. It reads neither trailing checkpoints nor statistics. Additive metadata, including chat, is skipped by length. It does not validate state samples or authenticity.
- Typed order coverage: production/suspend/cancel; placement and signed map cells; stock alliance events; target-based deploy, repair, sell and related orders; sell-cell/special placement; standard and formation missions (different packed layouts); archive/planning target pairs. Numeric object, type, mission and heap identifiers are not resolved against game assets. Other events count toward the total, not toward decoded orders. Unknown mod events are consumed at their declared lengths without guessing semantics. This does not imply Mental Omega or Reborn replay parity.
- Bounds, not a playback engine: 24 MiB compressed frames, 48 MiB expanded, 600,000 frame records, 300,000 events, 1.8 million blocks; reject before decoding beyond those limits. A complete stream end marker is required; the inspector does not salvage or invent partial orders. Truncated or oversized event data can fail while local setup inspection continues to work.
- **Independent binary gate:** the committed literal was emitted by the unmodified public C++ `FrameWriter::WriteFrame`, `WriteEvents` and `WriteEndMarker` method bodies in a Linux host harness with authored action inputs. From `redalert2/`, reproduce the hex with `python3 scripts/fixtures/emit-yrrp-golden.py /path/to/yrpp-spawner` (the specified upstream commit must exist locally, plus a C++17 compiler). The harness uses a memory/file sink in place of the game engine; the outer test container and raw DEFLATE use a separate implementation. It is not an installed-game or player recording. The input comprises nine events across frames 0, 130 and 144: five decoded orders, one opaque mod event, and three spawner/timing events. A second independently authored fixture covers the packed formation variant, target pairs and map cells.
- The gate opens the production browser entry, selects a local recording, presses **Inspect recorded orders**, checks specific command fields and a changed file, verifies the list fits a phone viewport, and returns to normal game startup. No public lobby is contacted. Next evidence still needed: a version-labelled stock recording, a matched original simulation trace and a consenting private mixed-client match.

Cloud Linux qualification for this implementation: the full suite passed 2,310 tests (21 content-dependent skips; zero failures), entry typecheck and production build passed, and Chromium opened the local event fixture at 1280×850 and checked the panel at 390×844. No native stock recording was present in the three designated owned-game install directories; this pass does not qualify a stock-application crossplay session.

## Native selection-trigger boundary

The pinned YRRP v1 specification distinguishes ordinary camera/selection
observations (tag 2) from recorded simulation inputs (tag 5).
[The native frame codec](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFrameCodec.cpp#L546-L549)
requires a non-empty bounded list of unsigned object IDs; the
[playback routine](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplaySystem.cpp#L824-L851)
raises each corresponding attached object's SelectedByPlayer trigger.
This can change scenario state without adding a normal queued order.

The recording inspector counts these inputs separately from recorded events.
The ordinary target, move, attack and stop plan commands refuse any such
input (including a missing inspection result) rather than silently emit a
potentially stale object/ownership binding. The strict production and mixed
ground commands already refuse tag 5 while inspecting records. Cosmetic
tag 2 selections remain supported. An invalid tag 5 block is not accepted
as an empty list. These checks do not reconstruct native trigger effects,
establish phase equivalence or enable live CnCNet play.

For strict production and mixed-ground input inspection only, one
single-byte GameSpeed tag (4) at frame zero may repeat the exact valid
native RecordedGameSpeed header value. The pinned writer starts its
last-speed state at -1, so this baseline marker is expected even in a
constant-speed recording; playback already initializes from the header.
This does not execute a speed event or map native speed indices to
project speed. Contradictory, malformed, duplicate and all later speed
markers remain rejected in these strict projections.

## Mapping an original object order into project actions (offline rehearsal)

There is a narrow, inspectable bridge for the native **Repair**, **Sell** and **Deploy** orders targeting an original generic object handle (RTTI 52). It never injects commands into a running match. You must independently identify both installations' corresponding **house slots and live object IDs**. A native file alone cannot tell you which project object has that identity.

For a short known local scenario, prepare a bindings file in this shape. These numbers match only the authored gate and must not be reused as real-match defaults:

```json
{
  "format": "ra2-native-targets-1",
  "package": "Fixture 1.0", "map": "Fixture Twin Yard", "seed": 77,
  "houses": [{"stock": 3, "engine": 1}],
  "objects": [{"stock": 66051, "engine": 2}]
}
```

From `redalert2/`:

```sh
bun scripts/qualify-cncnet-replay.ts native-target-plan match.yrrp bindings.json spawnmap.ini
bun test src/test/network/CnCNetNativeTargetPlan.test.ts
```

The CLI checks package, map label, seed, exact generated map bytes and clean closure. Duplicate/missing bindings, a non-object target, or more than 1,024 relevant orders stop the plan instead of silently accepting an ambiguous/partial result. Its output distinguishes captured frame, scheduled frame, original IDs, mapped IDs, and the project action bytes. Other events are counted but **not interpreted as part of this projection**. A deploy binding must additionally state `"simpleDeployer": true` on that explicitly identified object. The projection does not derive that role from the native number, and refuses deploy if the role is not independently established. Deploy carries one target handle (see `EventClass.h` in the pinned YRpp definitions), not whatever the project player currently has selected. Its output is an ordered singleton selection + DeploySelected action pair rather than one action, with the original scheduling data still separate. Use an isolated action context, not a live player's selection. The output is not a complete action tape, and matching identifiers by number alone is not proof of object identity.

The two-order fixture comes from the actual public recorder writer on authored data (reproduce with the fixture emitter's `--target-orders` argument). The test advances a real project `Game` with an authored building and a synchronous construction-animation stand-in. The existing project factories accept the mapped repair at tick 10 and sale at tick 15; an incorrect player can perform neither. Repair becomes enabled, sale removes the intended building, an unrelated object remains and the correct player receives the 200-credit refund. This covers only those two unambiguous orders with explicit bindings. It does not validate general turn synchronization, automatic original-object allocation, mixed-engine play or the result an actual stock recording achieved.

Follow-up qualification on the cloud Linux PC: 2,314 tests passed, 21 owned-content cases skipped, zero failures. Typecheck and production build passed. Chromium opened both upstream-writer fixtures through the actual recording picker and showed the repair and sell with their original IDs. No public game, player or service was contacted.


### Deploy and undeploy rehearsal

The fixture emitter's `--deploy-orders` mode executes the same pinned public C++ writer with three authored native DEPLOY records (generic handle 66051, house 3 at frame 4, house 2 at frame 8, house 3 at frame 12). These records are **not from a running stock game**. The source declaration specifies `DEPLOY { TargetClass Whom; }`; the operation is projected only for independently identified ordinary simple-deploy units, not MCV morphology, embark/disembark, building factories or mod-specific behaviors. `native-target-plan` exposes the ordered select/deploy bytes and rejects missing role declarations. It does not execute them.

The regression feeds those projected bytes through the actual SelectUnits and OrderUnits action factories, world, player ownership, unit task runner and deployer traits. In this authored fixture the recorded and scheduled frames coincide; the test deliberately does not generalize that timing to all native events. Actual project observations after each update:

| Project tick | Mapped owner/unit | Three unrelated units |
| --- | --- | --- |
| 1–4 | Undeployed | Undeployed |
| 5–12 | Deployed (frame 4 command) | Undeployed |
| 9 | Wrong-owner frame 8 command leaves mapped unit deployed | Undeployed |
| 13–15 | Undeployed (frame 12 command) | Undeployed |

The fixture uses simple infantry traits with visible shroud, no-op guard reset, no weapon and no retail art. Previously the game dispatched the opposite action label after toggling deployment; the independent event check caught this and the engine now dispatches `deploy` at frame 4 and `undeploy` at frame 12. The production sound handler consumes this label, so the correction also fixes its direction choice; no stock audio is part of the test. The verification checks stance, deployed state and event identity/labels, not just a game hash. This is **project-only authored evidence**, not an original-client outcome.

The remaining native mission mapping must distinguish target references, destination cells, planning and follow flags and qualify pathfinding and combat against an independently observed original scenario. In particular stock MCV deploy-to-building identity and placement are not established by the simple-deployer test. A native recording, original-client event timing and matched per-tick state are still required before attempting a private mixed-client match.

Qualification at the beta baseline `23133e9` plus this patch: 2,379 passed, 21 owned-content skips, zero failures (382 files), entry typecheck and production build passed. Production Chromium reopened the generated native deploy fixture at 1280×850 and 390×844, identified all three recorded events and returned to normal startup; network requests were restricted to loopback and intercepted directory fixtures. This browser gate is a recording inspector, not a match or native replay execution.


## Compare observed house state, independently from commands

The format's optional frame block 6 carries `HouseStatsSample` directly from the YR simulation, in an 84-byte little-endian record, every 60 frames. See the [recorded sampling semantics](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/docs/replay-format.md#housestatssample), `ReplayFormat.h` and `FillHouseStats` in the same pinned source. Unlike recorded input commands, these are values the original game **would have observed at the sampling site** in a genuine recording. They are distinct from the full engine CRC, and check neither stock object positions nor event processing order. The ordinary browser inspector displays the first 32 house records without opening the trailing statistics/save archives.

There are two important phase differences: the multiplayer sample follows the frame's logic update and precedes `Execute_DoList`; the single-player sample follows that event queue. A valid embedded multiplayer launch is required for the comparison below, and the candidate must declare the corresponding phase; an unverified mode or post-order candidate must not be treated as equivalent. Original frame numbers are not project ticks by default. More detailed instrumentation of the original/project phases must establish alignment for a real captured match.

From `redalert2/`:

```sh
bun scripts/qualify-cncnet-replay.ts native-house-samples match.yrrp
bun scripts/qualify-cncnet-replay.ts native-house-compare match.yrrp observations.json spawnmap.ini
```

The first command exports numerical samples and phase/seed/package labels without names or addresses. The second requires a cleanly closed recording, exact generated map bytes independently supplied, matching package/map/seed, and explicit observed unique house IDs. It compares **only** mapped house credits (stock Balance, not stored ore value) and the defeated flag. Both sides must provide coverage from native frame 0 every 60 frames through the last complete interval. The clean recording's decoded first frame must be zero and its last written frame must exactly equal the header's `TotalFrames` (a last-frame index, not the sample count): the pinned native [finalizer](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplaySystem.cpp#L1020-L1046) stamps the [last successfully written frame](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFrameCodec.cpp#L374-L389) [together with CleanShutdown](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFile.cpp#L577-L596) only after finishing the compressed stream and writing its end marker. A contradictory clean header is invalid comparison evidence even if every required sample happens to be present. Sparse ordinary non-sample frame records remain allowed; no missing frame or sample is invented. A missing candidate sample is a coverage mismatch; no interpolation is performed. It prints the first differing sampled frame, native house, mapped project player and field. Status 0 means these two observable fields match for all mapped samples only, 1 a difference, 2 invalid/unqualified evidence.

Example (fixture identifiers and values only; do not use as real stock defaults):

```json
{
  "format": "ra2-native-house-observations-1",
  "phase": "multiplayer-post-logic-pre-orders",
  "package": "YR Synthetic 1.2",
  "map": "West Relay Fixture",
  "seed": 104, "build": "exact tested local engine build",
  "houses": [{"stock":3,"engine":1}],
  "samples": [
    {"frame":0,"enginePlayer":1,"credits":10000,"defeated":false},
    {"frame":60,"enginePlayer":1,"credits":10200,"defeated":false}
  ]
}
```

The `--house-samples` fixture was generated by the pinned public C++ FrameWriter with authored records, not captured from a stock game. Two sample frames and two independently bound houses bracket an explicit native Sell at frame 15. The actual project Game, World, SellObject action factory and SellTrait execute the order against an authored building, with a synchronous animation stand-in. The sample at frame 60 must show mapped cash 10000→10200, the unbound building remains, and the other player remains at 8000. The independent reference is encoded from authored constants, not generated by the project. Changing the project candidate by one credit identifies frame 60 / house 3 / credits; omitting the sample reports a coverage difference. This is a useful first **sampled** state diagnostic, not proof of a first divergent tick between native and project simulations.

A real owner-controlled stock reference should record a finished private multiplayer scenario of at least 60 native frames. Choose a deterministic short scenario with one player action (e.g. sell one corresponding known building), observe the actual independently matched house/object identities and game build, and preserve the exact generated map locally. Export its frame samples, obtain project samples at the equivalent logic-before-order site, then compare. A successful comparison qualifies only credits/defeated at the sampled frames; further observation contracts are needed for unit placement/velocity, RNG, production queues, event timing and full lockstep. Do not use a native replay's FRAMEINFO payload as a live packet or compare its 16-bit checksum to a project hash.

Local qualification on beta `a8ad68b` with the previously qualified deploy patch: **2,392 tests passed, 21 owned-content cases skipped, zero failures**, 385 files. Entry typecheck and production build passed. The production browser read and displayed the independent C++ writer's four house samples and phase label at 1280×850 and 390×844, then returned to the normal first-run importer; it used local fixtures and no public service.

### Out-of-queue player drops (read-only)

The pinned public YRRP v1 writer at
[11EJDE11/yrpp-spawner c69d7d7](https://github.com/11EJDE11/yrpp-spawner/tree/c69d7d723e4a36759a216e1c59c7bc1c0e475b19)
has a lifecycle input that ordinary order lists do not contain. Its
[format description](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/docs/replay-format.md#players-dropped-outside-the-event-stream)
and [frame codec](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFrameCodec.cpp#L509-L522)
document a length-prefixed block (tag 9) with up to 32 house/flagged-frame
varint pairs. It can occur at the start of a game, or record a connection
loss that does not produce a conventional Remove Player event. Its capture
frame and original flag frame are distinct; neither is an observed final
defeat or a project tick. A house number is not an authenticated identity.

The recording inspector and `native-events` CLI display a bounded preview
(first 32 pairs) and total count, including records on frames with no
ordinary orders. An incomplete or malformed tag 9 is rejected rather than
skipped. The four ordinary target/move/attack/stop plan builders refuse a
recording containing these lifecycle inputs: they cannot reproduce their
pre-logic effect yet. This is not equivalent to replaying an Exit, setting
a project's house defeated, or assuming the two engines' house numbering
matches. Independent read-only house samples remain inspectable.

The tests combine separately authored documented tag-9 bytes with the
existing pinned-writer fixtures, then pass actual compressed files through
the production parser and CLI. The wire-layout fixture and successful
ordinary-order controls establish reader behavior only; there is no claim
of a stock recording or a disconnect, native replay execution, online
match, or cross-engine synchronization test. No executable, integrity check
or network handshake is modified.

### Recorded initial simulation fields

Equal launcher metadata and exact generated map bytes still do not establish
equal native startup state. The same pinned YRRP v1 writer
[stores engine startup fields](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFile.Metadata.cpp#L125-L141)
in the fixed header. Its
[canonical descriptor](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayCanonical.cpp#L273-L288)
uses the native session mode, signed object counter and engine seed, two RNG
indices, the entire 250-word randomizer table, and recorded game-speed
index. The setup comparator now compares those numeric fields independently
of the launch INI's seed and map bytes. It does not inspect or verify the
canonical seal chain, run the RNG, or derive original object bindings.

Invalid counters or cursors, an out-of-range speed, or an unrecognized
native session mode leave that part explicitly unchecked. The metadata
inspector remains available, but cannot report agreement of all fields.
The validity bounds for counters, cursors and speed come from the
[header classifier](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFile.cpp#L52-L74).
A valid LAN (3) or Internet (4) mode and an otherwise verified multiplayer
launch are necessary to label the recorded house sample's phase as
multiplayer. A multiplayer-looking INI cannot make a campaign (0) or
skirmish (5) header meet that condition. Session modes outside these known
values are not guessed. Metadata still does not authenticate the author.

Run `bun test ./src/test/network/CnCNetNativeStartState.test.ts` and
`native-setup FIRST.yrrp SECOND.yrrp` through the existing CLI. The
authored paired files compare the fixed header fields exactly, mutate each
kind separately including the last randomizer word, keep player-order and
end-time differences valid, and demonstrate that one differing startup
word prevents a setup-agreement verdict. The browser fixture exercises
the actual file picker. There is no actual stock launch, original game
data, public CnCNet traffic or cross-client simulation evidence.

### Compare two recordings' existing frame checksums

For the same pinned YRRP v1 source, the
[frame codec](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFrameCodec.cpp#L423-L438)
stores an optional little-endian, 16-bit game checksum in each framed
record. The
[desync-detection notes](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/docs/replay-format.md#desync-detection)
describe the multiplayer sampling site as after the logic update and before
the frame's orders; the campaign/skirmish phase differs. The new read-only
comparison uses those *recorded values*, not the project's unrelated hash.

Load two native recording files with agreeing initial simulation fields,
complete launch/package and generated-map evidence, and clean headers. In
the recording panel choose **Compare recorded state checksums**, or run:

```sh
bun scripts/qualify-cncnet-replay.ts native-state-compare FIRST.yrrp SECOND.yrrp
```

The input inspection is separate and opt-in. It aligns by actual frame
numbers, compares the common recorded range, and identifies the first
differing shared checksum. The two recordings can close at different frames.
Missing checksums or a missing frame prevent complete shared-interval
agreement, and an inconsistent frame count, empty capture, unknown sampling
phase, or mismatched setup cannot pass. A real difference among observed
pairs can still be reported when coverage has earlier gaps. The collector
refuses files with over 180,000 checksum samples rather than silently
truncating the comparison. A completed comparison only reports equality
or differences in these 16-bit values; collisions are possible and neither
authorship, full state, commands nor simulation equivalence are established.

### Explicit Legacy V2 recording interpretation (CLI only)

When independent launcher evidence establishes Legacy V2 for both native recordings, use the trailing flag:

```sh
bun scripts/qualify-cncnet-replay.ts native-setup FIRST.yrrp SECOND.yrrp --legacy-v2
bun scripts/qualify-cncnet-replay.ts native-state-compare FIRST.yrrp SECOND.yrrp --legacy-v2
```

A single `native-setup FIRST.yrrp --legacy-v2` validates the selected interpretation without comparing anything. The pinned [V2 allocator](https://github.com/CnCNet/cncnet-server/blob/3c2a5e2f3aaabf3d0a3e82a133563a269fd7c9c0/CnCNet/Net/Tunnel/TunnelV2.cs#L197-L218) can allocate -32768 through 32766, including -1 and zero. The pinned XNA [STARTV2 writer](https://github.com/CnCNet/xna-cncnet-client/blob/aaace622f55b63e31ab41af42ff16a265d513d84/DXMainClient/DXGUI/Multiplayer/GameLobby/CnCNetGameLobby.cs#L1340-L1355) assigns slots by name. The [native launch writer](https://github.com/CnCNet/xna-cncnet-client/blob/aaace622f55b63e31ab41af42ff16a265d513d84/ClientCore/Launch/Spawner/SpawnIniWriter.cs#L275-L285) writes the local signed allocation separately from the positive tunnel socket, and [writes the other named allocations](https://github.com/CnCNet/xna-cncnet-client/blob/aaace622f55b63e31ab41af42ff16a265d513d84/ClientCore/Launch/Spawner/SpawnIniWriter.cs#L402-L409). The [native replay writer](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayFile.Metadata.cpp#L176-L206) embeds the launch bytes as written. Therefore the explicit reader accepts those signed allocations, requires the same named allocation map regardless of recorder perspective and keeps all other setup and checksum requirements. Missing, duplicate or out-of-range allocations fail; the original map digest, recorded package and manifest, generated map bytes, initial state, roster, timing and phase are still required for a positive checksum comparison. Mixed launch interpretations cannot be compared.

No mode is inferred from signs, protocol, endpoint or file contents. The default reader and browser continue to use the ordinary positive-port interpretation, and other diagnostics do not accept this flag. This does not establish routing mode from the file alone, authenticate a match, activate a network route, connect to CnCNet or demonstrate native crossplay.

### Inspect recorded native house and type identities (CLI only)

For a finished recording with the pinned v1 statistics trailer, run:

```sh
bun scripts/qualify-cncnet-replay.ts native-identities FIRST.yrrp
# Only when needed to map the native house to the independently observed player:
bun scripts/qualify-cncnet-replay.ts native-identities FIRST.yrrp --include-house-names
```

The [pinned writer](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayStatistics.cpp#L246-L286) captures scenario-loaded type arrays after map types have been appended, at the first house sample or, if still absent, at close. The [TYPE chunk](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayStatistics.cpp#L453-L472) preserves four native type namespaces and the literal heap order within each, not the project's rule indices. Empty array entries remain `null` at their recorded index. The [HOUS records](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/src/Replay/ReplayStatistics.cpp#L288-L314) identify tracked native houses by their native array index, country ID and flags in a late/final snapshot (which may freeze at the stats packet), not the initial frame. Passive houses are not tracked. Only the optional explicit flag exposes the local recorded house UI names; neither command prints launcher details, chat, paths, UI type labels or module data.

The projection reads only the bounded declared statistics section, not the frame stream or checkpoint archive; an unsupported, absent, unclean, duplicate/malformed or oversized identity section is refused. It is intentionally limited to ordinary native house indexes 0–31, 4,096 entries per type namespace, and exact printable ASCII type/country identifiers (non-ASCII house UI names use the writer's UTF-16 layout). Other known statistics chunks remain opaque; their envelopes are bounded, and unknown tags are refused by this strict identity projection. Existing recording inspection remains unchanged. The output is **native recorded metadata only**, not a complete roster, live object handle map, startup state, independent authenticity witness or automatic binding to an engine player/type. Preserve genuine owner-held recordings privately, verify the project side separately, and do not claim crossplay from these numeric IDs.

The authored two-file tests include values zero and 0xFFFF, byte-accurate
little-endian extraction from the existing pinned-writer fixture, unequal
durations, a sparse interval, a differing shared frame and invalid context.
No actual stock game, packet, replay execution, anti-cheat mechanism,
seal chain or native-vs-project simulation is involved.
