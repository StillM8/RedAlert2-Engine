# NPatch compatibility: open-topped passenger experience

**Scope:** One runtime behavior for a package declaring NPatch Extended build 169 on Yuri's Revenge. This is not support for all of NPatch, or proof that a named NPatch mod is playable.

## Source and selection

[LH_Mouse's Extended #169 release notes](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (manual updated 2010-12-30, section 2, item 2) distinguish the original vehicle-only kill credit from the optional extension. The mod may opt in per vehicle with `OpenTopped=yes` and `TrainPassengers=yes`. If its firing infantry is trainable and not elite, it gets the kill XP **instead of** the carrier; otherwise the carrier is eligible. A vehicle firing its own weapon keeps its kill. This is not the similarly named Ares passenger-promotion option.

Set `Extensions=npatch-extended-169` in the package's existing `modcd.ini` `[General]` declaration (alongside its existing ID, name and YR base profile). A case-insensitive exact declaration enables this behavior only when the YR mod is mounted. A DLL name, the bare INI tag, classic SE/AE, unversioned NPatch, or an unrecognized build does not enable it. Switching away clears the edition. The semantic change contributes to match identity; the default does not change ordinary content hashes. Automatic identification of an unannotated original mod's exact NPatch binary is not implemented.

## Runtime evidence

The tests use authored units and actual GameFactory ticks, normal EnterTransport and Attack actions, projectile damage, target destruction, and the live veterancy path. On the original engine the opted-in passenger got 0 XP and the carrier 11. With the change it gets 11 and the carrier 0. Six controls each return 11 to the carrier: stock profile, omitted flag, explicit false, elite passenger, untrainable passenger, and a carrier firing its own weapon with a passenger on board. The separate package-selection test covers classic tags, other builds, RA2 and profile reset. Run inside `redalert2`:

    bun test src/test/game/NpatchExtended169Passenger.test.ts src/test/compatibility/NpatchExtended169Selection.test.ts
    bun test src/test/game/OpenTransportScenario.test.ts src/test/compatibility/AresCustomizableVeterancy.test.ts src/test/compatibility/AresMultiEngineerPolicy.test.ts src/test/content/PackageProfile.test.ts
    node node_modules/typescript/bin/tsc -p tsconfig.build.json

These are engine-level authored tests, not a native side-by-side playtest. Firing identity is recorded on the specific proxied weapon, not inferred from whoever happens to be aboard at impact. The existing proxy models a selected firing passenger, not independently firing every seated infantry. In-flight shooter identity across cold restore, full original mod battles, and same-tick attribution against the original executable have not been qualified. Other Extended #169 features and classic SE/AE coverage remain separate work.
