# NPatch Extended #169 B80: Psychic Dominator building score

**Evidence only, scoped existing behavior.** The pinned
[NPatch #169 audit B80](NPatchExtended169Audit.json) specifies
score attribution for a building destroyed by a Psychic Dominator
to its correct player. The exact combined B68 source already
provides the effect's actual launching house as the damage
attribution, rather than inventing a firing object or weapon.
The ordinary Game.destroyObject ledger applies the authored points
only for nonallied hostile casualties, credits the actual building
kill to the source house and records the loss for its actual owner.
No runtime, superweapon, damage, score, simulation profile or state
codec changes.

This is separate from the [B94 slave-miner liberation
qualification](NPatchExtended169SlaveLiberation.md): this fixture
has ordinary buildings, not a miner, slave workforce, mind-control
transfer, or assumed liberator. It verifies the independent
per-house score, building kills/losses, and actual removal of each
identity.

## Real charge, launch, effect, and terminal damage

The actual GameFactory loads a three-human-player authored map.
Blue is the local player; remote Azure is on Blue's genuine
initial allied team, while Amber is hostile to both.
AlliesAllowed=yes is explicitly in the authored skirmish rules and
the live AllianceSystem relation is asserted. Each player owns
a real independent CONTROL provider with ordinary PsychicDominator
Type, RechargeTime=.03, IsPowered=no, and no InitialReady shortcut.
Each provider is distant from the impact cells and stays intact.

The real normal simulation advances each initial 27-frame charge
from Charging to Ready, with actual Ready events from all three
players at tick26 (settled27). One selected actual player's
ActionsApi queues and executes the launch through that player's
SoloPlayTurnManager at tick27. Only that player's charge is
consumed (settled28: Charging, 26 remaining, one shot fired);
noncasting players stay Ready and record zero shots. The actual
live effect owns the selected caster on all 45 running settled
ticks28–72, even in remote-player cases where Blue is local and
the Blue turn queue continues the simulation. At tick53 the
actual caster's next recharge completes; no second launch occurs.

Independent authored ordinary buildings have:

| Object | Initial HP | Authored Points | Cell |
| --- | ---: | ---: | --- |
| MARK | 200 | 37 | 24,23 (launch center) |
| ANNEX | 140 | 91 | 25,23 |
| KEEP | 600 | 500 | 24,22 |
| OUTSIDE | 100 | 19 | 28,23 (out of area) |
| OWNWATCH (mixed case) | 200 | 61 | 24,24 |
| ALLYWATCH (mixed case) | 200 | 73 | 23,23 |

The actual launch presents the authored cloud event tick27; the
actual delayed Dominator pulse and symbolic ripple are observed
at tick72. The 250-damage, 1.5 CellSpread authored warhead destroys
MARK and ANNEX. KEEP loses 250 HP and remains alive at350;
OUTSIDE remains100. Each actual destruction event carries
the chosen caster as `attackerInfo.player`, and neither a
fabricated `obj` nor a weapon. There is one corresponding
ObjectUnspawn for each death; the original building ID is
absent from the world registry, tile occupancy and every player
roster. The actual WarheadDetonate event identifies the same
source house and real target cell, without a source object.

## Per-house ledger and controls

Initial points, kills and losses are zero for all three humans
and neutral. All remain unchanged through the live delayed
effect. At the actual lethal tick the independently authored
37 and 91 point awards are recorded once (128 total), never
the 500 points for the still-live KEEP. The ordinary engine
keeps separate building kill/loss counters, which may increase
on valid collateral own/allied destruction without granting
hostile score points.

| Case | Correct caster points | Caster building kills | Actual building losses |
| --- | ---: | ---: | --- |
| Local Blue casts against hostile Amber | 128 | 2 | Amber 2 |
| Remote allied Azure casts against hostile Amber | 128 | 2 | Amber 2 |
| Remote hostile Amber casts against local Blue | 128 | 2 | Blue 2 |
| Azure casts against its own buildings | 0 | 2 | Azure 2 |
| Azure casts against actual allied Blue | 0 | 2 | Blue 2 |
| Azure mixed hostile/own/allied blast | 128 | 4 | Amber 2, Azure 1, Blue 1 |
| Mixed, explicit owner/allied exclusion | 128 | 2 | Amber 2 |
| Explicit enemy exclusion | 0 | 0 | None |
| Actual 20-damage nonlethal blast | 0 | 0 | None |
| Stock remote hostile | 128 | 2 | Amber 2 |
| Stock remote mixed | 128 | 4 | Amber 2, Azure 1, Blue 1 |

All remaining participants receive zero kill credit and points.
In the mixed case the actual sequential destruction-event ledger
increments Azure's score to37 on MARK, keeps37 on its own
OWNWATCH, raises it to128 on ANNEX, and keeps128 on Blue's
ALLYWATCH. The actual loss counters increment at the same
destruction events for the corresponding owner. The explicit
enemy-only damage mask preserves the own/allied buildings at full
HP while still destroying both hostile buildings. Enemy exclusion
still emits the actual detonation and preserves enemy HP. The
nonlethal blast reaches all three in-range hostile subjects
(MARK180, ANNEX120, KEEP580), with no destruction or score.
All credit banks remain1000, including neutral, and after impact
all score/kill/loss counters and actual surviving/dead identities
stay unchanged for another 40 ticks while the real simulation
continues. Stocks use the ordinary unversioned engine profile
with the same authored rules, not a native client.

## Verification and limits

Eleven independently repeated actual worlds verify 1,243 paired
authoritative ticks per suite. Repeats match world/PRNG hashes,
natural superweapon charge/status/shot counts, effect owner,
per-house ledger, actual remaining or removed building identities,
and the event sequence including each individual ledger transition.
The unchanged exact B68 source passes 11/11 focused tests with
330 assertions. Offline Chromium 147.0.7727.0 passes 11/11
using the actual same game bundle and fixture;
it rejects external requests, WebSockets and page/console errors.
No original graphics or audio are required; the symbolic
presentation events are observed, not played or rendered.

An initial exploratory fixture had omitted AlliesAllowed=yes,
so the actual team setup had not formed an alliance and the
supposed allied targets were correctly scored as hostile. The
fixture was amended with the ordinary authored alliance setting
and final tests explicitly assert the real relation; no runtime
behavior was changed. The final own/allied tests are not inferred
from matching declared team IDs alone.

Scope: the actual ordinary PsychicDominator building impact,
ordinary positive authored points, own/allied/hostile house
filters, and normal charge/launch and terminal scoring. No
claim is made about native differences in kill-count policy,
complex capture/blast interactions, protected assets, other
superweapon families, provider replacement, arbitrary active
checkpoint restoration or live network parity. No original
game art/audio/music, native binaries or live game services
accessed.

Commands from `redalert2`:

- `RA2_DOMINATOR_SCORE_TRACE=yes bun test --timeout 60000 src/test/game/NpatchDominatorScore.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-dominator-score.ts`
