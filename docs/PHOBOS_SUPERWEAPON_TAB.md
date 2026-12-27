# Phobos 0.4.0.2: superweapon sidebar tab

The [pinned manual, lines 828–836](https://github.com/Phobos-developers/Phobos/blob/ed7fe84ac4f6b4d9cef0edc6e32ec5eb45f3a01c/docs/New-or-Enhanced-Logics.md#L828-L836) specifies `TabIndex` on a superweapon definition: **0** structures, **1** arsenal, **2** infantry, **3** vehicles. The default is **1**. This implementation reads the setting only in the Phobos 0.4.0.2 profile. As an engine guard, invalid or out-of-range values use the original arsenal tab; native invalid-input behavior has not been compared.

Two independently authored providers grant four different specials in a real mission. A full sidebar rebuild and recurring combatant HUD refresh keep the cameos in their assigned tabs. Refresh retains existing production items and their progress, re-sorts mixed items by existing cameo priority, updates readiness/flashing on the correct tab, and clears a revoked grant even when its former tab is now empty. A hidden auto-fire special doesn't enable an otherwise empty tab. Selling one provider revokes its two grants, and an empty selected tab falls back to the first non-empty tab.

Only the sidebar rules and view model change; no extra simulation state, save field or action wire format is introduced. A cold checkpoint rebuild matches the uninterrupted mission's charge, readiness and simulation hash before and after the charging special becomes ready.

Run from `redalert2/`:
```sh
bun test src/test/compatibility/PhobosSuperWeaponTab.test.ts src/test/compatibility/PhobosCameoPriority.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-phobos-superweapon-tab.ts
```
The Chromium check uses DOM button adapters for physical clicks into production tab and cameo slot handlers; no original art is rendered. It selects a ready special from a mixed infantry tab and a newly ready special from the vehicles tab, checks that clicking the same one while charging does not launch it, and verifies the emitted activation events and recorded action indices. This is authored UI behavior, not a native comparison, a licensed campaign, or a live multiplayer test.
