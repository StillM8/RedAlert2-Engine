# NPatch Extended #169 B88: layered infantry pip retention (partial)

**Evidence only; B88 remains incomplete.** The pinned [NPatch #169
audit B88](NPatchExtended169Audit.json) requires retaining infantry
`Pip` and `OccupyPip` and their correct cargo and garrison art when
other rule fields are overlaid. The exact B65 source already preserves
both raw keys through the ordinary rules merge and uses the effective
typed `Pip` to render transport slots. This does not establish custom
`OccupyPip` art: there is no typed reader or documented symbolic-to-frame
mapping in the qualified source. The current ordinary garrison renderer
uses only occupied versus empty slots. Do not treat the evidence below
as a correction of that missing custom presentation or a complete B88
pass. No runtime, parser, simulation profile or marker changes.

## Real rule layering and controls

The authored map passes separate base, mod, two additional rule layers,
and its own rules into the shipping `GameFactory.create`. The engine
performs the normal merge itself. The first additional layer is a
synthetic mode-rules contribution; the fixture is not an external archive
discovery test. Independent unrelated effective fields prove that the
infantry section really is overlaid: base Strength50/Points10/Cost100/
Speed6/Sight4 is amended by mod Strength65/Points19, mode Sight7,
later Cost110 and map Strength90/Speed7. The final unit reads Strength90,
Points19, Cost110, Sight7, raw Speed7 and typed speed17.92.

| Case | Effective raw Pip | Effective raw OccupyPip | Actual cargo pips2 frame |
| --- | --- | --- | --- |
| Base keys survive other layer fields | Blue | PersonBlue | 5 |
| Mod replaces both; later changes preserve them | Blue | PersonBlue | 5 |
| Later explicit layer replacement | Red | PersonRed | 4 |
| Explicit map replacement | Yellow | PersonPurple | 2 |
| Independent mod Pip and map OccupyPip replacement | Blue | PersonWhite | 5 |
| Authored green | Green | PersonGreen | 3 |
| Both omitted everywhere | Absent | Absent | 3 (existing default) |
| Stock base retention | Blue | PersonBlue | 5 |
| Stock explicit map replacement | Yellow | PersonPurple | 2 |

The first seven worlds use the exact extended-169 edition. The last two
are stock. Keeping the original key values and honoring explicit
replacement are independent conditions; the omitted control verifies
key absence rather than treating an empty raw string as authored. The
second infantry is always authored Yellow/PersonGreen and consumes two
transport slots. The Person* names are raw metadata only; no new or
native occupation colors are inferred from them.

## Real cargo and occupation lifecycle

No test writes cargo, garrison, HP, ownership, or unit positions. Actual
player EnterTransport, DeploySelected, Occupy and building Deploy orders
are processed by the shipping solo turn queue. Two separately authored
infantry, RIDER/size1/HP90 and GUIDE/size2/HP60, board VAN (4 slots),
unload, occupy a live Blue shelter (3 occupant slots), evacuate and
reboard. IDs remain 4/5/6/3; the test verifies the actual roster,
spawning, owner, events, and effective pip on each sampled phase.

| Sample tick | Cargo frames (pips2) | Garrison frames (pips) |
| --- | --- | --- |
| 25 empty | 0,0,0,0 | No indicator |
| 51 Rider boarded | F,0,0,0 | No indicator |
| 99 both boarded | F,2,2,0 | No indicator |
| 126 unloaded | 0,0,0,0 | No indicator |
| 182 Rider occupied | 0,0,0,0 | 7,6,6 |
| 256 both occupied | 0,0,0,0 | 7,7,6 |
| 267 evacuated | 0,0,0,0 | No indicator |
| 375 Rider reboarded | F,0,0,0 | No indicator |

F is the first infantry's effective cargo frame from the case above.
Actual EnterTransport/EnterObject events occur at ticks 49 and 97;
ordinary unload emits GUIDE spawn/leave at 99 and RIDER spawn/leave at
115. Real garrison entries occur at 180 and 254, actual evacuation
spawns both and emits BuildingEvacuate at 256, and actual reboarding
emits EnterTransport/EnterObject at 373. The samples explicitly observe
visible pip meshes and absent garrison meshes, not just rules values.

## Geometry and raster evidence

The real `PipOverlay` is constructed for the actual hosts with a
fixture-only hover selection, not a canonical UI selection action.
It creates the production atlas, frame geometry and merged pip sprite
materials. Each real merged geometry's UVs must match exactly one
synthetic SHP frame. Bun substitutes only the Canvas-specific palette
texture upload with a DataTexture; the ordinary overlay and texture
atlas path otherwise runs. Chromium uses the actual Canvas palette
upload path and real WebGL rasterization of the pip mesh in an isolated
centered camera with the original isometric orientation. Its center
pixel for every visible slot is checked against independently authored
4×4 palette-index blocks, not retail graphics.

Synthetic cargo RGB colors are frame 0 (40,40,40), 2 (252,252,0),
3 (0,252,0), 4 (252,0,0), and 5 (0,0,252). Generic garrison frames 6
and 7 use (64,64,64) and (252,252,252) in this fixture. Those RGBs
are invented test data; they are not claims about original game art,
nor do the generic garrison frames establish the custom `OccupyPip`
mapping. The disabled hidden-object marker is represented by an empty
test adapter; it is not part of the qualified pip rendering.

The unchanged exact B65 baseline passes 9/9 tests, 594 assertions.
Every case repeats from the same authored seed without creating
presentation: all 3,375 paired authoritative ticks match exactly,
including gameplay/PRNG hashes, rosters, actor state and actual event
history. Every sampled render also checks the real world hash remains
unchanged. The offline Chromium 147.0.7727.0 gate passes 9/9 complete
world pairs with exact frame IDs and center pixels; external requests,
WebSockets and page/console errors are rejected.

Limits: ordinary synthetic infantry, closed ground carrier and one
same-owner occupied structure. Raw `OccupyPip` metadata survives the
rule layers but current occupied indicators remain count-based. No
trusted pinned source beside the audit's acceptance wording supplied
the exact symbol-to-native-frame contract, so new parser/render
semantics were not invented. Actual custom occupation art, original
assets, native binaries, retail/mod archive loading, additional
editions or live multiplayer remain unqualified.

Commands from `redalert2`:

- `RA2_LAYERED_PIP_TRACE=yes bun test --timeout 60000 src/test/game/NpatchLayeredPips.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-layered-pips.ts`
