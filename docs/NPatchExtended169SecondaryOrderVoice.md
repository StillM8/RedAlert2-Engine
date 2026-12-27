# Extended #169: secondary attack-order voices

The [NPatch Extended #169 manual, section 3 item 40](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes retaining the normal secondary attack voice when a unit reaches elite rank without an explicit elite secondary voice.

An independently authored campaign fixture on the public beta at `315344056fbfc557ed7decdf0af05a3048744a4e` reproduces the defect. The dual-weapon unit earns veteran and elite through two actual kills. Its primary is ineffective against the final target, so the appropriate secondary weapon fires, but the attack order always uses the generic voice. The initial run had six failing voice assertions and five passing controls.

For ordinary grounded infantry and vehicle attack commands in Extended #169, select the identifier using the same unit, target and secondary weapon selection that drive the attack. Prefer an explicit elite identifier at elite, then the normal secondary identifier, then the generic voice. Keep stock, primary, force-attack, and non-attack feedback unchanged. The selection-group fixture places a lower-priority unit first to ensure the actual winning unit supplies the voice. The 36 post-command simulation hashes remain identical across equivalent normal/elite-identifier choices.

From `redalert2`:

- `bun test src/test/game/NpatchSecondaryOrderVoice.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-secondary-order-voice.ts`

The silent fixture observes symbolic voice identifiers without loading or playing audio, exercises the production UI order dispatcher and solo turn simulation, and rejects all unexpected network resources. This qualifies the ordinary direct attack path; mixed-mode weapon logic, airborne actors, force orders, native sound playback and other NPatch editions are not claimed.
