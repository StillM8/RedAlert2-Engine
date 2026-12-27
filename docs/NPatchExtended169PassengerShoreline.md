# NPatch Extended #169 B51: passenger shoreline cues

Source: [LH_Mouse's #169 manual, §3 item 51](https://ppmforums.com/topic-29537/npatch-extended-finally-released/). The fix is specifically for amphibious infantry inside an open-topped vehicle: crossing a shoreline while being carried must not emit the passenger's own water-entry/exit sounds.

The unchanged B63 source (`c1d599f1b9b7846b8d9ea36190d8fed669a0612f`, tree `11aeb997141c2c93030f1e73d1bbfbc1ff4fc8e8`) already meets this scoped requirement. The actual cue owner is the production `Infantry.update` zone-transition path, not a SoundHandler event. Ordinary boarding limbos and unspawns the infantry, and the real RenderableManager removes its infantry renderable; it is not updated while carried. Real unloading respawns it and creates another real infantry renderer. The shared SoundHandler/WorldSound subscriptions are installed normally. No runtime fix or identity marker is needed.

## Qualification

From `redalert2`:

```sh
bun test --timeout 20000 src/test/game/NpatchPassengerShoreline.test.ts src/test/game/NpatchSwimmingSuppression.test.ts src/test/game/OpenTransportScenario.test.ts src/test/game/TransportDeterminism.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-passenger-shoreline.ts
```

An independently authored flat map has a water band and two swimmers with symbolic ProbeEnter/ProbeLeave identifiers. The player queues actual board, carrier movement, unload and independent swimmer movement orders through the real solo turn manager. The carrier uses Hover locomotion and Amphibious movement; in the two open-topped cases the real armed passenger proxy activates on boarding and remains active throughout both crossings. The actual `RenderableManager`, `WorldScene`, `Infantry` renderable, `WorldSound` and `SoundHandler` lifecycle run. The fixture supplies tiny original flat SHP/palette data for the infantry; unrelated carrier/building art leaves and the final playback backend are substituted. The Bun-only adapter supplies a backing object for palette canvas creation and restores it afterwards; Chromium uses the real canvas path. No original artwork is required.

Chromium 147.0.7727.0 passed three cases: #169 open-topped, ordinary stock open-topped, and #169 closed transport. In each, the genuine enter event occurs at tick 15 (held at tick 16), the carrier reaches actual water tile (25,22) by tick 112 and land tile (29,22) by tick 322. All 307 sampled carried ticks show the rider limboed/unspawned, with no renderable and still in the carrier's cargo; exactly one armed passenger is active for the open-topped cases. An independently moving swimmer emits ProbeEnter at tick 136 and ProbeLeave at tick 201 while the rider remains carried: the sound route is demonstrably active, not globally muted. The rider has no cues during either carried crossing. The actual LeaveTransport event occurs at tick 322, and at tick 323 the rider is unlimboed, spawned on ground, and has a new renderer. Its own subsequent ordered land-to-water and water-to-land movement emits ProbeEnter at tick 327 and ProbeLeave at tick 404. Each cue carries the correct actual infantry ID, Blue owner, spawned state, zone, and normal nonloop symbolic dispatch. There are 442 authoritative tick samples per case, with no page errors, external requests or WebSockets.

The three new focused tests pass 51 assertions; with adjacent swim/transport regressions, 27 tests and 208 assertions pass. The unchanged runtime was green from the first successful execution of the genuine path, so the commit adds evidence/tests only. The initial Bun setup hit a missing DOM canvas before the qualification could run; the isolated backing-object adapter is not a production or behavior change.

This verifies synthetic assigned-world/renderer lifecycle and symbol routing, not actual audible cues, native/retail art, a complete lobby/HUD presentation session, unloading into water, airborne/nested transport, or exceptional renderable retention after death. No original sounds, music or artwork were downloaded, decoded, generated or played.
