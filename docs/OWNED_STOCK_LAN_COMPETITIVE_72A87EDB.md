# Actual stock RA2 two-human competitive ground combat

**Bounded named reciprocal hostile ground-combat scope PASS**. A further
military result was attempted with real ordinary commands but was not
reached before the time limit. No surrender, quit, disconnect, forced
outcome, hidden target ID, fabricated unit/health, forced reveal or
artificial tick substituted for a competitive military victory.

The private, opt-in [owned-stock LAN rehearsal](OWNED_STOCK_LAN_REHEARSAL.md)
ran against exact test-only source 72a87edb3aa1b3c66f7375879cdf6c27d4f25ea2
tree f03800ffc98c82bab550af105052ef4ad36f7a10, runtime parent
da2976c03cd2ff0cf22587f9bb15297459cb2ec8 (tree
44a28a303c1a0a4619c96ee4b0781abf49d0cf3e). The test-only change contains
no shipping simulation changes, game assets or network transport
modifications. Both independent desktop Chromium 147.0.7727.0 contexts
used the real local WebSocket relay and their actual full GameScreens.
Actual visible Options controls separately set Models Low, Dynamic
Shadows Off and 30 FPS. The private lawful local owner-source route
disabled game music source and muted media playback.

## Actual installed original map and ordinary lobby

Both independent catalog/map admission checks proved the same
official two-slot original El Dorado, `mp14t2.map`, Standard, CRC
`5828f4d5`, 112,234 bytes, SHA-256
`419d7990175599152546d2baacc24667bcbf06ad9cc0943eef5d7c89ba49f926`.
Both had prepared content identity `ef36b275.ra2.mod:none.none`,
profile `ra2`, mod null, replay engine version `0.1.0-beta.14`.

Normal visible lobby controls chose 5 starting unit budget, 10,000
opening credits, game speed 5, default stock short game true, two
American players, separate starts/colors/teams 0 and 1, no
AI/crates/superweapons. Both original local map identities and transfers
completed before ordinary host Start Game. The actual starting
force on each side matched the stock budget, not a fixture spawn:

| Actor | Player 0 ID / cell | Player 1 ID / cell | Actual initial HP |
| --- | --- | --- | --- |
| AMCV | 1505 / [27,57] | 1510 / [59,28] | 1,000 |
| MTNK | 1506 / [31,57] | 1511 / [63,28] | 300 |
| MTNK | 1507 / [31,61] | 1512 / [63,32] | 300 |
| MTNK | 1508 / [27,61] | 1513 / [59,32] | 300 |
| E1 | 1509 / [23,61] | 1514 / [55,32] | 125 |

The publicly selected starting cells supplied the normal map
rendezvous. Actual original engine terrain queries found ordinary
reachable approach paths of 13 and 19 nodes respectively. Both
players issued actual group Move orders at turn 2 and both
physically advanced their own starting combat units by at least
two map-coordinate cells. Their exact move inputs:

| Player | Selected IDs | Actual ordinary Move cell | Wire (9) |
| --- | --- | --- | --- |
| 0 | 1506,1507,1508,1509 | [41,45] | `[0,2,41,0,45,0]` |
| 1 | 1511,1512,1513,1514 | [45,40] | `[0,2,45,0,40,0]` |

## Real reciprocal ordinary visible Grizzly attacks and damage

Both players independently identified actually visible enemy
Grizzlies using the normal local shroud/visibility state and the
ordinary AttackOrder selector. No hidden target object was selected.
Actual stock MTNK primary weapon `105mm`, authored damage 65,
range 5, `AP` warhead, heavy target armor index 5, Verses 100%
matched the actual engine rules. Initial eligible visible orders
were admitted at turns 170–171, then normal pursuit and retargeting
found the real encounters later on this terrain. Exact ordinary
target/selection wires before the qualified reciprocal impacts:

