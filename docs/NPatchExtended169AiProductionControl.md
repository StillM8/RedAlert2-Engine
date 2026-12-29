# F04: AI production controls (NPatch Extended #169) — partial

The exact #169 manual, written by LH_Mouse and dated 2010-12-30, [section 2, feature 4](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), describes default multi-factory AI duplicate production that can exceed build limits. Both new switches default to off. Its description of avoiding duplicate jobs is distinct from production speed and prices. The author's later [Chinese #171 manual](https://bbs.ra2diy.com/forum.php?mod=viewthread&tid=866) clarifies the translated build-limit switch: enabling it disallows production beyond the cap. The later edition is only corroborating language, not a claim that its implementation is #169.

Batch 32 already serializes ordinary paid products through a shared queue for each category, with positive owned-unit and negative lifetime limits enforced at purchase. This is not the native duplicate-production architecture. In particular, the default #169 F12 regression intentionally respects a positive BuildLimit despite repeat planning entries. Do not relax those caps or interpret the parallel flag as disabling factory speed bonuses to imitate native concurrent clones.

## Scope

- Parse both boolean tags independently only in the exact #169 profile. Omitted and malformed tags are false. The non-selected profile ignores even explicitly true tags.
- The strict cap switch now prevents an AI planner from seeing a zero-limit type as available when the paid queue has always refused it. This closes a real availability/paid-action mismatch. Existing human, non-selected, and default-off AI behavior remains unchanged.
- Existing serial positive/negative limits, including queued quantity checks and positive-cap recovery after unit loss, retain their behavior with either parallel flag value. B49 still separates a permitted completed exit from factory construction; Phobos speed exclusions remain independent of selection and unit cost.
- **Unqualified:** reproducing native default-off multi-factory duplicate output, its distinct admission counters, and switching between that model and serial production. The parallel flag is parsed, but no native cloning scheduler is implemented. Exact native default-off over-limit behavior is not represented. The manual cautions about unavailable economy/defense choices; we do not invent native AI stall or choice behavior. This is partial F04 evidence, not whole-feature parity.

## Verification

Exact Batch 32 baseline `0c28da9`, source tree `dc3ad10c8581e12a35ff5031b4ea1bbafcc77645`. From `redalert2/` with the matching frozen lockfile and Bun 1.3.10:

```sh
bun test ./src/test/game/NpatchAiProductionControl.test.ts
bun test ./src/test/game/NpatchAiProductionControl.test.ts ./src/test/game/NpatchBasePlanSkirmish.test.ts ./src/test/game/NpatchUnfinishedFactory.test.ts ./src/test/game/ProductionQueueDeterminism.test.ts ./src/test/compatibility/PhobosFactoryBonus.test.ts --timeout 60000
node ./node_modules/typescript/bin/tsc --noEmit -p tsconfig.build.json
node ./node_modules/typescript/bin/tsc --noEmit -p tsconfig.e2e.json
```

The final tests-only baseline had **13 passed, 20 failed, 170 assertions**. After the narrow reader and eligibility changes, **33 passed, 0 failed, 183 assertions**; two additional explicit empty-set assertions made the final focused rerun 185 assertions. Five-file neighboring gate before those additional assertions: 95 passed, 0 failed, 1,812 assertions, no skips. Both TypeScript 5.9.3 checks exited 0, no diagnostics. The exact baseline already passed paid caps/cadence and stock/human controls; failures were absent readers and strict zero-cap eligibility, including a zero-cap defensive candidate while its alternative lacked a prerequisite.

The fixture constructs genuine AI and human combatants. The built-in AI runs; the deterministic purchase cases drive the real paid queue through the standard turn manager/ActionsApi for that AI player, not an imitation of unavailable native planning. It measures each paid birth's source facility, 120-credit debit, unique IDs, capped queue quantity, one post-loss replacement only for positive limits, lifetime count after a loss, and holds a genuinely paid/newly placed unfinished alternate. A separate mixed-profile comparison observes Phobos's speed effect independently of the flag. With no admissible authored AI production, missing defensive and vehicle prerequisites and the zero cap yield no actual production or debit across 400 subsequent ticks. No licensed content, native executable, real multiplayer, or complete native scheduler tested.

Because enabling the strict option changes AI decisions, increment the exact NPatch peer identity after the last integrated behavior (v30 at the Batch 32 baseline); retain independent Phobos and all other markers. Integration owns the shared identity test and audit counters.
