# NPatch Extended #169: prism supporter cooldown by rank

The [release manual](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (LH_Mouse, #169, 2010-12-30, first feature entry numbered 7) defines independent veteran and elite cooldowns after transmitting a prism support beam. Its two added General keys, PrismSupportDelayVeteran and PrismSupportDelayElite, default to 45 each; the existing PrismSupportDelay still handles unranked supporters. These are not rank-specific primary-weapon reload values.

The existing support trait applies these values only in the explicit YR NPatch #169 package edition and for the ordinary support path. A tower with positive support cooldown is unavailable for its own prism attack until that counter expires, and cannot serve as a new supporter. Its normal primary ROF remains unchanged. The already-existing support cooldown counter remains a deterministic trait-state field. A package authoring an Ares custom support weapon (normal or elite) retains the separate existing custom profile path, not assumed to be native NPatch behavior. No new cross-family compatibility claim is made.

Test evidence from real authored GameFactory skirmishes: two towers, normal attack action, actual support-beam event, observed target damage, Stop and a new attack on a different target. Initial defender rank is a fixture input (not a forced attack result). Before the change an unranked provider could fire its own gun three ticks after a 20-tick support beam, and an omitted veteran value incorrectly used 20 rather than 45. After the change, the three authored cooldowns are 20/11/7 ticks and the primary ROFs remain 4/4/3. Missing veteran and elite keys independently use 45. Explicit zero and reversed creation-order cases pass. Own target damage occurs within three ticks after the expected nonzero cooldown boundary in the authored instant-hit case. Non-#169 runtime ignores both tags, and explicit custom support weapon ROF 19 is preserved. The content identity marker changes only for the opted-in #169 edition to prevent mixing its old and new runtime semantics.

Run inside redalert2:

    bun test src/test/game/NpatchExtended169Prism.test.ts src/test/compatibility/AresPrismForwarding.test.ts src/test/compatibility/NpatchExtended169Selection.test.ts

Ten authored worlds, five new tests and 21 existing regressions in those files. Existing deterministic prism-state tests pass; native #169 timing/graphics, full-match replay and cold save restore of this particular scenario are still unqualified. No original game or mod assets included.
