# Canonical world radar checkpoint

The world radar simulation has a five-tick scan cadence for moving
RadarJamRadius objects, plus a map of pending/active Lightning Storm outages
that can end with either their own duration or the invoking effect. Those
states were hashed but were omitted from both canonical checkpoint slices.
The existing standalone codec also looked for the effect in the owner's
superweapon inventory, rather than the world's active effect list; the latter
owns the executing effect objects and is shared by all players.

The canonical extension snapshot now has an optional versioned
`radarState` with the exact next scan tick and outage records containing
owner PlayerList index, **global active effect list index**, start/end tick,
relation set, and active latch. The global effect accessors use the same
active-list ordering as the superweapon-effect codec. Capture fails closed
if a live outage has an unresolved owner or executing effect, rather than
silently dropping it. Strict restore validates the shape, signedness,
relation values, uniqueness and positive outage interval, then resolves all
references against the already-prepared superweapon effect restore plan
before any extension mutation. A referenced effect must be a live Lightning
Storm whose planned owner matches the canonical owner index. The radar
restore plan commits after the global superweapon-effect plan; it does not
recompute per-player radar flags or emit synthetic events at restore time.
Existing v1 extension snapshots with no radar field remain readable and
leave the replayed radar state untouched. They do not gain retroactive
precision for deliberately displaced radar ticks. No native save/netcode
format is asserted.

## Author-created gameplay qualification

* A real hostile jammer receives ordinary player MOVE orders. A stationary
  game at tick five is captured, independently replayed, displaced to tick
  ten, then strictly restored. The next scan tick and immediate full hash
  match. Subsequent move orders cross into jam radius (cell 20) with radar
  switching at tick 26; the return movement crosses out (cell 19) and radar
  restores at tick 101. The two cold simulations match all 105 subsequent
  ordered rows, including positions, radar flags, cadence and complete hashes.
* Ordinary player action APIs activate a Blue UnitDelivery effect, a Blue
  Lightning Storm and an Amber Lightning Storm. The active and pending
  radar outages at tick ten bind to global effect indexes one and two
  (not the earlier UnitDelivery). Displacing a fresh replay to tick 15
  makes both outages active; strict restore reproduces the first boundary
  immediately, including full hash and serialized world and extension state.
  Later the first storm's effect deactivates before its advertised outage
  end, the other's own outage expires, and prior completed effects cause the
  surviving bound index to shift from two to one to zero. Fresh displaced
  restore at tick 22 matches both this reindexing path and the final empty
  outage map. 33 and 21 complete subsequent state rows match in the two
  independent checkpoint comparisons.
* Invalid version/deadline/relations/intervals, duplicate outages, wrong
  owners, invalid or wrong-kind global references, finished effects, missing
  effect plans and stale live effect sets are rejected before any extension
  state changes. A direct legacy-reader control omits the optional radar
  field and confirms the live radar state is left intact.
* The established authored mixed installed-upgrade and Phobos powered-armor
  checkpoint previously tolerated a single RadarTrait hash mismatch after
  deliberate five-tick displacement. The targeted unit and browser gates
  now require immediate whole-game hash equality plus the complete idle and
  recovery trace, with no trait exception.

One different limitation surfaced during these controls: deliberately
displacing an **in-flight** ordinary jammer MoveTask from tick 20 to tick 25
and restoring it produced byte-equal canonical world/extension snapshots,
identical radar hash/deadline/flags and correct next jam transition, but the
VAN object's hash still differed. Its separate movement-state discrepancy
is outside this radar change and is not hidden by an equality exception.
The full-hash moving-jammer scenario therefore restores before the move,
then exercises real movement and scans after restore.

From redalert2/: `bun test src/test/game/RadarCheckpoint.test.ts` and
`RA2_CHROMIUM=/path/to/chromium bun scripts/check-radar-checkpoint.ts`.
The mixed regression is also exercised by
`src/test/game/AresUpgradeSuperWeaponSkirmish.test.ts` and
`scripts/qualify-ares-upgrade-superweapons.ts`.
