# NPatch Extended #169 B72: NavalTargeting=6 and empty water

LH_Mouse's [Extended #169 manual, section 3 item 72](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) says that a unit with `NavalTargeting=6` cannot attack clear water surface. This exact test qualifies that case on the unchanged B63 engine. It does not assert a native no-movement cursor or an entirely discarded input.

The independently authored fixture uses ordinary spawned land vehicle TESTER with an ordinary single-shot fictional game effect, a genuine hostile floating unit on Water, a hostile land unit on Clear, and an empty water cell and empty land cell. The map's actual terrain and land type are verified, along with zone, genuine occupancy, visibility, selection, and initially undamaged targets. Numeric NavalTargeting 6 or 5 is parsed through the real rules. The test runs the actual UnitSelectionHandler, DefaultActionHandler's pointer/hover route and WorldInteraction's battlefield-click dispatcher. A separate fresh match creates the same requested Attack/ForceAttack through ActionsApi, serializes and deserializes both selection and order into the genuine solo-turn input queue and verifies the actual recorded order. No target objects, targeting result, tasks, or simulation events are fabricated.

| Authored mode and target | Actual direct attack check | Battlefield cursor / dispatched order | Actual task/result |
|---|---|---|---|
| 6, empty water, Ctrl | Refused | Move / ordinary Move | MoveTask fallback; no AttackTask, no shot, no HP change |
| 6, hostile floating unit, normal or Ctrl | Refused | Move / ordinary Move | MoveTask fallback; no AttackTask, no shot, no HP change |
| 6, occupied water coordinates without object ID (wire only) | Refused | Not applicable | MoveTask fallback; no AttackTask, no shot, no HP change |
| 6, hostile land unit or empty land Ctrl | Allowed | AttackRange / Attack or ForceAttack | One genuine fire event at tick 42; direct land unit 500→490 HP |
| 5, empty water Ctrl or hostile floating unit (normal/Ctrl) | Allowed | AttackRange / ForceAttack or Attack | One genuine fire event at tick 46; direct floating unit 500→490 HP |
| 5, occupied water coordinates (wire only) | Allowed | Not applicable | Fire event at tick 46 targeting coordinates, not the floating unit |

Both the Extended #169 and stock engine branch produce these results. The existing `WeaponTargeting.canTargetNaval` branch returns false for NavalNone (6); gameplay order validation's existing general priority fallback converts a refused attack into an ordinary legal movement when available. In the mode6 empty-water case the pointer is Move, the UI emits Move, and the direct raw ForceAttack is still present in recorded input; the resulting actual MoveTask navigates on land. The test does not mistake a recorded order for an admitted attack. The ordinary explicit serialized Move against the same cell/object produces all 65 identical tick hashes to each refused wire attack and UI fallback. The idle control differs, explicitly preserving ordinary movement. The allowed UI and wire outcomes also match all 65 continuation hashes in their matching cases. The mode5 coordinate-only occupied-water control proves actual firing at coordinates, not an object-target hit claim.

The test-only unchanged baseline passes: 20 new B72 tests plus neighboring NavalTargeting=7, #169 direct attack and radar-input regressions (40 total, 1,304 assertions). Offline Chromium imports the shipping UI/input/turn classes and runs 46 independent authored scenarios with 1,560 matching per-tick hashes and zero external requests, sockets or page errors. No runtime, rules, profile marker, or checkpoint changes are needed. The renderer/event source is an inert fixture adapter, and no protected game content, art, sound, or native executable is loaded.

From `redalert2`:

- `bun test src/test/game/NpatchEmptyWaterTargeting.test.ts src/test/compatibility/NavalTargetingSeven.test.ts src/test/game/NpatchIronCurtainTargeting.test.ts src/test/game/NpatchRadarDemolition.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-empty-water-targeting.ts`

Flat water and land, ordinary direct game orders, and actual ordinary ground and floating vehicles are covered. Bridge layers, air, submerged or special-effect sources, alternative authored targeting modes beyond tested controls, native client parity, and owned content remain unqualified.
