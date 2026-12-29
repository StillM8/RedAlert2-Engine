# NPatch Extended #169: secondary attack acknowledgments

**Scope.** LH_Mouse's [#169 manual, §3 item 40](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes an order voice lost on promotion when the type defines a secondary attack voice but lacks an elite secondary attack voice. This fixture qualifies ordinary human direct body attack commands by a grounded two-weapon vehicle. It does not qualify other NPatch releases or native playback.

**Observed before the change.** On the Batch53 source tree, a synthetic vehicle killed two training targets to earn veteran and elite. Against a steel target its first slot had zero effectiveness, so the second slot was selected and the corresponding elite shot actually landed. Nevertheless the local order acknowledgment was the generic voice. Explicit elite, veteran, rookie and elite-only alternatives all failed too. The initial nine-case run produced five failures at the voice check only and four passing controls.

**Resolution.** Read the two TechnoType keys, and pass the actual order target to the local sound handler alongside the existing winning actor. Only for an ordinary Extended #169 body attack with a qualifying secondary slot, choose the explicit elite identifier at elite, then the normal secondary identifier, then the existing generic identifier. Primary fire, force orders, move and the stock profile retain their old paths. The fixture also issues a group command with a lower-priority unit first and identifies the true winning actor. No new action type, command fields, voice asset, simulation rule, checkpoint codec or profile revision.

**Reproduce.** From `redalert2`:

- `bun test src/test/game/NpatchSecondaryOrderVoice.test.ts src/test/compatibility/AresVoiceIfvRepair.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-secondary-order-voice.ts`

The silent browser fixture exercises real click resolution, selection and order serialization through the Combatant UI, the solo simulation, kill promotions, and weapon fire. A symbolic sink records sound identifiers without loading, decoding or playing audio. It rejects unapproved requests and WebSockets. Both alternate and explicit elite configurations match for all 36 subsequent tick hashes. Mixed-mode gunner/gattling/deploy-fire transports, airborne actors, special targeting orders, actual sound banks, timing and native comparisons are not established by this proof.
