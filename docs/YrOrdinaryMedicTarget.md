# Ordinary YR infantry medic target eligibility

The pinned community matching retail YR 1.001 CD source
([c2166a4](https://github.com/gibbo101/ra2-decomp/tree/c2166a428ebb1393ed1ec78b404eecdb1d9e803d),
target MD5 `937b14db32f07ee47e92a8114ebdbdde`) reports
`InfantryClass::Can_Fire` 0x0051C8B0 and
`InfantryClass::What_Action` 0x0051E3B0 as MATCH in
[the progress report](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/data/progress.csv).
The native infantry [firing eligibility](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/infantry.cpp#L1712-L1728)
rejects negative weapon fire for a non-infantry target;
[its action selection](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/infantry.cpp#L2273-L2294)
only offers healing to an injured allied infantry unit.
The stock full-health condition is already held.

The project formerly admitted an ordinary negative infantry weapon on
any injured friendly non-air unit. In the authored witness a genuine
player medic Attack on a damaged own ground vehicle dealt five real
negative projectiles and attributed heals, restoring the vehicle from
50 to 100 HP. Force Attack was also considered valid. This is not the
native infantry target class restriction, even though the fixture's
warhead permits the vehicle armor.

The new stock-only simulation fingerprint
`yr-ordinary-medic-infantry-target-v1` guards direct ordinary ground
target admission for actual live conventional foot infantry, an
equipped negative primary direct inviso ground weapon, and a friendly
live ordinary ground vehicle. It rejects the negative weapon path
without changing move/boarding, weapon effects, health or projectile
amount. Normal and force attack validation and active re-admission
use the same target checker. The fixture reproduces no fire/no heal
for both normal and force orders and retains full ordinary infantry
healing, the full-health rejection, RA2/MO/named/unmounted profiles,
and vehicle-based repairers. Specialized profile, unusual projectile
or ambiguous object contexts retain prior behavior. This is not a
claim about every medic-like mod unit, AI or native game execution.

Recorded actual project actions independently reproduce the observed
owned vehicle and infantry HP traces. No retail assets are needed.
