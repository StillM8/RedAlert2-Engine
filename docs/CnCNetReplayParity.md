# Reproducing a multiplayer replay disagreement offline

**What this tests:** the project's actual LAN turn manager applying gameplay commands and the project's own recorded replay playing those turns back. It tests the order, simulation result, and first differing turn on a deliberately small map model. No stock client, original-stock event capture, public lobby, account, proprietary asset or native mod extension is involved. A project `.ra2replay` and a reference-game replay are different formats.

## Run it

From `redalert2/`:

```sh
bun scripts/qualify-cncnet-replay.ts
bun scripts/qualify-cncnet-replay.ts emit my-new-capture
bun scripts/qualify-cncnet-replay.ts compare my-new-capture/oracle.jsonl my-new-capture/replay.jsonl
bun test src/test/network/CnCNetReplayParity.test.ts
```

`emit` requires a new directory and produces an independently specified oracle, direct LAN trace, replay-readback trace and synthetic native project replay. It does not change an install. `compare` prints the first differing command, observed state field, setup value or truncated coverage. Exit 0 means the submitted coverage agrees, 1 means different or incomparable, and 2 means invalid input or an execution failure. In the app, **Home → CnCNet → Replay traces** accepts the same two local JSONL files, offline.

## Evidence for this fixture

Three human houses, six original synthetic objects, seed 5489, 304 completed game turns. The exercise selects units, clears selections (zero-byte operands), changes a selection twice during one turn, and requests, accepts and breaks an alliance across turns 300–302. It calls the real simulation update, action implementations, recorder, replay binary serializer and reader. Only the transports, minimal rules/map and expected observations are fixtures. The independent oracle computes selection and alliance outcomes from the declared inputs, without invoking game code. Separately, the direct run and decoded replay must also agree on the engine's internal world-state value at all 305 boundaries; this value is *not* a stock-client checksum.

- On baseline `f6dc1ae`, the direct game matched the oracle, but the first replay mismatch was **trace tick 7**: Blue's clear-selection at turn 6 disappeared because the recorder treated an empty operand as an absent action. Only explicit NoAction/absent serialization is now skipped; empty clear, observe, resign, or drop commands are representable. Solo menu actions without an assigned player now record the same local player who executes the action. This does not reconstruct commands missing in old recordings.
- A second, independent baseline fault occurred at the embedded **pre-turn checkpoint 300**: recorded 3283334765 vs playback 3833663890. The live LAN path took its checkpoint *after* applying the new alliance request; the replay player verifies *before*. Recording now checks the same pre-action boundary on a committed LAN turn, never on a stalled one. Solo records the same boundary on idle turns as well. Playback checks were not disabled or weakened. For newly recorded fixtures all 305 semantic frames and internal checks agree. Other older recordings with ambiguous checkpoint timing are not silently accepted.

## JSONL interchange (version 1)

A UTF-8 file contains one header, then one frame per line. Tick 0 describes the initial state with an empty command list. For tick **N > 0**, `applied` contains the ordered commands during transition **N−1 → N**, and `values` contains observations immediately **after** that update, in header column order. No elided idle frames, timestamps, sparse samples or trailing prefix compares. The 12 MiB / 30,000-turn caps are deliberate. A short match is **not** evidence about an unrecorded tail.

```jsonl
{"format":"ra2-cncnet/semantic-trace-1","source":"fixture-oracle","build":"handwritten/v1","phase":"after-turn","scenario":"fixture-six-actors/v1","mod":"vanilla-fixture/v1","settings":"fixed-houses/v1","seed":5489,"observations":["Blue.selected"],"commands":"owner-slot/select/v1"}
{"tick":0,"applied":[],"values":["none"]}
{"tick":1,"applied":["P0 SELECT 1,4"],"values":["1,4"]}
```

`source` can be `fixture-oracle`, `engine-local`, or `stock-observation`. This is a source label, not an attestation. Build names are shown rather than required to match across engines. Scenario, mod, rules/settings, seed, command vocabulary and observable fields **must** match; a different column order is allowed. Normalized command order matters. Values must be booleans, integers, or short strings; no floating-point tolerance masked by rounding is inferred. Use a versioned shared interpretation, stable house slots and object identities (not raw memory addresses). For a stock run use the exact edition, map, mod build, and effective game options. A manually assigned `scenario` or `settings` string is not proof of identical content; independently verify the inputs, including original map checks.

## Why this isn't retail cross-play

The [official spawner](https://github.com/CnCNet/yrpp-spawner/blob/d442aed24d688a38208b3ef3899c64cf0117f835/src/Spawner/Spawner.cpp) sets the seed and game networking options; its [NetHack game-facing wrapper](https://github.com/CnCNet/yrpp-spawner/blob/d442aed24d688a38208b3ef3899c64cf0117f835/src/Spawner/NetHack.cpp) transports opaque game data. Neither turns this engine's action IDs or project replay container into retail events. The [archived YR patch line](https://github.com/CnCNet/yr-patches/tree/0318b1f1bddcc9c664c50ebee820cde74a662f47) is a separate versioned target, not a fallback game ABI. [XNA release documentation](https://github.com/CnCNet/xna-cncnet-client/blob/e0a70632eb48ef3b21a1f2ad9853e6f9b5527761/Docs/NewFeatures.md) makes replay availability package/spawner-specific.

Next evidence needed: an authorized, version-labelled, offline stock run with the same map, rules, mod, initial state and reproducible orders, plus a way to observe the same normalized fields at the same phase **on every claimed tick**. Native recording bytes or a video alone are not this JSONL trace; the [native setup reader](CnCNetNativeRecordings.md) checks the YRRP v1 container and embedded launch files, **not** its original-game event stream or per-turn simulation. There is no stock per-tick capture adapter. A once-per-300-ticks stock log cannot support a first-divergent-tick claim. Compare the first differing frame before attempting longer replays, other mods or a private mixed-client match. No routine public or ranked testing is implied.
