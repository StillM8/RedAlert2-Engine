# NPatch Extended #169: experience from a controlled unit's kill

[The maintainer’s release manual](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (build #169, 2010-12-30, section 2 item 5) assigns a configurable share of a trainable subject's earned experience to its mind controller. The general setting is MindControllerGainExperienceRatio, default zero. A full share leaves the subject with zero, and an untrainable subject creates no experience for either. The existing Ares per-type Experience.MindControl* settings do not implement this global rule.

Only an explicitly selected YR #169 edition enables the new allocation; the ordinary kill dispatch still handles scoring filters, promotion, and each recipient’s own experience threshold. The split applies to the award actually credited to the controlled object, not unrelated airstrike/passenger recipients. A permanent ownership transfer has no living controller to credit. For values above one we apply the specified controller multiplier but never subtract XP from the subject. The manual specifies the subject gets nothing in that range; the controller’s exact excess payout and cross-extension behavior have not been compared against a native binary.

The authored acceptance map uses a controller, an enemy vehicle, and an enemy building worth 1200. A normal capture order establishes ownership, then the newly controlled vehicle is ordered to attack the target. No object’s owner, experience, health, or rank is forced. Before the patch, 30% produced 0/1200; after it, 360/840. Other cases cover zero/omitted, 100%, over 100%, a nontrainable subject/controller, permanent capture, and a non-#169 edition. These are simulation and player-action checks, not a claim about a complete mod, network match or original native binary. The change bumps only the opted-in edition’s content identity marker.

From `redalert2`:

    bun test src/test/game/NpatchExtended169MindControlXP.test.ts src/test/game/NpatchExtended169Passenger.test.ts src/test/compatibility/{AresCustomizableVeterancy,MindControlVehicleThiefLifecycle,NpatchExtended169Selection}.test.ts

The same map can be run in Chromium with five separate scenarios. The script bundles its own test fixture and does not require a running server:

    bun scripts/qualify-npatch-mindcontrol.ts

The two test buttons send ordinary capture/attack orders through the player action queue. They are not a native battlefield or art comparison.
