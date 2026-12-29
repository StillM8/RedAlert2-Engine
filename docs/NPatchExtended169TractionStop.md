# NPatch Extended #169 B74: interrupt a live suspended target with Stop

LH_Mouse's [Extended #169 manual, section 3 item 74](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) specifies dropping the levitated unit when a Magnetron with `CanPassiveAquire=yes` receives Stop. This is a scoped fictional game correction to the existing logical suspension state (not native physical lift or movement physics). B63's [B75 visual-link proof](NPatchExtended169TractionLink.md) deliberately authored `CanPassiveAquire=no`; those original 40-tick holds remain unchanged.

## Actual defect and correction

In the same asset-free skirmish, the registered LIFTER has a sole ordinary primary `IsMagBeam=yes` / `IsLocomotor=yes` combination, passive acquisition enabled, and one authentic hostile CARGO victim. Both are live ordinary ground vehicles. Initial real contact (manual Attack at tick 25 or genuine passive acquisition with a target threat declaration) creates the existing active 40-tick hold and disables movement/attack. At this point the wave has already expired from the world and the B75 link is present. The player selects the actual lifter, then either invokes the real S key binding through CombatantUi/KeyboardHandler or submits the genuine serialized SelectUnits + Stop action through the solo turn queue. No trait is manually activated, timed or released by the fixture.

| Route | Acquired | Baseline release | Corrected release | Corrected target movement reaches [28,23] |
|---|---:|---:|---:|---:|
| Manual attack, S or wire Stop | 29 | 69 | 30 | 54 |
| Passive acquisition, S or wire Stop | 5 | 45 | 6 | 30 |

Baseline red cases verify the actual held victim remained disabled with 39 ticks outstanding after the accepted Stop. The candidate releases it on that Stop turn: the hold is zero, current lifter absent, both disabled flags removed via the existing logic, and the old release damage (200→170 HP) applies immediately exactly once. The hostile owner's later actual Move order reaches the independently authored destination. The source and target's sampled altitude was zero; no lift, displacement or physics formula is introduced.

The implementation is limited to `StopOrder.onAdd` and `MagnetizedTrait.releaseFromNpatchStop`. Only an unqueued accepted Stop in #169 by a human-controlled ordinary passive-enabled ground source with the qualifying uncomplicated primary and exactly one current live eligible ground victim is handled. A source with a live projectile, multiple holds, secondary/elite or other compound style, or an unsupported endpoint remains on the old path. The trait verifies the exact bound game, victim, lifter and active state, zeros the timer and uses the existing release method. Existing suppression checks (offline operator/robot), damage attribution, movement/order processing, expiry and UI presentation remain in their original paths. This changes simulation on the accepted Stop boundary, so a new edition-scoped simulation/profile marker is needed. No new task/trait fields, snapshot codec or restore validation are introduced: the same version-1 active/holdTicks/lifterId schema and natural terminal state are used. Restoring a stored order does not call the order's new-command onAdd path. Active/opaque-state checkpoints are not newly qualified.

## Preserved controls

Stock with passive enabled, #169 with passive disabled, non-MagBeam IsLocomotor, ordinary Move instead of Stop, Stop of a different actual unit, local queued Stop, secondary-armed source and uninterrupted passive acquisition all preserve the old 40-tick hold. The queued control uses a genuine local OrderUnitsAction with queue=true (targetless legacy Stop serialization does not encode that flag; no wire-queued parity claim). The secondary-armed control acquires the hold through its real primary but remains outside the narrow interruption path. All prior 11 B75 authored cases still run with their original passive-disabled fixture and expectations. The existing normal rendering link disappears on actual release without a separate FX workaround.

Bun regression runs the shipping simulation/selection/command path, and Chromium runs the genuine S DOM keyboard binding and actual synthetic 8×8 SHP renderables, RenderableManager, WorldScene and Three/WebGL framebuffer. On the corrected manual and passive holds the real cyan link has 150 pixels in the held frame and zero from the immediate release tick, with precisely one geometry and material lifetime. Every engine trace is checked against an independently repeated no-render match, and manual/passive key and wire trace pairs match. The controls preserve their original visual behavior. No protected art, music, audio playback, original native binaries, external requests or live game services.

From `redalert2`:

- `bun test --timeout 60000 src/test/game/NpatchTractionStop.test.ts src/test/game/NpatchTraction.test.ts src/test/compatibility/AresWaveLifecycle.test.ts src/test/compatibility/AresDocumentedBugfixes.test.ts src/test/compatibility/AresOperator.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-traction-stop.ts`

No claim about native physical lift/drop height, arbitrary rapidly refreshing or in-flight beams, multiple victims, complex source/target paths, AI, high bridges, aircraft, naval units, cloak/submerged cases, active save parity or live network/native parity. This is a bounded correction to the current logical suspension model.
