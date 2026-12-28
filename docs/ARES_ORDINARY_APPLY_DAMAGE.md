# Ares ordinary ground-shot ApplyDamage opt-out

## Pinned contract and bounded behavior

The [Ares manual at 84147a4](https://github.com/Ares-Developers/Ares-docs/blob/84147a4f224d106f3b1ab503a4a07bf8fed3d6ab/_sources/new/weapons/damage.txt)
describes the optional WeaponType switch `ApplyDamage`. The
[Antares 419626d Fire hook](https://github.com/Phobos-developers/Antares/blob/419626d27878b051dbbd762e28b3e894c7c48dee/src/Ext/Techno/Hooks.cpp#L1905-L1919)
decides conventional damage at fire time; the
[WeaponType reader](https://github.com/Phobos-developers/Antares/blob/419626d27878b051dbbd762e28b3e894c7c48dee/src/Ext/WeaponType/Body.cpp#L108)
reads a nullable flag. Native conventional fire defaults to true;
special sonic/fire-particle defaults are distinct and are **not**
implemented by this bounded correction. The
[pinned bool parser](https://github.com/Phobos-developers/Antares/blob/419626d27878b051dbbd762e28b3e894c7c48dee/src/Utilities/Parser.h#L153-L169)
recognizes the first normalized character: `1/T/Y` are true, `0/F/N`
are false, other or missing values are unset. For the ordinary slice,
an unrecognized value such as `off` retains the previous damage path.

With explicitly false `ApplyDamage`, the positive conventional shot from
an ordinary nonorganic ground vehicle's own primary/secondary gun aimed
at an ordinary nonorganic ground vehicle fires and creates its projectile
as usual; it instead composes zero conventional damage on that projectile
before spawn. Raw authored `Damage` stays available to targeting and
weapon eligibility. The existing per-shot multiplier accounts for both
the target HP projection at spawn and actual impact. There is no new
projectile state, global damage setter, warhead mutation, ammo, ROF,
trigger, HealthTrait, or save codec change. Omitted/true and unrelated
untagged weapons retain their original path.

The initial implemented slice is plain Ares-style rules (NPatch and
Phobos edition switches off); positive, ground direct invisible
projectiles or simple ROT=1 travel; no area spread, special warhead,
authored effect/animation payloads, healing or special delivery route.
Mixed edition profiles, sonic, wave, flame/fire-particle, beam, capsule/
limbo, airburst/splits, shrapnel, death weapon, passenger proxy/gunner
and other specialized paths are deliberately held. This is not a
claim of native behavior for those other paths or visuals. The new
shared simulation marker is `|ares-ordinary-apply-damage-v1`.

## Actual qualification

Run from `redalert2/`:

```sh
bun test src/test/game/ObservedAresApplyDamage.test.ts src/test/game/ObservedAresApplyDamageExcluded.test.ts src/test/compatibility/AresOrdinaryShotDamage.test.ts
```

These are original authored two-human ordinary skirmishes through
GameFactory, real selected Attack order, normal turn manager and actual
replay serializer. A 23-HP ordinary shot and separate 11-HP untagged
follow-up are observed at the same action schedule as the positive
controls, both with paid-in-ammo emission, allocated projectile IDs and
cooldown. Both supported delivery variants protect the target from the
tagged conventional hit; the independent untagged shot still lands.
A finite shot is reconstructed from action history through a real
in-flight tick-12 frontier then continued via normal live turns. All
241 live/cold-replay observations and event arrays compare; this is
command-history reconstruction, not an active-projectile world snapshot
restore or general codec qualification.

Unchanged controls include omitted/true, idle, unrecognized `off`,
particle and wave/ambient delivery, area damage and plain mixed NPatch/
Phobos profiles. The held pairs represent unchanged prior project
behavior, **not** native special-weapon parity. No native gameplay,
owner game/mod assets, art/audio or browser were used for this gate.
