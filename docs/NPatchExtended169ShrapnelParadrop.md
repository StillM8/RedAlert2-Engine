# NPatch Extended #169 B48 — ordinary shrapnel child collateral during actual infantry descent

## Version and bounded behavior

Reference: [LH_Mouse's original Extended #169 manual](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), updated December 30, 2010, first posted January 2, 2011, section 3 item 48. It describes blocking shrapnel-weapon damage to parachuting infantry. This bounded implementation does not claim native targeting, shrapnel geometry, rendering, all special warheads, or another patch edition.

The legacy shrapnel target scan already omits infantry in Paradrop stance. However, an actual child projectile can legitimately target a nearby ordinary object. Its own positive-spread impact independently admits the descending infantry as collateral. This engine's ordinary paradrop sets the infantry stance and creates a real non-cancellable ParadropTask, but can retain Ground zone while at positive height. Zone alone is not the correct witness.

The selected NPatch-only ordinary positive-spread invisible direct child uses its existing private isShrapnel provenance from Projectile.createShrapnel. In the existing Projectile.completeDetonation per-object target filter, only infantry in actual Paradrop stance with an active ParadropTask and positive height are excluded. The existing body/effect eligibility and Firestorm filtering remain unchanged for other objects. No new projectile state, shrapnel selection, allocation, child count, radius, RNG, physics, global targeting, replay or save codec logic. Omitted edition, mixed Phobos, ordinary direct impacts even with the same warhead, landed infantry, nonpositive/zero-spread, nested or special projectile/weapon/warhead paths and authored active effects are held. We did not establish a valid same-tile zero-spread child case, so it remains unqualified. Profile fingerprint rises from v49 to v50.

## Actual authored baseline and controls

Exact source baseline B45 976fd155b2bb0e16ab36f0a0b5901ce78868640e, tree bf5b372ac67e33f796964937017bf63b49305324; authored test-only commit 48cc5b699fe74e70e1877abc425a930b51764419. Eight actual two-human skirmishes through the normal GameFactory, selected attacks, conventional projectiles and real player AmerParaDrop activation. No direct world/HP/stance mutation, native binary or owner assets. The target appears at [24,18] as a real registered Blue infantry, altitude 256, t110; not the requested [24,22] drop center. Canonical fall continues to t144. The earlier failed assumed Air-zone and premature Ground-based endpoint observations are retained privately as setup evidence. The final oracle verifies actual task completion, not zone alone.

A genuine normal Amber parent fire at t130 allocates projectile 10 and impacts ordinary CENTER id4 [25,18] for 1HP. Actual same-turn ShrapnelWeapon allocates child11, retains Amber house (loose projectile has no source entity) and targets ordinary NEIGHBOR id5 [24,19]. Its ChildWH cell-spread impact deals 20HP to the neighbor and center. On the unchanged engine it also removes 20HP from the falling infantry at actual altitude 96, leaving 80HP. A near-landing t142 case still has a genuine falling task and positive floating altitude at impact; old 20HP damage also occurs. The strict red tests produce two intended failures and six passing controls.

After correction, only those two ordinary selected-profile falling child victims keep 100HP. Normal parent and child IDs, targeting, recorded actions, actual neighboring damage, detonation timing and cells, RNG and other actors remain unchanged. Real landed child, ordinary direct same-warhead falling impact, stock falling/landed, mixed-profile falling and active Ripple.Radius=5 child controls retain 80HP and complete raw observations byte-identical to baseline. All eight actual canonical per-frame observations and events reproduce exactly from ordinary Replay serialization, with Blue t30 superweapon input and Amber real selection/attack t130, t142 or t144. This is cold command-history replay, not a rehydration of an active projectile or world save.

## Verification

Run from redalert2:
- bun test src/test/game/NpatchShrapnelParadrop.test.ts
- bun test src/test/compatibility/NpatchShrapnelParadropDamage.test.ts src/test/compatibility/ExtensionProfileHashMarkers.test.ts
- bun scripts/research-npatch-b48-shrapnel.ts (raw observed cases and complete live/cold equality)
- Both existing application and e2e TypeScript checks.

The parsed rule gate tests are not substitutes for authored behavior. No browser/native asset/native lockstep or complete NPatch release qualification.
