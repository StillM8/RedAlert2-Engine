# Fixed-size menu controls remain live during display resize

The original-style shell has a fixed logical 800×600 menu viewport; changing
the display size normally changes its parent position and scale only.
MainMenu.setViewport used to destroy and recreate every sidebar slot even
when its logical dimensions were unchanged. This disconnected real focused
buttons and restarted their slide animations.

The position is still updated on every call. When logical width and height
are unchanged, existing UiObjects, controls, and animation state stay intact.
Actual changes to logical menu geometry still rebuild the existing sidebar
layout in the normal way. No labels, artwork or routing behavior are changed.

Run alongside the menu fullscreen layout gate:

    bun test src/test/gui/MainMenuViewportIdentity.test.ts
    RA2_CHROMIUM=/path/to/chromium bun scripts/check-menu-fullscreen.ts

The latter uses the real HomeScreen, ModSelScreen, MainMenu, Controller,
Application viewport policy, React buttons, and WebGL. Before pressing
Enter, the browser focuses the Mods button by Tab, resizes from 740×550
to 1140×760, and examines the original actual DOM node. Baseline:
disconnected, no longer focused, animating again. Corrected: same connected
node, still focused, animation stopped. Resizing back and pressing Enter
then reaches the actual Mods route. A separate touch context retains the
same original node and completed animation before tapping Mods; Back and
portrait-resize controls also work. The earlier eight geometry and
status-strip RGB observations still pass. No uncaught page or WebGL errors,
or external requests.

These are independently authored shell sprites and an authored browser
fixture, not screenshots or claims of a commercial or separately installed
mod, native desktop platform, or complete game parity.
