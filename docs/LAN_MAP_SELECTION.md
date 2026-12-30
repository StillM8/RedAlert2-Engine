# LAN room map changes and verified start eligibility

In a same-engine LAN room, changing maps now updates the existing host room rather than creating another one. Guest seat choices, active members, AI slots, and unchanged match settings remain intact. The host and guests verify the selected map's actual CRC and byte length, and each new selection has an explicit selection ID. This includes returning to map A after selecting B.

Custom maps retain the existing chunk transfer mechanism, but only a completion for the current host, active peer, and selection can make that peer ready. A locally present exact custom map can still be reused. Official maps are not redistributed; each peer must have matching local bytes. A mismatched or missing copy reports a map-sync error and prevents Start. An older room protocol without the selection ID is not admitted. The menu previews only verified current bytes, and the host cannot launch on stale transfer flags. A reconnect requires a fresh acknowledgement. No stock-client interoperability is claimed.

## Verify without proprietary data

From `redalert2/`:

```sh
bun test src/test/compatibility/LanMapSelection.test.ts src/test/compatibility/LanContentIdentity.test.ts src/test/gui/LanSetupMapChange.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-lan-map-selection.ts
```

The default browser qualification carries the actual room, selected-file transfer, launch, load-progress and match-turn messages through a local browser MessageChannel. Two independent game worlds use the verified selected map, with two human clients cooperating on team 0 against the same AI. Both ordinary human infantry Move orders reach their selected cells on both worlds; all 300 actual LanLockstepTurnManager ticks agree. The match is still active. Browser errors and off-origin requests are rejected.

A separate optional transport mode uses two actual RTCPeerConnections with **no ICE servers**, exchanging candidates locally inside the test:

```sh
RA2_LAN_RTC=1 RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-lan-map-selection.ts
```

In the cloud browser, two bounded local-only attempts could not gather host ICE candidates, so RTC transport itself is not qualified by this run. The passing MessageChannel test independently qualifies the actual same-engine room/transfer/lockstep protocol with authored synthetic maps and no external network services; it is not evidence of native WebRTC/LAN connectivity or a completed co-op match.

### LAN AI selection

Custom uploaded AI is local executable content and is not yet covered by the
prepared LAN simulation identity. The LAN lobby only offers supported built-in
AI choices. A custom choice retained from offline preferences or an older room
is shown as unsupported (not silently replaced), and Start is held until the
host chooses a built-in AI or closes that slot. A guest also rejects a launch
that still declares custom AI, even when map/content identity matches. No bot
code, uploads, registry contents, or third-party execution are exchanged.
Offline skirmish Custom AI is unchanged; this is not a claim of custom-bot or
CnCNet retail interoperability.
