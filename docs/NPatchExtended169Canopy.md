# NPatch Extended #169: separate vehicle and infantry parachutes (F21)

[The original maintainer's build #169 manual](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), §§2.21 and 5, distinguishes two global animation identifiers: infantry use `[General]Parachute`; a paradropped tank uses `[General]BombParachute`. The manual tells authors to supply the latter. No native DLL or named mod is used or inferred.

The ordinary `ParaDrop` and `AmerParaDrop` player-action paths now accept registered vehicle payloads only when the YR package explicitly selects `npatch-extended-169`. Infantry retain precedence if an identifier is registered in both lists. A descending vehicle uses an entire cell, not infantry's random subcell, and reserves it against another falling payload. On landing it enters the ground layer. The renderer attaches the configured SHP animation to the dropping unit, not the plane, and removes it as the task ends. A missing vehicle declaration does not synthesize a parachute or block delivery. The unprofiled infantry-only route and Ares selection are unchanged.

## Reproducible gates

Run from `redalert2/` with Bun:

- `bun test src/test/game/NpatchExtended169Canopy.test.ts`: genuine player activation sends the carrier, then one or two occupants descend, land on distinct cells and retain their authored health. Covers both dispatch routes; explicit infantry vs vehicle keys; a wrong-section decoy; missing declarations; stock and unsupported object classes. A strict extension snapshot taken while the plane is airborne is rebound into a separately seeded same-order game; states and hashes must agree on 90 subsequent ticks.
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-canopy.ts`: seven offline authored matches. The gate drives the ordinary player action; it creates the normal unit renderer on the actual delivered unit, then checks attachment, SHP mesh, GPU colors and removal for each delivered object. The small geometry/colors are generated in the fixture; no original art, palette, executable or audio is included.

On the exact pre-F21 control, two of the six gameplay tests passed and four failed: both tank routes discarded the registered type, infantry picked the wrong-section decoy, and there was no vehicle flight to restore. The six tests on the candidate pass (230 assertions); together with F13/F14, deterministic transport, existing effect snapshots, profile marker and Ares parachute controls, 40 tests pass (571 assertions).

Chromium 158.0.8127.0 passed all seven scenarios, with no page errors or external requests. GPU readback found 2,206 pixels in the authored vehicle color per tank (three units across the two routes), the same number in the distinct infantry color, and the stock control showed only its decoy color. Every canopy disappeared after landing.

This is not a native reference comparison. Exact native height/palette/trajectory, missing-file fallback, water/bridge/slope and air-to-ground collision interactions, a cold process save or persisted in-flight MoveTask, arbitrary transport ejection, mixed Ares/NPatch precedence, Reborn, and original mod gameplay remain unqualified. The browser scenario isolates the real renderer from unrelated UI and uses authored assets; it is not a full game-screen or native screenshot.
