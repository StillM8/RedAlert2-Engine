# B49: paid vehicle exit from an unfinished primary war factory

**Implemented and tested on the Batch 31 source tree** `a12c5b884b54a041a7f9849c99369e85b2d7fafd` (handoff commit `4d1d6ed`). This is an authored same-engine qualification for NPatch Extended build 169, not a retail differential. [The #169 manual](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) is the inventory’s reference for the unfinished-primary defect. Neither the supplied reference nor a native trace establishes an exact alternate tie-break, refund rule, or stock-client interoperation.

| ID | Baseline reproduction | Required result | Observed on patched #169 |
| --- | --- | --- | --- |
| B49 | Spend 240 to build a second land factory, designate it primary with the normal selection/self-click, then spend 120 for a vehicle. B31 spawned it inside the incomplete primary. | A completed permitted factory delivers once; player selection and debit stay intact. | Completed alternate ID 3 delivered at (24,21), tick 561; unfinished ID 6 stayed primary; bank 640. |
| B49 hold | B31 delivered at tick 560 through the sole unfinished factory. | A fully paid ticket without a completed exit waits, without further debit. | 396 consecutive paid-ready observations, one birth at (27,23) on tick 955, when the factory became ready. |
| B49 transitions | Destroying the alternate after full payment or trying to cancel a held ticket exposed the same premature birth. | Recheck exits at delivery; honor an ordinary cancellation/refund. | Losing the alternate held the ticket; cancelling the held ticket refunded 120 once. A new purchase later produced exactly one unit. When the preferred factory completed *during* production it delivered itself. |
| B49 no facility | Unchanged B31 behavior in both profiles. Remove the last owned facility when part-paid or fully paid before delivery. | Distinguish no *completed* factory from no *owned* factory. | Last-factory loss removes the ticket and refunds what was actually spent; subsequent orders without a facility are refused. This follows `ProductionTrait.ensurePrerequisites` and the ordinary queue action, not an invented #169 rule. |

**Scope of the change.** Only ordinary `UnitType` land-vehicle exit under the exact #169 profile changes. While the primary is under construction, use the existing deterministic permitted/ready/idle resolver (primary if eligible, then stable object ID). An authored `BuiltAt` continues to use its own route. No change to production availability, queue speed, cost, refunds, or the player's primary selection. The no-profile control retains premature delivery; this does not assert that stock retail behaves that way. The fixture observes birth against real tile occupation, final exit, and full per-tick debit/progress identity before ticket readiness. NPatch peer marker v28 becomes v29 for the changed simulation; B31's independent Ares/Phobos markers are unchanged.

## Reproduce

Use the repository's locked dependencies (Bun 1.3.10). From `redalert2`:

```sh
bun test ./src/test/game/NpatchUnfinishedFactoryIncoming.test.ts
bun test ./src/test/compatibility/ExtensionProfileHashMarkers.test.ts ./src/test/compatibility/PhobosFactoryBonus.test.ts ./src/test/compatibility/AresFactoryOwnerPersistence.test.ts ./src/test/game/{NpatchUnfinishedFactory,NpatchFactoryDeliverySelection,ProductionQueueDeterminism,AresBuiltAtSkirmish,AresFactoryPlantSkirmish,AresUpgradeFactoryPlansSkirmish,NpatchBasePlanSkirmish}.test.ts --timeout 60000
node ./node_modules/typescript/bin/tsc --noEmit -p tsconfig.build.json
node ./node_modules/typescript/bin/tsc --noEmit -p tsconfig.e2e.json
# With an installed Chromium executable; omit RA2_CHROMIUM for Playwright's own installation.
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-unfinished-factory-incoming.ts
```

**Red/green.** The original 11 ported cases yielded 8 pass, 3 fail, 350 assertions on the untouched B31 runtime. The final 19 tests against that runtime yielded 14 pass, 5 fail, 402 assertions. Against the change the same 19 tests passed (446 assertions; none skipped). The five failures were unfinished primary, sole unfinished, strict continuation, loss of the completed alternate, and cancellation of a fully paid held ticket. Additional controls exercise the already-ready primary, selection after completion, BuiltAt restriction in either edition, and all four last-factory-loss cases (partial/paid × both profiles). The strict rebind is into a separately reconstructed same-order world; it is not arbitrary loading of an entire active world from disk.

**Limits.** No private game data, native comparison, other factory categories, full active-construction save, multiplayer compatibility, or cross-engine replay was exercised in this pass.

Browser/compile gates: 11 offline Chromium 147 cases passed, including 496 per-tick continuation state/hash comparisons; no page errors, external requests or sockets. Both TypeScript 5.9.3 configurations exited 0.
