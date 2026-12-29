# NPatch Extended #169 B75: visible suspended traction link

**Scoped synthetic presentation candidate.** The pinned maintainer-manual
inventory [B75](NPatchExtended169Audit.json) checks for a visible beam
when a target is being levitated. The original native beam style and
physics are not specified by that acceptance and are not reproduced here.

The engine's ordinary authored `IsLocomotor` effect is implemented by the
live MagnetizedTrait: on an actual contact it holds the target for 40 ticks,
disabling its movement and attack, then restores both and applies the
existing fall-damage fraction. This engine's qualified state is logical
suspension; the target's real altitude in this fixture remains zero. The
existing transient IsMagBeam projectile wave is independent and is gone
by the first active held tick. The exact combined B62 baseline had no
persistent target-owned visual link during this still-active state.

## Correction

Only the explicitly selected #169 edition installs the new lightweight
vehicle presentation plugin. It reads the target trait's existing active
lifter through a small read-only accessor. Inactive vehicles skip all
shroud and geometry work. The narrow supported route is a live spawned
ordinary ground vehicle, currently held by a live spawned ordinary
ground vehicle with a sole uncomplicated current primary
IsMagBeam/IsLocomotor combination. Air, naval/bridge, secondary/death/
elite alternatives, compound styles, warped, cloaked or submerged endpoints
are excluded. Both combatant-view endpoint tiles must be revealed by
the actual current map shroud (missing shroud fails closed); unbound
observer viewing of uncloaked endpoints is supported.

The synthetic cyan line uses the renderer's existing magnetic-wave tint,
not original style or color certification. Its endpoints are calculated in
the target's own position-root coordinate system from the actual live
world positions, plus a quarter-tile **presentation** height so the
line is visible above the ground. It uses one Three Line geometry and
material for the eligible hold; changing an endpoint updates that geometry
in place. Camera departure does not reset or end the presentation, and a
normal camera frustum hides the line when it is offscreen. The visual line
is not raycast-selectable. Losing eligibility, real release or endpoint
removal clears and disposes the effect. No changes to game movement,
attack selection, terrain, hold refresh, duration, release, damage,
ownership, canonical state, or checkpoint/network identity. Stock and
other styles retain their existing paths.

## Actual qualification

The authored two-player skirmish issues normal player Attack and Stop
through the shipping ActionsApi/SoloPlayTurnManager. A registered
vehicle's real DrawWave event occurs once at tick 28; the suspended
target's actual trait is active ticks 29–68 (40→1 remaining), both move
and attack disabled, with no live emitted projectile throughout the hold.
The normal released target returns to its previous eligibility at tick 69
and health transitions 200→170 exactly once. Its altitude remains 0;
this qualifies visible logical suspension only. The normal source issues an
actual Move while the target is suspended and moves x=5760→5504, and the
link's source endpoint follows it. The camera pans to the other real
map base during the hold at ticks 33–35 and returns before release.

Using the actual RenderableFactory registration, Vehicle lifecycle,
RenderableManager, WorldScene and CameraPan/Zoom, the fixture supplies
only generated grayscale 8×8 sprites. In Bun only final unit body image
construction is replaced (Canvas is unavailable); Chromium uses actual
SHP renderables and Three/WebGL. Non-subject map/game objects are
position-only placeholders and the fixture samples the real simulation's
absence of a surviving wave object. It does not claim original projectile
or map art parity. The shroud adapter supplies the actual viewpoint's
MapShroud to the production factory interface. Every rendered sample
checks the game hash before and after. Every complete scenario also
matches an independently repeated no-render world.

| Authored case | Observed |
| --- | --- |
| #169 normal hold | One link during the 40-tick actual hold; camera away and back; positions follow actual source Move; absent after release |
| Stock same hold | No new link, unchanged release and HP |
| #169 IsLocomotor without IsMagBeam | Same real hold, no new link |
| #169 IsMagBeam without IsLocomotor | Ordinary impact (199 HP), no actual hold/link |
| #169 actual source recloak | Initial link; source cloaks tick 41 while hold still active, then no link |
| #169 actual target cloak | Initial link; target cloaks tick 31 while hold still active, then no link |
| Third viewpoint, source shrouded | Actual source tile hidden, target tile revealed; no link |
| Third viewpoint, target shrouded | Actual target tile hidden, source tile revealed; no link |
| Unbound observer, both uncloaked | One link during actual hold |
| Actual source destroyed by another unit | Link removed while target trait remains active; same ordinary expiry |
| Actual target destroyed by another unit | Link removed at actual target destruction/release tick 35 |

The baseline is red for the six cases expecting real visible linked
episodes; the five controls already pass. After the correction the
same 11 cases pass. All 776 complete per-tick baseline/candidate
simulation, PRNG, trait, HP, position and emitted-shot descriptors
match byte-for-byte, in addition to each render/no-render repetition.

Offline Chromium 147.0.7727.0 measures actual framebuffer cyan pixels
on sampled frames. Baseline held frames have zero link pixels; the
corrected ordinary held frame has 150 pixels, moving endpoint frames up
to 180. Away-camera sample tick 33 has zero pixels despite the surviving
link; returning during the hold redisplays it. Each hidden, inactive,
released and destroyed endpoint sample has zero link pixels. The exact
same sprite/scene/viewport fixture runs for baseline and candidate.
The final focused checks also require one geometry/material lifetime
per eligible link episode and exact disposal, with zero for controls.
No off-origin requests, WebSockets, page or console errors, original
game artwork/music/audio, native binaries or live game services.

Native physical lifting/repositioning, native link art/tint, B74
instant Stop-release semantics, other mixed/complex/air/naval routes,
and active-state save or live network parity remain unqualified. This
is a visual presence check for an existing fictional game state only. The later [B74 Stop-release qualification](NPatchExtended169TractionStop.md) covers only the separately authored passive-enabled ordinary source; this original passive-disabled visual proof and its natural expiry remain unchanged.

Commands from `redalert2`:

- `RA2_TRACTION_TRACE=yes bun test --timeout 60000 src/test/game/NpatchTraction.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-traction.ts`
