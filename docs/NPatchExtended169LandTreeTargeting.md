# NPatch Extended #169 B77: water units and land trees

LH_Mouse's [Extended #169 manual, section 3 item 77](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) documents that submarine/dolphin units with `LandTargeting=1` cannot attack land trees. B67 qualifies the existing fictional game engine behavior without a runtime change. It does not establish the cursor artwork or native client's exact fallback behavior.

The independently authored `GameFactory` fixture spawns two non-immune legal TerrainType trees through the map's actual [Terrain] records: LANDGROVE on Clear at (24,22), SHOREGROVE on Shore/Beach at (26,23). It spawns an ordinary naval Ship-locomotor source on Water and a genuine hostile floating unit on Water. Separate fresh scenarios use either `Underwater=yes, Organic=no` (actual naturally submerged source before the order at tick 35) or `Underwater=no, Organic=yes` (ordinary organic surface source). Both use authored `NavalTargeting=5`, `LandTargeting=1` or control 0, and a positive, single-fire fictional game effect with an independently authored terrain-damaging warhead. Initial tree and floating unit HP are each 500. The tree objects' type, spawn state, legal-target property, visible target cell, land type, occupancy, selected source, actual water zone and initial health are asserted.

The fixture exercises the shipping `UnitSelectionHandler`, `DefaultActionHandler` pointer route and `WorldInteraction.handleDefaultClickAction` using the real map hover targets (renderer/input-event origin is an inert adapter). A fresh independent match issues explicit Attack/ForceAttack via `ActionsApi`, serializes and deserializes selection and order through the real action factory and queues them for `SoloPlayTurnManager`. The recorded wire contains the requested target object ID or explicit coordinate and correct order type. Actual game order admission, task history, firing event, hit points, actor position and 65 continuation hashes are checked.

| Source rule / target | Actual pointer and UI order | Direct serialized input and gameplay |
|---|---|---|
| Mode 1, real land or shore tree object, normal or Ctrl | Default; no emitted order | Attack/ForceAttack is recorded but refused; no attack or move task, no firing event, unchanged HP. Explicit same-target Move and idle converge to identical hashes. |
| Mode 1, same occupied land/shore cell without object ID, Ctrl | Move, ordinary Move | ForceAttack recorded but no eligible attack; ordinary MoveTask remains on Water, matching explicit Move over all 65 ticks. No fire or tree HP change. Idle differs. |
| Mode 0, legal land tree object normal or shore tree object Ctrl | AttackRange; actual Attack/ForceAttack | Real fire at tick 38 / 40; respective tree 500→490 HP. |
| Mode 0, same occupied land/shore cell coordinates Ctrl | AttackRange; actual ForceAttack | Real coordinate fire at tick 39 / 40; respective tree 500→490 HP. |
| Mode 1, hostile floating unit normal or Ctrl | AttackRange; actual Attack/ForceAttack | Real fire at tick 44; floating unit 500→490 HP. |
| Mode 1, empty water cell Ctrl | AttackRange; actual ForceAttack | Real coordinate fire at tick 43; no object-target HP change. |

Both stock and Extended #169 game profiles pass. The existing `WeaponTargeting.canTargetZone` classifies non-unit terrain by the target tile's actual LandType: Clear and Beach become Ground, hence `LandTargeting.LandNotOk` (1) is ineligible. Explicit wire input goes through existing attack-order validation and normal order-priority fallback. The real tree-object target has no eligible movement order, whereas a coordinate-only request receives the ordinary move fallback, reaching (25,25) against the land cell or (26,25) against the shore cell from (22,25); it cannot attack. No special NPatch policy or sim/profile marker is introduced.

The original B66 runtime is unchanged. There are 52 new focused cases across four source/profile combinations, using both real UI and serialized orders, with explicit move and idle controls for each refused case. The offline Chromium gate runs 152 independent authored game scenarios and compares all 5,980 paired per-tick world hashes; requests other than the locally supplied HTML/bundle, websockets, console errors and page errors are rejected.

From `redalert2`:

- `bun test src/test/game/NpatchLandTreeTargeting.test.ts src/test/game/NpatchEmptyWaterTargeting.test.ts src/test/game/NpatchIronCurtainTargeting.test.ts src/test/compatibility/NavalTargetingSeven.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-land-tree-targeting.ts`

The narrow flat, clear/shore/water map with ordinary map-authored trees, submerged and organic ordinary water units, explicit game targeting modes, and direct player input is covered. Other land-terrain varieties, bridges, alternate movement/source types, autonomous special attacks, native client parity and actual owned content remain unqualified. No protected game assets, art, music, sound, or native executable was loaded.
