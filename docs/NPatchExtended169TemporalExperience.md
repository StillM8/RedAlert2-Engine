# NPatch Extended #169 B07 — temporal experience

**Evidence-only on B66 base** `7da1317841b6f61f3cf57e6b3a5e0946cb0425c8` (tree `4d44433d97271992922bf993b0e5f446f3f6a29c`). No engine source, synchronization profile, snapshot admission, or save behavior changed.

## Source and scope

The [NPatch Extended #169 maintainer manual, section 3 item 7](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes fixing friendly experience farming and duplicate enemy experience from `Temporal=yes` warheads. The previous Ares regression `AresDocumentedBugfixes.test.ts` directly called a veteran trait using a mock friendship check; that did not establish the normal game lifecycle.

The existing game path already satisfies the scoped behavior: a real temporal projectile attaches reciprocal `TemporalTrait` links, the target's temporal countdown drives terminal `DeathType.Temporal`, `Game.destroyObject` handles the attributed destruction and notifies eligible veteran recipients once, and `VeteranTrait` rejects friendly targets. The proof does not replace those routines or dispatch simulated terminal events.

## Authored-game evidence

`redalert2/src/test/helpers/NpatchTemporalExperience.ts` constructs a flat authored map and rules/art metadata through the normal `GameFactory` skirmish helper. All combatants are actual player-owned game objects in the roster. Blue and Azure start on the same team in allied cases; Amber remains hostile. Real `ActionsApi` orders enter `ActionQueue` and `SoloPlayTurnManager`, using ForceAttack for the friendly target and ordinary Attack for the hostile target. Both targets cost 121, have 300 HP and are worth 17 points; the source costs 100 with VeteranRatio=1, making the first rank threshold 101.

- Single source: the first genuine shot is tick 8 and the hold appears at tick 9 with 300 HP, invulnerability, reciprocal source/target IDs and countdown 3000. Three ticks progress to 2700 with no damage, XP or ledger change. A queued Stop releases both directions, leaving HP 300 and XP/ledger unchanged at tick 18. A new normal order reacquires at tick 22, resetting the countdown. Removal at tick 51 has zero HP and actual temporal death type, one attributed destroy event and one matching unspawn event. A 30-tick settled interval verifies target absence, source unlink and stable experience; the second hostile target is erased at tick 116.
- Own and allied first victims: source remains rookie with 0 XP and no promotion. The subsequent Amber victim gives exactly one 121-XP award, producing veteran level 1 and 20 XP remainder with one promotion. With two enemy victims the first earns level 1/20, the second level 2/40, exactly two promotions.
- Simultaneous two-source cases: both real weapons launch on the same tick, both are registered attackers and three ticks decrement 600. At actual erasure ticks 36 and 86 only the recorded terminal source earns eligible XP. The other source does not receive an award. Friendly first removals give neither source XP. Both reciprocal links clear after terminal cleanup.
- Existing edition-disabled controls retain the same scoped XP behavior; uninterrupted single-source cases retain actual terminal erasures at ticks 38 and 103. No stock changes are proposed.
- Ledger distinction: every genuine destruction increments the ordinary Blue destruction count by one and the victim's owner loss count by one, even for own/allied removals. Score points are awarded only for the hostile victim (17 each). This is existing score accounting, not an XP award or a claim about parity of native score-screen totals.

The shared assertion checks actual fire, hold and release, exact countdown-derived terminal tick, owner, source, temporal death type, HP, destroy/unspawn pairs, rank/XP, promotion events, ledger and cleanup. Every case is independently rerun and compared including whole-game hash on every turn. The Bun suite and Chromium gate use the same simulation/expectations; no GPU render, real assets or audio are needed for this game-only behavior.

## Qualification

- 12 new authored/repeated cases pass on unchanged B66 production code. The focused suite with eight existing veterancy/chrono/temporal/ownership regression files passes 67/67 (337 Bun expect calls, plus the shared strict assertions). The offline Chromium gate passes all 12 cases with 1,618 matching repeat-run per-turn hash samples, no page errors, external requests, or sockets.
- Commands (from `redalert2/`):
  - `bun test src/test/game/NpatchTemporalExperience.test.ts --timeout 60000`
  - `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-temporal-experience.ts`

No general native parity claim: this is a synthetic ground-vehicle source/target, genuine same-house and startup-team friendly relationships and enemy relationship, one or two ordinary temporal sources and settled removal. Infantry/building, dynamic capture or alliance changes during an active beam, other warhead combinations, active temporal checkpoints, native loading/retail assets and multiplayer transport were not tested.
