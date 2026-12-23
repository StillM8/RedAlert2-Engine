# Compare a native CnCNet recording locally

A replay-capable Yuri's Revenge spawner can store its *effective* match setup inside a recording. A lobby's original map fingerprint is not enough: game options may change the `spawnmap.ini` actually handed to the game. This inspector reads the setup, not the recorded orders. It neither plays a replay nor connects to CnCNet.

1. In a compatible, unmodified installation that you own, enable its recording option and finish a private local game or skirmish. Use its Replays directory. Recording support, directory and extension are package-specific. Do not assume every RA2, YR, Mental Omega or Reborn release generates this format.
2. Open **Home → CnCNet → Native recording**. Without game assets, start the engine's web build and open `/?tool=cncnet`, then choose **Native recording**. Select a finished recording (often `.yrpl`); the file signature, not the extension, determines support. You do not need to upload or share the file.
3. Inspect the declared package/version, mode, map, seed, recorder/ordered player slots and whether the recording closed cleanly. Frame count and nominal speed come from its header, not from measuring engine performance. An incomplete recording does not get an invented duration.
4. Select a second recording of the **same match** for a setup comparison. For accepted multiplayer launch files this includes local/remote roster and game options, the file lists declared by each recorder, and the exact embedded map bytes. If a part is absent, ambiguous or unsupported, it is marked **not checked**. Different events, game durations or who stopped recording first can coexist with matching setup.
5. If you saved that launch's generated `spawnmap.ini`, compare it directly, without transcoding line endings. Campaigns can load a map from installed archives and have no embedded map. To check the *original* map file, use the separate **Match files** tab.

## Command line

From `redalert2/`, all operations below are local and read-only on the input files:

```sh
bun scripts/qualify-cncnet-replay.ts native-setup "/private/replays/first.yrpl"
bun scripts/qualify-cncnet-replay.ts native-setup "/private/replays/first.yrpl" "/private/replays/second.yrpl"
bun test src/test/network/CnCNetNativeReplay.test.ts src/test/network/CnCNetNativeReplayCLI.test.ts
```

A one-file inspection exits 0 on a readable supported setup. For a pair, 0 means the compared setup agrees, 1 means different or not fully comparable, 2 means unreadable or unsupported. The CLI deliberately prints no player names or network endpoints. The browser shows names only locally. Do not publish raw replays, map contents or spawn files unless you have permission.

## Scope and provenance

- The decoder follows [XNA’s YRRP reader](https://github.com/CnCNet/xna-cncnet-client/blob/e0a70632eb48ef3b21a1f2ad9853e6f9b5527761/DXMainClient/Domain/YRReplayGame.cs) and [recording lifecycle](https://github.com/CnCNet/xna-cncnet-client/blob/e0a70632eb48ef3b21a1f2ad9853e6f9b5527761/DXMainClient/Domain/ReplayManager.cs). It recognizes the 12-byte prefix, reads the v1 little-endian header, skips additive header fields, and validates exact raw-DEFLATE lengths for the embedded INI and map. It never reads the event tail. A later version is explicitly unsupported.
- [The launcher's tracked-file contract](https://github.com/CnCNet/xna-cncnet-client/blob/e0a70632eb48ef3b21a1f2ad9853e6f9b5527761/DXMainClient/Domain/ReplayFileHashes.cs) pairs relative names with declared digests. We compare those declarations across recordings, ignoring ordering and name casing. We **do not** open paths from a recording, verify an installed executable, or certify a client's integrity. Unknown or missing manifests remain unchecked. If there is no fully parsed multiplayer launch (for example a campaign) we do not equate two matches just because their labels agree.
- Limits: 64 KiB header, 32 MiB per stored embedded block, 256 KiB decoded launch settings, and 32 MiB decoded map. A larger valid recording can still be inspected because its opaque events are skipped; an oversized embedded block is rejected.
- The automated fixtures are authored from the published layout with a separate compressor. They include different recorder perspectives and equal original map fingerprints with unequal effective map bytes. They are **not** a stock capture. No original game binary, mod asset, public lobby traffic or player recording is required or distributed.
- Next: validate the reader against a version-labelled real recording on the owner's machine, then obtain normalized original orders and comparable per-turn observations. See [the replay qualification guide](CnCNetReplayParity.md). Matching startup data is not stock simulation parity or public-network support.
