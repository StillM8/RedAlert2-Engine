# NPatch Extended #169: vehicle turret rate

[The maintainer’s #169 documentation](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (2010-12-30, section 2, item 25) describes a vehicle turret rate distinct from the hull’s rate. A missing tag or explicit -1 uses the hull rate. The author did not establish building behavior. This change only treats -1 as the sentinel for a vehicle in the selected YR #169 edition. It does not change the shared rotation formula, other editions, building turrets, independent positive turret rates, or turret save fields.

Previously the adjacent Antares signed-rate handling rotated the affected #169 vehicle in the wrong direction and no shot landed in the 128-tick test. After the fix, the per-tick turret angles, commanded angles, hull facings, cells and target health all match the omitted-tag control. In five Chromium battles with ordinary attack orders, the slow hull (ROT 5) hit on simulation tick 13 whether the tag was omitted or -1; the fast hull (ROT 17) hit on tick 5 in either case. A slow hull with explicit TurretROT 17 matched the fast turret and hit on tick 5 without rotating the hull. All fixtures are independently authored; no original binary or art is involved. Naval pathing, native presentation and stock timing comparisons are still unqualified.

    cd redalert2
    bun test src/test/game/NpatchExtended169Turret.test.ts src/test/compatibility/NpatchExtended169Selection.test.ts
    bun scripts/qualify-npatch-mindcontrol.ts

The browser gate also retains five independent F05 capture-and-kill scenarios. It serves its own bundled module through an isolated Playwright route, does not contact a public service, and fails on page errors. A caller may select an installed Chromium via RA2_CHROMIUM.
