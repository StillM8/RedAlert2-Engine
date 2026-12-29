# B16: alternate completed factory while the primary exit is busy

**Verified existing shared engine behavior; no runtime change.** The pinned LH_Mouse [NPatch Extended #169 manual, section 3 item 16](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes permitting an alternate building with matching factory and naval classifications when the primary war factory cannot handle the rate of vehicle exits, regardless of building type ID.

The exact frozen Batch 33 source (`304269833f136829f483a5c64cc1f3bc64781f16`, tree `09d5b4b572126231ea5338abbee479b5e7686baa`) already has a shared vehicle-category queue. Its idle factory dispatch can accept the next paid ticket while the selected primary is still delivering the previous product. B49's readiness check and authored BuiltAt restrictions continue to apply. No factory policy, speed, price, or profile identifier is changed here.

| Authored ordinary player order | Observed behavior on unmodified #169 |
| --- | --- |
| Two completed different-ID land factories, 2 × 120 credit vehicle order | Primary ID 2 birth at tick 81, cell (24,21). Alternate ID 4 birth at tick 135, cell (27,23), while the first unit is physically inside the original factory. Same behavior with duplicate factory IDs and with the actual primary reversed via selection/self-click. |
| First exit physically enclosed by eight blockers | First birth at primary's 1×1 cell (23,20), second at alternate (27,23); primary remained visibly occupied for another 180 ticks. Normal gate sale opened a path; refund 50 and both units cleared. |
| Same land factory under enemy ownership | Fully paid second ticket remains Ready; no enemy delivery. At tick 471 the primary delivers once. |
| Naval and infantry alternatives owned by the player | Same hold and later primary birth. Naval vehicle factory and infantry factory have different resolved queue categories. |
| Vehicle lists only the designated primary in BuiltAt | The otherwise matching alternate does not bypass the explicit list. Same hold and single later primary birth. |

In the delayed cases the exact paid item, full payment, and unchanged bank are checked at every held Ready tick (337 observations through the eventual birth). The paid vehicle's source is established by actual tile occupation, not by an inferred factory label. Every scenario asserts two distinct world objects, one debit of 120 credits per product, the originally designated primary, queue emptied, and both surviving units physically exiting the factories. Final bank 760 (810 in the blocker scenario including the separately verified sale refund). The same suite runs with profile disabled as negative controls; the shared behavior already exists there, too.

## Reproduce

From `redalert2/` with the frozen dependencies and Bun 1.3.10:

```sh
bun test ./src/test/game/NpatchAlternateFactory.test.ts
bun test ./src/test/game/NpatchAlternateFactory.test.ts ./src/test/game/NpatchUnfinishedFactory.test.ts ./src/test/game/NpatchFactoryDeliverySelection.test.ts ./src/test/game/AresBuiltAtSkirmish.test.ts
node ./node_modules/typescript/bin/tsc --noEmit -p tsconfig.build.json
node ./node_modules/typescript/bin/tsc --noEmit -p tsconfig.e2e.json
```

The initial tests-only 12 cases passed on the exact B33 runtime (366 assertions); the expanded blocked-ring/full-paid hold cases and stricter class checks passed on that same runtime (14 pass, 0 fail, 532 assertions). Both TypeScript configurations exited 0 without diagnostics. Neighboring regression suite: 56 pass, 0 fail, 1,211 assertions, no skips.

**Limits:** this is bounded ordinary land-vehicle delivery with completed facilities; it does not report native stock parity, native tie-breaking with three or more exits, naval output, live multiplayer, arbitrary checkpoint restore, or private content playability. No game assets or runtime source changed, and no extension peer marker transition is necessary.
