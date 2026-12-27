# #169 captured hover transport boarding (B21)

The [NPatch Extended #169 author manual, §3 item 21](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) says a boarding order must not let a hover transport held by a squid escape ashore, and prohibits passenger orders during that capture. The test author chose a renamed organic parasite with an actual limbo-launched paralyzing attack and a renamed hover transport; no original assets are used.

The exact Batch38 baseline allows the offshore rider's boarding order and enqueues a MoveTask followed by a CallbackTask on the stationary transport, even though it remains trapped. The transport does not immediately escape; actual normal repair removes the parasite, after which the stale queued order drives it ashore and boards the passenger without a new command. This is an observed engine-specific residual defect, not a claim that it duplicates the immediate native bug.

The #169 gate is confined to hover transports held by a live paralyzing parasite. Cursor/order validation rejects embarkation, an explicitly rejected serialized embark order cannot fall back to another command, and the deferred shore-move callback rechecks capture before queuing. Other movement and parasite logic is untouched; ordinary hover, nonparalyzing infestation and stock cases retain their actual behavior.

The authored test (`redalert2/src/test/game/NpatchTrappedTransport.test.ts`) uses a real water island, move-capable hover transport and player-issued parasite attack and embarkation. It checks the denied cursor, no new host/rider tasks, stationarity and retained parasite, normal repair with no latent approach, and a new legitimate order that successfully approaches shore and boards the same rider. Stock follows the prior delayed route; ordinary untrapped and nonparalyzing parasite controls board normally. Repeat execution compares deterministic game hashes at the sampled phases.

Active callback save/rebind, race with infestation after an already-accepted order starts moving, non-hover transports, native squid animation/water movement, retail client, full game compatibility and network play are not qualified.
