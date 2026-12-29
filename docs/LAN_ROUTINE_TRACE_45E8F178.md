# LAN routine trace opt-in — isolated qualification

- Base: `6581cd193e1b723e12836bf8e5926d334b3ca37c`, tree `27300b3e58bc32e6488203ad38745d6972d6a6bf`.
- Candidate: `45e8f178b82c33a383375285fa5a64dc9f44c2a7`, tree `699cd5f1f15fe46ed52745df07ee4eb5d91888f6`.
- This is an isolated source candidate, not a release, an integrated-beta gate, or a measured frame-rate/tick-rate improvement.

## Runtime scope

The shipping `public/config.ini` retains `debugLogging=wol`. The existing application configuration can explicitly enable routine turn trace with `debugLogging=wol,lan-match` (case-insensitive exact category token) or the existing affirmative Boolean setting. There is no new gameplay setting, remote preference, or dynamic match negotiation.

The normal menu constructor passes `Config.traceLanMatchTurns` through `MainMenuRootScreen` -> `LanSetupScreen` -> `LanMatchSession`. Direct callers that omit the new optional boolean are quiet by default. `submit-local-turn`, `receive-turn`, and `resolve-turn` guard both console output and the creation of their routine diagnostic details. Existing drop/suspicion/control-refresh and protected terminal-turn diagnostics remain enabled when relevant, including without verbose trace. Existing warning/error paths, terminal handshake, active/disconnected peer handling, snapshots, events, serialization, replay, locks and simulation code are not altered.

## Isolated verification

Commands from `redalert2/` with the project's Bun dependencies installed:

```sh
bun test src/test/network/LanTerminalBarrier.test.ts src/test/network/LanRelay.test.ts
bun run typecheck:entry
```

The new routine-trace regression against the unmodified base failed its default-quiet assertion: **1,806** routine log calls. This is a count of intercepted diagnostic calls, not console I/O or runtime cost.

The candidate passed **19/19 tests, 3,856 assertions, zero failures**, including configuration parsing, all existing terminal-barrier cases, real local relay authentication/routing controls, and the entry TypeScript check. The new authoritative regression uses independent authored `GameFactory` worlds, genuine player action factories/queues, normal sidebar production, two real `LanMatchSession` and `LanLockstepTurnManager` instances, and the production `ReplayRecorder`, with a deterministic in-memory transport for the trace comparison. Each default/verbose run advances two peers through 301 committed ticks:

| Compared property | Default | Verbose |
|---|---:|---:|
| Routine submit / receive / resolve log calls | 0 / 0 / 0 | 602 / 602 / 602 |
| Committed ticks per peer | 301 | 301 |
| Paid RANGER units per house | 1 | 1 |
| Credits per house after actual payment | 1,900 | 1,900 |
| Normal recorded checkpoint | Tick 300 | Tick 300 |

The peers and modes match resolved batch contents (excluding transport-local receipt timestamps), serialized wire messages, exact action-sent/received and lag events, snapshot sequences, ordinary paid queue action records and player attribution, normal replay checkpoint hashes, and final authoritative world hashes. A default-off three-peer departure control still logs control refresh, received drop details and both surviving peers' resolved drop. Existing terminal tests cover delayed consumption, exact terminal acknowledgements, malformed or mismatched markers, incomplete/future/old frontiers, bounded timeout and actual mid-match departure.

The comparison uses synthetic authored content and no renderer; it does not establish browser/GPU, physical-LAN, native-app, installed-game or competitive-match throughput.

## Future controlled same-speed benchmark

Measure only after the integrated candidate passes the ordinary LAN gates:

1. Use one exact executable/package and its matching relay/source identity in both arms. Import the same independently authorized installation into two independent desktop browser profiles; use the same exact original map, content digest, two-human lobby settings and ordinary reproducible input sequence. Do not distribute game data or relay invitation codes.
2. Hold hardware, browser/version, hardware-acceleration status, both visible window sizes and device pixel ratio, normal graphics preferences (for example Low Models, Off Shadows, 30 FPS), cache settings, credits/starting units and lobby game-speed slider fixed. If slider 5 is selected, it requests 45 ticks/s; do not change it to make one run look faster. Keep both visible side-by-side, not minimised or background tabs.
3. Run a quiet arm with the default `debugLogging=wol` and a verbose arm with `debugLogging=wol,lan-match`; reload/restart both clients after the config change, recreate the match, and verify only that diagnostic config value differs. Use private disposable benchmark copies after verifying the original archive/checksums (or controlled local config serving with identical compiled runtime), not an altered ZIP distributed as byte-identical to the published artifact. Preserve the compiled source and relay identity. Keep normal developer-console-open/closed state constant in both arms.
4. Exclude setup and first-load time. Use equal initial game-tick warm-up and the same fixed committed-tick interval in each arm (or a predeclared 60–120-second wall-clock interval after equivalent warm-up). Observe actual `game.currentTick` and monotonic wall time at boundaries, per-client FPS, browser CPU/GPU, visibility and memory; do not count attempted lockstep turns or force ticks. For a coarse public-UI cross-check, 15 committed ticks advance game time by one simulated second, so `15 × (game-clock delta)/(wall-clock delta)` estimates committed ticks/s. Sample debug/telemetry equally and sparingly, or use a separate equally instrumented diagnostic run.
5. At common normal replay checkpoints compare hashes and attributed input history; reject divergent/incomplete runs. Repeat independent runs with reversed arm order to reduce warm-cache/order effects. Report actual committed ticks/s, FPS and memory separately, median and spread as well as failures and the exact setup. Label software-rendered headless evidence as such and do not extrapolate it to real desktop GPUs or physical LAN.

No wall-clock speed-up is asserted by this source-only qualification.
