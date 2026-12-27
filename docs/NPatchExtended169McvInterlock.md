# NPatch Extended #169 B06: sale and repack interlock

Section 3, bug fix 6 in the [maintainer's build-169 notes](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes preventing a construction yard from changing its selling mission to a repack, preserving distinct sell/repack behavior for other crewed convertible buildings, and preventing duplicate crew allocation upon destruction during packing.

The authored skirmishes use normal `ActionsApi.sellObject` and `ActionsApi.orderUnits` (encoded selection and movement commands processed by the solo turn manager), a crewed construction yard and another undeployable building variant, 1000 initial credits, a 300-credit sale refund and three crew. The exact Batch36 baseline reproduced:
- Picking sale and reselecting to move queued a repack order behind the uncancellable sale.
- Destroying the selling building before its refund produced a second crew (six total).
- Destroying a repacking building produced three legacy survivors despite the repack.

In the exact NPatch profile, the move cursor and submitted normal/force-move orders now reject a repack on an undeployable building in BuildDown unless there is an existing live undeploy task. This rejects rather than falling through to another order. It preserves retargeting an already active repack's existing movement task. The legacy building crew destruction callback no longer emits survivors when a crewed undeployable building is already packing. No new mutable interlock flags are introduced. Rules marker advances for the explicit profile; unprofiled behavior is retained.

Runtime controls prove the normal sale emits one crew batch and refund (with no morph), a destroyed selling yard keeps only its original crew and loses the refund, a destroyed repacking yard pays neither crew nor refund, and successful repack emits one vehicle and no sale or crew. Also checked: repeated/forced movement requests and sale attempts, ordinary destruction in Ready, sell of a crewed non-yard, repacks disabled, stock profile unchanged, and two independently started matches yielding identical hashes throughout 100 continuation ticks. Redirection is only asserted for the internal move-task target; successful movement to that destination is **not** claimed (the baseline fixture does not travel there). No strict mid-pack restore claim: existing pack/morph/callback task state is unclassified. The original binary, live multiplayer, retail content and native audio/art were not tested.

    cd redalert2
    bun test src/test/game/NpatchMcvInterlock.test.ts src/test/game/NpatchExtended169TrueConversion.test.ts src/test/compatibility/ExtensionProfileHashMarkers.test.ts
