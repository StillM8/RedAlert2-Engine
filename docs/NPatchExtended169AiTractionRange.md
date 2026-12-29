# NPatch Extended #169 B85: AI logical traction range guard

**Evidence only; scoped fictional game range mechanic.** The pinned
[maintainer's #169 manual, section 3 item 85](https://ppmforums.com/topic-29537/npatch-extended-finally-released/)
describes removing the AI Magnetron's ability to produce a long
magnetic beam from an out-of-range target; see the
[NPatch audit B85](NPatchExtended169Audit.json). The exact combined
B70 source already checks ordinary eligible weapon range for the
actual autonomous acquisition/emission path in these authored worlds.
No runtime, weapon targeting/AI, effect lifecycle, simulation marker,
or state codec changes. This qualifies simulation emission and
logical hold/refresh, not original beam dimensions, optics, native
timing, or physical lift.

## Actual AI and ordinary idle range

The actual GameFactory creates a real Brutal AI house with the
ordinary BuiltInBotAdapter, a base, and an authored virtual LIFTER
(ground vehicle ID3) with primary DRAWWAVE, IsMagBeam=yes,
IsLocomotor=yes warhead, ordinary Range=4, and passive acquisition
enabled. The human player Blue owns ground vehicle CARGO (ID4,
Strength200). The AI is the genuine source and no player gives it
an attack/move order. The fixture's source is a support-only unit
(`IsSelectableCombatant=no`), independent of strategic mission
recruitment. All genuine player inputs are moves of the human
target through the normal ActionsApi/SoloPlayTurnManager.

Eligibility is the actual engine `RangeHelper.isInWeaponRange`
predicate sampled both during ordinary emission and on each
simulation tick; tile-coordinate distance alone is not the oracle.
Only actual WeaponFire events and the actual spawned/unspawned
projectile IDs are counted as emissions. The ordinary IsLocomotor
route does not emit a conventional WarheadDetonate event: the
real projectile instead refreshes the target's logical
MagnetizedTrait. Each actual eligible hold is verified through the
real target's existing source ID, duration, movement/attack
disabled flags, HP and release.

| Event or settled tick | Actual result, idle hold-ground control |
| --- | --- |
| Start through tick12 | Source20,22, target27,22; outside exact range, no acquisition/emission/hold |
| Move command12 | Human target moves toward23,22 |
| Settled tick49 | Target cell24,22 but fractional position still outside exact range; no emission |
| Actual first emission52 / settled53 | Exact range becomes valid; AI selects ID4 and emits actual projectile7, which unspawns at52. Logical hold begins at40 frames |
| Settled tick55 | Previously committed target movement completes to23,22; actual hold remains active, no physical lift (both endpoint elevations zero) |
| Settled ticks53–92 | Real hold countdown, both target movement and attack disabled |
| Settled tick93 | Natural expiry, HP200→170 via existing release policy, both disable flags clear |
| Real move command93 | Player actually moves released target toward27,22 |
| Settled ticks119→120 | Real target leaves exact range while source still selected at119; AI task/target clears at120; no further emission |
| Settled ticks136–231 | Actual target outside at27,22; no new hold or shots even after weapon cooldown completes |
| Real move command231 | Target genuinely returns toward23,22; AI again checks ordinary range |
| Actual second emission272 / settled273 | In-range actual second projectile8 and same source/target, new logical hold40 |
| Settled tick313 | Real natural expiry, HP170→140, movement/attack restored |
| Settled tick376 | Target physically outside at27,22 after new move; no extra emission or hold, source stationary and target/task clear |

The long authored ROF90 makes the ordinary 40-frame logical hold
expire and permits genuine player departure before a new shot.
No claim is made that this cooldown matches the original game or
that an existing logical hold must release instantly if its source
ever moves out of range.

## Actual guard-area target selected while out of weapon range

A distinct authored source uses DefaultToGuardArea=yes and
GuardRange=6. The ordinary guard-area task can select an eligible
potential target and **approach** from outside actual weapon
range. This is not permission to emit at that distance.

- From settled tick1 through41 the real AI AttackTask targets
  ID4 and uses its actual MoveInWeaponRangeTask. The source
  approaches across actual cells20→23, but every sampled tick
  through41 is outside exact weapon range. No emission or hold
  occurs. Actual first emission tick41 occurs only after the
  source moves into eligible range inside that game tick.
  Settled42 records the real logical hold with the existing40
  frames.
- The hold naturally releases at settled82. The human target
  now really moves toward31,22; at settled83 it is outside the
  precise range but still the AI's selected target. The ordinary
  guard task follows toward27,22. **All** settled ticks83–157
  remain out of weapon range with no newly emitted projectile,
  no new hold, and the same live selected target. Actual second
  emission happens at tick157 only when the actual range check
  becomes true inside that tick. The settled158 state has a
  fresh 40-frame logical hold, which naturally expires at198.
  The final target HP is140.

Thus even a real AI task with a still-selected out-of-range
target does not emit the fictional traction effect until
the actual range is regained. Merely retaining selection or
starting an approach is not an out-of-range shot.

## In-range refresh and independent controls

- With authored ROF20 the initially eligible shot at52 begins
  an actual hold. Real subsequent emissions at73,93,113,133,
  153,173,193 all occur at valid range and refresh the same
  live source/target relation. A real human attempted retreat
  at53 while movement is disabled is **not** an actual
  out-of-range departure: previously committed movement completes
  to23,22 and the target remains in range. There is no damage
  from expiry because the hold stays active through settled200.
  This tests actual valid refresh, not an asserted instant
  release or target movement through disabled state. The
  ordinary stock control matches.
- The stationary target that never enters range receives no
  target/task, emission or hold through tick200. Explicit
  CanPassiveAquire=no remains effective when genuine target
  movement enters range; the target is not acquired or held.
- With the same ordinary source and IsLocomotor=no, the actual
  in-range projectile has a genuine ordinary detonation and
  HP200→199, no logical magnetized hold/disable. The target
  moves physically back outside and receives no extra shot.
- With IsMagBeam=no and IsLocomotor=yes the same existing
  logical hold still applies, and the identical entry, natural
  expiry, real departure and reentry sequence succeeds. This
  keeps the independently existing logical effect distinct
  from magnetic presentation style. Stock in the original
  mag-beam long-cooldown case preserves the same behavior.

## Evidence and limits

Nine exact independently repeated worlds on the unchanged B70
source pass 9/9 focused tests (292 assertions). Across those
worlds **all 25 actual projectile emissions** occur only at the
engine's eligible weapon range, each with the exact actual
source/target identity and immediate unspawn after its contact.
Every world independently repeats from its same authored seed,
matching all **2,348 paired authoritative ticks**, including
world/PRNG hashes, actual positions/altitude, task and movement
child state, target selection, cooldown, hold/disable/HP, credits,
actual event and emitted-projectile histories. Offline
Chromium 147.0.7727.0 passes 9/9 with the same actual skirmish game and AI code
and rejects external requests, WebSockets, page and console errors.

The [B74 ordinary human Stop release](NPatchExtended169TractionStop.md)
and [B75 persistent logical link presentation](NPatchExtended169TractionLink.md)
remain separate existing qualifications, untouched. Scope here
is ordinary passive/guard-acquiring AI-owned ground vehicle
with one uncomplicated authored primary and ordinary ground
targets in synthetic terrain. No weapon-realism claim, original
art/visual beam geometry, physics, native timing, other source/
target classes, strategic squad/path targeting, general
instantaneous release policy, active checkpoint restoration,
or live multiplayer is qualified. No original artwork,
protected audio/music, native binaries or live services accessed.

Commands from `redalert2`:

- `RA2_AI_TRACTION_TRACE=yes bun test --timeout 60000 src/test/game/NpatchAiTractionRange.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-ai-traction-range.ts`
