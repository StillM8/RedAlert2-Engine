# NPatch Extended #169 B43 — mirrored authored sprite origins

**Evidence-only** on B69 base `79766f5c73cf1749a03dc38d4143de9b9f14a53b`, tree `01744b238ed701e3c9e468f7cb6d7c3693210d0e`. No production, simulation-profile, snapshot or transport change.

## Source and scope

The [NPatch Extended #169 maintainer manual, section 3 item 43](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes balancing the fictional Aegis art's opposite-side launch count. It does not specify odd-sized, interrupted or continuously turning bursts, nor a new generic targeting rule. The following proof concerns **complete even authored fictional game salvos**; no native Aegis definition or proprietary art was used.

Current game source already alternates the signed authored lateral origin of ordinary non-aircraft burst shots in `Weapon.fire` and uses the actual turret facing for the local sprite origin. The separate alternate-art table remains unchanged. `RenderableFactory` creates the genuine Projectile visual, `RenderableManager` sets its position from the actual spawned game object, and its ordinary pending render queue builds the SHP mesh. This is game-art positioning research only, not a modification to the underlying simulation or any real-world targeting/trajectory design.

## Authored game and exact visual qualification

The new synthetic map builds a genuine naval unit in a three-by-three authored water patch and an actual AircraftType owned by the other player. The aircraft is commanded by its owner using the ordinary ActionsApi/turn queue to move and settle airborne over an authored water cell. The naval player subsequently issues the real normal Attack order against that live airborne game object. The target is already airborne when both complete salvos begin and remains airborne through the sequence. Cases use cardinal authored unit facings, true turret orientation, even counts of two or four shots, and two complete salvos per case. The stock profile, a separate ground-only source/target type, zero authored lateral art, and a negative authored lateral art value serve as independent controls.

- For all four cardinal facings, each complete four-shot authored salvo alternates the two opposite lateral sprite origins, with two on each side of the authored center; the opposite-facing cases reverse the corresponding world-space side placement. The two-shot cases give one visual origin on each side. A negative authored lateral value reverses the initial side and still balances each full salvo; zero remains centered throughout.
- Every real ObjectSpawn is paired with its actual WeaponFire and later ObjectUnspawn. No direct simulated shot or artificial origin was injected. The selected actual factory-created Projectile renderable has the expected authored synthetic sprite name, one real mesh, and the exact world origin recorded by the game at spawn. The independently created test SHP has 32 distinct 12×12 palette-index frames, with no original content. The actual renderer queue is processed at the observed spawn before later simulated motion to sample the launch pose; the ordinary update then proceeds normally.
- In Chromium, each spawn's selected real sprite is drawn through the actual WorldScene camera and GPU. Other already-present projectile roots are temporarily hidden only for that framebuffer sample and then restored. The selected scene transform, geometry, shader and synthetic palette are unchanged. Every observed sprite has positive authored-color framebuffer coverage. The ordinary game cleanup also retires the visual root when its game object leaves.
- In every case the separate presentation-detached execution follows the exact same game orders and terrain but has no renderer. All per-turn logical data, PRNG/world hashes, real spawn/fire/unspawn records, and the final game state match. No presentation callback changes the authoritative hash.

## Qualification

- Twelve new authored cases pass on unchanged production implementation. Twelve offline Chromium scenarios produce 88 individually GPU-visible actual spawned sprites and 1,434 matched attached/detached logical simulation samples; no page errors, external requests or sockets.
- Commands (from `redalert2/`):
  - `bun test --timeout 60000 src/test/game/NpatchMirroredSalvoOrigins.test.ts`
  - `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-mirrored-salvo-origins.ts`

Scoped authored even salvos only. Native Aegis content/art, odd or cancelled bursts, arbitrary moving/continuously rotating launchers, native effects or frame parity, real assets/audio, active save checkpoints and live network/native testing remain unqualified. No general gameplay or real-world weapon capability claim.
