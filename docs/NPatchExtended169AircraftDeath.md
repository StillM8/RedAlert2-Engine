# NPatch Extended #169 F19: immediate airborne aircraft destruction

Reference: [LH_Mouse, NPatch Extended #169 manual, feature 19](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), version label #169, December 30, 2010. No native binary or immutable manual has been authenticated or executed. Original game behavior is not certified.

Opted-in YR content with an AircraftType's authored `Explodes=yes` now skips the falling wreck route when a normal damaging interaction kills that aircraft in the air. The existing destruction pathway invokes its configured death weapon at its present location, preserves kill attribution, and removes it from the world. No artificial floor-altitude change or fabricated crash event. On the ground, with the flag omitted/false, or outside this edition, the existing routes are unchanged. It does not reinterpret an earned veterancy ability as an authored type declaration.

The crash trait remains installed because unrelated movement, EMP, airport, and spawned-aircraft lifecycle code refers to it. This patch does not implement or qualify #169's separate EMP behavior or alter other causes that explicitly request a crash. Ares's separately implemented `Crashable` handling and temporal destruction paths are not replaced.

## Authored skirmish gate

Two real human-player action queues execute a move and an attack on an authored flat skirmish map. The target is a normally registered AircraftType; its takeoff/movement is observed in the game rather than achieved by altering its position. Blue's normal Attack order targets it while moving in the air. The engine's actual weapon-fire, crash, and destruction events are recorded along with elevation, tick, and kill attribution. No retail art/data or native executable is used.

| Edition / condition | Observed result |
|---|---|
| #169, Explodes=yes, airborne, 25 damage against 10 health | Before fix: falling wreck at tick 19; death effect and destroy at ground level tick 32. After fix: shot, death effect and destroy at tick 18, elevation 400, no crash event, correct attacker and removed object. |
| #169, Explodes=no or omitted | Shot tick 18, crash tick 19, effect/destruction tick 32 at ground level. |
| Non-#169, Explodes=yes | Same falling lifecycle as flag-off. |
| #169, Explodes=yes, nonlethal hit | Shot while airborne; 7 of 10 health after 180 turns, no crash/destruction event. Ordinary flight may continue and land. |
| #169, Explodes=yes, landed | Same ground destruction event sequence as non-#169. |

Tests: `redalert2/src/test/game/NpatchExtended169AircraftDeath.test.ts`. Before the source change one test failed and the three control tests passed; after the change all four passed. Crash lifecycle, Ares death-effect suppression, and previous NPatch F15/F24 tests also passed (13 focused tests, no failures). `RA2_CHROMIUM=/tmp/chromium bun scripts/qualify-npatch-mindcontrol.ts` in the frontend ran the authored fixture through Chromium 158.0.8127.0: 5 aircraft scenarios plus 19 existing NPatch scenarios, no page errors or external requests. Both repository TypeScript build and e2e configurations typechecked.

This verifies the simulation's destruction lifecycle from normal player commands in browser JavaScript, not stock art/SHP or crash-animation rendering, native reference execution, arbitrary combat/flight causes, multiplayer or save/reload parity. No broad compatibility claim is made. The opted-in rules identity advances to `npatch-v8` so old matches/configurations do not silently share the changed simulation identity.
