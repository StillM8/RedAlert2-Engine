# NPatch Extended #169 B14: selected fictional beam origin and metadata

**Evidence only, scoped existing behavior.** The pinned [NPatch #169 audit,
B14](NPatchExtended169Audit.json) describes examining secondary/other
beam origin and the actual authored damage/warhead. It explicitly notes a
separately documented later #170 residual. The evidence below is deliberately
limited to the existing #169 ordinary direct visual path in synthetic play;
no exact native #170 behavior or original visual style is inferred.

The exact combined B63 baseline already passed the actual authored
secondary, elite-secondary and primary routes described below. No runtime
change, simulation marker, new weapon logic, parser or checkpoint change
was justified. This complements F07b alternate burst-offset evidence:
the B14 fixture uses no alternate burst-offset table and selects contrasting
weapon metadata instead of equal one-point damage.

## Authored simulation and actual effect

The normal shipping GameFactory creates a deterministic two-house skirmish.
The player's ordinary ActionsApi Attack/Stop uses the regular solo turn
queue. The registered vehicle has distinct Primary, Secondary and
EliteSecondary entries; each has a different projectile ID, named warhead,
art origin, authored base damage and armor multiplier. The targeted
building's authored armor makes only the relevant slot eligible. The
elite-secondary scenario starts the actual rank-2 vehicle via the map
unit record. The nonselected slot is deliberately authored with a
different visual effect; the selected style must not be inferred from
the object's primary weapon.

All 15 cases observe exactly one actual live ObjectSpawn projectile at
tick 28 and use that same projectile's real fromWeapon for the shipping
Projectile renderable, effect creation and game events. WeaponFire and
InflictDamage carry the same selected weapon object identity as the
emission; WarheadDetonate carries that same actual selected warhead
object, correct source unit and owning house. The actual impact and
resulting HP provide independent gameplay evidence, not an assignment
of a projectile or damage value to make a rendering test pass.

| Actual selected slot | Registered weapon / warhead / projectile | Authored game damage / armor multiplier | Observed applied HP / remaining HP | Actual emitted world origin |
| --- | --- | ---: | ---: | --- |
| Primary, rank 0 | FirstVisual / FirstWH / FirstInviso | 9 / 1 | 9 / 191 | (5820, 26, 5805) |
| Secondary, rank 0 | SecondVisual / SecondWH / SecondInviso | 20 / 0.5 | 10 / 190 | (5740, 126, 5795) |
| Elite secondary, rank 2 | EliteVisual / EliteWH / EliteInviso | 24 / 0.75 | 18 / 182 | (5850, 230, 5710) |

The same three selected-slot cases and an independent stock secondary
control each run against three distinct existing direct effect routes:
LaserFx, RadBeamFx and TeslaFx. A separate three-case test exercises laser
PrimaryFirePixelOffset and SecondaryFirePixelOffset with different authored
offsets, including the stock secondary counterpart. The actual visual
start is (5956, 165.3488, 5665) for the primary pixel-offset case,
and (5652, 376.8278, 5879) for the secondary, while the actual emitted
projectile positions, selected metadata and ordinary HP transitions
remain as above. The fixture only checks the existing renderer's
choice of the correct authored art slot, not native pixel scaling.

An independent origin oracle derives the chosen slot's authored FLH from
its authored values, source position and actual emitted facing. Each actual
mesh start matches both this oracle and the emitted game projectile's
origin (plus the selected visual pixel offset where applicable), with
float tolerances below one game lepton for the oracle and 0.002 for
the rendered/emitted correspondence. Ordinary direct laser has a
four-vertex MeshLine; each of the three electric-effect lines starts at
the same selected origin. RadBeamFx uses its existing segmented line:
its first vertex is correct, but the final segment may fall less than
18 game leptons short of its target. Exact native terminal geometry
is not a B14 origin claim and is not changed.

## Requalification and browser pixels

Every presentation callback compares the real game hash immediately
before/after its work. Every complete 80-tick game also matches an
independent no-render game, including world/PRNG hashes and actual
emission, weapon-fire, hit and detonation descriptors (1200 paired
ticks). The four #169/stock secondary case pairs additionally match
320 full game ticks, all event identity descriptors and the stable
visual geometry summaries.

Chromium 147.0.7727.0 runs the same authored game and actual effect
classes with a bare independently authored camera, real Three meshes
and framebuffer readback. No copied textures or sprite/voxel art.
Red laser, green rad-beam and blue electric-effect pixels are measured
near both the independently expected projected first vertex and
midpoint. The first browser probe at one half-pixel camera phase saw
a thin primary rad-beam's correct origin and 203 green pixels overall
but zero within the selected endpoint sample (14/15 browser checks).
A test-only quarter-pixel camera phase adjustment gave actual
endpoint and midpoint samples for all 15 without any production,
game or geometry change. The original limited probe is retained as
such. Electric effect interior patterns are cosmetic and not claimed
deterministic across renders; only their stable endpoints, selected
style, and real colored-pixel presence are qualified.

The unchanged baseline passes the 15 focused tests (435 assertions) and all
15 final Chromium cases, with zero off-origin requests, WebSockets,
page or console errors. No runtime source changes. No original
game assets, audio/music, native binaries or live services accessed.

Limits: authored ordinary direct grounded vehicle cases only, not
prism support, projectile waves, death/limbo emitter paths, IFV
passenger reassignment, simultaneous competing effects, camera
integration beyond this authored view, original art/native comparison,
the #170 residual, other editions, live networking or active save parity.
Only fictional game rendering and observed game-state metadata.

Commands from `redalert2`:

- `RA2_BEAM_TRACE=yes bun test --timeout 60000 src/test/game/NpatchBeamMetadata.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-beam-metadata.ts`
