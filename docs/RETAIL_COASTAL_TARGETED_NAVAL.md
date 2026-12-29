# Actual Canyon Fodder hostile naval-source acceptance

**Observed stock RA2 naval-to-land hostile PASS.**

The separate actual owned Canyon Fodder stock hostile-air gate already passed
with Soviet AI concrete yard 1,000→888 HP from the paid ORCA's ordinary
Maverick hit, and full paid airport return. Its naval branch correctly
reported that no legally visible water foundation was found and did not buy
or spawn a ship. Earlier actual Depth Charge paid naval production, water
movement, controlled ordinary friendly-force-fire and complete paid repair
are separate measured evidence, **not a hostile naval hit**.

This follow-up is deliberately naval-only. It uses the actual paid aircraft
for ordinary targeted home-coast scouting. Purchase/placement requires the
actual construction worker's unaltered legal result. Then buy and move an
actual stock ordinary Destroyer, and accept only a real hostile ordinary
positive attributed naval-source damage event. No friendly-fire fallback,
scripted visibility, hidden-target IDs, ignored blockers, adjacency override,
free target, funds/HP edit, path injection or debug tick.

## Local exact-map preflight, not a lawful runtime placement claim

Same original `mp09t3.map`, 144,627 bytes, CRC `c7de0816`, SHA-256
`9cf2da0c7c6a0f34c36ba03b500b8f4b55f0bd047d619d7449f12282611eb6e5`;
actual Standard American slot0 `[116,95]` and Russian Easy AI slot2 `[96,62]`.
The closest original pure-Water 4×4 candidate `[118,105]` contains 16
zero-elevation cells with no original map terrain/overlay/structure object
in the footprint or one-cell surrounding rim. Other near-home metadata
candidates: `[117,107]`, `[118,106]`, `[119,105]`, `[117,108]`. The same
conservative pure-Water component has 6,420 cells; near opposing start
water `[102,57]`/`[101,56]` is ~7.81 Euclidean cells from the known lobby
waypoint, about 122–124 orthogonal water steps from the candidate perimeter.
The actual engine can have different land/speed/bounds/obstacles; only its
ordinary legal placement and route query can qualify runtime.

The previous air scouting commanded positions `[118,105]`, `[117,108]`,
`[116,111]` and did not expose a legal water foundation. Actual shroud sight
projection shifts the airborne object's sight center by half its rounded
actual altitude in both map axes. The prior result does not establish the
cause of the failed placement. A proper targeted ordinary reconnaissance
can move farther east/south so the ground footprint is centered under its
real sight, while direct read-only previews distinguish remaining shroud,
terrain, visible occupants or other placement ineligibility.

## Actual bounded procedure

- Pay/construct the normal power, refinery and national AMRADR. Pay for and
  receive a real ORCA at its own airport. No free aircraft is introduced.
- Read all exact 16 actual foundation cells for each of five candidate
  footprints, the ordinary `getPlacementPreview(..., {normalizedTile:true})`
  and `canPlaceAt` results. Record actual tile coordinates, visible shroud
  state, land/terrain and Float speed, bounds, visible ground occupants and
  actual owned adjacent base-source labels. Also accept another live lawful
  home-coast footprint revealed by the same scout, if the unaltered worker
  admits it; report its full 16-cell receipt separately. Do not inspect hidden occupants
  or pass any ignored-object, ignored-adjacency or artificial reveal flag.
- Ordinary first aircraft Move to `[123,110]` (near the far side of known
  `[118,105]`), wait for real Air-zone location and recorded Move. Observe
  actual altitude and projected ground sight center using read-only shroud
  coordinate conversion. Allow natural engine ticks to update visibility.
  For at most three additional ordinary scouting moves, aim using the average
  of the real remaining shrouded candidate cells and observed altitude.
  Fully visible but ineligible cells do not justify overriding placement;
  if no lawful footprint appears, stop after bounded reconnaissance.
- Return via the ordinary paid airport and recheck exact live placement.
  Only then pay the real queue ticket and place a 4×4 shipyard at the exact
  still-lawful candidate. Require the complete 16-cell actual Float-passable footprint and actual Water cells.
  Observe genuine paid DEST factory delivery with 600 HP, heavy armor, Water
  zone and its real ordinary factory release.
- After home scouting and paid vessel delivery, an ordinary existing ORCA
  reconnaissance flight may go toward the known enemy lobby start and
  return. It is never commanded to Attack in this mode. This is genuine
  player sight, not a hidden enemy-object lookup or scripted reveal.
- Select an actual ordinary pathfinder-reachable Water tile near that known
  opposing start, issue a real Move, and independently observe water travel.
  Select only a genuinely visible, AI-owned, nonallied, eligible ordinary
  `155mm` target; require matching real Water-zone WeaponFire, same source and
  player/weapon attribution, exact installed authored/runtime armor versus
  and positive target HP loss. Stop ordinarily after first verified impact.
  If no legal route/visible qualifying target/positive impact exists, retain
  independent paid evidence and report the naval hostile gate unqualified.

Local authorized runner (stock RA2 source-only, no public network, automatic
silent/audio suppression and original owner-provided archives only):

```sh
RA2_HTTP=1 RA2_BROWSER_QA=1 bun run dev --host 127.0.0.1 --port 4000 --strictPort
# In another terminal with the same loopback source:
PLAYTEST_URL=http://127.0.0.1:4000/ PLAYTEST_CHROME=/path/to/chromium \
PLAYTEST_RETAIL_PROFILE=ra2 PLAYTEST_RETAIL_DIR=/path/to/owned/install \
PLAYTEST_OWNED_NAVAL=1 PLAYTEST_OWNED_HOSTILE=1 \
PLAYTEST_OWNED_HOSTILE_NAVAL_ONLY=1 PLAYTEST_NO_AUDIO=1 \
  timeout --signal=INT --kill-after=10s 600s bun scripts/playtest-match.ts
```

