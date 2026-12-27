# NPatch Extended #169: cloak and decloak sound selection

The [#169 maintainer manual](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), 2010-12-30 revision, section 2 entry 14, places the general uncloak override in AudioVisual and allows separate per-unit overrides. If that general override is omitted, the normal global cloak sound is reused.

Most of the feature was already provided by the shared unit cloak trait and in-game sound event handler. A cross-section mistake remained: the AudioVisual reader searched General for the same key and selected it instead of the documented fallback. The declared #169 profile now reads its decloak override only from AudioVisual. This presentation change does not alter when a unit cloaks, when its shot lands, simulation hashes or another profile's existing lookup.

The authored scenario starts a vehicle with cloak capability, runs it until the idle cloak activates, issues an actual Attack order, observes the target's 10-point damage, and waits for the vehicle to recloak. The same sound handlers used in the game screen receive its real transition events. The checks compare the chosen sound ID, object, tick, effect channel and playback count at the audio backend boundary. The fixture does not contain or retrieve any audio clips. Global defaults, a conflicting General entry, independent per-type overrides, a non-cloakable control, a shot which does not decloak, and a non-#169 shared-route regression are covered.

    cd redalert2
    bun test src/test/game/NpatchExtended169CloakSound.test.ts
    RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-cloak-sound.ts

No original sound-bank decoding, speaker output, original native binary comparison, or full mod match is implied.
