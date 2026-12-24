# Mouse controls: real offline Chromium gate

Run from `redalert2/` with the pinned Bun dependencies installed:

```sh
bun test src/test/gui/WorldInteractionGesture.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-match-controls.ts
```

The second command does not need a dev server or a retail installation. It compiles
the production engine modules used by the fixture and serves them on a random
loopback port. It uses real browser mouse, keyboard and animation events, and
fails on a page error or attempted external request. No network game or game media
is used.

**Run on x86-64 Linux, Chromium 158.0.8127.0, Bun 1.3.10.** All four paths start at
the real Home screen, click Campaign, choose an authored mission, set difficulty
to Hard, and click Start. In the mission:

| Action | Before (0431f7d) | After |
| --- | --- | --- |
| Modern controls: left-click a courier | Selected nothing | Selects one; Shift-click adds/removes its neighbor; Ctrl+1 and 1 save and recall the selection. Right-click movement takes only that courier from (20,22) to (21,22). |
| Classic controls: drag an empty selection rectangle | Issued a Move at the release cell | No orders; previous selection remains. A separate left-click moves the courier, and right-click clears selection. |
| Complete a two-unit marquee while render-frame processing is paused | Selected neither unit | Selects both, no spurious order. |
| Choose the river courier with the mouse | Scripted win | Still wins at simulation tick 84 and selects river.map as the next authored mission. |

The drawn terrain and colored courier markers, picking geometry, screen host and
test key bindings are authored fixtures. The campaign picker/controller, game rules,
world objects, input handlers, selection, order resolution, movement, turn manager
and authored mission triggers are real. This is not a retail art/raycast test,
a full retail campaign playthrough, multiplayer interoperability, or macOS signoff.
