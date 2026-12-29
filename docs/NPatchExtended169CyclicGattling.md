# NPatch Extended #169 F06: cyclic staged weapons

Reference: [NPatch Extended #169 maintainer manual, feature 6](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), #169 version label and December 30, 2010 revision. This describes a staged attack returning to its first normal/elite stage while engagement continues; IsGattling=yes is required. No immutable native binary or original execution is available.

The selected YR NPatch profile now recognizes IsCyclicGattling=yes and applies a cyclic reset on the existing GattlingTrait without interrupting the target/order. A complete, strictly increasing authored Stage1..StageN (or EliteStage1..EliteStageN for an elite unit) is treated as cumulative upper counter bounds, not an arbitrary fixed-duration table per stage. The selected ground and air weapon pair follows the existing rank-specific weapon pairing. On passing the last bound, the counter returns to zero, then progresses again. An absent/malformed normal table uses the existing engine's 54-counter stage intervals; an absent/malformed elite table uses a valid regular table if present, otherwise the existing intervals. This is an engine fallback, not qualified native default behavior.

The independently authored [Ares Gattling.Cycle manual](https://ares-developers.github.io/Ares-docs/new/gattlingcycle.html) and [later Antares source hook at commit 9ae89e3296ac726b48863c634ea331e19eccf405](https://github.com/Phobos-developers/Antares/blob/9ae89e3296ac726b48863c634ea331e19eccf405/src/Ext/Techno/Hooks.cpp#L1336-L1362) describe comparable counter/max/reset concepts. These references support the design interpretation, not equivalence of #169 with either extension. NPatch's distinct key is scoped to its own profile; vanilla noncycling and the existing generic Ares cycle accumulator are unchanged. Exact native crossing tick, overshoot, missing-tag defaults, ranked changes mid-engagement and cooldown behavior are not guaranteed.

## Actual player-order gate

An authored three-stage vehicle and high-health enemy structure start on an ordinary flat skirmish map. The player issues one normal Attack command, holds it for 210 turns, then issues a normal Stop for 100 turns. The fixture observes actual weapon-fire events/target hit points and every stage transition/counter/rank. It does not edit weapon selection, cooldown, counter, health or attack-task internals.

| Condition | Observed stage transitions and attack behavior |
|---|---|
| #169, IsCyclicGattling=yes, normal, before fix | Counter advances to 54/108, stays at stage index 2, never returns to first until stopping. |
| #169 normal, authored upper bounds 16/40/66 | Stages 0@0, 1@16, 2@40, 0@0, repeat; actual final-stage shots followed by first-stage shots with the original target. 53 shots, target HP 10000→9887. |
| #169 elite, authored upper bounds 10/24/45 | Stages 0@0, 1@10, 2@24, 0@0, repeat; actual elite weapons fire. 60 shots, target HP 10000→9688. |
| #169 flag off/missing, or non-#169 with same flag | Existing stage clamp at index 2 and legacy 54/108 transition counters. |
| IsGattling=no with cyclic flag | Only its ordinary weapon fires; no staged trait. |
| #169 malformed regular bounds | Safe existing interval fallback 54/108 then wraps to first. |
| #169 RateUp=7 crossing the last bound | Resets to first stage at counter zero; no carried overshoot. |
| Non-#169, separate Gattling.Cycle=yes and RateUp=7 | Existing Ares route preserves modulo overshoot (first wrap at counter 6). |

In every staged case the Stop command prevented further shots, preserved the target's current health and returned counter/stage to zero. Both ordinary and elite air weapon names change with the selected stage, but the fired shots in this fixture target a structure, not a flying aircraft.

Tests: `redalert2/src/test/game/NpatchExtended169Gattling.test.ts`. Before the source change the two valid-table wrap checks and malformed-table wrap check failed; the noncycling and non-Gattling controls passed. Afterward six focused authored tests plus three Ares Gattling.Cycle regression tests passed (9 total, no failures). Both frontend TypeScript build/e2e configurations passed on the exact fifth combined base 96731253fae7e51c37cfc69a2e8083a0ea931a2d. Browser qualification (`RA2_CHROMIUM=/tmp/chromium bun scripts/qualify-npatch-mindcontrol.ts` from the frontend) passed seven new staged engagements plus 30 prior authored NPatch cases in Chromium 158.0.8127.0 with zero page errors/external requests.

Limitations: this intentionally does not change the existing engagement detection/cooldown system, doesn't authenticate actual native #169 cadence (including modulo/upper-bound edge behavior), mid-cycle save or replay/crossplay state, promotion mid-cycle, every unit class or target, or stock artwork/sound presentation. No changes to serialization or movement/task systems. The opted-in content identity advances to `npatch-v10`.
