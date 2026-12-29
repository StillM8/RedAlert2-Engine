# NPatch Extended #169: friendly spy and engineer cooperative order (B33)

[LH_Mouse's #169 manual, bug 33](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (dated 2010-12-30) describes a correction preventing infiltration of a friendly structure through a cooperative spy-and-engineer command.

The exact frozen Batch 29 parent `1d8ad8b66da6d4ce5eeb900a438515ab557b3d6e`, tree `6dc23fe3c0824b2c93f1bde52d25f2a8f6c710b3`, already rejects the exploit. The shared ordinary order validation and actual contact recheck ensure that an originally hostile but now-friendly building cannot be infiltrated. No runtime change or peer fingerprint change is warranted.

## Actual authored input and production

The fixture selects the real owned spy and engineer together using the production selection model, and sends the default pointer-generated command through the normal player action queue. A damaged spied infantry factory belongs either to Blue or a genuinely allied separate Azure house. At tick 65 the engineer enters and repairs it from 200 to 400 HP, retaining its original owner. The spy remains spawned, owned and at 100 HP, never enters the footprint and grants no infiltration event or veterancy. A subsequent explicit raw Occupy order also causes no infiltration. Actual paid 160-credit infantry from Blue's factory are rookie.

The positive control selects a spy alone and clicks a hostile factory, entering at tick 130 with one actual infiltration event. The existing enemy factory grant applies; a subsequent paid 160-credit infantry delivery is veteran rather than merely carrying a changed ledger flag. The legitimate engineer remains spawned and healthy.

A decisive cooperative ownership race begins against a hostile factory with a single group click at tick 45. The actual spy InfiltrateBuildingTask and engineer CaptureBuildingTask both run; the engineer completes capture at tick 65 before the spy reaches the target. The spy's movement crosses the occupied footprint at ticks 154–180 after the owner changed, then returns outside intact with no infiltration event, no veteran flag, no lost credits or artificial object removal. The raw follow-up also fails; actual paid infantry remain rookie.

Both explicit #169 and unprofiled authored matches pass all four cases. Scoped suite 98 tests / 1030 assertions, including neighboring ordinary repair, capture, Ares spy effects, sabotage, production determinism, and spy-related triggers. Both TypeScript configurations passed. Eight offline Chromium authored scenarios passed, with no page errors, sockets or external requests. This evidence covers ordinary friendly/hostile spy cooperation and this ownership-at-contact race; active task checkpoint restoration, complex spy-effect combinations, native path/animation parity, full saves and stock-client interoperability are unqualified. No retail/mod assets are included.

Fixture `redalert2/src/test/game/NpatchFriendlySpy.test.ts`, runner `redalert2/scripts/qualify-npatch-friendly-spy.ts`.