This separate opt-in does not change the earlier passed controlled damage or
actual hostile-air gate. No owner archives, map bodies, original music, media,
screenshots, player-specific paths or raw logs are committed. The measured
scope and exact private evidence receipt follow.

## Observed actual owned stock RA2 result (29 December): scoped PASS

Exact tested source `be0352ce6b5c33f122dbe330329de66b17a29296`, tree
`c02bf7c1dc12eb04791d82d7854ec4e4bb62810c`. A fresh actual Chromium
stock game selected official three-slot Canyon Fodder in Standard mode,
with the same original map CRC/SHA/length and stock mounted rules as the
separate hostile-air acceptance. The actual world reported 8,533 Water
cells. All preparation used ordinary paid queues/orders and no debug reveal,
ignored construction blockers/adjacency or free actors.

The first metadata candidate `[118,105]` was initially 13/16 shrouded and
only 12/16 actual Float-passable. The purchased ORCA issued an ordinary Move
from `[116,101]` to `[123,110]`, arrived in Air zone at tick 3912 with
actual elevation 14.352 and projected ground sight at `[116,103]`. After
natural sight updates, all 16 cells of `[118,105]` were visible, but four
actual cells `[119,107]`, `[119,108]`, `[120,107]`, `[120,108]` had zero
Float land speed. The real worker correctly kept it illegal, despite the
coarse original pure-Water tile-set classification. The same ordinary scout
revealed a neighboring **actual lawful `[121,105]`**: all 16 visible, within
bounds, Float-passable, preview buildable, and real unaltered `canPlaceAt`
true. The plane naturally returned to its airport in Ground zone at tick
4172 with full 150 HP. The unaltered worker rechecked lawful exact placement
before the paid shipyard order. No map change or placement bypass was needed.

| Actual ordinary event | Receipt | Tick |
| --- | --- | --- |
| Power plant placed | 800 credits, 750 HP | 884 |
| Refinery placed | 2,000 credits, 1,000 HP | 2196 |
| American AMRADR placed | 1,000 credits, 600 HP, airport ID 959 | 2841 |
| Genuine paid ORCA delivery | 1,200 credits, 150 HP/light armor, ID 963 | 3568 |
| Targeted normal scout and lawful alternate revealed | Actual Air route; legal `[121,105]` | 3912 / 3965 |
| Normal airport return | Ground zone, full 150 HP | 4172 |
| GAYARD paid placement at `[121,105]` | 1,000 credits, 1,500 HP, all 16 Water/Float cells | 4966 |
| Genuine paid DEST delivery at `[125,106]` | 1,000 credits, 600 HP/heavy armor 5, Water zone ID 970 | 5601 |
| Paid ORCA actual opposing-start reconnaissance | Air zone arrival `[98,61]`, no Attack order | 6245 |
| Normal opposing-recon airport return | Ground zone, surviving 140 HP, own paid airport | 6715 |
| Ordinary pathfinder-reachable ship Move issued | `[127,106]` toward `[101,55]`, 73 actual route nodes | 6736 |
| Genuine ship arrival | Water `[103,55]`, 600 HP | 7814 |
| Actual visible non-force hostile Attack admitted | Real Russian AI `DOG` ground target ID 941 | 7852 |
| Matching actual `155mm` WeaponFire | Paid DEST source ID 970, Water zone | 7874 |
| Positive matching hostile damage | Actual enemy HP 100→40; lost 60 HP | 7889 |

The selected target was genuinely visible and nonallied AI-owned, on ground
zone, armor `none` (0), not cloaked, submerged or hidden. The ordinary
stock Destroyer's actual primary `155mm`, raw damage 60, range 8, installed
`ARTYHE` warhead and target-armor multiplier 1.0 matched the mounted stock
authored values and runtime. The normal non-force Attack order admitted the
same real target and source; the matching actual WeaponFire and damage event
verified positive 60 HP loss. This was an actual hostile **naval-to-land**
impact, not a friendly controlled substitute and not a ship-vs-ship claim.
The earlier independent ORCA reconnaissance was not commanded to attack in
this naval-only run. Its observed HP on return was 140; no attribution for
that incoming damage is claimed.

The actual gate exited **0**, printed `PASS actual owned stock hostile
naval-source after targeted home foundation scout`, reported zero uncaught
page errors and completed the final local-only HTTP/WebSocket isolation
check with music source/playback disabled. Private text log SHA-256 (not
bundled):
`19eae3b6815d7bb080c5ab02bf68b68de63caa9ce96d1dd95a19a0ae1d39ba17`.
Minimum sampled MemAvailable was about 3.56 GiB; the bounded memory abort did
not fire. The browser and loopback source were stopped.

**Boundary:** The representative stock naval-to-ground impact is now
qualified here, in addition to paid stock aircraft hostile air-to-ground on
the earlier separate Canyon gate and the paid stock ship movement, controlled
friendly ship damage and full paid repair in the separate Depth Charge gate.
No hostile ship-vs-ship target, submarine/spawned special weapon, match
outcome, every retail type, YR/MO naval parity, native runtime or physical LAN
claim follows from this single-renderer actual stock result. The independent
authored real relay mixed-force gate covers representative hostile
ship-vs-ship and other domains on its own authored fixture, not this stock
installation.
