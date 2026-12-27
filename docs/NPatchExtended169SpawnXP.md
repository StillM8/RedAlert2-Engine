# NPatch Extended #169 F22: trainable carrier's spawned aircraft XP

Reference: [NPatch Extended #169 maintainer manual, feature 22](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), version label #169, revised December 30, 2010. No native binary/manual hash or native execution is available; this is independently authored engine evidence.

In explicitly opted-in YR content, a genuine linked spawned AircraftType kill credits both trainable airframe and its trainable live VehicleType carrier with the full ordinary cost-based experience amount. Each object retains its own existing veteran threshold and rank cap. If either type is untrainable, a stale/destroyed/disposed parent no longer qualifies, the source is not a genuinely linked aircraft, or the parent is not a vehicle, this new award is not applied. Other editions and independent existing generic Ares experience modifier behavior remain unchanged. F05 still handles a documented controlled source's XP separately; mixed native-extension semantics are not qualified.

## Reproduction through the skirmish order path

An authored map starts with a trainable vehicle with one internally stored aircraft, and a 1,200-cost opposing structure with 10 health. The aircraft is not on the initial map and the test does not construct a parent link, modify health/XP, or call the damage handler directly. The player orders the carrier to attack. The existing AirSpawnTrait dispatches its aircraft at tick 4; the child takes flight and fires at tick 19, and the target's kill attribution is the actual linked child. The engine computes experience through its normal destruction notifications.

| Case | Carrier + aircraft XP |
|---|---:|
| #169, both trainable before fix | 0 + 1200 |
| #169, both trainable after fix | 1200 + 1200 |
| #169, nontrainable aircraft | 0 + 0 |
| #169, nontrainable vehicle carrier | 0 + 1200 |
| Non-#169, both trainable | 0 + 1200 |
| #169, initially elite carrier | 0 + 1200, parent remains elite |
| Non-#169, authored Ares Experience.SpawnOwnerModifier=50% | 600 + 1200 |
| #169, same separate Ares key | 1200 + 1200; chosen edition supplies its own award rather than stacking it with that Ares key |

The last #169 combination is a deliberate engine precedence rule for modern manifests, not a statement that two native DLLs can run together or that their conflicting keys had a documented result.

The full authored sortie tests are in `redalert2/src/test/game/NpatchExtended169SpawnXP.test.ts`; an additional direct resolver control checks stale/destroyed/disposed/unlinked or non-vehicle parent relationships rather than simulating an entire carrier loss with a shot already in flight. Before modification the both-trainable case failed and the two groups of existing control tests passed. After modification, 19 focused tests including neighboring F02/F05 and Ares customizable veterancy passed; both frontend TypeScript build/e2e configurations passed.

The source change was also rebased onto the exact combined candidate c716faff99ec4e9417048f4eee1364cb0d0a2a03, retaining its Phobos identity fields; the same focused and browser gates pass on this combined base.

The bundled Chromium gate (`RA2_CHROMIUM=/tmp/chromium bun scripts/qualify-npatch-mindcontrol.ts`) passed 6 new sortie cases plus 24 existing NPatch skirmishes in Chromium 158.0.8127.0, recording real shots, link, one attributed kill and per-object XP with zero page errors or external requests.

Limitations: no complete carrier-loss-after-fire timeline, aircraft already elite by genuine previous kills, return/reload/repeated sorties, arbitrary native stock or #169 comparison, save/reload, live crossplay or installed mod qualification implied. This is a bounded gameplay candidate. The explicitly selected NPatch content identity advances to `npatch-v9`.
