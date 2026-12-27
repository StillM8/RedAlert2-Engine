# Destroyed transport approach queue cleanup

Verified starting from the private Batch 32 tree `dc3ad10`. A destroyed carrier retained its load-queue reference. Clearing just the queue was not enough: the second of two approaching riders could remain stuck in WaitForTurn forever because the destroyed carrier could no longer advance its queue.

The shared destruction path now clears pending approaches, including the crash-resolved branch, and an EnterTransportTask exits when its target is destroyed. This does not change held-passenger survival rules, grant a seat, spawn another unit or teleport approaching riders. A global profile marker separates older engines that disagreed on this lifecycle.

From redalert2 with locked dependencies, run:
```sh
bun test src/test/game/TransportQueueLifecycle.test.ts src/test/compatibility/ExtensionProfileHashMarkers.test.ts
```

Exact tests-first baseline: 0/5 passed; clearing only the queue left one of 11 cases failing; the two changes together pass all 11 scoped lifecycle cases. Related transport, passenger, tunnel, carryall and survival controls passed 66/66 across 11 files. Includes single/two approaching riders, force destroy, one held plus one approaching, crash latch and subsequent normal player move. No native/replay claim for unclassified active boarding tasks. The provisional boarding checkpoint transplant is a separate decision and not included in this cleanup.
