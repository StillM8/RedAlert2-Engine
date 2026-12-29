# Private actual stock RA2 LAN rehearsal, partial result (29 December)

Exact tested source: `91d8ce2847b7a951dd30facca67261d9b8755521`, tree
`561f6db1303f2fd4c47642b65e2d889f3c580068`. This was a controlled silent
source-development test on one Linux computer, using two independent actual
Chromium browser contexts and a real private loopback Bun relay. Each context
mounted the same explicit owner-provided local stock source. This is not a
packaged folder import, native client, physical two-device LAN or completed
match proof. No game archives, map bytes, music, screenshots, access codes or
owner paths are included here.

## What actually passed before timeout

- Both clients selected and independently resolved original official
  `mp21s2.map`, 2 slots, 181,287 bytes, CRC `7e6b4e0c`, SHA-256
  `741b42f44a7f2019b57548b0157b7d37d5434031620b86139e26537a7c7f7d05`.
  Exact local bytes and catalog `MaxPlayers=2` were independently checked;
  the current configured catalog overlap includes Standard mode.
- Host created the room and admitted itself through the actual Local Relay
  modal; guest independently joined the same authenticated room and verified
  the same official local map. Prepared content identity on both:
  `ef36b275.ra2.mod:none.none` (stock RA2, no mod). Both actual mounted
  lobby controls selected two American humans, colors 0/1, starting slots 0/1,
  teams 0/1, 10,000 starting credits each, 0 starting units, speed 5, no crates,
  no superweapons, no AI. Guest was ready; both map-sync states complete.
- Actual host Start Game loaded two independent, live stock GameScreens in
  the same real LAN match, not an authored substitute world. Each local
  player resolved its own original Allied MCV (world IDs 688 and 689; canonical
  player IDs 0 and 1), both peers loaded, and natural lockstep ticks advanced.
- Both ordinary MCV deployment commands completed: each player's own live
  construction yard was spawned. Both players then clicked the genuine stock
  `GAPOWR` sidebar cameo; independent live queue and committed replay evidence
  confirms real paid production began for each human.

The two actual replay record arrays observed at natural ticks 365 and 366
were identical (bytes are serialized player actions, not map/game data):

| Turn | Canonical player | Action | Bytes |
|---:|---:|---|---|
| 1 | 0 | SelectUnits (8) | `[176,2,0,0]` |
| 1 | 0 | OrderUnits / DeploySelected (9) | `[10,0]` |
| 1 | 1 | SelectUnits (8) | `[177,2,0,0]` |
| 1 | 1 | OrderUnits / DeploySelected (9) | `[10,0]` |
| 30 | 1 | UpdateQueue (10), GAPOWR | `[0,0,0,0,0,0,2,1,0]` |
| 31 | 0 | UpdateQueue (10), GAPOWR | `[0,0,0,0,0,0,2,1,0]` |

At the inherited paid-ready wall-clock timeout, both independently observed
local queues were still actively constructing one `GAPOWR` (quantity 1,
queue status 1), each paid 551 of 800, progress `0.68875`, credits 9,449.
Each player still had its live own construction yard. The paired action-byte
arrays matched exactly. Minimum sampled `MemAvailable` was 2,993 MiB; the
1,536 MiB live memory abort threshold did not fire. The browser, private
source server, relay and development server were stopped; no physical LAN
or external player participated.

## Boundary / why this is not a full pass

The existing single-renderer paid-ready helper expires after 180 seconds.
The two real software-rendered worlds were advancing more slowly in wall time;
positive, identical paid progress shows neither queue was simply unadmitted.
The full run exited 1 because that inherited timer elapsed before the plant
finished. This is **not** proof of a simulation defect. No completed paid
plant, unit delivery, ordinary movement, final common authoritative replay
hash, full-versus outcome, or final no-page-error/external-attempt assertion
was established in this run. The separate restricted source and silent media
routing were active, but no additional success claim is inferred from that.

The short next test targets each player's real initial MCV movement and the
first attainable common normal replay checkpoint; completing one plant is an
optional follow-on. No artificial simulation tick advancement, fake peer or
memory guard relaxation is warranted. The verified authored mixed-force
relay match and earlier single-renderer owned stock evidence remain separate.

A separate later exact-source [owned stock movement scope](OWNED_STOCK_LAN_MOVEMENT_68196B58.md)
completed the two-player original MCV movement and normal common checkpoint
acceptance. That does not retroactively certify completion of this paid
production attempt.

A subsequent bounded low-graphics run on the later public e23 runtime
[completed both real paid plants and matched normal checkpoints through tick 1200](OWNED_STOCK_LAN_PAID_PLANT_E23AE0EF.md).
That is a separately qualified limited gameplay scope, not a retroactive
pass of this earlier full-factory-chain run.
