# Opt-in private owned-stock RA2 LAN rehearsal (not a release gate by default)

This test runs **two actual stock RA2 GameScreens** in independent desktop
Chromium contexts connected to a real private loopback Bun relay. It uses only
an explicitly supplied lawful local RA2 installation. It serves the same
restricted stock archive inventory separately to the two contexts; no archive
is committed, packaged, sent across devices, downloaded, or publicly exposed.
The source server and relay bind only 127.0.0.1. It disables the dev GameMusic
module/source and actual media playback, excludes theme archives, and rejects
all unexpected off-origin HTTP and WebSocket connections. No native game or
physical two-device LAN is exercised. This is not a packaged folder-picker
qualification, campaign, competitive combat equivalence, or compatibility claim. A
separate voluntary surrender scope tests only the ordinary result/teardown route.

## Memory and coordination first

Use an idle Linux test computer with Playwright Chromium and the project's
already-installed locked Bun dependencies. This test competes for much more
RAM than the small authored relay fixtures. Do **not** run it alongside any
other live owned-content renderer. A single full stock renderer has previously
absorbed several GiB; two independent contexts may exceed a 10 GiB cloud
computer, even at 960×540. Prefer a larger-memory test machine if available.
The harness fails before opening Chromium below 6144 MiB MemAvailable; it
starts the host menu first and fails before a second renderer below 3584 MiB,
before simultaneous world loads below 2560 MiB, and aborts live at 1536 MiB.
The 500 ms guard is not an OOM guarantee. No low-memory bypass or reduced
simulation is used. Match startup and the final browser cleanup are bounded;
outer `timeout` also caps the whole private session. Allow up to 15 minutes
for source/menu loading, real-time two-player production and paired checkpoints
(on this cloud it may be materially slower). A memory or timeout failure is
**not** an established gameplay failure or a passed multiplayer test. The
harness emits individually verified host-map, host-relay and guest-map/relay
metadata before allocating the next phase, so a safe abort retains those
partial observations without claiming the complete dual-renderer result.

## Run

From a clean exact source checkout, in one terminal start the ordinary
localhost HTTP Vite development app with its explicit source QA identity:

```sh
cd redalert2
export RA2_HTTP=1
export RA2_LOCAL_RELAY_DEVELOPMENT_SHA=$(git rev-parse HEAD)
bun run dev --host 127.0.0.1 --port 4000
```

In a second terminal in the same checkout, set the private owner-approved
stock install path outside the checkout and the requested installed original
two-slot map. `mp21s2.map` previously passed a stock single-renderer actual
match; this harness still independently requires its two-slot catalog entry,
official-map flag and exact local bytes on both clients. The optional expected
map SHA pins the already observed actual map bytes rather than substituting a
fixture. Use a local Chromium executable appropriate to the test computer.

```sh
cd redalert2
export PLAYTEST_RETAIL_LAN=1 PLAYTEST_RETAIL_PROFILE=ra2
export PLAYTEST_RETAIL_DIR=/path/to/private/owned/ra2
export PLAYTEST_URL=http://127.0.0.1:4000/
export PLAYTEST_LAN_SOURCE_SHA=$(git rev-parse HEAD)
export PLAYTEST_LAN_MAP=mp21s2.map
export PLAYTEST_LAN_EXPECTED_MAP_SHA256=741b42f44a7f2019b57548b0157b7d37d5434031620b86139e26537a7c7f7d05
export PLAYTEST_CHROME=/path/to/chromium
# Keep stdout local and do not share game files or relay access codes.
timeout --kill-after=20s 17m bun scripts/playtest-owned-lan.ts
```

## Shorter movement/checkpoint retry

On a limited software-rendering computer, first choose
`PLAYTEST_LAN_SCOPE=movement` and optionally `PLAYTEST_LAN_LOW_GFX=1`. The
latter selects ordinary visible Options controls (Models Low, Dynamic Shadows
Off, Frame Limit 30 FPS), verifies those actual settings, and still creates
both full GameScreens. It does not alter the memory floors, simulation speed,
clock, world, content or renderer implementation.

This scope moves both original starting MCVs to nearby visible passable cells
by normal recorded player commands, verifies actual arrival and exact
player-attributed selection/target wire bytes, then requires the earliest
normal shared authoritative replay checkpoint after movement (normally tick
300) and matching committed input. The individual movement/checkpoint waits
are bounded to 420 seconds. It does **not** require a full factory chain or
claim any completed production. For a separate optional one-plant follow-on,
set `PLAYTEST_LAN_SCOPE=movement-plant`: it first records the movement/common
checkpoint proof, returns the original MCVs, deploys them normally and attempts
one actual paid power plant per player (420-second paid-ready wall-time) plus
placement, active ready power output, consumed paid queue and a subsequent
common checkpoint. It records exact return/deploy/queue/placement wire bytes
and owned purchase value. The complete scope retains the 15-minute internal
cap and normal `timeout --kill-after=20s 17m ...` outer cap above. If the phase
times out, the earlier actual movement/checkpoint
receipt remains valid and the optional plant is explicitly incomplete; no
simulation failure is inferred from wall-clock time alone.

## Short voluntary surrender and normal outcome route

Set `PLAYTEST_LAN_SCOPE=move-deploy-surrender` for the bounded real stock
two-client outcome test. As in the movement scope, both humans move their
original MCVs, return them, and deploy normally into their own ready
construction yards. It requires a later common normal replay checkpoint
matching both deployments. The guest then opens the actual in-game
Options/Abort Mission confirmation and chooses the visible **Observe**
option, the ordinary multiplayer surrender which leaves both clients in
the simulation until the result. Ordinary Quit/Resign instead leaves one
client early and cannot establish a paired local terminal outcome.

