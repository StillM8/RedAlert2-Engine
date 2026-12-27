# NPatch Extended #169 B03: ordinary Cloning Vats creation cue

Source: [the maintainer's NPatch Extended #169 manual, §3 item 3](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) documents restoration of the Cloning Vats' authored CreateUnitSound. The [separate BuildingTypes and AudioVisual entries](https://modenc2.markjfox.net/index.php?title=CreateUnitSound&oldid=7501) also distinguish a factory-specific cue from an unrelated global creation key. The #169 qualification is limited to one per-building named sound-list entry on an ordinary legacy vat that actually releases free infantry.

On the unchanged B64 source (`2bdd40d5f37c21a0fe7b54ff4f7acbeacd163862`, tree `327a2b688a5c54a8e70e60b4b44bfa633efab60d`), the genuine paid infantry and free clone delivery routes are present, but the free clone's FactoryProduceUnit event has no source facility, so its actual vat's CreateUnitSound is never dispatched. Trying to infer the facility from its adjacent exit or the house would misidentify multiple vats and blocked/substituted routes.

The candidate supplies optional, actual `cloningSource` provenance on the existing successful free-clone event, emitted by the existing clone routine only after a legal spawn. The paid flag and paid factory events are unchanged. SoundHandler, on the #169 profile only, verifies a spawned infantry clone and the ordinary legacy (Cloning=yes, actual cloning-vat factory trait) facility with the same real owner. It reads the source's own effective INI section, ignoring an empty, none or <none> entry, and dispatches the named sound through the established positioned WorldSound route at the actual vat with its actual owner. It does not use the AudioVisual default, the paid factory's key, the new infantry's CreateSound or a source inferred from its location. Other extensions, the clone routine's spawn/queue logic, actual audio implementation, and paid Phobos VoiceCreated are unchanged. A custom Ares-only CloningFacility does not acquire this #169 legacy cue. This is presentation data only; no simulation/network identity marker is changed.

## Qualification

From `redalert2`:

```sh
bun test --timeout 30000 src/test/game/NpatchCloningSound.test.ts src/test/game/AresCloningSkirmish.test.ts src/test/game/PhobosProductionVoice.test.ts src/test/compatibility/AresBuildingCloning.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-cloning-sound.ts --require-source
```

An independently authored skirmish has two Blue ordinary vats with distinct cue names and one Amber ordinary vat, a paid infantry source for each player, a custom Ares-only clone facility and an initial infantry. A real queued paid purchase consumes exactly 100 credits. The genuine successful clone event supplies the exact vat identity without a new purchase. The real SoundHandler and WorldSound subscribe for both actual houses; the Sound object's real named-spec resolution reaches an authored symbolic spec. Only the final non-playing recording backend is substituted; no sound file or device is opened.

On the baseline, the final nine-case Chromium gate (without `--require-source`) has five correct silent controls and four actual cue failures. Candidate Chromium 147.0.7727.0 passes all nine, including source-provenance assertions:

- Blue's paid infantry emerges at (19,22), tick 84; both of its free clones emerge legally from their distinct vats at (23,24) and (27,24). Neither paid factory key nor unrelated AudioVisual/General keys emit. Only Blue receives the player-scoped left-vat cue, and both listeners receive the separately authored non-player-restricted right-vat cue at the actual right vat/Blue owner.
- Completely surrounding the left vat blocks that clone; no left-vat cue occurs. The right clone and its scoped sound survive. Cloneable=no yields the real paid unit only.
- Stock, absent key, explicit none/<none>, and a successful explicitly selected non-vat Ares clone remain silent for this feature.
- The mixed #169/Phobos case retains exactly the paid Blue VoiceCreated event as before; the two successful free clones carry only their vat cues.
- Amber's own actual paid purchase produces its own free clone at (30,30) from VATFOREIGN, tick 84. The player-scoped cue is delivered only to Amber, with the actual Amber vat and owner; Blue vats are not used.

All nine baseline/candidate sequences match their 145 authoritative tick hashes (1,305 identical hashes), clone/paid identity, actual spawn tile/tick/owner, purchase values and credits. The Phobos paid symbolic voice trace is byte-identical. No page errors, WebSockets, external requests or actual audio. The new focused cases alone pass 9 tests / 94 assertions (baseline five pass/four fail); with adjacent Ares clone and Phobos creation regressions, 42 tests and 368 assertions pass.

This does not qualify original native/retail playback, multiple entries in one authored key, other factory categories, simultaneous per-unit CreateSound precedence, custom clone sources, exotic map/transport/limbo routes, or exact native sound positioning/attenuation. The source identity is actual event metadata and is not a replay reconstruction or saved-state expansion.
