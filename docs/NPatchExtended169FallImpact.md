# NPatch Extended #169: airborne crash impact (B13)

[LH_Mouse's #169 manual, bug 13](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (dated 2010-12-30) describes the fix for air units whose DeathWeapon previously would not take effect when their wreck reached the ground, including jumpjet vehicles without BalloonHover.

The current shared simulation already passes the authored check. This candidate changes **tests and documentation only**. There is no added profile gate, no simulation or art change, and no fingerprint change. The engine's ordinary crashable-unit lifecycle already delays destruction and its named death effect until ground impact for the tested unit types, irrespective of BalloonHover.

## Authored evidence

Exact unchanged runtime parent `003eae40463df757c80525ceac63b394b0bb3b97`, tree `158352a47eac34a2416fb777306ff7c8aa32ebb0` (frozen Batch 19). Eighteen focused tests / 290 assertions across B13 and the existing F19/F15/F22 neighboring gates passed, with both production and E2E TypeScript configurations. All thirteen compiled offline Chromium scenarios passed. No page errors, sockets or external requests.

- Real player move orders launch separately authored ordinary aircraft, jumpjet vehicles and jumpjet infantry. The jumpjet fixtures use Crashable=yes and vary both BalloonHover values. A real enemy player hit at positive elevation starts the crash. No early death effect, area impact or witness damage occurs in the still-airborne wreck.
- The actual crash reaches elevation zero. The authored named DeathWeapon fires and detonates there exactly once, with the victim’s house as its source. A separate nearby building loses precisely 20 of its 100 hit points from the area effect. The killer attribution is retained, the wreck is removed, and the witness remains at 80 for a further 45 simulation ticks.
- The ordinary aircraft impacts at tick 32, the four jumpjet variants at tick 26. Authored non-#169 controls produce identical event, position and damage traces. Nonlethal hits on all three classes leave each alive with 7 HP and no impact.

`redalert2/src/test/game/NpatchFallImpact.test.ts`; compiled offline runner `redalert2/scripts/qualify-npatch-fall-impact.ts`. This covers the shared crash-to-ground route, not the native game’s exact trajectory, falling out of map bounds, non-crashable/immediate-airburst behavior (F19 is separately tested), complete mid-crash save/load or crossplay.
