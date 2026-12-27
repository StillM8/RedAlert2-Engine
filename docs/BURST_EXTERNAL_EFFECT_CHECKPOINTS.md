# ROF burst, timed external effect and precise projectile checkpoints

An independently authored infantry unit uses the selected Extended #169 `UseROFAsBurstDelays` rule for an ordinary five-round burst. Each ordinary impact refreshes the same Phobos timed external armor effect, expires after 16 ticks without renewal, and reduces the target's HP by 20. The test stores the binary checkpoint with four rounds left, then starts a fresh game/page and compares 83 individual continuation records including health, exact effect duration, selected weapon/burst/recharge state, live order, object identities, and whole-game hash. Each shot is separated by the authored 12-tick ROF, and the saved cooldown immediately after the first processed tick is 11. No further order is issued after loading.

The precise projectile intentionally authors an NPatch local scatter radius without enabling either `Inaccurate` or `FlakScatter`. A separate identical seeded run omits that local value and produces the same complete state and firing trace; actual inaccurate/flak independent dual-projectile and arcing controls are covered by the scoped F11 scatter tests. These prove bounded engine behavior, not native interoperability of arbitrary combined extension binaries.

The profile regression also verifies the exact appended CRC marker bytes for opted-in NPatch v13, Phobos named effects v4, independent include and inheritance switches, and integer variables v2, preserving stock and unsupported-family opt-out. CRC is a compatibility fingerprint, not cryptographic or native-state parity evidence.

From `redalert2/`: `bun test src/test/game/BurstEffectCheckpoint.test.ts src/test/compatibility/ExtensionProfileHashMarkers.test.ts`; `RA2_CHROMIUM=/path/to/chromium bun scripts/check-burst-effect-checkpoint.ts`.

A second authored scenario enables #169 `UseAlternateFLH` and the same ROF-delay
burst and precise projectile. It saves after four actual laser projectiles
(`burstIndex=3`, one shot remains), while the enemy retains one active timed
armor effect. On a fresh replay-backed strict checkpoint, the emitted projectile
IDs, actual world positions, facing, owner position, target, HP, weapon phase,
active effect and whole-game hash continue without a new order. An independently
computed rotated barrel-offset oracle checks every actual emission; the first
five positions differ and the renewed burst starts at the first again. Sixty
subsequent simulation records and actual origins match both the cold and
precision-radius-omitted controls; shots keep the 12-tick gap. This is separate
from the authored GPU laser-origin gate in `NPatchExtended169AlternateFlh.md`,
not original artwork or native parity.
