# Ordinary YR direct prone infantry damage order

The pinned community matching retail YR 1.001 CD source
([c2166a4](https://github.com/gibbo101/ra2-decomp/tree/c2166a428ebb1393ed1ec78b404eecdb1d9e803d),
target MD5 `937b14db32f07ee47e92a8114ebdbdde`) reports
`InfantryClass::Take_Damage` (0x00517FA0),
`ObjectClass::Take_Damage` (0x005F5390) and
`Modify_Damage` (0x00489180) as MATCH in
[the progress report](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/data/progress.csv).
For ordinary positive, non-forced
[infantry damage](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/infantry.cpp#L262-L276),
prone scaling is converted to an integer, with a minimum of one,
before the base object path executes
[armor modification](https://github.com/gibbo101/ra2-decomp/blob/c2166a428ebb1393ed1ec78b404eecdb1d9e803d/src/combat.cpp#L80-L97).
The project formerly multiplied by both ratios before one final
integer conversion.

In the authored witness, an ordinary vehicle uses genuine normal
attacks against an ordinary unarmored organic infantry unit. The
first standing shot deals 16 HP and causes genuine suppression.
The next unmodified 13-point shot, with 50% prone and 125% armor
modifiers, used to deal 8 HP because the project kept the raw
6.5 intermediate. The matched native integer ordering gives a
6-point intermediate before armor and therefore 7 HP. A real Stop
allows the existing suppression timer to expire; a further ordinary
standing hit still deals 16 HP. A separate low-damage witness
exercises native minimum-one before armor.

The independently versioned fix
`yr-ordinary-prone-infantry-integer-damage-v1` applies only to
mounted stock YR legacy profiles, actual unmodified ordinary direct
ground vehicle projectile impacts, a hostile genuinely suppressed
prone ground infantry target with ordinary none armor, flat terrain,
zero distance/spread, neutral human house and target multipliers,
no invulnerability/warp/shield or special delivery. Ambiguous
float intermediates, zero legacy damage, out-of-bound damage,
nonordinary terrain/delivery and alternate profiles remain unchanged.
The fix is a post-admission direct positive body calculation; it
changes no targeting, suppression duration, weapon timing or effects.
Normal recorded replay reproduces the observed game state.

These are matching-source and authored gameplay comparisons, not
independent original-native runtime observations, general infantry
damage parity, physical LAN or native CnCNet interoperability.
