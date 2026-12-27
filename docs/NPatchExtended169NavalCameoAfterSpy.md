# NPatch Extended #169 B83: naval cameo after land-factory infiltration

LH_Mouse's [Extended #169 manual, section 3 item 83](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) identifies incorrect naval cameos following a land war-factory spy upgrade. B61 already qualified the adjacent B82 land prepromotion/icon path. This qualification directly tests B83 on the unchanged B61 engine, not a new compatibility implementation.

The fixture has two hostile houses with actual owned land factories and water-bound shipyards, two trainable land vehicle types and two trainable naval vehicle types. Indigo's country list pre-promotes one of each; Ochre lists only one naval type. Four actual paid 75-credit units per phase (eight distinct unit IDs, 600 credits) leave the appropriate land/sea factory, with actual delivering-factory backreferences, paid produce events, Clear/Water terrain and measured ranks. The spy executes an ordinary hostile Occupy command on the enemy land factory and reaches it at tick 529 on the fixture. The target remains alive and enemy-owned; the spy is consumed. The real CombatantUi production/infiltration subscriptions are initialized for both houses, with inert unrelated renderer/sound ports. The test reads the UI's model after the genuine BuildingInfiltration event, never injecting a factory-veteran flag or manually calling a sidebar refresh.

| Mode | Starting ranks (land ordinary, land listed, naval ordinary, naval listed) | Post-spy factory veteran flags (land, naval) | Paid post-spy ranks | Cameo frame indices before → after |
|---|---|---|---|---|
| Ordinary land factory spy, #169 and stock | 0,1,0,1 | true,false | 1,1,0,1 | 0,3,4,7 → 1,3,4,7 |
| Explicit Ares custom vehicle + naval bonus, #169 and stock | 0,1,0,1 | true,true | 1,1,1,1 | 0,3,4,7 → 1,3,5,7 |

The second row is an existing explicit Ares `SpyEffect.Custom=yes` / `SpyEffect.VehicleVeterancy=yes` / `SpyEffect.NavalVeterancy=yes` control, not a native #169 claim. It ensures the proof does not require naval icons to remain base when an actual distinct naval veteran grant applies. Neither effect changes enemy flags, country identity or its displayed icons. The ordinary post-spy naval frames remain byte-identical to their pre-spy observations, while the land ordinary rank and frame both change. Repeated reads during the landed production phases do not alter the game hash.

The baseline passes all four cases; there is no actual red or runtime fix to report for B83. Existing separate Vehicles/Ships queue-to-factory category mapping and country grants already produce the expected result. No profile, marker, simulation, production, or sidebar code is modified. The offline Chromium qualification imports the shipping UI class, sidebar model, SidebarCard and UiObjectSprite/ShpBuilder mesh path, and checks selected frame indices and independently generated pixel values using eight unique 60×48 SHP frames. It runs four scenarios totaling 32 actual paid units with zero external resources, page errors or sockets. No protected art, music or audio is loaded.

From `redalert2`:

- `bun test src/test/game/NpatchNavalCameoAfterSpy.test.ts src/test/game/NpatchPrepromotedCameo.test.ts src/test/compatibility/AresCameoSelection.test.ts src/test/compatibility/AresCameoPalettes.test.ts src/test/compatibility/AresPcxCameos.test.ts src/test/compatibility/PhobosCameoPriority.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-naval-cameo-after-spy.ts`

Ordinary trainable land/naval vehicles and exact country lists are covered. Contradictory untrainable naval lists, naval infantry, considered-aircraft, other rank grant policies, custom asset decoding, native-retail visuals and native behavior are unqualified.
