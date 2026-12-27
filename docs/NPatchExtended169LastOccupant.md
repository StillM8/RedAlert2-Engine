# NPatch Extended #169: last garrison occupant and defeat (B57)

[LH_Mouse's #169 manual, bug 57](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (dated 2010-12-30) corrects a premature defeat condition when the player's last soldier enters a garrison with Short Game disabled.

The existing shared engine correctly retains a garrisoned infantry unit in its owner's significant asset ledger even while that unit is absent from the battlefield. Exact corrected Batch 26 parent `f52561ba1800d282d5a741eb951e8becadd89efb`, tree `332db9df90a179c53a787b55dc914307aa468b48`, passes an independently authored multiplayer qualification without a production or fingerprint change.

## Authored game behavior

A real opposing-player order removes the map's generated starting vehicle at tick 35. With Short Game off and no other owned building, the surviving infantry is Blue's only significant asset. An ordinary Occupy order enters a neutral shelter at tick 87. The shelter itself is explicitly insignificant and not a KeepAlive asset; the soldier is retained in limbo on the owner's significant ledger but not counted as a transported unit. The match continues for 120 ticks with no significant spawned asset, no defeat event and that exact infantry at 100 HP.

A normal voluntary Deploy order releases the original infantry, returns the neutral shelter to its original owner, and a subsequent Occupy order re-enters it. The original soldier later exits and is lost through another actual opposing-player order. With the last significant asset gone the match genuinely ends in defeat. No health, owner, asset ledger or outcome is artificially assigned.

The separate matched starting-anchor cases establish a second boundary: the infantry already occupies the shelter when the real remaining structure is sold at tick 207, returning 50 credits. With Short Game off the exact occupant alone keeps Blue in play; with Short Game on the absence of a qualifying anchor instead produces genuine defeat at tick 219. Both editions pass all three scenarios. A strict extension-state rebind at tick 117 into an independently reconstructed same-order match compares all subsequent states and hashes through a further 90 ticks, release and final actual loss.

The fixture and runner are `redalert2/src/test/game/NpatchLastOccupant.test.ts` and `redalert2/scripts/qualify-npatch-last-occupant.ts`. Related scoped suite 44 tests / 870 assertions. Both TypeScript configurations passed. Seven offline Chromium authored scenarios passed, including 134 per-tick strict continuation state/hash comparisons; no page errors, sockets or external requests. This qualifies ordinary garrison occupancy and the actual authored skirmish defeat lifecycle, not native parity, full save/native formats, campaign-specific outcome logic, transports, other extension combinations or stock-client multiplayer.
