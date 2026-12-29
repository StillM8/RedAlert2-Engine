# NPatch Extended #169 B27: repair-IFV order acknowledgment

LH_Mouse's [#169 manual, section 3 item 27](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) calls for the repair-specific feedback when issuing a repair order to an IFV rather than an unrelated attack voice. The [Ares Gunner documentation, VoiceIFVRepair](https://ares-developers.github.io/Ares-docs/new/gunner.html#voiceifvrepair) describes the per-vehicle override, the native `FV` fallback to `[AudioVisual]` and the ordinary `VoiceAttack` fallback for other units.

On B56, an independently authored vehicle and engineer are actually purchased and produced; the engineer boards, enabling the negative-damage repair gun. The actual battlefield click uses the existing `AttackOrder` and repair cursor. Two repair impacts improve the damaged mechanical target from 50 to 100 HP. However, the feedback path uses the generic attack identifier for all three positive voice cases (global native, explicit native, explicit custom); seven initial controls pass.

The candidate recognizes only the winning grounded, occupied, engineer-mode IFV whose selected primary has negative damage for an ordinary direct vehicle repair order under Extended #169. Resolve the per-type `VoiceIFVRepair`, then the global `[AudioVisual]VoiceIFVRepair` for type `FV` alone, then the existing generic identifier. The Ares parser and existing infantry repair feedback remain unchanged. Stock, absent keys, global-only custom IFVs, ordinary healing vehicles, non-engineer gunners, force-attack order, rejected organic target and the actual post-unload gun command are preserved. No new action, selected weapon mutation, charge logic, hash marker, or checkpoint payload.

From `redalert2`:

- `bun test src/test/game/NpatchIfvRepairVoice.test.ts src/test/game/NpatchOrganicRepair.test.ts src/test/game/NpatchSecondaryOrderVoice.test.ts src/test/compatibility/AresVoiceIfvRepair.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-ifv-repair-voice.ts`

The fixture exercises the real UI order dispatcher and paid produced occupants, ordinary repair simulation and symbolic acknowledgment sink. Global versus per-type identifier choices retain all 90 subsequent tick hashes. The browser rejects unapproved resources and sockets. No audio file is loaded, played or reproduced. Repair of airborne or docked aircraft, nonordinary weapon modes, native playback and other edition changes are outside this proof.
