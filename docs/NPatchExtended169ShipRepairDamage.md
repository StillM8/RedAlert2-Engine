# NPatch Extended #169 B08: shipyard repair vulnerability

**Evidence only, scoped ordinary direct and indirect impact behavior.**
The pinned [NPatch #169 audit B08](NPatchExtended169Audit.json) requires
a repairing ship to remain vulnerable to nonstandard eligible damage.
The pinned local Ares index also identifies a shipyard-repair immunity
bugfix, but the exact native damage-class text was not present in
the available pinned source. No specific historical/native weapon class
is inferred from the audit wording. The exact combined B67 source
already admits and applies actual ordinary direct impacts and
independently eligible lateral CellSpread damage during paid repair.
No runtime, simulation marker, warhead, docking or codec changes.

## Actual naval service and ordinary damage

The actual shipping GameFactory loads the independently authored
skirmish, with two human houses and a normal nonorganic naval Float/
Water Ship-locomotor vehicle SHIP, HP100, purchase value200. Its actual
explicit Dock=YARD route is a normal one-slot naval UnitRepair building
with a Wood armor body (HP400). SHIP is Steel armor. The terrain has a
real water area and a separate land area. Both hostile source vehicles
are ordinary ground units; the authored invisible AG projectile and
NavalTargeting=5 make their actual eligible ordinary naval impacts.
The fixture does not set a wounded health value, dock membership,
repair timer, invulnerability state, credit amount, or target state
after spawn. The actual ActionsApi submits the respective player's
orders to the real solo turn queue.

| Event or settled tick | Actual result |
| --- | --- |
| 8, genuine enemy preparatory Attack | The ship is at full HP100 and not docked |
| Fire/impact 16 | Direct ordinary impact at ship cell 19,22 causes HP100→50; no service cost |
| Dock command 18 | Actual ship moves across water and reserves the real berth |
| Settled 109 | Ship is actually docked and occupies its berth 23,22; HP50, credits1000 |
| UnitRepairStart event 109 / settled 110 | Normal paid repair pulse adds 10 HP, owner balance1000→996; ship HP60, docked, repair status active |
| Direct fire/impact 118 | A real second ordinary weapon attacks the ship itself at its water berth; HP60→40, no payment at impact, yard remains HP400 |
| Lateral fire/impact 117 (separate world) | The actual target is the wood yard at 24,22, not the ship. The real 1.5 CellSpread detonation damages yard400→380 and the adjacent docked steel ship HP60→40; no payment at impact |
| Settled 129 onward | Ordinary paid repair continues while ship still actually docked, every 19 ticks, +10 HP and four credits per pulse |
| UnitRepairFinish event 242 / settled 243 | Actual ship returns to HP100, total service cost28 credits, one berth released, ordinary move-away task |
| Settled 268 | HP100, credits972, free berth and real movement away to 24,21 |

The direct and lateral impacts are separately qualified, ordinary
damage paths. During each hostile impact the ship remains alive,
spawned, Blue-owned, in water, occupying the actual naval berth,
with the real repair trait in its Repairing status. No general
invulnerability is active. The actual WeaponFire and WarheadDetonate
events separately witness the selected target, impact cell, and
before/after damage and credit values. The indirect path proves
that a ship can take eligible damage even though a different
object was selected by the player.

## Actual same-tick service and impact

In independent direct and lateral cases the second hostile order
is timed through the actual turn queue to impact on the exact
next paid service pulse, **simulation tick 128**. Before that tick
SHIP is docked at HP60 and credits996. The actual WeaponFire event
observes HP70 and credits992, the normal +10/-4 service pulse
having already occurred. The actual WarheadDetonate event in that
same tick observes HP50 and credits992; the settled tick129 has
both changes. The lateral case also observes yard HP380 as the
impact is centered on the other object. The ship remains docked and
Repairing throughout, and the five remaining normal paid pulses
reach the same full HP and total 28-credit service cost. The stock lateral same-tick control gives
the same result. No direct health/repair injection or mocked
simultaneous event is used.

## Independent controls

- Without the second attack, the same actual initial damage and
  five paid pulses reach full HP, credits980, and the ordinary
  release at tick204. Thus the hostile 20 HP actually adds two
  paid pulses, rather than the same repair timeline simply
  masking the impact.
- With the lateral warhead explicitly giving Steel Verses=0
  and Wood Verses=100%, the real area attack still fires at the
  yard and damages it from400 to380. The adjacent repairing ship
  remains HP60 with no extra charge, then completes its ordinary
  five paid pulses and release at tick204, credits980. The same
  effective armor rule is verified in stock. This is an excluded
  impact, not blanket vulnerability.
- A separate ordinary nonrepair shipyard (`UnitRepair=no`,
  explicit Dock=YARD) still admits the same ship. Actual lateral
  impact tick116 damages ship50→30 and yard400→380; the ship is
  still docked and remains wounded, with credits1000, no repair
  clock and no repair start/finish events. Docking alone is not
  special damage immunity either.
- Stock ordinary direct and lateral active repair cases reproduce
  the same actual damage, paid pulses, release and final balances
  as #169. No edition-specific runtime correction was needed.

Eleven focused cases on the unchanged exact B67 source pass with
295 assertions. Each case independently repeats the actual
gameplay from the same authored seed. All **2,714 paired simulation
ticks** match exactly, including gameplay/PRNG hashes, actual HP,
credits, positions, dock membership/reservation/occupancy, repair
clock/status, protection state, active orders and full event
histories. The offline Chromium 147.0.7727.0 gate passes 11/11
with the same engine bundle and actual game simulation, rejecting external requests,
WebSockets, page and console errors.

An exploratory fixture initially used the Wood armor index instead
of Steel for the excluded case, so the explicit attack on the yard
was itself invalid. That incorrect fixture was corrected to set
only Steel Verses=0; the final fixture verifies the actual typed
armor indices and warhead multipliers, and the yard receives the
actual excluded-control detonation. No production behavior was
changed to obtain these results.

Limits: one ordinary nonorganic surface ship, one actual naval
UnitRepair berth, standard authored direct and indirect ordinary
positive-damage impacts, and physically overlapping paid service.
This qualifies the scoped actual indirect case from the generic
B08 acceptance wording, not every possible historical damage
class or the original native behavior. No unsupported damage
class, underwater special case, native timing/art, real archives,
active save/restore or live network qualification is claimed.
No original artwork, protected audio/music, native executables or
live game services accessed.

Commands from `redalert2`:

- `RA2_SHIP_REPAIR_TRACE=yes bun test --timeout 60000 src/test/game/NpatchShipRepairDamage.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-ship-repair-damage.ts`
