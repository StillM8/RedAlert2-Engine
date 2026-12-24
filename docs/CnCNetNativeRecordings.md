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

## Mapping an original object order into project actions (offline rehearsal)

There is a narrow, inspectable bridge for the native **Repair** and **Sell** orders targeting an original generic object handle (RTTI 52). It never injects commands into a running match. You must independently identify both installations' corresponding **house slots and live object IDs**. A native file alone cannot tell you which project object has that identity.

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

The CLI checks package, map label, seed, exact generated map bytes and clean closure. Duplicate/missing bindings, a non-object target, or more than 1,024 relevant orders stop the plan instead of silently accepting an ambiguous/partial result. Its output distinguishes captured frame, scheduled frame, original IDs, mapped IDs, and the project action bytes. Other events are counted but **not interpreted as part of this projection**. The output is not a complete action tape, and matching identifiers by number alone is not proof of object identity.

The two-order fixture comes from the actual public recorder writer on authored data (reproduce with the fixture emitter's `--target-orders` argument). The test advances a real project `Game` with an authored building and a synchronous construction-animation stand-in. The existing project factories accept the mapped repair at tick 10 and sale at tick 15; an incorrect player can perform neither. Repair becomes enabled, sale removes the intended building, an unrelated object remains and the correct player receives the 200-credit refund. This covers only those two unambiguous orders with explicit bindings. It does not validate general turn synchronization, automatic original-object allocation, mixed-engine play or the result an actual stock recording achieved.

Follow-up qualification on the cloud Linux PC: 2,314 tests passed, 21 owned-content cases skipped, zero failures. Typecheck and production build passed. Chromium opened both upstream-writer fixtures through the actual recording picker and showed the repair and sell with their original IDs. No public game, player or service was contacted.
