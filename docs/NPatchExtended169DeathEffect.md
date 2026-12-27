# NPatch Extended #169: infantry destruction effect

The [maintainer’s release manual](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (December 30, 2010, item 15) documents a warhead setting that can keep an infantry unit’s own weapon from firing on its destruction. The setting applies to the incoming hit, not to its attacker’s unit type or to the defeated unit's own warhead. Normal damage and destruction still occur.

An authored skirmish tests this by placing a 100-HP test building next to the marked unit. The attacking unit's normal player order fires a single-target shot. The marked unit's own destruction effect can inflict 40 damage to the adjacent building, so the test observes the outcome rather than spying on weapon constructors or events. On the baseline, the building incorrectly dropped to 60 HP even with the flag. In the corrected explicit #169 edition, it remains at 100 while the infantry unit still dies. Stock, omitted key, false key and a vehicle with the same effect all retain the 60-HP result. A nonlethal attack leaves the adjacent building intact and a unit without a destruction effect cannot cause collateral damage. Ares' type-specific suppression logic remains independently tested. This patch makes no claim about every destruction source, native savegame compatibility, or the whole extension.

    cd redalert2
    bun test src/test/game/NpatchExtended169DeathEffect.test.ts src/test/compatibility/{AresDeathWeaponSuppression,AresWarheadExtensions,NpatchExtended169Selection}.test.ts
    bun scripts/qualify-npatch-mindcontrol.ts

The browser script includes four independently authored F15 scenarios in addition to its earlier F05 and F25 controls. No original assets, executable or network service are required.