| Turn | Player | Action | Bytes |
| --- | --- | --- | --- |
| 986 | 0 | 8 SelectUnits (1506,1507,1508) | `[226,5,0,0,227,5,0,0,228,5,0,0]` |
| 986 | 0 | 9 Attack visible MTNK1511 at [85,73] | `[2,4,85,0,73,0,0,231,5,0,0]` |
| 987 | 1 | 8 SelectUnits (1511,1512,1513) | `[231,5,0,0,232,5,0,0,233,5,0,0]` |
| 987 | 1 | 9 Attack visible MTNK1508 at [84,81] | `[2,4,84,0,81,0,0,228,5,0,0]` |

The independent read-only actual weapon-fire and damage witnesses
required matching source player, commanded actor, visible target
ID/owner, actual weapon/warhead and positive attributed HP loss
after the normal committed attack. Both actual worlds observed
the same reciprocal qualified impacts:

| Natural tick | Source player/MTNK ID | Opponent MTNK target | Actual HP | Damage |
| --- | --- | --- | --- | --- |
| 1028 | p1 / 1511 | p0 / 1508 | 300 → 235 | 65 |
| 1087 | p0 / 1506 | p1 / 1511 | 300 → 235 | 65 |

The two earlier-phase actual event streams each held four matching
hostile HP receipts, including the additional 105mm hit by p1
MTNK1512 at tick 1056 (p0 MTNK1508 235 → 170). Each qualified
impact was tied to its genuine preceding normal weapon-fire event
and exact recorded nonqueued object-target Attack command, with
actual decrease `min(beforeHP,eventDamage)`.

The real normal authoritative replay checkpoints matched exactly,
including the post-reciprocal-impact checkpoint:

| Tick | Common hash |
| --- | --- |
| 300 | 645682164 |
| 600 | 3531233984 |
| 900 | 2127073085 |
| 1200 | 4039427760 |

Both complete 26 committed action records through tick 1200 matched
byte-for-byte, all genuine selection/ordinary Move/Attack inputs.
No other action was admitted to create the combat proof.

## Further actual combat, genuine destructions, bounded cutoff

The real optional military phase continued ordinary visible attacks
on both sides, including actual M60 and 105mm weapon selection for
appropriate visible enemy armor. Each player successfully committed
one group Move plus eight ordinary visible hostile Attack commands
over the complete run; the later commands' local exact input receipts
are distinct from the 26 **paired** records through tick 1200.

Both independent actual `ObjectDestroy` event arrays were identical
for the following five non-incidental opposing Grizzly destructions:

| Natural tick | Actual attacker | Actual destroyed opponent |
| --- | --- | --- |
| 1148 | p1 MTNK1511 | p0 MTNK1508 |
| 1205 | p0 MTNK1506 | p1 MTNK1513 |
| 1268 | p1 MTNK1511 | p0 MTNK1507 |
| 1327 | p0 MTNK1506 | p1 MTNK1511 |
| 1528 | p1 MTNK1512 | p0 MTNK1506 |

The worlds both reached natural tick **3326**. The last observed
subsequent ordinary attack command was turn 3229, p1 actual selected
MTNK1512 and E1 1514 attacking visible p0 E1 1509 with their actual
105mm/AP and M60/SA. The two original MCVs were not qualified as
destroyed, and no military terminal or score outcome was established.
The receipt explicitly returned `no-military-terminal-within-bound`,
completed false, optionalUnconfirmed false. No further paired normal
checkpoint is claimed after the verified tick 1200.

The 15-minute internal and 17-minute outer caps remained intact.
817 external one-second memory samples, sampled min 4,201 MiB and
internal min 4,203 MiB, unchanged guards 6,144/3,584/2,560/1,536 MiB.
The run and bounded cleanup exited **0** for the named reciprocal
combat scope (not a military victory). Unexpected external requests
**0**, page errors **0**. Chromium, Vite, private owner-source
server and relay all closed. No physical two-device LAN,
native shell, packaged two-peer import or complete stock/YR/MO
competitive game parity claim.

Private local raw log SHA-256:
`fb89d385b35ab898595e8438155afa2610c49fa7995e06fd5cb07ed854958e9b`.
Only metadata is summarized here; no original asset bytes, private
paths, replay files, identifiers/access codes, recordings or images.
The separate actual paid construction and voluntary surrender/score
scope are neither substituted for nor represented as a competitive win.
