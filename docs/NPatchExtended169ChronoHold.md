# NPatch Extended #169: cancel interrupted destination targeting (B11)

[LH_Mouse, #169 manual, bug 11](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (manual dated 2010-12-30) specifies cancellation when a Chronosphere goes on hold after the player selected the source. The old source is not usable after readiness recovers.

The explicit #169 profile binds each first click to the currently owned Chronosphere instance and its uninterrupted readiness. The existing frame listener drops the special mode and its preview if the binding becomes invalid. A second-click guard also suppresses submission if no frame has occurred since readiness was lost or even regained. A local targeting continuity counter notices Ready-to-non-Ready transitions including the ordinary recharge and power hold. This counter does not enter the saved weapon state, hashes or gameplay. The existing simulation admission and activation payload are unchanged; no new network action is needed. Other profiles, superweapon families and uninterrupted targeting retain their existing routes.

## Authored qualification (isolated from Batch 18)

Exact parent `9ad90af8c2e1734efee90a3cd238ed95ba28ceeb`, tree `d46080ef218d91e9eb6c10d50ad02f31f616c82a`. Gameplay fixture on unmodified source: 3 of 12 groups passed; 9 failed. Candidate: 98 tests / 553 assertions across the new scenarios, superweapon/action/effect/hash and Ares neighboring tests; both production and E2E TypeScript configurations passed. Eighteen compiled offline Chromium scenarios passed, with no page errors, sockets or external requests. Real fresh-warp activations occurred at ticks 166 after power restoration and 128 after recharge.

The fixture uses the real CombatantUi sidebar handler, SpecialActionMode two-click handler and frame listener. The graphical mode/pointer adapter records preview and cursor only; the actual turn queue, source/destination cells, owned superweapon, power trait, production orders, activations and teleported vehicle are live engine objects.

- A human sells the real power generator while a Chronosphere source is selected; the actual superweapon becomes Paused. A replacement is purchased through ordinary factory production and placement; readiness is recovered. Another scenario launches a legal independent effect on empty cells, forcing the Chronosphere into its real recharge cycle.
- The old selection is cleared (including preview and pointer); no stale action enters the player's queue, even if rendering did not occur before recovery. The vehicle remains at [23,22]. The player can start again with a fresh source and warp to [26,23].
- Uninterrupted #169 and stock selections and a sale of irrelevant surplus power still relocate the vehicle normally. Stock accepts a stale destination after recovery; while still on hold its pre-existing simulation gate rejects the action.
- A hash/state control shows two otherwise identical Ready instances have identical simulation hashes and serialized states even if one underwent a readiness interruption.

`redalert2/src/test/game/NpatchChronoHold.test.ts`, `redalert2/scripts/qualify-npatch-chrono-hold.ts`. No original assets or native executables used. Native UI, original archive fidelity, paused local aim across a complete process save/restore, external networking and whole-mod parity remain unqualified.
