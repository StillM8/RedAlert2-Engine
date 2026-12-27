# NPatch Extended #169 F07b: alternate firing-origin table

Primary reference: [LH_Mouse, NPatch Extended #169 maintainer manual, second feature 7](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), revised December 30, 2010. This is the spatial half of the same documented battleship-style feature as [ROF-based burst delays](NPatchExtended169BurstRof.md). It adds the five indexed alternate FLH triples to the selected normal firing offset in shot order (indices zero through four repeated), suppresses normal lateral mirroring, and requires an authored Burst greater than one. No authenticated native executable or immutable manual is available.

On the explicitly selected YR #169 edition, with TechnoType UseAlternateFLH=yes and an ordinary authored multi-shot firing weapon, add the art's AlternateFLH0..4 components to the actual selected base firing FLH. Independent UseROFAsBurstDelays selection is not required. Use the ordinal before final-shot reset, modulo five; new burst starts at zero. Do not alternate the lateral sign. Existing turret/body transforms, offset, bounds, elevation, ammo, burst timing and rendering routes remain. Existing prism alternate accessors are unchanged. Missing/malformed/non-finite slots contribute zero as conservative validation, not replication of native malformed data. Sixth slot ignored. Nonprofile, missing/false flag, Burst=1 retain existing mirrored behavior. Aircraft spawner launches excluded; proxy and mixed extensions unqualified.

## Actual authored player action evidence

The scenario starts normal map/rules/art and submits a normal Attack; aircraft first take off via Move. Actual ObjectSpawn positions and WeaponFire events are observed, along with resulting health. No unit position, weapon state or HP edits at runtime. Independent rotation oracle tolerance is below 0.75 lepton for the existing deterministic trig lookup.

| Scenario | Observed behavior |
|---|---|
| Vehicle, Burst=8, both flags on | Nine actual shots, nine damage. Slots 0,1,2,3,4,0,1,2 then new burst slot0. Actual first five origins (5842,32,5818), (5869,42,5733), (5816,54,5839), (5854,18,5758), (5824,78,5907). Sixth tag ignored. |
| Outside edition, false/missing flag, Burst=1 | Existing mirrored or ordinary single-shot origin. Same fixture first stock origin (5824,28,5808). |
| Missing/non-finite slot | Zero alternate offset without lateral mirroring; remaining slots unchanged. |
| Actual secondary/elite weapon | Uses own normal SecondaryFireFLH/ElitePrimaryFireFLH with alternate offset. |
| Different facing and no ROF-delay flag | Independently rotated alternate origins, distinct stock burst timing. |
| Infantry, building and flying aircraft | Actual nine-shot damage and same origin arithmetic; aircraft opts into both F07b flags. Alternate-only aircraft grouping/native timing not tested. |
| Cold campaign checkpoint after sixth actual shot | Captured index5/2 remaining, HP9994. Six action-replayed historical shots match and 48 following turns retain equal world hash, HP and weapon state; at least four actual post-checkpoint origins, IDs, shot ticks equal. Existing codec, no canonical state changes. |

## Actual Chromium render proof

The browser fixture receives each live emitted Projectile ObjectSpawn and uses the production Projectile renderable's create/onCreate path. It supplies the same game object to its real LaserFx, verifies the resulting mesh start/end match the runtime projectile origin and target within 0.002 world leptons (float32), and renders the mesh through the real Three WebGL renderer in a neutral authored camera and scene with no retail artwork. The script reads GPU red pixels near the expected projected firing origin and midpoint on each shot. Five distinct initial projected starts (122,200),(131,227),(112,199),(126,214),(115,184) repeat with the five authored barrel positions. This establishes actual laser geometry/rasterization of live authored shots, not a drawn debug line, native visual comparison or a claim about sprite/voxel artwork.

## Requalified source and test results

Before the change the initial six authored groups had one control pass and five failed alternate-origin requirements. An earlier complete browser run passed 12 matches and 108 real laser meshes before finite-value validation. The local workspace subsequently disappeared. The authored source transformations and tests were recreated from the private source-only recovery recipe, not assumed byte-identical to the lost working tree. Recovery started from the verified exact eleventh tree 92b97bb8891f486b60aa1e05f07b54015f5e99b9 and reapplied the independently preserved F16 patch to the exact original F16 tree dadce5632b3b66696b01c4010e7d442b2f16fd79. The reconstructed local F16 parent commit is 243c007380fc722096ec40494ff225ab47de1748; the previous pre-loss independently qualified F16 commit was 7badc97b1935fd5684d983b6d783093b2e98ffa0. The recovered tree uses the unchanged pinned Bun 1.3.10 frontend lockfile.

The recreated F07b source, including the finite offset guard, was independently requalified: 57 focused tests, 1007 assertions, zero failures; both TypeScript configurations exited 0. Chromium 158.0.8127.0 passed 13 authored matches, 117 actual emitted laser meshes and GPU readbacks, including the non-finite slot control; no page/console errors, external requests or WebSockets. The actual cold campaign test retains identical weapon state, HP and world hash for 48 turns after restore and exact next emitted origins.

Commands from frontend:

- `bun test src/test/game/NpatchExtended169AlternateFlh.test.ts src/test/game/NpatchExtended169BurstRof.test.ts src/test/game/BurstEffectCheckpoint.test.ts src/test/game/AresWeaponAmmoRuntime.test.ts src/test/game/NpatchExtended169Prism.test.ts src/test/compatibility/AresPrismForwarding.test.ts src/test/game/NpatchExtended169Gattling.test.ts`
- `node node_modules/typescript/bin/tsc -p tsconfig.build.json`
- `node node_modules/typescript/bin/tsc -p tsconfig.e2e.json`
- `RA2_CHROMIUM=/tmp/chromium bun scripts/qualify-npatch-alternate-flh.ts`

NPatch content identity v17 follows F16 v16. Garrison/passenger/spawner, alternate-only aircraft grouping, mixed extension behavior, native timing and scaling, authored sprite/voxel muzzle presentation and other projectile visual effects remain unqualified. No native/crossplay/full-game claim. No full regression suite duplicated; combined integration has its own responsibility.
