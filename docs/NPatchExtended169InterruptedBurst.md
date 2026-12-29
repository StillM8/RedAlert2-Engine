# NPatch Extended #169 B54: interrupted ordinary multi-shot attack

LH_Mouse's [Extended #169 manual, section 3 item 54](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes an indefinite firing/running defect after a multi-shot unit loses its target due to its owner's Stop command or actual target destruction. B70 qualifies the existing ordinary grounded gameplay path in stock and Extended #169 without any runtime, rule, profile, or checkpoint changes.

The independently authored `GameFactory` skirmish spawns a Blue BURSTER as either an ordinary controllable ground vehicle or infantry, a separate Blue FINISHER, and two ordinary hostile Amber vehicles MARKER and OTHER. BURSTER's fictional primary game effect is authored `Burst=5`, `ROF=30`, explicit ordinary burst delays 10/9/8/7, 10 damage and an instant direct impact. It has no passive acquisition or retaliation, alternate effect, special burst profile, or active aircraft/transport state. In fresh actual games, a normal Attack order on MARKER enters the `ActionsApi` queue. All player selection/order actions round-trip through the real action factory and are recorded by `SoloPlayTurnManager` with the actual issuing house, IDs, target coordinates and ordinary wire order types.

At tick 35 and 45 two genuine fire events and corresponding impacts occur. The live state sampled at tick 46 is actually `JustFired`, firing=true, MARKER as current target, `AttackTask`, with three remaining shots, index 1, and eight cooldown ticks. Canonical command selection contains the owned BURSTER. The fixture never sets a burst count, rewrites a target/task, damages an object directly, or teleports a source.

Five independent scenarios start from this real partial burst:

| Scenario | Actual input/action | Old-target emitted shots and result |
|---|---|---|
| Owner Stop | Actual targetless Stop on BURSTER, recorded at tick 46 | Only ticks 35/45; target survives HP 980; next sampled tick 47 clears current target, firing flag and remaining burst, fully idle at 48. |
| Target destroyed by remaining burst | Continue attacking actual authored 25-HP hostile target | Three shots at 35/45/54; actual lethal event 54, two shots still pending at following sample 55, fully idle at 56. |
| Target destroyed by other unit | Actual recorded FINISHER Attack on MARKER at 46; independent 60-damage impact at 49 | Only BURSTER ticks 35/45; FINISHER's real lethal event 49 on target, three BURSTER shots still pending at sample 50, fully idle at 51. |
| Uninterrupted | No input during live burst | Two full bursts at 35/45/54/62/69 and 99/109/118/126/133, MARKER HP 900, normal active AttackTask. Real owner Stop issued at 147, fully idle at 149. |
| Stop on other owned unit | Actual recorded Stop on FINISHER, not BURSTER, at 46 | Same two complete ongoing BURSTER bursts and HP 900. Genuine full owner Stop at 147 ends the later control. |

The three actual interrupted cases remain settled through 100 further turns, greater than several ordinary burst and full-reload intervals: no added old-target shot or impact, no firing flag, no AttackTask, no current target and no remaining burst. The destroyed target's real destruction event identifies the actual killer and the target is unspawned, not just deemed an invalid target by a mock. The ordinary owner Stop leaves the still-live enemy unchanged; another unit's Stop does not accidentally stop the real BURSTER.

All five cases then execute real ordinary Move to (22,24) from (22,22). The source traverses the normal movement route, without continued firing or phantom burst state, and settles at the destination. A real fresh Attack orders BURSTER to the other untouched enemy. It fires five actual shots at precisely the normal burst offsets, starting with four shots remaining/index 0, going to three/two/one, then zero remaining/index reset, and OTHER goes 1,000→950 HP. Finally another genuine owner Stop settles the source, followed by 70 silent/idle turns. The entire recorded history, actual cooldown/index transitions, event ticks, impact damage, source and target HP, movement and task state are asserted.

This follows the existing `AttackTask.onEnd` behavior: it clears current attack target and firing state and resets a residual burst; the valid normal attack path retains ordinary cooldown and full-burst cadence. No edition-specific runtime change is justified by these scenarios. Both stock and #169 pass.

Twenty focused groups cover all five conditions in both ordinary source classes and both profiles, repeated in fresh games and compared across complete tick projections and game/PRNG hashes. The offline Chromium fixture runs forty independent authored games and compares 6,102 matching complete tick projections and hashes, rejecting all external resource requests, sockets, console errors and page errors.

From `redalert2`:

- `bun test src/test/game/NpatchInterruptedBurst.test.ts src/test/game/NpatchExtended169BurstRof.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-interrupted-burst.ts`

Qualified scope is a direct ordinary grounded, map-authored five-shot attack with actual accepted owner Stop or real target removal during the burst, ordinary subsequent movement and reacquisition of an eligible new target. Airborne, special weapon/effect, transport, gattling and other authored burst-timing modes, disconnected or foreign order sources, arbitrary active checkpoint restoration, native client behavior and owned-content parity are not established by this evidence. No protected game assets, art, music, audio, native executable or live services were loaded.
