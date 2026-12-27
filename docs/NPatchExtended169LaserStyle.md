# NPatch Extended #169 B22: direct single-color laser presentation

The pinned [NPatch audit](NPatchExtended169Audit.json), §3 B22, describes
different laser flags/colors selecting their intended visual styles. Its
primary-reference version is maintainer LH_Mouse's December 30, 2010
manual (#169). The audit's acceptance is a proposed engine check, not a
native framebuffer or full layered-laser specification.

## Reproduced gap and limited correction

The exact combined B61 baseline already parsed the weapon-local
`LaserInnerColor` tuple in WeaponRules. Its direct projectile renderable,
however, constructed a red LaserFx whenever IsHouseColor was false,
regardless of that authored tuple. The prism-support presentation path
already uses the parsed color as linear RGB channels divided by 255.
This correction follows that existing convention on the ordinary
single-color direct IsLaser branch of the explicitly selected #169 profile.

The existing LaserFx geometry, source/target, thickness, duration, additive
material, animation fade, removal, and actual game object remain unchanged.
IsHouseColor retains precedence. No inner tuple (omitted or rejected by the
existing RGB parser), nonprofile, outer-only, explicit outer color or nonzero
outer spread retain the old rendering. Electric-bolt, rad-beam, sonic,
mag-beam and Ares wave combinations are excluded from the new color choice;
no change to those style handlers or to the shared parser. This does not
define native outer-layer spreading, combined effects, unusual tuple
normalization, exact original palette/gamma, or other editions.

## Actual synthetic gameplay and rendering proof

A deterministic two-player skirmish issues a normal authored player Attack
on a real map object, then Stop. The actual ObjectSpawn supplies the live
projectile to the production Projectile renderable (create3DObject/onCreate)
and actual LaserFx / RadBeamFx / TeslaFx. A plain projectile supplies no
effect. All 11 authored cases produce one actual emission at tick 28;
the target transitions 200 → 196 HP. No gameplay state was assigned by
the rendering harness. Every observer compares the game hash immediately
before/after rendering; each complete 80-tick run also matches its
independently repeated no-render game (world hash, simulation PRNG hash,
HP, shot counter and real emission descriptor). The baseline/candidate
traces match all 880 complete sampled ticks.

The two red cases on the baseline author pure green and pure blue but
both produce the red material. The candidate draws the requested
colors, keeping one four-vertex MeshLine with width 8 and the exact
existing projected endpoints. Its 15-frame fixture lasts one second
at the supplied presentation speed: opacity 1 at t=0, 0.75 at 250ms,
and one actual effect removal at 1000ms. No timing changes were made.

| Mode | Observed isolated visual |
| --- | --- |
| #169 explicit green / omitted house flag | LaserFx, RGB 0/255/0 |
| #169 explicit blue / IsHouseColor=no | LaserFx, RGB 0/0/255 |
| #169 IsHouseColor=yes / conflicting inner | Existing owner-color laser |
| #169 omitted / malformed parser-rejected inner | Existing red laser |
| Stock explicit green | Existing red laser |
| #169 only outer / layered inner+outer (nonzero spread) | Existing red laser (unsupported scope preserved, not native-qualified) |
| #169 plain projectile with inner color | No visual effect |
| #169 separately authored blue rad-beam / conflicting inner | Existing RadBeamFx, blue |
| #169 separately authored blue electric bolt / conflicting inner | Existing three blue TeslaFx lines |

The same game fixture runs in offline Chromium using the production Three
MeshLine / line material, the actual emitted game object, an independently
authored orthographic camera and WebGL framebuffer readback. The two
corrected cases now have maximum RGB [0,255,0] and [0,0,255] versus baseline
[255,0,0]; each draws 1824 nonblack pixels, including 68 near the projected
midpoint. The owner color remains red-dominant [147,3,3], omitted and
unsupported controls remain red, plain has zero affected pixels, and the
separate blue styles draw their own visually distinct geometry.
A test-only half-screen-pixel camera translation avoids an authored
one-pixel horizontal rad-beam straddling two pixel centers. It changes no
game state or production rendering. Both final baseline and candidate
use this same camera and fixture. Zero external requests, WebSockets,
console errors or page errors are allowed.

Baseline: 2 red and 9 green; corrected: 11 green, 110 assertions. Chromium
147.0.7727.0: 11 actual authored cases. No original game artwork, music,
audio, native binaries or live game servers accessed. No extension
simulation marker is needed; this is limited fictional visual presentation,
not a change to gameplay rules or any real-world system.

Commands from `redalert2`:
- `RA2_LASER_TRACE=yes bun test --timeout 60000 src/test/game/NpatchLaserStyle.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-laser-style.ts`
