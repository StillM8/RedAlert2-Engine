# Skirmish production after changed ownership and modified clicks

A unit changing hands can alter an ordinary positive build limit without any factory, unit-spawn, or queue update. The combatant sidebar now refreshes available production types on an actual local unit or building ownership change. This prevents a limited unit appearing buildable while controlled and restores its cameo immediately on release when the factory and prerequisites are still available.

A mouse click on a production cameo now uses its actual Ctrl modifier, not a potentially stale keyboard snapshot. Shift still adds up to five and Ctrl inserts after the currently producing unit; touch modifiers keep the existing virtual-keyboard path.

## Offline acceptance

From `redalert2/`:

```sh
bun test ./src/test/game/SkirmishProductionSidebar.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-skirmish-production-sidebar.ts
```

The test uses actual ordinary player orders, control and release, ownership events, production sidebar model, serialized queue actions and paid factory delivery. In the two ownership browser runs (stock and Extended #169), a captured Scout consumes the positive limit at tick 0 and a second target releases it at tick 15. The restored clickable cameo queues a new Scout, produced at tick 70 for 100 credits. Ordinary attacks by that paid unit on all remaining opposing assets end the match in victory at tick 188. In two separate queue runs, real Shift-click adds five Workers, a normal mouse click appends Extra even with a stale Ctrl snapshot, and a real Ctrl-click queues Scout after the active Worker. The observed paid deliveries are Worker at tick 54 and Scout at tick 108.

The browser uses actual shipping SidebarCard slot callbacks, hitboxes, PointerEvents raycasting and production handlers, while the art is represented by simple authored labels. The test provides symbolic sound handlers without playback. Additional unit coverage compares the game hashes with sidebar listeners attached/detached and preserves touch virtual Ctrl. No retail installation, device-specific graphics, multiplayer service or native audio is required or qualified.
