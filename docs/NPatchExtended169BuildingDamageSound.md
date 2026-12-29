# NPatch Extended #169: exact building health-band damage sound (B65)

[The maintainer's release manual, 30 December 2010, section 3 item 65](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) identifies the missing building-damage sound when a building becomes damaged at exactly half health. The existing engine already used an inclusive yellow boundary on the current health, but reconstructed the previous health from the nominal damage and current percentage. With Strength=150, a real hit from 75 to 73 HP reconstructs the prior 50 percent as `50.00000000000001`; the sound plays falsely a second time. An analogous red boundary from 30 to 26 HP reconstructs prior 20 percent as `20.000000000000004`. Overkill from within red can also appear to cross a threshold already passed.

This #169-specific sound-handler candidate uses the immutable actual `InflictDamageEvent.prevHealth` and `currentHealth` emitted by `HealthTrait` instead of the reconstruction. The percentage conditions remain those used by the health-display band: strictly above the threshold before and at or below it after. A single event crossing both bands produces a single cue. Repair to green and subsequent real damage re-arm the transition naturally, without a stored latch. Normal non-#169 sound handling and building-only, not-wall gates are unchanged. No event, trait, damage, health display, repair, game hash, checkpoint, underlying sound renderer or asset is changed.

## Authored action/order and sound call evidence

Exact frozen B46 source `38026d6dc80fdae229c8528aaf2455395bb2aaf7`, tree `d305800df831e4caed5c814ad72db20a84f73523`. Actual game created via GameFactory; each damage event follows a serialized ActionsApi attack by a distinct hostile authored weapon. A real local repair-wrench action heals 4 HP and is toggled off before the next attack. Health level, previous/after event health, actual attacker identity, event order, shots, repair events and full game hashes are sampled. The production SoundHandler and WorldSound run to the final playback boundary, which records only a generic named cue call, not audio. All sources and map content are authored; no game audio or other media is loaded, created, or played.

| Phase | HP after impact/repair | B46 cumulative cue count | Candidate cumulative cue count |
|---|---:|---:|---:|
| initial | 150 | 0 | 0 |
| exact-half hit (75 damage, tick 9) | 75 | 1 | 1 |
| actual next 2-damage hit (tick 25) | 73 | 2 | 1 |
| actual repair to green | 77 | 2 | 1 |
| actual next 2-damage re-cross (tick 45) | 75 | 3 | 2 |
| actual 45-damage red crossing (tick 61) | 30 | 4 | 3 |
| actual 4-damage hit within red | 26 | 5 | 3 |
| lethal overkill from red | 0 | 6 | 3 |

The candidate's three playback-boundary calls target the actual Blue building, ordinary effect channel, non-looping, at HP 75, 75, and 30. All eight sampled simulation/event states (excluding the recorded sound calls) are exactly identical between frozen and candidate engine, including game hashes `728262728, 3143012397, 3906248887, 2836825013, 2782155098, 1424284827, 2162937462, 3642728069`. On the identical final fixture the frozen B46 engine passed three groups and failed the duplicate half-health cue. Candidate passes all four groups, 65 assertions. Controls include both profiles crossing directly from green to below yellow, crossing both bands in a single hit, actual mobile and wall damage, and the untouched non-#169 path.

```sh
cd redalert2
bun test --timeout 60000 src/test/game/NpatchBuildingDamageSound.test.ts
bun run typecheck:entry
bun run typecheck:e2e
bun scripts/qualify-npatch-building-damage-sound.ts
```

This is a scoped presentation-event candidate, not native audio parity or original game audio verification. Existing other edits to audio routing, actual output devices and native sound-asset timing are outside scope.
