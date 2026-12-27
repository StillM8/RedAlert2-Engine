# NPatch Extended #169 F11: per-projectile scatter radius

Reference: [LH_Mouse, NPatch Extended #169 maintainer manual, feature 11](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), version label #169, revised December 30, 2010. The documented rule substitutes a projectile-level ScatterRadius for the general BallisticScatter when both Inaccurate=yes and FlakScatter=yes. No authenticated native build or immutable manual is available.

The explicitly selected YR #169 profile now reads a positive, finite ScatterRadius on each eligible projectile type as a substitute for the general [CombatDamage] value. It reuses exactly the existing scatter path, including its random draws, range-scaling, map limits and flight/impact handling. Missing, zero or invalid/negative values retain the existing global setting (the latter is a conservative radius validation, not a claim about native malformed-data behavior). The tag is inert if either required projectile flag is off or this edition is not selected. Independently authored Ares BallisticScatter.Min/Max remain distinct; the mixed native interaction is unverified.

## Real authored skirmish gate

One actual player Attack order fires at a high-health structure surrounded by three more high-health structures. The seeded game alone decides each trajectory, flight, impact and damage. No test writes projectile aim points, target positions, random values, impact coordinates or health. Each ordinary match delivers twelve actual WarheadDetonate events; a dual-attacker case delivers twenty-four. The test records complete shot ticks, impact ticks, source, ground cell, three-dimensional impact position, and all four building hit points after every impact, not merely a parser value.

| Case | Actual comparison |
|---|---|
| #169 local 0.45, global 2, both flags, invisible projectile | Before fix matched global 2 instead of intended 0.45. After fix all 12 impact positions/cells/times, firing ticks, and building HP exactly match a separate non-#169 match whose global value is 0.45 (HP [1975,1940,1980,1965]). |
| Nonprofile/global 2 or #169 fallback | Distinct wider result (HP [1980,1970,1990,1970]), and missing/zero/negative local radius or the same positive key outside the edition produces the existing trace. |
| Either Inaccurate=no or FlakScatter=no | Local key does not alter existing behavior; traces match the corresponding stock-style route precisely. |
| Non-invisible arcing projectile, local 0.75 vs global 0.75 | Full actual impact trace identical, including altitude/tick and affected HP. |
| Two simultaneously commanded vehicles; only first's projectile type has local 0.45 | The second projectile type produces twelve bit-identical impact positions/cells/ticks versus its global-2 baseline, while the first type's positions differ. This proves that the per-type value does not mutate the match's common setting. |

Tests: `redalert2/src/test/game/NpatchExtended169Scatter.test.ts`. Original baseline produced two failures (local override for both routes) and two existing-path control passes. Final five new game tests and fifteen existing Ares projectile regressions passed (20 focused, zero failures). Browser gate: `RA2_CHROMIUM=/tmp/chromium bun scripts/qualify-npatch-scatter.ts` from the frontend. Chromium 158.0.8127.0 passed thirteen authored scatter matches with zero page errors or external requests. Both frontend TypeScript build/e2e configurations passed on the exact source base.

Limitations: no native #169 trajectory/random-stream comparison, aircraft/homing route claim, arbitrary malformed radius/other extensions, dedicated cold-save replay or native crossplay qualification, or native artwork/rendering evidence. This only changes the documented replacement of a global setting on the supported authored projectile paths. Exact independent base a9dbdff32292802198dc65a02b76f5f35d1d1128 (seventh combined). Profile identity reserves npatch-v13 after F03 v11 and F07b v12; preserve v13 after merging those candidates.
