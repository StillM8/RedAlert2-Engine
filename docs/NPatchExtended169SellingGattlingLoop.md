# NPatch Extended #169 B73: stop the selling cannon's firing loop

Source: [LH_Mouse's #169 manual, §3 item 73](https://ppmforums.com/topic-29537/npatch-extended-finally-released/). The documented fix concerns the firing noise of a gattling cannon continuing after it has been sold and ceased attacking. This qualification covers symbolic loop retirement at the actual sale-start transition. It neither renders nor plays sound.

On the unchanged B62 source (`3fdcc3b121620cb91244fc24a54ea2ed1f66d02b`, tree `0e5741089d2a8a145d244b92aa34e8ba3a728a34`), the ordinary looping weapon-report handler correctly stops disengaged shooters during its 100 ms poll and on removal via WorldSound. It does not retire the cannon's report on the building's BuildDown notification itself. The real owner sale enters BuildDown at tick 31 while the gun is still spawned; the shot loop remains active through the end of that game turn, even after the attack trait is disabled and no subsequent shot occurs. A subsequent normal poll stops it (observed at tick 32). This is a bounded delayed retirement, **not** evidence of an indefinitely playing stock loop.

The candidate listens for the existing `BuildStatusChange` event. Only a #169 gattling building entering BuildDown retires its own tracked looping report, by calling the existing handle's `stop()` and removing that handle from the per-shooter map. Repeated notifications cannot stop the same handle twice. Normal asynchronous polling, disposal, WorldSound object-removal cleanup, unrelated shooters, ordinary nonloop reports, Phobos sale messages and stock behavior remain unchanged. The normal audio handle may schedule its preexisting decay behavior; the gate records symbolic active-loop state only, not the audible characteristics of a real device.

## Qualification

From `redalert2`:

```sh
bun test --timeout 20000 src/test/game/NpatchSellingGattlingLoop.test.ts src/test/game/NpatchExtended169Gattling.test.ts src/test/compatibility/BuildingPlacementSound.test.ts src/test/compatibility/AresTriggerEvaSound.test.ts src/test/compatibility/AresBuildingPresentation.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-selling-gattling-loop.ts
```

An independently authored two-human skirmish starts two Blue defensive buildings and a stationary threatening Amber unit. Actual passive weapon-fire events create distinct symbolic report handles through the real SoundHandler and WorldSound event/subscription lifecycle, with only the final playback backend replaced. Amber's actual queued attempt to sell Blue's cannon is rejected. Blue's real queued sell input starts pack-down, disables fire in the same turn, removes the building at tick 57 and produces a real `ObjectSell` event carrying Blue ownership and 100-credit refund. The other cannon remains firing throughout sale and keeps its own live handle. The test allows the regular real-world timer poll; it does not invoke the handler's private poll or fabricate the actual sale events. A separate small event-level test deliberately delivers the same BuildDown notification twice to verify idempotence.

The four new focused tests on the baseline had two passes and two failures (immediate retirement and duplicate event-level control); candidate plus neighboring tests passed 28 tests, 121 assertions. Chromium 147.0.7727.0 baseline: 3/4 cases, one qualified #169 red. Candidate: 4/4. In the candidate's qualified case the host handle is retired exactly once at tick 31; the unchanged three controls are stock gattling, #169 non-gattling, and #169 gattling with a one-shot report. They retain the normal poll or have no persistent loop. All cases have equal baseline/candidate gameplay hashes for 63 ticks per case (252 matches) and identical actual shot events. No page errors, external requests or WebSockets.

The gate uses authored identifiers only and never obtains, decodes, generates or plays audio or music. Actual installed/native/retail comparison, audible decay tails, unusual pack-down paths such as an armed building morph, mixed extension compatibility, and device scheduling behavior remain unqualified. NPatch #169 B20 remains unqualified: its explicit Robot Tank DeactivateSound case has no real activation/deactivation sound route in this engine, so observing silence would not demonstrate that fix.
