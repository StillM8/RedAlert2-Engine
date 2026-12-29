# NPatch Extended #169 B23: helicopter factory roof camera continuation

**Evidence only, existing behavior; scoped synthetic candidate.** The pinned
`NPatchExtended169Audit.json` §3 B23 acceptance is to leave and return the
camera while a helicopter exits and keep its roof art synchronized. The exact
Batch60 baseline already exhibited this behavior. No engine runtime, extension
profile identity, save codec, camera implementation or production code changed.

## Actual authored route

The test loads a deterministic authored two-player skirmish using the shipping
GameFactory and solo ActionsApi. An existing 3×2 UnitType weapons factory,
WORKS, has separate RoofDeployingAnim / UnderRoofDoorAnim and DeployingAnim /
UnderDoorAnim entries, with generated five-frame looping art. The ROTOR is a
vehicle-type JumpJet=yes, ConsideredAircraft=yes, Landable=yes, Fly/Winged
unit, not an AircraftType airport/dock product. A normal production request
pays 120 credits (1000 → 880); the real FactoryProduceUnit event records
the full ticket cost once. The member is created tick 99, first observed
Delivering at tick 100, ascends from zero, clears the authored height 3
roof, and FactoryTrait releases at tick 133. Both roof sprites must show their
five-frame cycle while delivering, with the ordinary door and main body
hidden; after release the roof and door are hidden and the main body visible.
An ordinary tracked vehicle uses its own actual paid ground factory exit
release at tick 129 and door art instead.

The real Building renderable is attached via RenderableManager to
WorldScene and its OctreeContainer. The actual CameraPan/CameraZoom path
centers either the factory's render position or the other authored map
base. The camera departure is verified by projecting the real factory
root outside the viewport; returning centers the same root. The shipping
scene and container continue per-tick renderable updates while offscreen.
Non-subject nodes are position-only authored placeholders; this test does
not assert the helicopter's voxel rendering. In Bun only the final image
renderable is substituted because Canvas is unavailable. Chromium uses
the same Building/animation code and actual generated indexed SHP meshes,
palette and WebGL output, rejecting external traffic, WebSockets and page errors.

## Exact qualified cases

| Case | Observed release | Samples | Offscreen samples |
| --- | ---: | ---: | ---: |
| #169 helicopter uninterrupted | 133 | 141 | 0 |
| #169 helicopter leaves during lift, returns still delivering | 133 | 141 | 3 |
| #169 helicopter leaves before birth, returns after release | 133 | 141 | 88 |
| Stock helicopter uninterrupted | 133 | 141 | 0 |
| Stock helicopter leaves before birth, returns after release | 133 | 141 | 88 |
| #169 ordinary tracked vehicle uninterrupted | 129 | 137 | 0 |
| #169 ordinary tracked vehicle leaves before birth, returns after release | 129 | 137 | 84 |

Each camera-departure run matches its same-edition uninterrupted control's
complete per-tick simulation hashes, owner credits, actual member ID, position,
zone, elevation, factory and visual state (560 matched world and visual
samples across the four pairs). Every presentation update independently checks
the simulation hash before and after. The offscreen camera is not an
instruction to skip simulation or rendering updates. Chromium additionally
draws real synthetic meshes around delivery/release: it verifies stable idle
pixels, five distinct visible opening-frame checksums where the ongoing
delivery is on camera, and exact equal pixel checksums/draw-call counts
when each pan variant returns to its control's camera position at the same
tick. The fixture therefore distinguishes actual ongoing animation from a
constant placeholder or an idle roof screenshot.

Bun focused baseline: 7 passed, 120 assertions, no failures. Chromium
147.0.7727.0: seven cases passed with no off-origin requests, sockets or page
errors. Baseline already green; no invented correction. This is not evidence
for original SHP/VXL art, true AircraftType airport-bound aircraft, unusual
factory animation rates, finite/reverse/damaged roof loops, shroud/fog
visibility, paused/unrendered game frames, late creation/restore of renderables,
or native engine graphics. No protected assets, audio, native executables or
live game services were accessed.

Commands from `redalert2`:
- `bun test --timeout 60000 src/test/game/NpatchFactoryRoof.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-factory-roof.ts`
