# CnCNet compatibility: what works today

**No retail cross-play yet.** Home → **CnCNet** opens an offline match-file check. It does not join an IRC room, register on the service, launch an official binary, or play a network game. Rendering a mod and simulating it the same way as Yuri’s Revenge are different requirements.

### Try it with your own files

1. Under **Match files**, open the `spawn.ini` that your CnCNet launcher generated for a multiplayer match. Name, map, seed, game protocol and roster are shown locally. No file or player name is uploaded. The parser does not open any address or path named by a file.
2. Optionally open the **original map file** to compare its bytes with `[Settings]MapSHA1`. The official XNA launcher fingerprints the selected original map, *before* generating `spawnmap.ini`; do not select the latter. If the digest is absent or unusable the check is unavailable, not a pass. This check does not vouch for anyone's identity or for the rest of the installation.
3. Optionally load another player’s `spawn.ini` from the same match. We compare match ID, seed, game protocol and timing, roster (including spectators), AI count, house assignments and alliances, scenario, declared game options, and map fingerprint when supplied. The two players’ local names/host flags and endpoint settings differ by design. Unknown Settings options are compared conservatively and named; unverified fields are not silently declared compatible. Locale/display labels and options outside the supported sections can require manual review. Each match may have 2–8 human slots, including observers; humans and AI together cannot exceed eight. Files are limited to 256 KiB (INI) and 64 MiB (map).
4. **Server directory** → **Load public tunnel list** is optional and requests only the public directory and aggregate status; selecting a relay does **not** open a game connection. The launch-file check needs neither a server nor an account.

**Native recording** opens a YRRP v1 replay and checks the launch setup that was actually recorded. Unlike the original-map fingerprint, it can compare the **generated map bytes** that the game received. Open `/?tool=cncnet` to use these same tools before installing any retail assets. [Inspect recordings offline](CnCNetNativeRecordings.md).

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
