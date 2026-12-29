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
| Transport outside that bridge | XNA’s static/dynamic V3 layer uses *different* little-endian 32-bit peer IDs; the dynamic path also sequences/deduplicates traffic. Legacy V2 launch files may specify the relay directly; we do not treat them as a local bridge. `[Settings]Protocol` is an in-game protocol choice, **not** the tunnel version. Tunnel selection is not peer negotiation. |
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
