# NPatch Extended #169 B69: swimming infantry suppression

LH_Mouse's [#169 manual, section 3 item 69](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes keeping swimming infantry out of the prone response when attacked on water. This proof uses independently authored amphibious infantry on a real water strip, not a synthetic assignment of a unit's zone.

On the B55 baseline, both an initially spawned swimmer and a unit that legally moves off the shore enter `ZoneType.Water`, settle idle, and survive an actual ordered gun hit (300 → 280 HP). Despite being in the water zone they acquire the ordinary 30-frame suppression, expose prone stance, and select the renderer's standing-to-prone transition. Both red cases fail at the resulting stance assertion; six stock, land, Fearless and PreventScatter controls pass.

The candidate narrowly skips starting or refreshing the ordinary suppression branch in `Warhead.suppressOrScatterTarget` when the damaged infantry is genuinely in the water zone under Extended #169. Damage, attack notification and the existing fraidy-cat scatter route are unchanged. Ordinary grounded and stock suppression, as well as explicit suppression opt-outs, remain unchanged. Already-active land-origin suppression is not cleared by this change; entering water while suppressed from an earlier land hit, aerial and exceptional transport cases, and native parity are not qualified.

The real locomotor move after the hit proves that this is not just a visual adjustment: on the first movement tick the qualified swimmer moves 20 map units rather than stock's 10. After 35 ticks its X coordinate is 6860 instead of 6594. Its full movement path matches an independently authored PreventScatter control, and repeating the same candidate execution matches all 35 tick hashes. The fixture inspects the public sequence selection and transition functions used by the renderer; it does not load or render retail art or sounds.

Reproduce from `redalert2`:

- `bun test src/test/game/NpatchSwimmingSuppression.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-swimming-suppression.ts`

The browser gate bundles the actual game factory, action/turn manager, weapon damage, infantry stance and movement code into an asset-free offline fixture, rejecting unapproved resources and WebSockets. It qualifies the stated behavior, not native animation timing or arbitrary live-task checkpoint restoration.