Both independently observed end events must agree on the winner, defeated
and resigned observer, surviving/removed yards, terminal tick/hash, and
the full committed input history. The only post-deployment input must be
the guest's actual zero-byte ObserveGame command; no disconnect, quit
resign, debug action, forced end or synthetic state is allowed. Both
normal multiplayer ScoreScreens must show the correct local victory or
defeat and roster rows, then their normal Continue buttons must return
to the inactive LAN entry with the previous game references cleared.
This is voluntary surrender, not competitive combat, and does not make
the separate paid construction or full unit-production qualification a
prerequisite. It retains the same time/memory bounds, normal graphics
option and genuine simulation.

## Separate actual stock competitive ground combat scope

Set `PLAYTEST_LAN_SCOPE=competitive` and `PLAYTEST_LAN_START_UNITS=5`
(or another explicit integer 1–10 supported by the deployed stock
lobby). The normal visible stock slider, not a spawn/reset helper,
configures this opening army; both independent actual same-country
starting rosters must agree and contain their original MCV and armed
Grizzly tanks (`MTNK`, `105mm`). A read-only check of owned original
stock rules suggests the 5-budget setting gives 3 Grizzlies and 1 GI
plus MCV, but the live prepared rules/map/mode are authoritative and
the test requires actual ownership, type, health and equivalent roster.

Use the explicitly verified original two-slot Standard candidate
El Dorado, `mp14t2.map`, installed official catalog, CRC `5828f4d5`,
112,234 bytes, SHA-256
`419d7990175599152546d2baacc24667bcbf06ad9cc0943eef5d7c89ba49f926`.
Its original two publicly chosen starting waypoints are 61 Manhattan /
32 Chebyshev cells apart, compared with the previously tested
`mp21s2.map` 89 / 68; smaller map with fewer civilian building
obstacles than Urban Rush. This is metadata-based selection only:
actual live passable routes and contact are independently required.

```sh
export PLAYTEST_LAN_SCOPE=competitive PLAYTEST_LAN_START_UNITS=5
export PLAYTEST_LAN_LOW_GFX=1 PLAYTEST_LAN_MAP=mp14t2.map
export PLAYTEST_LAN_EXPECTED_MAP_SHA256=419d7990175599152546d2baacc24667bcbf06ad9cc0943eef5d7c89ba49f926
timeout --kill-after=20s 17m bun scripts/playtest-owned-lan.ts
```

The two local humans each command their actual starting combat units
through normal recorded Move orders toward a rendezvous derived from
the publicly selected map starts. A bounded normal engine route
preflight checks the actual map, with an ordinary eligible visible
waypoint fallback if the unit cannot enter shroud. Both armies must
physically move their own units. Each human independently selects an
actually visible eligible hostile Grizzly via the ordinary AttackOrder
selector, authentic authored stock weapon/warhead/armor/Verses,
committed selected unit IDs and exact nonqueued object-target
Attack wire. The read-only event witness requires attributed fire
and positive hostile HP loss from each player's commanded original
units, identical actual events observed on both real engines, then a
normal shared replay checkpoint after both impacts and the matching
committed record stream. No forced reveal, simulated actors, fabricated
HP, artificial ticks, hidden target IDs or forced friendly fire.

If there is enough time after reciprocal combat and a common
checkpoint, both real players continue legal visible targeting and
ordinary moves towards the other publicly chosen original start.
A genuine military victory is optional; it is only reported when
both independent natural terminal worlds/replays agree with a single
living winner and defeated nonresigned/nondropped loser, matched
actual hostile lethal impact against the loser's original MCV,
and normal actual Score → Continue → inactive LAN route on both.
No Observe, Quit/Resign, DropPlayer or debug action may manufacture
a competitive win. If no military victory is attained before the
same bounded deadline, the receipt explicitly identifies a reciprocal
hostile combat/common-checkpoint partial outcome. Any failure to establish
those named combat prerequisites retains the intermediate real evidence
but does not pass that scope. Separate paid production and voluntary
surrender qualifications are not substituted for competitive combat.

The full/default scope below remains the longer unit-production gate.
The harness uses the actual menu router and enabled canvas sidebar callbacks,
ordinary installed map selector, real React local relay modal, visible country,
start/team/color and option controls, guest Ready, host Start Game, ordinary
recorded deployment/placement and movement commands, and real paid sidebar
clicks. Each player starts with a stock Allied MCV, deploys, builds power and
barracks, pays for their own E1, and moves that delivered unit. It requires two
real independent game worlds, distinct local actors, exact official map/content
identity, no AI, active peers, and matching authoritative replay pre-turn hash
checkpoints (300-tick spacing) plus the committed action bytes through a final
checkpoint after both movements. Every check runs against actual engine state;
no direct `game.update`, manual tick advancement, world/object/credits edits,
forced visibility, spawned fixtures or synthetic outcome shortcuts. It prints
metadata-only receipts, never map bytes, credentials, private directory paths,
video/screenshots, music or recordings. The dev build identity is not a
packaged-build attestation; the separate portable exact SHA gate remains the
normal player path.

If two full renderers cannot coexist safely, use the existing verified authored
two-peer real relay mixed-force gate plus separately verified actual owned-stock
single-renderer gameplay, and disclose that the owned two-renderer combination
remains unverified. Sequential menu startup avoids simultaneous archive bursts;
sequential gameplay cannot prove live lockstep. Do not substitute a fake peer,
manual clock, simplified simulation, disabled rendering or an assertion-only
mock and call it the same result. Retest on a suitable computer or two real
owner-controlled machines using the identical portable package and owned data.
