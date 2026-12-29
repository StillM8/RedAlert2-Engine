# NPatch Extended #169 B46: ordinary pointer selection of falling infantry

[Maintainer's build #169 manual](https://ppmforums.com/topic-29537/npatch-extended-finally-released/), bug 46, is the version reference for not selecting dying infantry.

Exact qualified B32 tree 13bda441c3958ba6d169e3de236f971132f7f375 already protects the tested ordinary pointer/commandable selection path. No runtime or profile fingerprint change.

In eight independent authored worlds, an ordinary queued Move places the existing jumpjet infantry at elevation 400. A real opposing queued attack deals either lethal damage (10→0 HP) or the positive injury control (10→7 HP). The game, real THREE camera/mesh raycast and production EntityIntersectHelper, MapHoverHandler, DefaultActionHandler, and UnitSelectionHandler determine selection. Authored replacement geometry is used for the one actual game object; there is no claimed original art or native rendering. Both initially selected and initially unselected cases run in both explicit #169 and stock.

While alive it is genuinely ray-picked by the production intersection traversal, included in a nearby screen box, hovered and selected through the production default-action click route. Lethally hit at positive elevation, it remains present and crashing, but immediately disappears from the actionable selection roster, and a stale already-sampled hover loses the target even before the next pointer update. A real fresh raycast and box traversal no longer see it and the actual selection-only click is rejected. At crash impact the object is destroyed and removed. Nonlethal 7-HP controls retain selectable, hovered, pickable and clickable behavior.

The raw internal selected-set/model may remain marked during a previously selected object's terminal falling lifecycle; the raw selected set clears on terminal destruction. The renderer's PipOverlay contains a direct crashing/dead visibility guard, but this particular harness does not render a retail pip or frame. This is evidence for visible ordinary pointer eligibility and the commandable selection roster, not a claim of immediate raw selection/group/serialized-state cleanup, actual renderer pixels, all infantry death types, original animated assets or exact native binary parity.

Regression src/test/game/NpatchB46DyingSelection.test.ts; offline Chromium runner scripts/qualify-npatch-dying-selection.ts. No retail maps, game art, native binaries, sound or music included.
