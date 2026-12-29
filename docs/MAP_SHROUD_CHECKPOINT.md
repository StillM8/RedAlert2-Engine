# Per-house map visibility at a checkpoint

A player ordered a scout from (19,22) to (31,24) in the authored two-house
skirmish. At tick 20 its house had explored 270 cells. A separate game played
the saved command prefix and advanced to tick 190 (478 cells). Restoring the
earlier save put the scout back, but kept all 478 explored cells. The old
world snapshot supplied a trait collection to a helper expecting an owner
with a trait collection, so it never saved the shroud.

The world checkpoint now opts in the existing per-house shroud codec only.
Radar and other world systems with separate codecs are not implicitly saved
twice. All houses retain explored tiles/flags, temporary reveals, pending
invalidations and the shroud trait's discovery bookkeeping. The unlimited
elevation for pending reveals is saved explicitly (JSON cannot encode
Infinity). Immutable terrain elevations come from the same map or a current
view of it; the checkpoint must match that map's size and padding.

Decode and resolve into detached candidate views first. Once ready, keep
existing view instances and their subscriptions, adopt the saved state, and
request one full redraw without changing the simulation's pending update
bit. A visibility reference to an already destroyed object need not survive
capture. There is no rewind of unrelated renderer animation or audio.

## Reproduce

From redalert2, run `bun test ./src/test/game/MapShroudCheckpoint.test.ts`.
The scoped cases compare whole-game and shroud fingerprints, Blue and Amber
visibility, a live view refresh and 170 subsequent ticks of real movement.
Separate targeted cases cover terrain-height-clipped reveals, pending
temporary and unbounded rectangular reveals, and rejecting bad references
or geometry. Pre-fix saves with no shroud entry remain readable; they
cannot undo visibility accumulated after the checkpoint.
The authored cold-browser gate is `bun scripts/check-map-shroud-checkpoint.ts`
with RA2_CHROMIUM pointing to Chromium. The original input data, retail save
format, other world traits, live crossplay and complete mod playthroughs are
not qualified by these cases.
