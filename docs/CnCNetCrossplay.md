# CnCNet compatibility: what works today

**No retail cross-play yet.** Home → **CnCNet** opens an offline match-file check. It does not join an IRC room, register on the service, launch an official binary, or play a network game. Rendering a mod and simulating it the same way as Yuri’s Revenge are different requirements.

A mounted installation can contain a leftover native `spawn.ini` from another launch. Ordinary campaign, solo skirmish, project LAN and replay loading never treats that incidental file as this match's session. Only explicit caller-provided or recorded CnCNet options are preserved; the separate local match-file inspector can still examine a deliberately selected native launch file. An actual CnCNet launch would require its own explicit integration.

### Try it with your own files

1. Under **Match files**, open the `spawn.ini` that your CnCNet launcher generated for a multiplayer match. Name, map, seed, game protocol and roster are shown locally. No file or player name is uploaded. The parser does not open any address or path named by a file.
2. Optionally open the **original map file** to compare its bytes with `[Settings]MapSHA1`. The official XNA launcher fingerprints the selected original map, *before* generating `spawnmap.ini`; do not select the latter. If the digest is absent or unusable the check is unavailable, not a pass. This check does not vouch for anyone's identity or for the rest of the installation.
3. Optionally load another player’s `spawn.ini` from the same match. We compare match ID, seed, game protocol and timing, roster (including spectators), AI count, house assignments and alliances, scenario, declared game options, and map fingerprint when supplied. The two players’ local names/host flags and endpoint settings differ by design; for two explicit IPv4 loopback bridge launch files, game-facing player IDs must agree by roster identity, while each local bridge socket port may differ. Unknown Settings options are compared conservatively and named; unverified fields are not silently declared compatible. Locale/display labels and options outside the supported sections can require manual review. Each match may have 2–8 human slots, including observers; humans and AI together cannot exceed eight. Files are limited to 256 KiB (INI) and 64 MiB (map).
4. **Server directory** → **Load public tunnel list** is optional and requests only the public directory and aggregate status; selecting a relay does **not** open a game connection. The launch-file check needs neither a server nor an account.

**Native recording** opens a YRRP v1 replay and checks the launch setup that was actually recorded. Unlike the original-map fingerprint, it can compare the **generated map bytes** that the game received. An optional recorded-order inspector reads supported native commands, with the recorded frame, scheduled frame and numeric targets; it does not execute them. Open `/?tool=cncnet` to use these same tools before installing any retail assets. [Inspect recordings offline](CnCNetNativeRecordings.md). The CLI also has a separate bounded [ordinary land structure Produce/Place plan](CnCNetNativeProduction.md), backed by an authored paid queue/placement rehearsal, not stock replay execution.

**Replay traces** compares two local per-turn command/state observations and identifies the first mismatch. A 304-turn project LAN and native-project-replay round trip is qualified; a stock-client match is not. [Reproduce and understand the replay gate](CnCNetReplayParity.md).

### Boundaries that matter

| Layer | Status in this branch |
|---|---|
| Lobby identity, IRC room / login, host, options, ready/start | Not implemented as an official-compatible lobby flow. The existing project-local transport is not the CnCNet lobby. |
| XNA launch contract | Reads a bounded subset of launcher INI and compares two perspectives. Peer slot IDs come from the local and remote `Port` fields; they are not names, addresses or proof of authorization. |
| Local game-facing bridge | For the modern YR spawner, implemented the envelope to/from the launcher's literal IPv4-loopback bridge: sender and receiver uint16 in network byte order, then 1–1024 bytes of **opaque game data**. Offline tests include a real round trip over local UDP. The application is not transmitting these packets to the official service. |
| Transport outside that bridge | Explicit **static V3** local reference experiment validates the host start roster and composes both wrappers over actual local WebSocket/UDP sockets against an authored fake launcher/game. A separate **Legacy V2** local reference handles the official YR package default's signed allocation and single datagram wrapper. Neither is connected to the application or CnCNet. Dynamic V3 negotiation, failover and an actual native live game protocol are not qualified. `[Settings]Protocol` remains an in-game protocol choice, **not** the tunnel mode. |
| Retail simulation / mods | Original command/event byte streams, seed/RNG progression, timing, order of updates, and per-frame simulation agreement remain unproven. Matching launch files, map bytes or successful UDP echo do not prove this. Each targeted mod build needs its own gameplay replay evidence; no native extension is loaded and no existing integrity check is replaced. |

### Primary references

