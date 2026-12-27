# NPatch Extended #169 F07b (partial): ROF-based burst delays

Reference: [LH_Mouse, NPatch Extended #169 maintainer manual, second feature 7](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), version label #169, December 30, 2010 revision. The scope of this candidate is **UseROFAsBurstDelays only**, not the accompanying UseAlternateFLH behavior. No authenticated native executable or immutable manual is available. The later independent [AlternateFLH candidate](NPatchExtended169AlternateFlh.md) qualifies the separate spatial portion.

On the explicitly selected YR #169 profile a TechnoType with UseROFAsBurstDelays=yes and a genuinely multi-shot authored weapon now schedules the selected weapon's literal ROF as each ordinary inter-shot burst delay. This is equivalent to configuring the explicit available BurstDelay slots with that ROF, while extending the engine scheduling rule through later ordinary burst shots. The final recharge remains the existing effective weapon ROF (including its normal modifiers); it is not overwritten with an inter-shot value. This applies to ground vehicle, infantry, building and airborne AircraftType attacks. For the latter, the selected flag uses the authored Burst count rather than the legacy engine classifier's default aircraft grouping, so only the opted-in multi-shot route is changed. Flying movement/attack constraints can still delay the actual next shot. No changes to spawning-manager delays, weapon-state layout, muzzle offsets, ammo accounting algorithm or order serialization.

The new type flag is inert when missing, explicitly off, outside its edition, or when the selected weapon has Burst=1. The aircraft control retains existing behavior in that case even when the old engine uses its class-based aircraft burst count. Invalid authored burst count/ROF does not enable this new route. Exact original-aircraft burst grouping, very long bursts, and modifier timing have not been native-compared.

## Real authored attack gate

One normal player Attack order engages a stationary, 10,000-HP enemy structure. Seven actual WeaponFire events are collected and the target loses exactly seven HP. Test inputs never change the cooldown, burst index, health or internal attack-task fields. The flying case takes off via a real Move order before the attack.

| Case | Observed engine behavior |
|---|---|
| #169 opted-in vehicle, Burst=5 / ROF=12, explicit original delays 2/5/9/4 | Before patch actual shots at ticks 4/6/11/20/24/36/38. After patch 4/16/28/40/52/64/76, literally identical to the full trace using explicit BurstDelay0..3=12 without the new flag. |
| Infantry/building opted-in | Actual successive shot intervals uniformly 12 ticks. |
| Missing/off or out-of-edition flag | Original authored 2/5/9/4 inter-shot delays and normal 12 tick recharge preserved. |
| Burst=1, both vehicle and aircraft controls | Unchanged ordinary/legacy aircraft path; the new flag alone does nothing. |
| Airborne AircraftType opting in, authored Burst=3 | Actual remaining-shot sequence 2/1/0/2/1/0/2 and selected cooldown 12 on every shot; a flight-path interval may exceed 12. |
| Ground Burst=6 | Five inter-shot delays at 12, then normal recharge; no fallback jitter after the four authored delay slots. |
| Secondary weapon selected via a primary that cannot damage the target | Actual selected secondary shots use its own Burst=3 / ROF=7 rather than the primary's Burst=5 / ROF=12. |
| Elite ranked ROF modifier 0.5 | Inter-shot delays 12, but end-of-burst actual recharge 6; trace equals the explicit raw BurstDelay counterpart with the same rank. |

Tests: `redalert2/src/test/game/NpatchExtended169BurstRof.test.ts`. Initial baseline had four failures and two existing control passes. Final eight NPatch tests plus 14 neighboring Ares weapon-local ammo and active-attack checkpoint tests passed (22 total, zero failures). Authored browser gate: `RA2_CHROMIUM=/tmp/chromium bun scripts/qualify-npatch-burst-rof.ts` from the frontend. Chromium 158.0.8127.0 passed 11 authored matches with zero page errors/external requests; both frontend TypeScript build/e2e configurations passed on the exact source base.

Remaining for this timing slice (spatial origin now has a separate [candidate](NPatchExtended169AlternateFlh.md)): garrison/passenger proxies, spawned-unit manager delays, native original timing/defaults, cross-extension combinations and dedicated mid-burst cold-save/native reference/crossplay qualification. The generic active-attack checkpoint regression is not a dedicated #169 mid-burst restore gate. No claims about other combat/presentation features.

Exact independent base: a9dbdff32292802198dc65a02b76f5f35d1d1128 (seventh combined candidate). This patch reserves opted-in identity npatch-v12 after the independently qualified F03 v11 candidate; preserve the later identity when integrating.
