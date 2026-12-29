# Ares IFV rearm after the last gunner exits

References, pinned to versioned source:

- [Ares 3.0 Gunner manual](https://github.com/Ares-Developers/Ares-Docs/blob/84147a4f224d106f3b1ab503a4a07bf8fed3d6ab/_sources/new/gunner.txt): the first passenger supplies a zero-based mode, while the weapon, turret mapping and custom active-weapon UI label use one-based INI slots.
- [Antares turret loading implementation](https://github.com/Phobos-developers/Antares/blob/9ae89e3296ac726b48863c634ea331e19eccf405/src/Ext/TechnoType/Body.cpp), LoadTurrets: reads the legacy named turret/weapon mappings and permits an explicit nonnegative per-weapon mapping to override them.
- [Antares gunner hooks](https://github.com/Phobos-developers/Antares/blob/9ae89e3296ac726b48863c634ea331e19eccf405/src/Ext/Techno/Hooks.cpp), UnitClass_RemoveGunner: restores the host's pre-gunner temporal state.
- [Phobos pinned removal call path](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/src/Ext/Techno/Body.Update.cpp), passenger deletion and type update call RemoveGunner and reassign a gunner only when a passenger remains. These call sites do not expose the opaque native body of RemoveGunner.

The simulator's ArmedTrait initially selects special-weapon slot zero;
its stock GunnerTrait also restores that ordinary slot upon emptying.
The Ares decision used to return undefined without a passenger. Thus
the runtime's tracked mode changed to zero but it never actually rearmed
the host, and its previous repair weapon/turret persisted.

Empty Ares Gunner hosts now use the same ordinary mode zero (Weapon1)
as the existing stock path. If the author supplies WeaponTurretIndex1,
it applies when valid; when absent, the existing legacy Normal turret
mapping is retained. WeaponUIName1 is used while Weapon1 is active.
Occupied mode mapping and the shared weapon-targeting rules are not
changed. The correction does not depend on an object type ID.

## Authored actual-game verification

    bun test src/test/game/AresIfvEmptyMode.test.ts src/test/compatibility/AresIfvRuntimeIntegration.test.ts src/test/compatibility/AresTechnoRuntimeAdapters.test.ts
    RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-ares-ifv-empty.ts

A renamed FIELDVAN costs160 and a renamed engineer RIDER costs100.
Real factories deliver both; the player orders the engineer to enter,
repairs authored damaged targets in mode2, unloads and orders a normal
attack on the enemy. No test assigns health, passenger membership or the
selected weapon slot. The test runs explicit WeaponTurretIndex1 (different
from the legacy mapping), missing explicit base mapping (legacy Normal),
and stock controls.

On exact baseline B27, both Ares cases unloaded the actual engineer but
remained on repair weapon MEND, slot2 and turret2. The mode bookkeeping
said zero, and an enemy attack produced no shots/damage. The stock
control correctly rearmed. The baseline Chromium assertion also failed.

Corrected: both Ares cases display the authored base tooltip and use
STANDARD, slot0/turret1, initially and after unloading. Three ordinary
shots at ticks789/819/849 reduce enemy health100 to85. Actual occupied
repair and paid production result objects were identical before/after
for both Ares cases; the entire stock control result was identical.
Three Chromium 158.0.8127.0 authored matches passed without uncaught
page errors or external requests. The exact combined NPatch B37
organic-repair and IFV source passed 12 gameplay tests/479 assertions;
the combined gate contains no new WeaponTargeting change from this slice.

This proves only the authored ordinary engine lifecycle, not native
opaque RemoveGunner numeric internals, all valid/invalid weapon mapping
combinations, native multi-passenger ordering, voxel geometry, or a
whole installed mod. No original game assets or music are included.
