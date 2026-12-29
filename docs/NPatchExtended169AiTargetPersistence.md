# NPatch Extended #169 B42: AI target persistence while repeatedly hit

LH_Mouse's [Extended #169 manual, section 3 item 42](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes two related defects: repeated fire from soldiers in an open-topped transport could leave an AI Prism Tower or Tesla Coil indefinitely charging, and simultaneous incoming fire could cause an AI unit to continually switch targets without completing its own shots. B69 adds evidence for existing ordinary gameplay behavior in both #169 and stock, with no simulation changes.

A normal authored `GameFactory` offline skirmish creates one human combatant (Blue) and one Brutal AI combatant. The actual `BotManager` creates and starts its `BuiltInBotAdapter`; the fixture confirms this concrete adapter, player ownership and appropriate unit/building type. The map, units, art metadata and small fictional game effects are independently authored. Player commands enter the real `ActionsApi`, round-trip selection and orders through the action factory and are recorded at the genuine `SoloPlayTurnManager` frontier. There are no fabricated tasks, damage notifications or world mutations after construction.

## Open-topped passenger fire and tower charge

A normal open-topped VAN with no independent primary effect receives a real EnterTransport order for two armed RIDERs. Both are in its actual limbo roster and its armed-passenger count is two at tick 109. The game uses its existing strongest-armed-passenger proxy and count-based cadence; the test does not infer native separate passenger firing semantics. The subsequent real Attack order against the AI WATCH, after the VAN approaches it, results in actual proxy fire and 4-HP impacts every three ticks, from tick 148 through 229. Each fire event identifies the passenger proxy and actual held roster.

There are two separately authored WATCH cases: an ordinary defensive tower with `FireUp=20`, and the game's implicit global `PrismType=WATCH` structure with that same charge metadata. The latter has the actual `PrismSupportTrait`, but no additional supporting tower/network is present. Both go through the actual normal fire-up wait. During repeated passenger impacts, the AI finishes three genuine fire-up windows (151–171, 180–200, 209–229), with all 21 sampled countdown values decreasing 20 to 0 and the same target retained. Incoming hits continue through each window. Actual WATCH fire and impacts at ticks 171, 200 and 229 reduce the carrier's HP by 60, while the repeated passenger damage reduces WATCH's HP from 3,000 to 2,888. This proves emitted shots and completed logical charge, not merely a visual state or charged animation.

The human sends an actual Move order on the initial carrier and an Attack order on a different ordinary vehicle at tick 230. The initial carrier remains alive and retreats to out-of-range land; WATCH legitimately reacquires the other vehicle and two further complete charge countdowns yield actual fire/impact ticks 300 and 329. Its new target loses 40 HP. The existing range/target-loss policy is retained; the test does not require charge to finish against a no-longer-eligible target.

## Simultaneous damage against an AI mobile unit

Two independent human CHALLENGER units issue a single real group Attack order against an ordinary mobile RESPONDER owned by the actual built-in AI at tick 10. Both land simultaneous real 5-HP impacts starting tick 11 and recurring every five ticks until the first source dies. The fixture checks the exact incoming hit ticks, actual target identity on every sampled turn, outgoing fire ticks, real HP changes and actual lethal event.

| AI acquisition case | Same-tick dual hits | Actual outgoing behavior |
|---|---|---|
| Ordinary passive + retaliatory | 23 dual-hit ticks, 11–121 | First target retained; outgoing fire every 8 ticks, 2–122; first target genuinely killed at 122; other target fired upon at 130, 138, 146, 154, 162, 170. |
| Retaliatory only, passive acquisition disabled | 25 dual-hit ticks, 11–131 | No pre-input target; first actual simultaneous hit pair prompts a response at 14; first target retained, outgoing fire every 8 ticks, 14–134; first target genuinely killed at 134; other target fired upon at 142, 150, 158, 166, 174, 182. |

The ordinary passive variant briefly clears its target during a pre-input AI callback at samples 4–5, before the first simultaneous incoming hit pair at tick 11. It never chooses the other attacker during the actual pressure interval. These ordinary target changes are accepted after real loss, not permanently suppressed. The second attacker remains alive at 200 HP. The current engine's active AttackTask and normal fire-up wait are distinct from new-target acquisition, and incoming damage cannot reserve ordinary retaliation when the defender already has an active order task. Existing behavior is sufficient for the tested conditions.

In both editions each scenario is run twice independently. Eight focused groups compare complete sampled gameplay projections, actual event and recorded-action histories, and per-tick world/PRNG hashes. Offline Chromium runs sixteen independently created games and compares 2,072 complete tick samples with zero external requests, socket, console or page error. No runtime source, profile version or checkpoint codec is modified.

From `redalert2`:

- `bun test src/test/game/NpatchAiTargetPersistence.test.ts src/test/game/NpatchAiIronCurtainDefense.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-ai-target-persistence.ts`

The qualification is limited to ordinary authored buildings with actual charge metadata, an isolated implicit-global prism structure, genuine open-topped passenger proxy behavior, and ordinary passive or retaliation-only mobile AI under direct simultaneous attacks. Linked prism networks, other special effect/source types, arbitrary target-priority/native AI semantics, unsupported active checkpoints and owned-content parity remain unqualified. No protected content, art, music, audio, native executable or live service was loaded.
