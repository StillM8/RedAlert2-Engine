# Actual owned stock RA2 two-browser LAN movement and paid construction

**Named scope PASS**, not a whole-game or physical-device qualification.

The private opt-in [owned-stock LAN rehearsal](OWNED_STOCK_LAN_REHEARSAL.md)
ran `PLAYTEST_LAN_SCOPE=movement-plant` and `PLAYTEST_LAN_LOW_GFX=1` against
the public runtime e23ae0ef5d381b55717b47aa35aef1623e8c8a80 (tree
aa90ced52c8240f40785b13ac6f08779d5973fa8). The exact test-only checkout
c7f59bf600d072bc495e6c3ec829853a2150abbc (tree
b83abe10b1c8df1b563fbc7fcc8ef8e1150b572e) adds only receipt and test
assertions plus rehearsal documentation. It changes no shipped simulation,
renderer, game content, multiplayer implementation or clock. Both clients
used that exact explicit development relay identity. Chromium 147.0.7727.0
ran in two independent contexts on one host, with a real local Bun
WebSocket relay, ordinary actual menu/room UI and two full GameScreens.
Normal visible Options controls set Models Low, Dynamic Shadows Off and
the frame limit to 30 FPS independently on both clients.

The 15-minute internal and 17-minute outer caps were retained. The actual
run and bounded cleanup exited 0 after approximately 10m27s including
startup. 613 external one-second memory samples and the internal guard
observed a minimum 3,954 MiB available. The normal guards remain 6,144
before browser, 3,584 before guest, 2,560 before simultaneous world load
and 1,536 live abort. Vite, browser, private source, and relay were closed.
Unexpected external requests: **0**. Page errors: **0**. Actual music
source disabled and audio muted; no game assets are part of this receipt.

## Admission and original map identity

Both independently selected/resolved the exact installed original
`mp21s2.map`, official two-slot catalog entry, CRC `7e6b4e0c`, 181,287
bytes, SHA-256:

`741b42f44a7f2019b57548b0157b7d37d5434031620b86139e26537a7c7f7d05`.

Both had prepared content identity `ef36b275.ra2.mod:none.none`, profile
`ra2`, mod null, replay engine version `0.1.0-beta.14`. Room admission
proved identical rules, map, roster, start positions and both map transfers
complete. The two players were Americans (country 0), colors and player
IDs 0 and 1, respective starts/teams 0 and 1; 10,000 opening credits,
zero initial units beyond each MCV, no AI/crates/superweapons, game speed 5.
The independently started maps passed exact local source-vs-match-byte
identity checks and the actual lockstep manager retained both active peers.

## Ordinary actions, payment and ready buildings

Each of two original MCVs moved to a visible nearby legal cell, returned
to its original tile, deployed normally to form a ready construction yard,
then each human paid for and placed one stock `GAPOWR` using ordinary
sidebar admission and recorded placement commands.

| Step | Player 0 | Player 1 |
| --- | --- | --- |
| Original MCV ID | 688 | 689 |
| Outbound cell → destination | [67,81] → [65,79] | [135,102] → [133,100] |
| Outbound natural arrival tick | 131 | 130 |
| Return natural arrival tick | 449 | 450 |
| Deploy command tick | 450 | 451 |
| Ready owned GACNST ID/tile/tick | 690 / [66,80] / 512 | 691 / [134,101] / 513 |
| GAPOWR Add turn | 514 | 515 |
| Fully paid queue Ready tick | 1000 | 1001 |
| Actual paid price | $800 | $800 |
| Placement command tick | 1000 | 1001 |
| Ready owned GAPOWR ID/tile/tick | 692 / [64,78] / 1054 | 693 / [132,99] / 1055 |
| Final credits | $9,200 | $9,200 |
| Paid queue size / purchase value | 0 / $800 | 0 / $800 |
| Actual sidebar generated power | 0 → 200 | 0 → 200 |

The completed building purchase, exact cost deduction, positive live
power, consumed queue and ownership were asserted from actual game
state. No object spawn, direct game update, manual tick advance, queue
injection, credits edit, altered visibility or synthetic opponent was used.

All 16 committed input records (through the later checkpoint) matched
byte-for-byte between the independent normal replays:

| Turn | Player | Action type | Bytes |
| --- | --- | --- | --- |
| 2 | 1 | 8 selection | `[177,2,0,0]` |
| 2 | 1 | 9 outbound move | `[0,2,133,0,100,0]` |
| 3 | 0 | 8 selection | `[176,2,0,0]` |
| 3 | 0 | 9 outbound move | `[0,2,65,0,79,0]` |
| 302 | 0 | 8 selection | `[176,2,0,0]` |
| 302 | 0 | 9 return move | `[0,2,67,0,81,0]` |
| 303 | 1 | 8 selection | `[177,2,0,0]` |
| 303 | 1 | 9 return move | `[0,2,135,0,102,0]` |
| 450 | 0 | 8 selection | `[176,2,0,0]` |
| 450 | 0 | 9 deployment | `[10,0]` |
| 451 | 1 | 8 selection | `[177,2,0,0]` |
| 451 | 1 | 9 deployment | `[10,0]` |
| 514 | 0 | 10 queue Add | `[0,0,0,0,0,0,2,1,0]` |
| 515 | 1 | 10 queue Add | `[0,0,0,0,0,0,2,1,0]` |
| 1000 | 0 | 5 placement | `[0,0,0,0,64,0,78,0]` |
| 1001 | 1 | 5 placement | `[0,0,0,0,132,0,99,0]` |

## Normal replay agreement

The first scope required the normal shared authoritative pre-turn
checkpoint after both outbound arrivals (tick 300, four matching records).
The optional production scope subsequently required the normal checkpoint
after both ready owned plants, with the two complete histories and all
four normal checkpoint records matching:

| Tick | Matching authoritative hash |
| --- | --- |
| 300 | 3141491959 |
| 600 | 38831132 |
| 900 | 3629375044 |
| 1200 | 128051701 |

Each player had exactly three own OrderUnits commands, one queue Add and
one placement, six selections in total. This supersedes the earlier
[partial 551/800 paid-progress wall-time result](OWNED_STOCK_LAN_PARTIAL_91D8CE28.md)
for this narrowly defined actual one-plant scope; it does not establish a
complete versus match, the full two-factory chain, infantry/combat, AI or
all stock/MO multiplayer parity. The private local source route also does
not prove packaged folder-picker use on two peers, installed Android/iOS/
Tauri, a physical two-device LAN or original-game network interoperability.

The private local raw log SHA-256 is
`0b0fb5f3ac9102b1f4a37c9d8f5886954ff39777af132bc481ce5389a7787a65`.
Only metadata is summarized here; no original content bytes, private owner
paths, session access codes, replay files, images or recordings are included.
