# NPatch Extended #169 B59: ranked attached-particle cooldown (unqualified)

LH_Mouse's [Extended #169 manual, section 3 item 59](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes veteran/elite reload bonuses on weapons with an attached particle system in relation to the system's lifetime or the associated particle's MaxEC. **The exact feature is not implemented/qualified in the B71 runtime.** This B72 work records a genuine gameplay diagnostic and adds ordinary no-attachment rank controls only. It does not count a diagnostic that observes the missing attachment as a compatibility pass.

## Authored actual baseline

The normal `GameFactory` fixture uses map-authored rank 0, 1 or 2 (real rookie/veteran/elite, not a test setter), a trainable ordinary Blue PROBER, an actual stationary Amber hostile building target, and an independently authored small direct game effect. In the ability-positive fixtures, `VeteranAbilities=ROF` and `EliteAbilities=ROF` resolve the global `VeteranROF=0.5`; the ability-negative controls preserve actual veteran/elite rank but do not author ROF ability. The ordinary virtual weapon's base reload is 30 and its authored art metadata is `FireUp=4`. No music, original sounds, image assets or actual game-native data are used.

The actual Attack command at tick 35, real selection and actual Stop are serialized/deserialized through the normal action factory, queued in the shipping solo turn and recorded with Blue as the canonical issuing house. Four genuine weapon fire events, matching detonation and damage events, and 40 HP of actual target damage are observed. Each shot completes the actual fire-up wait 4→0; the normal effective cooldown counts downward on real turns. Stop clears the task and the following 70 ticks are silent.

| Actual map rank / authored ability | Effective normal cooldown | Actual fire event ticks (includes FireUp) |
|---|---:|---|
| Rookie | 30 | 40, 75, 110, 145 |
| Veteran or elite, ROF ability present | 15 | 40, 60, 80, 100 |
| Veteran or elite, no ROF ability | 30 | 40, 75, 110, 145 |

These are ordinary **nonparticle** controls. They also verify the actual shot target identity, target HP, ordinary ability gates, warm-up/cooldown state, and absence of unrelated particles. Both stock and #169 pass these controls. The positive ordinary control suite is eligible for the usual tests and does not assert that a missing B59 feature must stay missing.

## The attached-particle prerequisite is absent

In fresh standalone diagnostic games, the identical weapon explicitly authors its own `AttachedParticleSystem=MarkerSystem`. A named ParticleSystem with `HoldsWhat=MarkerParticle` and an independently authored harmless Spark ParticleType really is present in the engine's parsed registries. The four variants are short Lifetime/MaxEC 5, long Lifetime/MaxEC 60, omitted Lifetime with MaxEC 5, and omitted Lifetime with MaxEC 60. The short authored limit is below both ranked 15 and base 30 cooldown values, while the long limit is above both; the observation does not hinge on the unresolved boundary interpretation.

For each actual shot the diagnostic inspects the genuine weapon instance and authoritative merged rules section, the registered system/type, the actual emitted event, and the game-owned particle-runtime snapshot/damage-cloud state on every turn. These are the observations:

- The authoritative raw weapon section contains the attachment name, and the actual weapon instance references that actual rules object. The `WeaponRules` parser does **not** expose or resolve a weapon-level `AttachedParticleSystem` property. The system registry itself correctly retains the authored Lifetime, if present, and the held particle's MaxEC.
- Across every shot and all subsequent real ticks the CPU particle runtime remains at `nextId=1` with zero particles, and its damage-cloud runtime remains empty. Inspecting the allocation counter as well as the active list excludes an actual transient emission/expiration from this simulation path. The fixture never invokes `spawnAresDamageParticle` or synthesizes a particle, timer or lifecycle event.
- The directly observed shot cadence and every full sampled gameplay state/hash are identical to the independent ordinary no-attachment game. In particular, the ranked effective reload remains 15 and the shots remain 20 ticks apart even when the authored system Lifetime and/or held particle MaxEC is 60. The apparent short-lifetime timing is not a qualified B59 case because the attachment never exists in runtime.
- The existing weapon `UseSparkParticles` visual and projectile-level `AttachedSystem` smoke trail are **different** paths. Neither was enabled or substituted. The CPU particle coordinator and its direct test/world adapter are not a real weapon-level attachment emission route.

Source inspection confirms that `WeaponRules.ts` reads `UseSparkParticles` but does not parse the weapon attachment key, and `Weapon.ts` calculates ranked cooldown through its ordinary veteran multiplier without a corresponding particle lifetime check. A full compatibility change would first require a real weapon-attached system resolution/emission/lifecycle path with grounded lifetime precedence, existing stock and ability semantics, deterministic ownership/state rules and strict checkpoint consideration. Neither the exact native lifetime threshold precedence nor that missing attachment behavior is inferred here. Adding a numeric cooldown clamp without a genuine attachment lifecycle would not qualify the documented feature. No runtime change, new simulation state, checkpoint relaxation, or compatibility marker is introduced.

## Verification and how to reproduce

The regular focused tests include ten ordinary rank/ability-control scenarios and the three neighboring existing ParticleSystem registry tests. The separate **diagnostic** entrypoint runs 34 genuine authored games in each Bun and offline Chromium execution: ten ordinary controls plus 24 authored weapon-attachment observations across both profiles and all actual ranks with the ROF ability available. It compares 4,512 full paired tick projections and hashes for the observed attachment/no-attachment equivalence, including warm-up, cooldown, firing, HP and particle counters. The Chromium fixture rejects all external resources, sockets, page and console errors.

From `redalert2`:

- `bun test src/test/game/NpatchRankedNonParticleCooldown.test.ts src/test/compatibility/AresParticleSystems.test.ts`
- `bun scripts/probe-npatch-ranked-particle-cooldown.ts --bun`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/probe-npatch-ranked-particle-cooldown.ts`

The standalone probe's successful execution means it has verified and **reported the present blocker**, not that B59 passes. It expressly outputs UNQUALIFIED, and is not part of the normal acceptance suite. Once actual weapon-attached particle systems are implemented, replace the current absence diagnostic with real lifecycle and rank-dependent B59 qualification. Native client, owned-content, other particle/emission types and active checkpoint parity remain unqualified.
