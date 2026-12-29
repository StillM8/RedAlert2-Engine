# Canonical ordinary ground movement checkpoint

The actual ordinary `MoveTask` previously restored a path by coordinates but
not its shared references to the `MoveTrait.currentWaypoint`, reservations and
target-line path array. Its current waypoint also lost the own `onBridge`
property when displacement moved across a waypoint. The original authored
radar VAN test at tick 20, replayed and displaced to tick 25, had equal
canonical world/extension payloads but unequal object and complete hashes.
The next waypoint is consumed by object identity; simply replacing it with an
equivalent-coordinate object is insufficient.

The optional v1 `MoveTrait.pathIdentity` persists exact node layer/property
shapes and the shared waypoint-reservation index, resolving real bridges by
stable registered bridge identity on the saved tile. Strict validation checks
all references and alias relationships before applying the trait. Restore
updates the actual occupied-cell set and preserves already-bound objects when
the subsequent extension snapshot repeats the same descriptor. The optional
`locomotorKind` distinguishes explicitly absent locomotion from a bounded
straight Drive, Walk or Mech state. The original typed locomotor and its
Vector2 state are recreated, including after a deliberately displaced engine
has reached rest; no old instance or untyped object graph is used. The terrain
speed fallback participates in the hash and checkpoint, and saved velocity/
target offset vectors retain their runtime types.

An ordinary actual `MoveTask` with the supported ground locomotor stores its
actor identity, exact path and blocked/target-line layer shapes, shared path
array, waypoint index, reserved-node indexes, and planning/cancellation flags.
The registered task factory binds to the already-restored movement trait and
validates before publishing the detached task queue. Other concrete movement
subclasses retain their explicit codecs where present; an unclassified
subclass is no longer silently restored as a plain MoveTask. The existing
walking attack and attack-move state contracts remain separate. A legacy
never-started ordinary move with no calculated path is readable; legacy
in-flight ordinary movement lacking the new identity information is refused.
Only the relevant trait/task queue restore is transactional; this does not
assert an arbitrary corrupt whole-world restore can be rolled back in place.

## Authored gameplay gates

- The original hostile radar VAN receives an ordinary player MOVE at tick 0.
  At tick 20 its world offset is x=5180.945230769231, waypoint index 1. A
  fresh replay displaced to 25 has a different continuous position and
  reservation assignment. Strict restore reproduces immediate complete hash,
  path references and the same actual later route, then a reverse MOVE.
- A separately authored two-house flat map uses actual SpySat provider rules
  so terrain is already known. The ordinary Drive, Walk (non-centered
  infantry subcell), and Mech movers receive real MOVE orders. Boundaries
  at ticks 20, 14 and 20 respectively carry nonempty actual path reservations;
  an independent replay displaced five ticks restores exact full hashes,
  physical offsets, subcells, path and reservation aliases, actual occupancy,
  typed movement state and complete subsequent traces. Drive, Walk and Mech also
  restore after displacing a fresh simulation all the way to tick 100, when
  the unit has completed the route and no locomotor instance remains. All
  reach the actual destination, settle with only the physical cell occupied,
  and execute a further reverse MOVE. Repeated canonical world plus extension
  restoration preserves the same state without duplicate reservations.
- Fifteen malformed ordinary task/actor/path/layer/reference controls and
  eleven malformed movement trait/locomotor controls preserve the live task
  or trait and reject instead of substituting a route. A never-started old
  ordinary move remains readable. Existing range-seeking and attack-move
  checkpoint tests retain their independent contracts.

## Deliberately held gaps

Straight-ground movement only is qualified (no aerial, teleport, curved
steering graph, speculative preview-plan or all-path-modifier claim). The related [infantry idle codec](INFANTRY_IDLE_CHECKPOINT.md) now restores
the previously missing cooldown and transition state when walking infantry
have settled before the rollback. On the original shrouded map a different boundary before
crossing a tile exposes an independent `MapShroudTrait` canonical omission;
movement/object/path and radar state agree, but global hash does not. The
SpySat map is an authored visibility control, not a fix for shroud rollback.
These are distinct follow-on codecs. Nothing here claims stock native save
format, cross-revision lockstep, or complete arbitrary world rollback.

Run from `redalert2/`: `bun test src/test/game/OrdinaryMoveCheckpoint.test.ts`;
`RA2_CHROMIUM=/path/to/chromium bun scripts/check-ordinary-move-checkpoint.ts`.
