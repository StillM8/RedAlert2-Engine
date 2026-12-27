# NPatch Extended #169: organic vehicle price (B71)

[LH_Mouse’s #169 manual, bug 71](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (dated 2010-12-30) excludes Organic=yes vehicles from the Industrial Plant’s production cost bonus.

Under the explicit #169 profile the existing common factory-plant pricing function returns the authored base cost for an organic VehicleType. The actual type flag and category are used, never a named building or mod. The sidebar, tooltip, paid queue ticket and unit purchase basis all use the same resolver. Existing category and per-type multiplier behavior remains unchanged for conventional vehicles, infantry and all non-#169 profiles. There is no change to queue pricing policy, dock admission, or calculation of the refund from the already-paid purchase basis. The version fingerprint is reserved at v26 following B24/v25.

## Actual economic gameplay

Exact frozen Batch 21 runtime `d5d07815603a5653de52cd1f159293d9cb235f96`, tree `7bb0b859a845c973a862586e8e2560cce293b4f7`. Identical final gameplay fixture on unchanged source: six tests passed; four failed, precisely the #169 organic-discount cases. Candidate passed 45 tests / 617 assertions with neighboring Ares plant, dock-sale, queue and edition controls. Both TypeScript configurations passed. Ten compiled offline Chromium matches passed, with no page errors, sockets or external requests.

Both authored vehicle types have base cost 240. A genuine player production queue pays for and delivers both distinct vehicles. Both are commanded to the actual repair depot’s dock, sold through the normal action, and the vacated dock accepts the other vehicle.

* One ordinary factory plant discounts the conventional vehicle to 120; the organic vehicle stays 240 under #169. Quotes, tooltip text, committed ticket prices, actual spending (360), purchase values and real dock sale refunds (60 and 120) agree. Organic infantry continues receiving its normal separate category bonus.
* Two plants compound the conventional discount to 60 but never discount the organic vehicle. No plant means both cost 240.
* Selling the plant while both items are queued changes the later conventional quote to 240, not the existing paid tickets; a strict queue codec round-trip retains both prices. The produced vehicles and eventual refunds reflect those committed tickets, not the later live quote.
* An authored Ares per-type multiplier scales the conventional discount normally. In the ordinary profile both organic and conventional vehicles retain the shared resolver’s existing discount behavior, including the multiplier. This is not a native mixed-extension precedence claim.

`redalert2/src/test/game/NpatchOrganicFactoryCost.test.ts` and standalone `redalert2/scripts/qualify-npatch-organic-factory-cost.ts`. Real authored economy/actions/quotes only; native assets, native calculation of unusual surcharges, full game persistence and stock-client parity are unqualified.
