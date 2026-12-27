# NPatch Extended #169 B30: ownership at sabotage contact

This integration recovers the pre-contact behavior from candidate `047bcfc` on the exact Batch 31 source tree `a12c5b8`. It implements the [manual's B30 entry](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) for the fictional game order, not a native executable comparison.

An ordinary sabotage or targeted attack-move starts while a building is an enemy. When the actor reaches it, the exact Extended #169 profile checks the building's **current** house and alliance. A friendly building is not charged. The actor returns outside, alive and able to follow a later move. The check is repeated after the entry-event callback before applying the effect. An order issued as explicit force retains its original intent; the bridge/cab-hut exception, already placed effects and unprofiled orders are unchanged. A change to another hostile house is not, by itself, a reason to abort.

## Reproducing

From `redalert2/` with the matching lockfile and Bun 1.3.10:

- `bun test ./src/test/game/NpatchSabotageOwnershipIncoming.test.ts ./src/test/compatibility/NpatchSabotageOwnershipPolicy.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun run scripts/qualify-npatch-sabotage-ownership-incoming.ts`

The identical tests on the exact unmodified tree passed 16 and failed 5: engineer capture to the same house, occupation of a neutral building, targeted attack-move before capture, transfer to a third allied house, and the bounded policy test. There was no equivalent sabotage fix already on Batch 31.

The synthetic game scenarios exercise ordinary selection, order queue and movement, untouched enemy targets, early target destruction, transfer to an allied or hostile third house, ordinary non-sabotage attack, and explicit force before/after ownership change. Engineer capture and garrison are achieved by queued unit orders; the extra transfers and removal use simulation owner-change/destruction calls during the approach. Assertions cover actor HP, ownership/consumption and a subsequent queued move; building HP and attributed destruction, occupant survival, and timing relative to contact. Profile-off controls pin prior behavior rather than claiming native stock equivalence.

The active entry/return task still has no restore codec. Strict restore must explicitly reject it without state/hash mutation; its #169-only descriptor identifies the original target and force flag. No full save/load, native comparison, public multiplayer or licensed content qualification is claimed.
