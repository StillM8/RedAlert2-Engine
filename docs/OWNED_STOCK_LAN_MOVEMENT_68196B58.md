# Private actual stock RA2 LAN movement scope, passed (29 December)

Exact tested source: `68196b58aff0e62e84907f231118e8593c7fcc35`, tree
`9edebb8e782614d0a3559ba9b03121b788c9dbe1`. The explicit `movement` scope
completed with **exit 0**. Two independent actual Chromium 147.0.7727.0
browser contexts rendered the ordinary stock RA2 GameScreens on one Linux
test computer and used the real private loopback Bun relay. Each mounted
the same restricted, owner-provided local RA2 source, not a synthetic
replacement world or map. Both selected ordinary visible Graphics options
Models Low (0), Dynamic Shadows Off (0), Frame Limit 30 FPS. No forced ticks,
manual simulation stepping, debug object creation or state edits were used.
The silent dev GameMusic seam was verified in each context. Final result:
zero unexpected external requests and zero page errors. Cleanup completed.

## Exact stock local admission

Both actual local menus selected and independently verified official
`mp21s2.map`, 2 slots, 181,287 bytes, CRC `7e6b4e0c`, SHA-256
`741b42f44a7f2019b57548b0157b7d37d5434031620b86139e26537a7c7f7d05`.
Prepared content identity on each was `ef36b275.ra2.mod:none.none`;
stock profile `ra2`, active mod null, app engine version `0.1.0-beta.14`.
The actual local relay authenticated both independent clients with the
explicit development identity bound to the exact tested source. Both had
verified map sync; the guest was ready and host used normal Start Game.
Two distinct Americans, canonical players 0/1, colors 0/1, starts 0/1,
teams 0/1, 10,000 credits, unit count 0, speed 5, crates and superweapons
off, no AI. Both full GameScreens independently loaded the same actual
LAN game identity and had both peers loaded. The original local MCVs were
world IDs 688 and 689. No map bytes were transferred to supply a missing
custom fixture: each client's exact installed official source matched the
live match's validated CRC and byte length.

## Actual ordinary movement and paired replay checkpoint

Each client issued a real ordinary order against its own original AMCV
through the existing `ActionsApi` and LAN lockstep path. Both independently
arrived idle at natural game tick **130**:

| Canonical player | Original MCV | From (rx, ry) | Actual destination (rx, ry) | Arrival tick |
|---:|---:|---|---|---:|
| 0 | 688 | (67, 81) | (65, 79) | 130 |
| 1 | 689 | (135, 102) | (133, 100) | 130 |

Their real committed replay input arrays through the normal checkpoint
matched exactly, including the specific selection IDs and little-endian
Move destinations:

| Committed turn | Canonical player | Action | Serialized bytes |
|---:|---:|---|---|
| 2 | 0 | SelectUnits (8) | `[176,2,0,0]` |
| 2 | 0 | OrderUnits / Move (9) | `[0,2,65,0,79,0]` |
| 2 | 1 | SelectUnits (8) | `[177,2,0,0]` |
| 2 | 1 | OrderUnits / Move (9) | `[0,2,133,0,100,0]` |

Both independent worlds' normal `ReplayRecorder.recordPreTurn` checkpoint
at **tick 300** had the identical authoritative hash **1030134251**. All
four committed input records through that checkpoint matched; each real
player contributed one ordinary movement order. This is one paired normal
replay checkpoint after both arrivals, not a claim that every intermediate
frame hash was sampled. No paid purchase or placement was attempted in this
movement-only scope. Minimum memory observed by the live guard was 3,954 MiB
(its abort floor remained 1,536 MiB); the other pre-launch floors remained
6,144 / 3,584 / 2,560 MiB. Bounded guard and shutdown completed normally.

## Qualification boundary

The earlier [exact 91d8ce28 stock dual-renderer partial receipt](OWNED_STOCK_LAN_PARTIAL_91D8CE28.md)
separately demonstrates both actual deployments and genuine 551/800 paid
power-plant queue progress before its inherited wall-time timeout. Neither
that partial production result nor this movement result establishes a
completed actual two-player stock match, completed paid plant or unit on
both clients, packaged folder-import parity, stock/native interoperability,
full mod parity, or physical two-device LAN. The latter remain separate
qualification tasks. No game archives, map bytes, access codes, owner
paths, transient room/game identities, audio, or screenshots are published
in this evidence document.

Redacted metadata receipt SHA-256:
`f1df1ca538982448596e7bf43bb5bd370b6700ea76b7e881a35f8369d948dde3`.
Retained private execution log SHA-256:
`1294ec2b8a53045506d7afc1d2e2e41caff0de2f60a0beb38565ffe724b0673a`.
