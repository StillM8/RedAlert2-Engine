# Actual owned stock coastal naval and aircraft acceptance

This separate opt-in test uses the player's own authorized, already installed
stock data and an ordinary local skirmish. It does not give the player free
units, money, health, visibility, debug ticks or artificial combat. This is
not an archive distribution, a native executable comparison or a claim of
all unit types or complete stock/Mental Omega parity.

From `redalert2/`, start the loopback-only development source, then run the
separate silent gate against an existing authorized archive directory:

```sh
RA2_HTTP=1 bun run dev --host 127.0.0.1 --port 4000 --strictPort
# In another terminal with access to the same server:
PLAYTEST_URL=http://127.0.0.1:4000/ PLAYTEST_CHROME=/path/to/chromium \
PLAYTEST_RETAIL_PROFILE=ra2 PLAYTEST_RETAIL_DIR=/path/to/owned/install \
PLAYTEST_OWNED_NAVAL=1 PLAYTEST_NO_AUDIO=1 \
  bun scripts/playtest-match.ts
```

The gate uses the exact official Standard map in the actual picker,
American versus Russian Easy AI, $10,000, MCV-only starts, no crates or
superweapons. It checks original map length, CRC, installed-source SHA and
actual stock rules provenance. Genuine paid sidebar queues, construction
worker placement validation, factory delivery events and serialized ordinary
player orders are observed. The American national airfield is `AMRADR`,
not `GAAIRC` (which the stock American country is forbidden to build).
No original archive, map body, media, screenshot, user path or native binary
is included. The silent dev harness excludes soundtrack names, suppresses
GameMusic before source creation and blocks off-origin HTTP/WebSocket and
playback. It does not qualify music or sound playback.

## Observed stock RA2 gate: pass (29 December)

Actual test source `c76ec6443bae7b51cbeb1fa6ffa2443292cb4c95`,
source tree `e0fb19c40ff1d053550c535d4094db87a0653cbc`. This source contains
the installed stock map catalog fix; the test-only harness is carried into
Deadline9 separately, without changing production simulation source.
This was one actual Chromium skirmish against the authorized stock RA2 data,
not a synthetic authored world. The map is `mp10s4.map` (Depth Charge),
146,229 bytes, CRC `c6d785f1`, installed-source SHA-256
`cbada2fde5d2c9c0240fd62b5ef458f901b56a72bfac6a875a913bf11c3604f7`.
The Standard catalog had four slots, with actual local start 0 and AI start 2.
Runtime had 8,420 Water cells. Loaded `DEST`, `ORCA`, `GAYARD` and `AMRADR`
cost, strength and armor matched their actual mounted stock rules table.

| Actual ordinary event | Price/health | Tick |
| --- | --- | --- |
| MCV coastward Move | `[125,81]` → `[126,84]` | 344 |
| Power plant placed | 800; 750 HP | 927 |
| Refinery placed | 2,000; 1,000 HP | 2239 |
| American `AMRADR` placed | 1,000; 600 HP; steel | 2930 |
| `ORCA` paid factory delivery | 1,200; 150 HP; light | 3663 |
| Three ordinary aircraft scouting moves | Air zone; genuine movement | 3873, 3984, 4128 |
| Ordinary paid airport return | Ground zone; 150 HP; original airport | 4433 |
| `GAYARD` placed | 1,000; 1,500 HP; concrete; all 16 foundation cells Water/Float passable | 5165 |
| First paid `DEST` factory delivery | 1,000; 600 HP; heavy; Water zone | 5792 |
| Ordinary actual ship movements | `[116,92]` → `[109,87]` → `[118,86]`; Water zone | 6098, 6550 |
| Second paid `DEST` factory delivery | 1,000; 600 HP; heavy; Water zone | 7347 |

The ordinary paid ORCA's own sight exposed the legal naval foundation before
the shipyard purchase/placement. No scripted reveal or ignored construction
blocker was used. With no reachable eligible visible hostile in the bounded
naval route, a second fully paid ship used the normal player Ctrl-force-fire
order on the first owned ship. Actual `WeaponFire` at tick 7532 in Water zone
and the matching damage event at 7546 attributed **36 HP** damage to the
second paid Destroyer's selected `155mm` weapon, reducing the first vessel
from 600 to 564 HP. The test enqueued the ordinary Stop order after the hit.
This was explicitly controlled friendly-fire, not an enemy battle.

An ordinary Dock order to the real paid naval yard admitted the damaged
vessel. Genuine `UnitRepairStart` occurred at tick 7703, then five paid repair
pulses recovered 564→572→580→588→596→600 HP and debited 2 credits apiece
(3,000→2,990). `UnitRepairFinish` occurred at tick 7780; readback at tick 7783
confirmed full health. The gate exited **0**, reported zero uncaught page
errors, and passed the same local-only HTTP/WebSocket isolation guard.
Private text-log SHA-256 (not bundled):
`2c2f1603667f5aabb05198b596c610098aaf77e89f7c7f40e239d4633ecd953e`.

**Boundary:** No hostile naval contact or enemy air strike was observed in
this actual stock match. The proof covers representative real naval and
aircraft production, navigation, controlled weapon damage and paid repair;
it does not qualify every vessel, aircraft, armor interaction, YR coastal
maps, native rendering, physical two-device multiplayer or match outcome.
The separate authored mixed-force real relay test covers hostile cross-domain
combat and victory/defeat, not this stock installation. The YR selector in
this script is an unqualified follow-up path, not a measured pass.
