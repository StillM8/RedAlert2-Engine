# NPatch Extended #169 B32: captured Tech Machine Shop aircraft repair

LH_Mouse's [Extended #169 manual, section 3 item 32](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) permits Tech Machine Shop repair of aircraft which do not have `MissileSpawn=yes`. This is passive house-wide self-healing, **not** docking at a service depot or paying for repair. The [Mental Omega developers' technical-structure description](https://www.mentalomega.com/index.php?page=tech_structures) independently explains the automatic owner-wide repair after capture. The [Phobos v0.4.0.2 developers' actual ApplyGainedSelfHeal implementation](https://github.com/Phobos-developers/Phobos/blob/v0.4.0.2/src/Ext/Techno/Body.Update.cpp#L1097-L1145) corroborates the underlying owner-grant count, `SelfHealUnitAmount`, global-frame pulse at `SelfHealUnitFrames`, and clamping at full health. That source uses a default no-heal classification for AircraftTypes; it is cadence and isolation evidence, not a claim that Phobos implements #169 B32.

## Actual defect

In the unchanged B65 engine the existing AresSelfHealGrantTrait processes its garrison occupants only; no house-wide Tech Machine Shop aircraft path is present. The independently authored runtime fixture has a neutral passive-origin, TechLevel=-1, Ready capturable WORKSHOP, `NeedsEngineer=yes`, `UnitsGainSelfHeal=1`, and explicit `SelfHealUnitFrames=7`, `SelfHealUnitAmount=7`. It has neither garrison nor repair/reload dock. The actual UnitSelectionHandler/DefaultActionHandler pointer route invokes Capture with a real engineer and round-trips its SelectUnits/Capture actions through the turn queue. The building capture event occurs at tick 50, the owner is Blue at tick 51 and the actual engineer is consumed. The independent non-missile damaged AircraftType is in flight remotely at y=256, not docked or receiving its own SelfHealing, and continues from [28,22] to [31,20]. Before capture no aircraft repairs occur. The exact B65 baseline has no expected air repair pulses even when the valid passive-origin grant is held, and both positive tests fail only on the missing healing/cap result. Nine negative/strict controls pass.

## Correction and behavior

Only `AresSelfHealGrantTrait.ts` changes. The new #169-only branch recognizes a proven originally neutral multiplayer-passive Ready tech provider now owned by a live combatant, with the exact ordinary capture-building flags and explicit numeric one-unit grant. Multiple live eligible unit-grant providers disable the new branch; no stacking/default values are inferred. Both native amount and interval must be explicitly authored positive integers. The branch reads the existing rules and existing global simulation tick, not a new mutable timer. It heals ordinary spawned-in-world, independent, non-missile AircraftTypes of the current exact owner, not an allied/enemy house, and refuses garrison/limbo, docking, spawned-child, special self-heal and other unqualified aircraft contexts. The existing Ares garrison grant path, ground/infantry behavior, ordinary paid depot repair, and stock profile behavior are unmodified. This changes simulation and requires the edition-scoped profile marker.

| Event | Actual ordinary case |
|---|---|
| Before capture tick 30 | wounded aircraft 100/200 HP, y=256; neutral provider; both balances 1000 |
| Actual engineer capture tick 50 | owner Blue, no immediate arbitrary pulse |
| Global pulse ticks 56, 63, 70, 77 | HP 107, 114, 121, 128, each on the distant in-flight aircraft |
| Actual hostile shot and provider destruction tick 83 | last healed HP remains 128 |
| Subsequent 35 ticks, ending tick 119 | no further healing; both balances still 1000 |

The near-full aircraft (195 HP) reaches exactly 200 on tick 56, with no later health events. An actual map-authored wounded `Spawned=yes, MissileSpawn=yes` AircraftType has its real MissileSpawnTrait, remains at 100 HP, and is not presented as a launched missile test. The wounded ground vehicle and hostile aircraft remain 100 HP. Stock, neutral/unowned, explicit no-grant, zero amount, fractional frames, missing amount/frames and two live unit-grant providers remain unchanged. The two-provider case includes an actual Blue map-origin provider and the neutral-captured provider together; later destroying the captured one leaves the original combatant-origin building outside the scoped repair path. No paid debit or simulated dock transfer is introduced.

The existing strict snapshot code is not changed. Direct strict cold restore of this actual fixture at tick 57 while in flight and tick 119 after provider loss rejects in both the baseline and candidate with the same unresolved object 4 ownership error (the consumed engineer row), without mutating the fresh target world. This is a retained existing strict rejection, not a new active-state or settled-save qualification. The pulse adds no trait serializer/state hash, and the existing current tick, ownership, provenance and object health remain the underlying state.

Verified final 11 focused tests, 284 assertions; baseline 2 red/9 green; wider production-identical neighbor suite 58 tests, 5,519 assertions including ordinary paid depot checkpoint and Ares self-healing cadence/caps. Offline Chromium runs the actual shipping rules/trait/selection/turn path on independent authored matches in 10 cases; 1,164 complete repeated tick descriptors match, plus both pre-existing strict atomic rejections. All content is synthetic, with zero external resources, sockets or page errors. No original game art, music, audio, native binary, or service access.

From `redalert2`:

- `bun test src/test/game/NpatchTechAircraftHeal.test.ts src/test/game/AresSelfHealingCadence.test.ts src/test/game/AresSelfHealingPercent.test.ts src/test/game/OrdinaryPaidDepotRepairCheckpoint.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-tech-aircraft-heal.ts`

Exact ordinary independent airborne AircraftTypes, explicit one live passive-origin tech grant and tested capture/loss are qualified. Native/retail aircraft repair parity, defaults and multi-grant stacking, actual launched missile lifetime, eligible non-missile carrier spawn/parked dock paths, combined custom self-heal precedence and the engine's independently missing broader stock house-wide ground/infantry grant implementation remain unqualified.