- [XNA launcher and game-lobby implementation, pinned source](https://github.com/CnCNet/xna-cncnet-client/tree/e0a70632eb48ef3b21a1f2ad9853e6f9b5527761) (`CnCNetGameLobby.GetMatchSession`, `GameLobbyBase`, `Map`, tunnel handlers and the SpectatorHost spawn fixture).
- [Current YR spawner, pinned source](https://github.com/CnCNet/yrpp-spawner/tree/d442aed24d688a38208b3ef3899c64cf0117f835): `NetHack.cpp` and `Spawner.cpp` specify the game-facing local data layout and port mapping.
- [Earlier YR patches](https://github.com/CnCNet/yr-patches/tree/0318b1f1bddcc9c664c50ebee820cde74a662f47), [official YR client package](https://github.com/CnCNet/cncnet-yr-client-package/tree/62c2efdb6e72e2c8932f6cb049094691bfeeea9c), [mod-client baseline](https://github.com/CnCNet/client-mod-base/tree/94c5fe438f808757c5350a20038d35b906259ecd). A mod's packaged data and extension requirements are distinct from the transport.
- [Community guidelines](https://cncnet.org/community-guidelines-and-rules) and [site terms](https://cncnet.org/terms-and-conditions/). These links are not permission for an unqualified third-party client to participate in ordinary or ranked games.

### Reproduce offline

From `redalert2/`, install project dependencies, then:

```sh
bun test src/test/network
# Terminal 1, loopback only:
RA2_HTTP=1 bun run dev --host 127.0.0.1
# Terminal 2:
bun scripts/playtest-cncnet.ts
# Optional: run through the real game's Home button using your own unchanged RA2 install.
PLAYTEST_RETAIL_DIR=/path/to/owned/RA2 bun scripts/playtest-cncnet.ts
```

The default browser gate uses the production `/?tool=cncnet` entry with authored, asset-free files. Both browser modes intercept the public directory with fixtures and deny nonlocal traffic. The gate uses Playwright's installed Chromium by default. Set `PLAYTEST_CHROME` to an explicit executable or use `RA2_CHROMIUM` across the integrated checks. All checked-in sample maps, launches and game payloads are synthetic. No official binaries, artwork, user launch files or service credentials are distributed.

### What would qualify an actual match

First, stage two offline peers and compare real command decoding and simulation checkpoints under identical game edition, mod build, base rules, map and seed. Exercise joins, start, command ordering, victory and disconnect; report the first divergent tick rather than skipping a check. Then repeat with a consenting stock client, privately, using owners’ own unmodified installations and the approved game versions. **Before any shared-network test**, agree on a distinct client identity, game/mod channel, supported versions and unranked staging procedure with CnCNet maintainers. Retain all normal authentication, content and integrity checks. Until a mixed-client full match completes without desynchronizing, label the feature local interoperability tooling, not “plays with CnCNet users.”

### Is it playable online against the original game today?

**No.** A project-to-project session is not a match against an unmodified YR player. The offline inspector reads selected commands in a recording *after* the spawner has accepted and scheduled them. That format is not the live game command protocol. Decoding “Deploy object 4660” does not mean the project created the corresponding object, allocated it the same ID, or deployed it on the same turn. The project LAN manager currently consumes its own project actions and transport. It must not be labelled as, or masquerade as, a verified stock client.

Qualification order for maintainers:

1. **Original reference, offline.** On the owner's machine, record a short, finished skirmish in a trusted, recording-capable stock YR/CnCNet install. Write its exact edition, package/spawner build, mod build and map name next to a local copy of the recording. Note observable outcomes and the order of a small set of inputs (MCV deploy, queue/place, repair/sell). No raw save, recording, map or user identifier belongs in a public commit.
2. **Replay both sides independently.** First replay the unmodified recording in its matching original install. Compare the recorded setup and generated map to the project setup. Resolve each player/house, stock object handle, rules RTTI/heap index and map position to an explicitly observed project counterpart; don't assume array positions and engine IDs match. Collect *per-turn* commands and post-update observations on each side. Label frame phase and reset/seed/RNG state. Compare the **first** difference in order, ownership, position, queues, funds, object creation or match outcome; never infer state from the input bytes alone. Check each targeted mod version separately.
3. **Private local interoperability.** Only after the command, protocol and deterministic-simulation gaps are closed, stage a consenting stock peer with its own unchanged installation and an engine peer on an isolated, private test network. Use a supported distinct project identity and retain the native checks. An observer should verify startup/seat assignment, both peers issuing and receiving commands, a complete match without divergence, then disconnect/cleanup; repeat with the peer roles exchanged. Private gameplay must pass separately from on-disk replay handling and UDP-loopback envelope tests.
4. **Official-network readiness.** A successful private match is necessary but not permission to join ordinary or ranked lobbies. Use an agreed private staging path with the service maintainers before any public compatibility claim. No external room, player, account or service is contacted by these tests.


### Native wire format versus recorded samples

The official pinned [NetHack.cpp](https://github.com/CnCNet/yrpp-spawner/blob/d442aed24d688a38208b3ef3899c64cf0117f835/src/Spawner/NetHack.cpp) establishes the four-byte wrapper and forwards the native payload unchanged; it does not define the inner reliable datagram protocol or order scheduling. The replay-producing spawner's published [format](https://github.com/11EJDE11/yrpp-spawner/blob/c69d7d723e4a36759a216e1c59c7bc1c0e475b19/docs/replay-format.md#frame-records) explicitly stores a compact FRAMEINFO with a CRC comparison result in place of the live CRC, so replay bytes cannot be substituted for stock game data. No native packet framing or CRC equivalence is inferred from those files.

A bounded native house-sample extractor and phase-aware offline comparison now provide a concrete way to check a narrow portion of original state independently of order bytes. Use the [native sample procedure](CnCNetNativeRecordings.md#compare-observed-house-state-independently-from-commands) for a short version-labelled owner-controlled scenario. Its fixture uses the publicly documented writer and the project's real sale/refund path; it is still authored test evidence, not a genuine stock-client match. The missing inner-protocol specification/observations, native timing/RNG and mixed-client private lockstep are release-blocking gaps.

## Version-specific offline setup and generated-map gate

The simple setup projection is explicitly version-pinned to the public
XNA client source at [01c8f48](https://github.com/CnCNet/xna-cncnet-client/tree/01c8f48e5842b98cc51dd5ab1d1cf3a11c2a598d)
and older [spawner 326e828](https://github.com/CnCNet/yr-patches/commit/326e828e645dc8b3fac0a6dcb4a64c7af6ec762f).
Launcher/bootstrap, client and spawner releases must not be treated as
interchangeable versions.

The pinned XNA [GameLobbyBase](https://github.com/CnCNet/xna-cncnet-client/blob/01c8f48e5842b98cc51dd5ab1d1cf3a11c2a598d/DXMainClient/DXGUI/Multiplayer/GameLobby/GameLobbyBase.cs),
[GameMode](https://github.com/CnCNet/xna-cncnet-client/blob/01c8f48e5842b98cc51dd5ab1d1cf3a11c2a598d/DXMainClient/Domain/Multiplayer/GameMode.cs)
and [Map](https://github.com/CnCNet/xna-cncnet-client/blob/01c8f48e5842b98cc51dd5ab1d1cf3a11c2a598d/DXMainClient/Domain/Multiplayer/Map.cs)
establish UI → global forced options → mode → official map sections →
optional numeric map Credits/UnitCount precedence. The native launcher
also handles extra map INIs, mode/global/checkbox code, object remaps,
starting-location changes and its own serialization. The checked-in
simple projection rejects unsupported inheritance and unresolved include directives; it
does not generate a native launchable session. The version-specific
`MapCodeININame` selection is not interchangeable with newer metadata keys.

The older launch descriptor's official MapID must be compared even when
no original-map digest is present. The new offline inspector compares
two independently selected generated spawnmap files in bounded chunks.
Identical source-map identity or matching launch descriptors do not prove
the effective generated maps agree: one player's map overlay can change
the result. The authored tests use distinct synthetic overlays and
assert exact byte equality/mismatch, stale selection reset and desktop/
phone layouts. No file pair is sent to a service.

The opt-in installed-reference script accepts a version-matching,
caller-provided reference manifest and an explicitly authorized original
retail directory. It reads only its fixed required inputs locally.
The caller must independently establish the declared simple-projection
preconditions; the test never fabricates a missing INI, executes a
launcher, or treats static projection as actual native generated bytes:

```sh
cd redalert2
bun scripts/qualify-cncnet-installed-reference.ts /path/to/reference-pack /path/to/owned-retail --battle-and-global-files-absent-on-installed-source
```

The pinned legacy release is not the later replay-producing client and
spawner. Current [public XNA configuration documentation](https://github.com/CnCNet/xna-cncnet-client/blob/e0a70632eb48ef3b21a1f2ad9853e6f9b5527761/Docs/INISystem.md)
describes version-dependent ReplaySupport, defaulting to false for
compatible packages. Neither static source inspection nor an absent
recording proves a particular binary's recording capability. Genuine
version-labelled recordings and controlled mixed-client play remain
separate tests; no launcher execution or public network connection is
implied here.

The public test fixtures contain authored stand-ins, not original archive
or metadata contents. Installation-specific measurements and manifests
are intentionally not included in these source docs.

### Pre-placed objects in generated maps (XNA 2.12.10)

The offline checker can compare the five object lists from a locally generated map with
the expected result of caller-supplied map-code layers. This checks a different fact
than whole-file identity: **which objects, in what creation order, with what row data**.
From `redalert2/`:

```sh
bun scripts/qualify-cncnet-replay.ts map-code-compare SOURCE.map GENERATED.ini MODE.ini GLOBAL.ini MP-GLOBAL.ini
bun test src/test/network/CnCNetMapCode.test.ts
bun scripts/qualify-cncnet-map-code.ts  # compiled, asset-free Chromium match test
```

Choose only the layers actually used, in launcher order. The
[pinned XNA map writer](https://github.com/CnCNet/xna-cncnet-client/blob/01c8f48e5842b98cc51dd5ab1d1cf3a11c2a598d/DXMainClient/DXGUI/Multiplayer/GameLobby/GameLobbyBase.cs)
applies mode code, global code, multiplayer-only global code, selected checkboxes and
dropdowns. This command does not derive the selections or open files referenced by an INI.
Supply already-resolved source data and plain overlays. Unsupported directives, unexpanded
inheritance, noncanonical/ambiguous object sections, duplicate keys, ambiguous case-folds, or a
pair with no comparable rows are not positive results. The CLI accepts UTF-8, up to 32
overlays, and at most 64 MiB across all inputs.

At each layer the
[pinned MapCodeHelper](https://github.com/CnCNet/xna-cncnet-client/blob/01c8f48e5842b98cc51dd5ab1d1cf3a11c2a598d/DXMainClient/DXGUI/Multiplayer/GameLobby/MapCodeHelper.cs)
processes Aircraft, Infantry, Units, Structures and Terrain. The helper matches a row by
case-sensitive object ID (entire value for terrain, second field otherwise).
A replacement substitutes that literal throughout the matched row, not just the type field.
A removal keeps the numbered key with an empty value. Each later rule sees previous changes;
ordinary entries in the same overlay are merged **after** the replacements. The map reader
now skips removed aircraft and terrain rather than trying to instantiate them.

Exit 0 means the ordered pre-placed entries agreed; 1 identifies the first differing
object section and ordinal; 2 is an invalid or inconclusive check. Matching rows do not
check waypoints, supplemental files, encoding/serialization, rules, money, RNG or native
network behavior. The compiler/browser test starts two actual engine simulations using
the generic skirmish loader and an authored flat terrain descriptor: one map projected from
two overlays and another independently authored generated map selected in a browser file
input. In both, the remapped owned scout receives a normal move order. No stock launcher,
commercial content or online CnCNet game is involved.


## Local bridge game-facing identity gate

The pinned XNA launcher
[e0a7063 V3 host assignment](https://github.com/CnCNet/xna-cncnet-client/blob/e0a70632eb48ef3b21a1f2ad9853e6f9b5527761/DXMainClient/Domain/Multiplayer/CnCNet/V3TunnelNegotiationManager.cs#L795-L817)
and [peer application](https://github.com/CnCNet/xna-cncnet-client/blob/e0a70632eb48ef3b21a1f2ad9853e6f9b5527761/DXMainClient/Domain/Multiplayer/CnCNet/V3TunnelNegotiationManager.cs#L761-L791)
derive the same game identity for each player from the host's agreed order.
Its [match session](https://github.com/CnCNet/xna-cncnet-client/blob/e0a70632eb48ef3b21a1f2ad9853e6f9b5527761/DXMainClient/DXGUI/Multiplayer/GameLobby/CnCNetGameLobby.cs#L2365-L2387)
passes a local bridge UDP socket and the player's game ID separately. The
[pinned spawner's envelope](https://github.com/CnCNet/yrpp-spawner/blob/d442aed24d688a38208b3ef3899c64cf0117f835/src/Spawner/NetHack.cpp#L98-L155)
carries sender and intended recipient independently of the socket; the
native reader requires the destination ID to match.

Two explicit local-bridge launch files therefore cannot be considered
consistent if the same named player is assigned different game-facing IDs.
The comparator now checks this map independently of each machine's
`[Tunnel]Port`, the order of `OtherN` sections, and which player is local.
It uses only complete, uniquely identified literal IPv4 loopback bridge
declarations; legacy/non-loopback, missing or ambiguous IDs are explicitly
unchecked. It neither forces every old launcher to use the pinned
48000-minus-position allocation nor infers this route for native
recording comparisons. File-supplied addresses are never contacted.

The authored test constructs two actual local UDP sockets and uses the
existing game-envelope writer and reader with inert bytes, matching and
mismatched declared IDs. Both directions deliver the matching fixtures;
the project's reader rejects wrong recipient or unknown source on the
mismatched pair, even though the rest of the launch setup agrees. This is
a local envelope diagnostic, not execution of native game code or traffic
to a CnCNet service.

## Static V3: local two-layer transport reference experiment

This is a separate developer-only route, not a playable or officially
admitted CnCNet session. At the checked public XNA source revision
[`aaace622`](https://github.com/CnCNet/xna-cncnet-client/tree/aaace622f55b63e31ab41af42ff16a265d513d84)
and YR spawner
[`d442aed`](https://github.com/CnCNet/yrpp-spawner/tree/d442aed24d688a38208b3ef3899c64cf0117f835),
the following layers are different:

- [Host start roster and V3 ID generation](https://github.com/CnCNet/xna-cncnet-client/blob/aaace622f55b63e31ab41af42ff16a265d513d84/DXMainClient/Domain/Multiplayer/CnCNet/V3TunnelNegotiationManager.cs#L73-L77).
  The 32-bit V3 route ID is the first four SHA-1 digest bytes, read
  little-endian, of the exact UTF-8 player name, colon and channel name.
  [STARTV3](https://github.com/CnCNet/xna-cncnet-client/blob/aaace622f55b63e31ab41af42ff16a265d513d84/DXMainClient/Domain/Multiplayer/CnCNet/V3TunnelNegotiationManager.cs#L755-L835)
  carries the match ID and ordered triplets (V3 ID, player, tunnel
  endpoint). The game-facing player ID is 48000 minus that entry's index
  in the host's order, not a V3 ID and not the receiving peer's local
  `OtherN` index. The digest is a routing identifier, **not**
  authentication or evidence of correct game state.
- Each native tunneled peer descriptor must contain the literal
  `[OtherN]Ip=0.0.0.0` placeholder from the pinned XNA
  [launch builder](https://github.com/CnCNet/xna-cncnet-client/blob/aaace622f55b63e31ab41af42ff16a265d513d84/DXMainClient/DXGUI/Multiplayer/GameLobby/GameLobbyBase.cs#L1963)
  and [INI writer](https://github.com/CnCNet/xna-cncnet-client/blob/aaace622f55b63e31ab41af42ff16a265d513d84/ClientCore/Launch/Spawner/SpawnIniWriter.cs#L391-L410).
  The pinned [spawner](https://github.com/CnCNet/yrpp-spawner/blob/d442aed24d688a38208b3ef3899c64cf0117f835/src/Spawner/Spawner.cpp#L280-L292)
  stores the declared peer IP and network-order port. In tunnel mode
  [port matching is mandatory](https://github.com/CnCNet/yrpp-spawner/blob/d442aed24d688a38208b3ef3899c64cf0117f835/src/Spawner/Spawner.cpp#L407-L419);
  receive [sets the source IP to zero](https://github.com/CnCNet/yrpp-spawner/blob/d442aed24d688a38208b3ef3899c64cf0117f835/src/Spawner/NetHack.cpp#L159-L164)
  and [resolves both fields to a native local peer slot](https://github.com/CnCNet/yrpp-spawner/blob/d442aed24d688a38208b3ef3899c64cf0117f835/src/Spawner/NetHack.cpp#L74-L89).
  A correct game ID alone is not complete native endpoint evidence.
- [YR spawner wrapper](https://github.com/CnCNet/yrpp-spawner/blob/d442aed24d688a38208b3ef3899c64cf0117f835/src/Spawner/NetHack.cpp#L98-L155):
  two big-endian unsigned 16-bit game IDs (source, destination), followed
  by 1–1024 bytes of opaque data. Those are the entire local
  game-facing datagram. We do not encode the native reliable event
  protocol that lives inside those bytes.
- [V3 game bridge](https://github.com/CnCNet/xna-cncnet-client/blob/aaace622f55b63e31ab41af42ff16a265d513d84/DXMainClient/Domain/Multiplayer/CnCNet/V3GameTunnelBridge.cs#L413-L434)
  adds two little-endian unsigned 32-bit V3 IDs around the **whole**
  game-facing datagram, including its four-byte header. The static path
  adds no trailer. [Registration](https://github.com/CnCNet/xna-cncnet-client/blob/aaace622f55b63e31ab41af42ff16a265d513d84/DXMainClient/Domain/Multiplayer/CnCNet/V3TunnelCommunicator.cs#L265-L332)
  is an eight-byte V3 source-to-zero introduction; writing it is not an
  answered registration, a reachability proof or a game-ready handshake.
- The separate pinned [V3 server receive path](https://github.com/CnCNet/cncnet-server/blob/3c2a5e2f3aaabf3d0a3e82a133563a269fd7c9c0/CnCNet/Net/Tunnel/TunnelV3.cs#L139-L155)
  receives into a 1024-byte **total** datagram buffer. The full native
  game-facing wrapper can therefore exceed the server's capacity after
  the outer header is added. This local static lab permits at most
  1012 opaque body bytes (1024 bytes including both headers); a larger
  frame is refused, never shortened or fragmented. This conservative
  cap is for the pinned server reference only and does not change the
  raw NetHack 1024-byte body codec or claim every V3 deployment shares it.
  The actual server rejects loopback UDP senders; the lab uses a fake
  endpoint and does not connect to the official server binary.
- Dynamic V3 has a distinct negotiated path and adds a two-byte
  little-endian sequence trailer with duplicate filtering. Static and
  dynamic use the same outer data framing and opaque body; a receiver
  cannot reliably identify the mode from game data alone. The experiment
  requires the operator to **explicitly** select static V3 and the
  referenced versions. It never sniffs or accepts a declared dynamic or
  legacy session, never strips guessed trailers, and never negotiates a
  tunnel mode with a remote service.

`CnCNetV3StaticBridge` validates the complete out-of-band local reference
setup: explicit pinned source versions (not evidence of installed native
binaries), exact mode/channel, host-ordered roster, separate game/V3 IDs,
fixed local tunnel endpoint, one distinct launch view per seat, same
match/seed/timing/options and declared client-version label, independently
checked original map SHA-1 and bytes, and equal generated map bytes. Missing
or ambiguous routing IDs, mismatched content/launch declarations, missing
or nonzero OtherN peer IP placeholders, unknown peers, malformed lengths,
and disagreement between the outer and inner
sender/destination are refused rather than rewritten. It preserves the opaque
payload bytes. This conservative lab admission is narrower than actual
legacy launch-file inspection; e.g. a native launch that omits an original
map fingerprint does not thereby satisfy this lab's explicit evidence
requirements.

`CnCNetV3StaticTransport` and the programmatic
`scripts/cncnet-static-local-relay.ts` use only a fixed literal IPv4
loopback UDP endpoint and an ephemeral loopback WebSocket server. One
out-of-band admitted seat, exact localhost HTTP Origin, random local
capability path, no destination query or public listener, one-shot
registration and lifecycle, bounded frame/queue/rate/backpressure and
endpoint/framing checks. No external service, identity, game launch,
automatic package inclusion, or UI start route is wired. The pre-existing
generic experimental relay is not used; do not expose it as an unrestricted
UDP proxy. The local capability is not CnCNet authentication.

Reproduce with project dependencies and Bun from `redalert2/`:

```sh
bun test src/test/network/CnCNetV3StaticBridge.test.ts src/test/network/CnCNetV3StaticLocalRelay.test.ts
```

The authored fixture includes independent literal ID and two-layer byte
vectors, up to three ordered launch perspectives and negative mode/version,
roster, map, identity, frame and lifecycle cases. The actual wire gate uses
a WebSocket client and a fixed local UDP relay, separately authored fake
native launcher and fake game UDP endpoints; it checks exact bytes moving
in both directions and rejects foreign source, Origin, arbitrary route,
spoofed IDs and overflow. An independent modeled 1024-byte receive
buffer also checks byte-preserving delivery at the exact boundary and
refusal before sending a 1025-byte wire datagram. Platform-specific
oversized UDP receive behavior (truncation or rejection) is not claimed
as tested against that server binary. There is no native executable,
original game asset, public player, server request or recorded real game payload.
A separate authored fixture routes literal inner game bytes over loopback
and independently projects the native zero-IP/port lookup, demonstrating
why an admitted correct game ID with contradictory peer IP is insufficient.
This is not validation against a running native process. The implementation
is independently authored from the cited protocol facts;
project and XNA sources are GPLv3, the spawner project is GPLv3-or-later,
and its NetHack wrapper has a permissive copyright/license notice. No
upstream source implementation or game assets are incorporated.

**What remains:** actual native launcher/lobby authorization, reliable
native game-event wire codec, command scheduling and recovery, native
RNG/object initialization and update order, versioned content/extension
parity and independent corresponding frame checks. The recorded compact YRRP
FRAMEINFO is not the live CRC field. The project's current MT19937 state and
full Game FNV hash cannot stand in for native startup randomizer/state or
frame CRC. The opaque transport tests prove none of these simulation
requirements. The local native recording/observation and private
mixed-client qualification steps below remain mandatory.

## Legacy V2: separate local allocation and native datagram reference

The generic XNA client supports dynamic/static V3 and legacy V2. The official
YR package release [`yr-9.5.4`](https://github.com/CnCNet/cncnet-yr-client-package/tree/62c2efdb6e72e2c8932f6cb049094691bfeeea9c)
instead sets [the default tunnel mode to 2](https://github.com/CnCNet/cncnet-yr-client-package/blob/62c2efdb6e72e2c8932f6cb049094691bfeeea9c/package/Resources/UserDefaults.ini#L4-L6)
(Legacy V2; [upstream change](https://github.com/CnCNet/cncnet-yr-client-package/pull/979)).
It is a default, not proof of every user's selected mode. The package's
[client definitions](https://github.com/CnCNet/cncnet-yr-client-package/blob/62c2efdb6e72e2c8932f6cb049094691bfeeea9c/package/Resources/ClientDefinitions.ini#L7-L29)
launch the YR game executable with its spawner, Ares and Phobos, and its
[game options](https://github.com/CnCNet/cncnet-yr-client-package/blob/62c2efdb6e72e2c8932f6cb049094691bfeeea9c/ForcedOptions.md#L28-L31)
offer RA2 mode. The latter is a compatibility mode of that YR installation,
not a claim of equivalence to original RA2 1.006's separate executable,
our original-stock RA2 profile, or any Mental Omega build.

Pinned **public reference source** for this branch of the transport:
[XNA `aaace622`](https://github.com/CnCNet/xna-cncnet-client/tree/aaace622f55b63e31ab41af42ff16a265d513d84),
[YR spawner `d442aed`](https://github.com/CnCNet/yrpp-spawner/tree/d442aed24d688a38208b3ef3899c64cf0117f835)
and [CnCNet server `3c2a5e2`](https://github.com/CnCNet/cncnet-server/tree/3c2a5e2f3aaabf3d0a3e82a133563a269fd7c9c0).
These are independently inspected source references, not assertions that
the deployed server or any installed native package contains these exact
binaries. The independently authored implementation uses protocol facts
only; XNA and current server use GPLv3 and spawner GPLv3-or-later.
No upstream implementation or game assets are incorporated.

- The XNA host
  [requests 2–8 player slots using HTTP](https://github.com/CnCNet/xna-cncnet-client/blob/aaace622f55b63e31ab41af42ff16a265d513d84/DXMainClient/Domain/Multiplayer/CnCNet/CnCNetTunnel.cs#L262-L290),
  at the selected tunnel's actual TCP/UDP port. The pinned server
  [allocates a bracketed list of signed short IDs](https://github.com/CnCNet/cncnet-server/blob/3c2a5e2f3aaabf3d0a3e82a133563a269fd7c9c0/CnCNet/Net/Tunnel/TunnelV2.cs#L165-L218).
  Its random allocation includes -32768 through 32766, with exclusive
  upper bound 32767. Thus -1 and zero can be allocations, not V3's
  reserved identities. One player's signed allocation is not their
  physical socket or a cryptographic credential.
- The host
  [STARTV2 payload writer](https://github.com/CnCNet/xna-cncnet-client/blob/aaace622f55b63e31ab41af42ff16a265d513d84/DXMainClient/DXGUI/Multiplayer/GameLobby/CnCNetGameLobby.cs#L1215-L1230)
  preserves the allocation order and associates each player with
  tunnel IP plus signed slot after the colon. That colon suffix is
  **not** the server UDP port. The separate
  [native launch writer](https://github.com/CnCNet/xna-cncnet-client/blob/aaace622f55b63e31ab41af42ff16a265d513d84/ClientCore/Launch/Spawner/SpawnIniWriter.cs#L238-L257)
  records the actual tunnel endpoint and the local slot in distinct
  fields, and each [OtherN slot](https://github.com/CnCNet/xna-cncnet-client/blob/aaace622f55b63e31ab41af42ff16a265d513d84/ClientCore/Launch/Spawner/SpawnIniWriter.cs#L352-L370)
  is written as an integer. The spawner
  [converts signed port/ID bits to unsigned and network byte order](https://github.com/CnCNet/yrpp-spawner/blob/d442aed24d688a38208b3ef3899c64cf0117f835/src/Spawner/Spawner.cpp#L378-L389).
- The V2 datagram consists of the existing native game-facing four-byte
  header, source/destination signed slot bits in big-endian order,
  then the opaque body. It goes directly to the selected V2 tunnel,
  with **no V3 outer header, V3 registration, V3 sequence trailer or
  ID derivation**. The
  [pinned server receive/forward path](https://github.com/CnCNet/cncnet-server/blob/3c2a5e2f3aaabf3d0a3e82a133563a269fd7c9c0/CnCNet/Net/Tunnel/TunnelV2.cs#L226-L284)
  binds the allocated source to the first sender endpoint, rejects a
  changed endpoint, and can only forward to an already bound
  recipient. No synthetic empty introduction or game-ready ACK.
  Zero-to-zero 50-byte ping and its short reply are separate server
  traffic, not a game registration. The pinned receive buffer is
  1024 bytes total, though the spawner's inner-body limit is 1024
  before the header. This narrow reference uses 5–1024 total bytes
  (1–1020 body) and makes no claim that larger datagrams are reliably
  supported by that V2 server.

The optional `legacy-v2` launch interpretation is explicit; ordinary
positive-port reading and static V3 admission keep their original
semantics. Neither a signed number, Protocol, nor a loopback IP is itself
evidence of a tunnel mode. The Legacy V2 reference validates the ordered
allocated signed slots, actual host STARTV2 mapping and fixed local
endpoint against every distinct launch view, one host, common version
label/seed/options/roster and exact original/generated map bytes.
Unrecognized or incomplete launch evidence is refused. The old V3
local bridge builder does not admit an explicitly interpreted V2 launch.
No ordinary game or replay starts from this lab admission.

`CnCNetV2LegacyBridge` requests allocation only from a separately explicit
literal loopback port (bounded HTTP GET, no redirects or arbitrary address),
validates the signed response and single wrapper and preserves opaque data.
`CnCNetV2LegacyTransport` and the programmatic
`scripts/cncnet-legacy-v2-local-relay.ts` are a distinct one-use loopback
WebSocket/UDP route: exact Origin, private random local capability path,
fixed connected endpoint, bounds and source/recipient checks. Opening the
socket writes no automatic packet; the first actual game data may bind the
source at the tunnel. Local sent state is not remote readiness. No live
CnCNet service, public endpoint, arbitrary destination query, UI or
automatic package/start integration, and no modification of static V3.

Developer-only authored qualification:

```sh
bun test src/test/network/CnCNetV2LegacyBridge.test.ts src/test/network/CnCNetV2LegacyLocalRelay.test.ts
```

The intended actual local gate uses an independently authored fake allocator
and relay with HTTP and UDP on the same numeric loopback port, separate
WebSocket/UDP and fake native UDP endpoints, literal signed-slot packets,
first-data binding/drop-before-destination-binding, changed-source rejection,
and bounded invalid/oversize/queue/close cases. The official published V2
server rejects loopback UDP senders in its receive path; this is deliberately
not that server binary, a public connection, a workaround to connect to an
official service, a map/game archive import or a native match. The lab
restricts the exact allocated group and does not imitate arbitrary global
slot routing. Routing checks, actual local wire exchange and allocation
schema are independent from determining the native game's opaque reliable
commands, simulation phase/RNG/state and corresponding true frame sync.
Neither this V2 default-target reference nor the static V3 lab establishes
a native gameplay or public crossplay claim.

## Remaining evidence before claiming stock-client multiplayer

The offline tools above are intentionally narrower than the release goal.
When authorized owned installations and a private test environment become
available, establish the following in this order:

1. Pin an unchanged stock installation, exact RA2/YR executable and spawner
   build, launcher version, and chosen base/mod package identity. Use the
   version-appropriate launch/spawn-map observations and supplied assets;
   do not equate newer YRRP files with older installed launch/recording
   formats. Resolve all map, rules, options, roster, start-cell, alliance
   and scenario prerequisites. Keep any unknown/unsupported fields visible.
2. Obtain owner-controlled stock baselines locally, not by collecting
   strangers' network traffic. Use two consenting reference installations
   in an isolated environment under the applicable permitted interfaces.
   Preserve exact launch files (redact private addresses before sharing),
   generated map bytes, supported ordinary order observations, versioned
   replay/diagnostic data, and the native phase/frame evidence. If the
   installed build cannot emit the documented recording format, that
   specific observation remains blocked; do not substitute authored files.
3. Rehearse both engines independently from the same declared initial
   setup. Bind native houses/objects by independently observed identities,
   not numerical coincidences. Establish real tick and order-processing
   alignment, RNG/draw progression, pathfinding, economy, combat, deploy,
   AI and ownership/lifecycle behavior. Add missing event semantics
   only when captured evidence supports them. Compare independent state
   observations at the corresponding phase; a matching truncated checksum,
   authored fixture, or shared map digest alone is not enough.
4. Qualify actual permitted transport/service integration separately from
   simulation. Retain original identity, integrity and version checks.
   Demonstrate correct framing, timing, reliability, failure/reconnect and
   player-drop behavior with the project's own identity, without pretending
   to be a stock launcher or bypassing authentication. A local UDP fixture
   or replay reader does not establish the native network protocol.
5. Only after those gates, arrange an explicitly authorized, consenting
   private mixed-engine match in an isolated supported environment.
   Compare both sides' independent state and order evidence through
   ordinary and error paths. Public/ranked service participation is not
   an implied next step and remains outside qualification.

Until this evidence exists, report individually verified offline format,
launch, replay, envelope and authored-engine behavior, not a percentage
of live compatibility or a claim that a stock client can already play.
