# Ares AI building counts: skirmish qualification

Pinned [Ares 3.0 manual, Build More Buildings of a Type](https://github.com/Ares-Developers/Ares-Docs/blob/84147a4f224d106f3b1ab503a4a07bf8fed3d6ab/_sources/new/buildings/buildcount.txt). The triplets are ordered hard, middle, easy. The fixed count and an inclusive random extra together set the number of structures sought by a house. [Antares base-plan implementation](https://github.com/Phobos-developers/Antares/blob/9ae89e3296ac726b48863c634ea331e19eccf405/src/Ext/House/Hooks.BasePlan.cpp#L75-L118) gates the operation on a fixed-count value for this difficulty, excludes the starting yard, keeps at least one instance, and limits extra copies to a nonnegative range. Runtime implementation here is independent; no native source copied.

## What changed

The actual built-in skirmish bot used to treat Normal's local enum (4) as a triplet position; it also stopped as soon as one building existed and treated the maximum extra as the chosen extra. Now each house sets its counts at game start in deterministic rules order, using the game's seeded random draw for a positive optional range. Both construction and armory use the same plan. Existing buildings count. Explicit other-side definitions and construction yards don't get an authored override. No tags (or an absent fixed-count slot) preserve the existing bot's own policy rather than forcing its factories and defenses to one. No extra randomness is consumed by a stock/no-key ruleset.

A mission request can outlive the placement that completed it: the ordinary queue sends orders more frequently than the mission updates, and the fallback may place ready buildings independently. Consequently the budget is checked again before ordering or placing, rather than spending for and cancelling an unnecessary duplicate. Real production, placement, queues, build limits and payment still apply.

## Evidence

Exact pre-change base: `667b437a1dd23a7746372e1f9989bacd09617222`. All map/rules/graphics fixtures are authored. Actual built-in AI runs under GameFactory, BotManager and SoloPlayTurnManager; tests never submit the AI's actions themselves. Every case checks actions, credits debited, placed world objects, and an empty final queue.

* Fixed 3,2,1 costs the hard/middle/easy house 300/200/100 credits, with 3/2/1 separate queue and place actions, no cancellation. On the exact baseline, hard placed only one and middle placed none.
* Optional range 1 through 3 yields one, two and three paid structures on seeds 6, 0 and 1. Repeating seed 0 cold produces the identical placement coordinates, object IDs, world ticks and complete action log.
* A middle AI with one existing Hall pays for only one more; a Hall in the armory category also reaches the authored count of two.
* Nine skirmish regressions on the unmodified base: 2 pass, 7 fail. Corrected: 11 focused tests including validity/RNG controls; 60 tests / 266 assertions / no failures across nine related files. `scripts/qualify-ares-ai-build-counts.ts` passes nine local Chromium skirmishes with external traffic blocked.

Bounded evidence only. The original multi-type interleaving order, full house-specific native base-list generation, every AI rebuild/replan trigger, live-bot state restored from an arbitrary snapshot, native RNG stream parity, multiplayer and installed mod playthroughs are not certified. In particular, a correct count does not prove that two different structure types interleave at the right positions.
