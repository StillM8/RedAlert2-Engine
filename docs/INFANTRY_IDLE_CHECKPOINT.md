# Infantry idle checkpoint

An ordinary MOVE of a real authored infantryman exposed a missing state codec.
A new engine that had advanced from the saved active walk (tick 14) to rest
(tick 100) retained its later infantry idle timer on restore. The full hash
was 1461259006 instead of 1988090348, even though the path and coordinates
were identical. Idle is not just cosmetic: entering idle and renewing its
countdown both consume the shared PRNG; authored timid/cow behavior can
initiate scatter. Simply rerolling on load perturbs later gameplay.

World object snapshots now include version 1 of `IdleActionTrait`: the idle
transition latch, the remaining integer countdown (or explicit JSON `null`
for inactive), and the one-tick action flag visible to the renderer.
Validation precedes mutation; restoring doesn't enqueue a task, emit an
action, or advance the PRNG. The simulation fingerprint already included
the timer/latch and is unchanged. The presentation-only flag remains outside
the simulation hash, but is restored and observed independently. An older
snapshot without this optional trait cannot guarantee an exact displaced
idle phase; existing older-reader behavior is not a parity claim.

## Reproduction and scope

- In an authored no-assets skirmish, a normal infantry unit gets its timer
  from actual INI rules (IdleActionFrequency=.02 minutes) with a seeded RNG.
  Checkpoints at tick 1 (new idle), 4 (counting), 13 (zero) and 14 (action
  just emitted) load on a fresh engine that has advanced to tick 35.
  Compare the immediate idle/object/game and PRNG fingerprints and due flag,
  then each subsequent tick. The uninterrupted due ticks are 14, 26, 39 and
  54; after an actual MOVE at 65 the infantryman arrives at (21,22), exits
  the order and resumes idle actions. Reapplying the same snapshot is safe.
- Ordinary MOVE additionally resumes the active, non-centered infantryman
  at tick 14 in a new engine displaced through tick 100, reproducing the
  same position, actual task, path/reservations and both subsequent routes.
- Real Chromium uses two separately opened pages (the original is closed)
  and transfers only a serialized replay/checkpoint. The page uses authored
  gameplay controls and actual game/orders; it is not the retail game UI
  or proof of original native save-file compatibility.
- No claim is made about saving a live autonomous ScatterTask, pending
  rendering animation frames, mixed revisions, or a complete original
  campaign. Maps not yet revealed can still expose an independent
  world-shroud rollback gap, including a tick-0 pre-SpySat boundary.

From redalert2: run bun test src/test/game/IdleActionCheckpoint.test.ts
src/test/game/OrdinaryMoveCheckpoint.test.ts. Run
RA2_CHROMIUM=/path/to/chromium bun scripts/check-idle-action-checkpoint.ts
and scripts/check-ordinary-move-checkpoint.ts for the browser gates.
