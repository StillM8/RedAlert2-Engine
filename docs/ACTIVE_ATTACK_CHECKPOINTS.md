# Restoring active game attacks

The engine's own binary replay/save can now resume a queued, in-range `AttackTask` rather than rejecting it as unclassified or losing the player's order. A save records the equipped weapon's slot, definition, and host ID; actual weapon cooldown, burst index, muzzle and remaining rounds live on the equipped `Weapon` as before. Rebind tasks **after** restoring traits that can replace those instances. Object/cell target, explicit ground/bridge choice, pending retarget, original owner, options, range/timing latches, fallback positions, and the concrete child task tree are retained. The same registered task reader serves a separate opportunity-fire task held by the attack trait.

This is not native Westwood `.sav` support. Old incomplete saves cannot reconstruct an unknown live task. Unsupported subclasses, noncanonical/proxy weapons, unresolved object IDs and unknown child types remain errors rather than silently becoming a generic attack or ordinary move. In particular, flying range-seeking/strafe children, speculative route plans, and AttackMoveTargetTask are explicitly refused. The distinct ground cell order is covered below. A switch of active weapon definitions between save/load is not permitted. Task hashes are richer than on older engine revisions; mixed revisions and stock network sessions are not certified by this change.

**Evidence:** synthetic ordinary player Attack order, first round of a three-round burst from an explicitly selected secondary weapon; already-damaged target 189 HP, two rounds pending. Close Chromium, load the saved match into a fresh page, and issue no further command. All 95 per-tick records (IDs, HP, slot, cooldown, burst index, and whole-game hash) match uninterrupted play with eight further hits. Separate strict tests cover ground-only targeting, pending retarget, binding an opportunity-fire task to the fresh world's weapon instance, malformed slot/owner/latch and unregistered children, and leaving a live order queue intact on rejection. This uses engine fixtures with no proprietary assets, network games or native parity claim.

From `redalert2/`: `bun test src/test/game/ActiveAttackCheckpoint.test.ts src/test/game/TaskStateRegistry.test.ts src/test/game/UnitOrderStateCodec.test.ts` and `RA2_CHROMIUM=/path/to/chromium bun scripts/check-active-attack-checkpoint.ts`.

## Combined shield and ammunition behavior

The combined authored checkpoint gate also saves during a real Phobos light-shield damage burst using an Ares weapon-local ammo cost. The same attack order spends the remaining rounds, breaks the shield, selects the zero-cost steel-hull fallback, then reloads without returning to the incompatible shield-only weapon. A fresh game/page restores from the binary checkpoint and compares 145 individual ticks including the actual shield and hull HP, ammo and reload state, both weapons and burst state, live task/equipped slot, and full simulation hash. No new order is issued to the restored unit. This is a bounded authored in-range scenario, not proof of arbitrary native extension or moving-target parity.

From `redalert2/`: `bun test src/test/game/HybridAttackCheckpoint.test.ts`; `RA2_CHROMIUM=/path/to/chromium bun scripts/check-hybrid-attack-checkpoint.ts`.

## Ground approach before the first shot

The concrete ground `MoveInWeaponRangeTask` preserves the equipped slot and chase target, actual route and bridge layers, current waypoint and tile reservations. Path nodes used by movement, queue and preview retain their identity, even when both the world and extension checkpoint blocks restore movement. Unknown map cells, weapons and object IDs are refused.

An authored infantry player order starts eight cells from a building with a range of two. Cold checkpoints at ticks 1, 9 and 33 match the uninterrupted game through tick 150. A separate Chromium page reload at tick 9 restores the occupied waypoint (15,22); all 145 subsequent positions, waypoints, reservations, IDs, hit points, weapon phases and engine hashes match. The first hit lands at tick 135. These are engine-local ground movement results, not proof of stock save, air, naval or bridge gameplay parity.

From `redalert2/`: `bun test src/test/game/WalkingAttackCheckpoint.test.ts`; `RA2_CHROMIUM=/path/to/chromium bun scripts/check-walking-attack-checkpoint.ts`.

## Attack-move to a cell

A ground attack-move is not an ordinary move. Older engine checkpoints could label the route `move`, then walk past hostile units after loading. Such legacy descriptors with `isAttackMove=true` are explicitly refused: they did not store the encounter/first-waypoint latches. Newly saved routes use an independent `attack-move` descriptor, scoped to the unit, tracking encounter state, target-line selection and path bindings. It may contain a real passive `AttackTask` child. Flying and object-directed attack-move have not been qualified.

In an authored mission a player orders a move to cell (28,23), **not** an attack on an object. At tick 134 the unit acquires a hostile building, hits at 135, 139 and 144 and resumes the original journey, finishing its order at 285. Before the fix the cold-loaded unit walked past and left the building at 33 HP. The regression test restores at 9 (before acquisition), 136 (mid-burst), and 154 (after encounter), comparing each tick through 288 with no new commands. A fresh-page Chromium fixture tests the first two boundaries independently.

From `redalert2/`: `bun test src/test/game/AttackMoveCheckpoint.test.ts` and `RA2_CHROMIUM=/path/to/chromium bun scripts/check-attack-move-checkpoint.ts`.

### After a lethal ordinary shot

A player-controlled infantry order can be saved on the tick a building was
destroyed. The target is no longer in the world roster, yet the attack trait,
current order and target line still refer to it until the next tick. Treating
that reference as a ground order or allowing arbitrary unresolved IDs changes
intent. When both recorded owners agree on this precise terminal state, the
reader reconstructs a single detached, destroyed reference without spawning
anything or consuming the world's next ID. A promotion can rebuild the
equipped slot on that same tick: its pre-promotion instance is preserved on
the task, not installed on the unit. No STOP order or idle tick is required.

Run `bun test ./src/test/game/PostShotCheckpoint.test.ts` and
`bun scripts/check-post-shot-checkpoint.ts` in `redalert2/`. The scenarios
use two ordinary infantry, two buildings and no extension or external data.
This does not reconstruct unsupported victims, nonlethal limbo, replacements,
aircraft, passenger/proxy weapons, opportunity fire or arbitrary missing IDs.
Older saves without explicit terminal records still fail closed.
