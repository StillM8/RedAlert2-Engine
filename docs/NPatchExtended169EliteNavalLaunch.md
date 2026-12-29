# NPatch Extended #169 B91: ranked naval virtual launch

**Evidence only, scoped fictional game payload selection.** The pinned
[maintainer's #169 manual, section 3 item 91](https://ppmforums.com/topic-29537/npatch-extended-finally-released/)
describes an occasional elite Boomer launch using the ordinary
cruise projectile's normal damage and warhead; see
[NPatch audit B91](NPatchExtended169Audit.json). The exact combined
B71 source already chooses the rank-appropriate authored virtual
launch payload in the actual naval-spawner path covered here.
This evidence checks selected authored game rule identity and
the resulting actual game HP changes, not a physical system,
native visuals, trajectories or original weapon parameters.
No runtime, damage, spawn-manager, rank, rules profile or
checkpoint changes.

## Actual game actors and selected payload

The actual GameFactory loads an independently authored skirmish.
Blue has one ordinary underwater naval LAUNCHER (ID4) with
the real naval/submergible and spawn-manager traits; it naturally
submerges before the real launch. Its secondary can dispatch
the real two manager-created virtual AircraftType children,
which start in the stored list as IDs5/6, unspawned, with no
fake parent or launch receipt. Amber has an ordinary land
building GAUGE (ID3) with initial HP200. Ordinary naval training
targets, when needed, are separate real map units. The fixture
uses only invented symbolic names and the existing normal
virtual-game movement path.

The authored game selection has distinguishable normal
DISPATCH and elite DISPATCHELITE secondary names and
independent ordinary/elite payload rule IDs NORMALWH and
ELITEWH. The corresponding synthetic abstract damage values are
13 and29. The actual selected **game payload** is observed
separately from the dispatch weapon name: each ObjectSpawn of
VIRTUALCHILD records the real current launcher rank, child's
owner/parent and selected payload from its live MissileSpawnTrait,
as well as the independently recorded current pending manager
entry. The latter stays the same for that child throughout its
ordinary pending phase. No test sets its payload, child storage,
rank or HP directly. Actual WeaponFire events identify the
equipped secondary slot, and actual completion emits a
WarheadDetonate event with the very same child ID and matching
selected symbolic payload rule. Settled target HP changes by
the corresponding authored value exactly.

## Authored ranks and actual earned promotion

Three independently authored starting rank worlds have
ordinary rank0/1/2 and real stored children before the attack.

| Scenario | Actual dispatched secondary | Actual child payload and impact | Final gauge HP |
| --- | --- | --- | ---: |
| Authored rookie | DISPATCH | NORMALWH, 13 each | 174 |
| Authored veteran | DISPATCH | NORMALWH, 13 each | 174 |
| Authored elite | DISPATCHELITE | ELITEWH, 29 each | 142 |
| Earned veteran | DISPATCH | NORMALWH, 13 each | 174 |
| Earned elite, including relaunched replacement | DISPATCHELITE | ELITEWH, 29 each (three impacts) | 113 |
| Stock authored elite | DISPATCHELITE | ELITEWH, 29 each | 142 |
| Stock earned elite | DISPATCHELITE | ELITEWH, 29 each | 142 |

The ordinary authored starting-rank cases issue a real Attack at
tick15. The actual stored child5 launches at15 and impacts the
building at102. Child6 launches at115 and impacts at202.
The same live launcher stays in the water and its actual rank
does not change during these attacks.

In the earned-rank worlds, the launcher starts at genuine rookie.
Each ordinary naval training victim has authored cost101; the
launcher costs100 and the normal authored veteran ratio yields
the actual threshold101. Two genuine player Attack orders to
the distinct eligible naval targets result in real ordinary
primary fire, terminal kills and promotion events at ticks15
and19. Their ordinary loss/kill ledgers increment once each.
There is no direct promotion, XP injection or fabricated kill.
The first kill makes the launcher veteran with zero XP
remainder; the second makes it genuinely elite with zero
remainder, and its armed trait has selected SEARANKED/
DISPATCHELITE. Both original children5/6 that were created
while the launcher was rookie are still in its real stored list
during both promotions.

After the two real kills, a new ordinary attack against the
land gauge launches those original stored child IDs5/6 at
ticks23 and123. Each actual child uses ELITEWH/29 and impacts
at110/210, changing gauge HP200→171→142. The spawn manager
subsequently replenishes both real stored identities with
new IDs13/14. In the earned-elite replacement control, a new
actual attack at211 launches replacement13 at213 with the
same genuine elite selection and payload; actual impact300
changes gauge142→113. The actual depleted slot replenishes
with another new child, not a reused fabricated receipt. The
stock earned-elite case independently demonstrates the two
original elite launches after the same genuine promotions.

## Normal launch followed by genuine promotion and elite launch

A distinct authored veteran starts an ordinary launch while
still veteran. Real child5 launches at15 with NORMALWH/13
and impacts at102 (gauge200→187). The player issues a real
ordinary naval training attack at16; the existing launch task
permits the new direct attack to execute only after completion
of that previous virtual launch. Actual primary kill at106
promotes the launcher to elite and reselects its ranked
secondary. The stored list then contains child6 and actual
replacement10. A new real attack at108 releases the original
stored child6 with ELITEWH/29, making gauge187→158 on actual
impact195. The final real replenished storage is IDs10/12.

This proves prospective rank-dependent selection across actual
successive launches by the same unit. It is **not** evidence
of promotion occurring during an already-pending launch: the
ordinary order lifecycle in this fixture serializes the
training attack after completion of the first virtual child.
The prior legitimate veteran payload remains normal; the
later actual elite launch does not revert to it.

## Independent ordinary controls

- Elite with EliteSecondary omitted uses the existing
  DISPATCH secondary name but its real live elite payload
  remains ELITEWH/29 on both child launches. This separates
  equipped dispatch name from effective managed payload, as
  implemented by this engine; no broader native fallback
  rule is inferred.
- Elite with an ordinary explicitly non-spawner secondary
  fires DISPATCHELITE as a direct ordinary game weapon,
  impacts the gauge with DIRECTWH/7 and leaves HP193.
  No managed child is spawned, no pending launch is recorded,
  and both actual stored children5/6 remain available.
  This is not mistaken for an elite managed launch.
- Authored veteran, earned veteran, stock authored and earned
  elite distinguish ordinary and explicitly selected #169
  behavior without assuming an edition-specific runtime fix
  where the present source already selects correctly.

## Evidence and boundaries

Ten independent engine worlds repeat their exact actual input
sequence. All 19 actual managed launch payloads (12 elite, seven
normal) are verified at
child spawn, pending manager state, selected dispatch and
ordinary impact, with correct authored symbolic rank rules.
All 2,195 repeated authoritative ticks match the world and PRNG
hashes, launcher rank/position/submerged state, stored/managed/
pending children, ordinary attack task, actual HP, kill/loss
ledgers and all event histories. The unchanged B71 source
passes 10/10 focused tests (297 assertions) and 10/10 offline
Chromium 147.0.7727.0 worlds; external
requests, WebSockets, page and console errors are rejected.

An initial focused harness checked the third regenerated
child's pending record before the expected third-launch event
had been appended to its test-only event list, causing one
assertion failure although the real payload was already
correct. The verifier was corrected to assemble all expected
events before comparison. No production code changed.

Scope: ordinary game naval vehicle, one authored normal/elite
secondary slot, ordinary engine DMisl symbolic game payload
selection and stored child lifecycle, actual earned rank and
one natural replacement launch. This is not qualification of
every alternate launch type, native model/trajectory/animation,
other custom payload systems, geometric or physical behavior,
overlapping promotion during an active pending launch,
arbitrary active checkpoint restore or live multiplayer.
No original artwork, audio/music, native executables or live
game services accessed.

Commands from `redalert2`:

- `RA2_ELITE_NAVAL_LAUNCH_TRACE=yes bun test --timeout 60000 src/test/game/NpatchEliteNavalLaunch.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-elite-naval-launch.ts`
