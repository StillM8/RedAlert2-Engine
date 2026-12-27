# NPatch Extended #169 B19 — logical suspension MoveSound (partial)

Evidence-only on B67 base `f7d881e3872eb44a3dc518035af92482c54c4775`, tree `fbe246cbe56a980329fd46d4e04eb03035c926ff`. No production, synchronization-profile, or snapshot change.

## Scope

The [NPatch Extended #169 maintainer manual, section 3 item 19](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes suppressing a magnetically pulled unit's own voluntary movement cue, as well as jumpjet speed and destruction behavior during physical traction. Only the **ordinary vehicle MoveSound exclusion during the currently implemented logical suspension** is qualified here. The two jumpjet clauses remain unqualified.

The engine already has an explicit guard in `MoveSoundFxPlugin.update`: active magnetization rules out voluntary moving/rotating audio even while movement flags remain set. `RenderableFactory.create` builds that plugin for a unit with an authored MoveSound; the genuine Vehicle renderable updates the plugin, which calls WorldSound, not SoundHandler's weapon-event audio route. Actual `Projectile` processing of an IsLocomotor warhead activates/refreshes `MagnetizedTrait` for the vehicle. The existing trait tracks a logical source/countdown, disabled movement and eventual 15% drop damage. It does not implement native physical lifting or repositioning with a moving lifter; the earlier B74/B75 results explicitly bound the engine to this model. Do not infer native jumpjet movement speeds or airborne crash suppression from it. A general airborne crash route exists, but it is not itself evidence for the specific native pulled jumpjet condition, and is unchanged.

## Authored game and symbolic presentation

The actual GameFactory skirmish helper loads a synthetic two-house map with Blue lifter(s), an Amber cargo vehicle, and an independent Amber rover; all ordinary player orders enter the shipping ActionsApi, ActionQueue and SoloPlayTurnManager. The fixture uses real RenderableManager, WorldScene, RenderableFactory, Vehicle, MoveSoundFxPlugin and WorldSound. Subject art consists entirely of independently authored 8×8 SHP palette indices, unrelated visual leaves are inert; the Bun case substitutes a Group for the main sprite backing, while Chromium uses actual browser sprite/canvas construction. Only the final sound metadata/device is symbolic: authored distinct keys resolve to loop/instant-completion handles, with starts/stops recorded. No audio data, playback, music or proprietary art is retrieved or loaded. No audible-volume or GPU parity claim.

- Cargo begins the ordinary movement cue at tick 6 and reaches actual nonzero velocity at tick 10. A real IsMagBeam/IsLocomotor projectile fires tick 13; hold begins tick 14 with 40 ticks remaining and HP200. The exact existing target loop stops at the hold transition and no target cue starts throughout the hold.
- The held vehicle is not an artificially idle mock: it retains non-idle movement state and nonzero velocity; limited existing cell-completion position changes from x6799 to x7040 (18 distinct observed positions) before settling while the disabled hold remains active. Altitude is zero; this is not physical lift. The owner issues another real movement order while held. Source moves away and the unrelated rover starts its own voluntary loop at tick 16; neither independent handle is stopped by cargo suspension.
- In the switch case a second real Blue lifter fires tick 18, refreshes the live hold with its own ID at tick 19, and the existing expiration moves to tick 59. Both the first and second source-owned intervals remain silent on the cargo. Single-source expiry is tick 54. The actual 30-HP drop leaves HP170 and movement enabled; the ordinary cargo cue starts at that transition, and subsequent legitimate owner movement reaches cell [29,23], with the other rover and original lifter also reaching their intended destination. All handles eventually stop.
- Existing stock-edition controls preserve the same ordinary logical cue behavior. The non-IsLocomotor control retains the voluntary loop during an actual ordinary one-HP hit, showing the negative case is not generic fire/impact suppression. Absent MoveSound yields no target cue at all. A symbolic instant-completion one-shot produces no new target starts during hold; this is not evidence about cancellation or decay timing of real samples already playing.

Every attached run is compared against the same authored scenario with the entire presentation path detached, using all sampled ticks, world and PRNG hashes, actual shot events, state/position/velocity, exact hold source/countdown and HP. Rendering callbacks must not change the world hash. This is purely presentation research; no movement, hold-release, B74 Stop, B75 geometry or gameplay contract changes were required.

## Qualification

Seven focused authored cases and seven offline Chromium cases pass on existing production code. The wider focused suite passes 36/36 across five files (825 Bun expect calls, plus strict shared assertions). The browser gate reports with 735 matching attached/detached logical and hash samples in Chromium; no page errors, external requests or sockets. Run from `redalert2/`:

- `bun test src/test/game/NpatchPulledMoveSound.test.ts --timeout 60000`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-pulled-move-sound.ts`

Limits: ordinary authored ground vehicles, observed current logical suspension, genuine one/two-source hold and expiration, symbolic sound starts/stops. Native physical traction, both jumpjet-specific manual clauses, real audio, cloaked/hidden audibility, arbitrary air/water or target-destruction motion, active save restore, multiplayer transport and retail/native parity remain outside this proof.
