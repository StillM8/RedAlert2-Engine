# Preserve the original menu canvas in small fullscreen windows

The display-scaling contract in PORTING_PLAYBOOK.md specifies an 800×600
logical menu canvas. UiScene.menuViewport always exposes that geometry.
The desktop *fullscreen* branch was an exception: a 740×550 display used
740×550 logical pixels without scaling, leaving 60 horizontal and 50
vertical shell pixels outside the canvas. Windowed and touch sizing already
honor the base dimensions.

Only the desktop fullscreen menu branch now retains the minimum logical
800×600 surface. The existing display-scale calculation can shrink the
whole authored or original shell and its HTML controls together, without
changing artwork, layout positions, or the existing in-match logical sizing.

From `redalert2`:

    bun test src/test/gui/MenuFullscreenViewport.test.ts src/test/gui/SkirmishBackdrop.test.ts
    RA2_CHROMIUM=/path/to/chromium bun scripts/check-menu-fullscreen.ts

The Chromium gate constructs the actual Application viewport policy, UiScene,
MainMenu shell, MainMenuController, HomeScreen and ModSelScreen. All geometric
sprites and palettes are independently authored flat indexed markers, not
an imitation of a commercial menu. It uses the real stylesheet, React
sidebar buttons, WebGL and a fresh OPFS directory. Headless fullscreen state
is supplied explicitly to the same production resize method. Other game
screens and full retail boot are not part of this gate.

Observed on Chromium 158.0.8127.0:

| Case | Logical viewport | Visible Mods/Back right edge |
| --- | --- | --- |
| Uncorrected desktop 740×550 | 740×550 | 790 (50 px outside viewport) |
| Corrected desktop 740×550 | 800×600 | 727.5 |
| Corrected desktop 1140×760 | 1140×760 | 960 |
| Touch 740×550 | 806×600 | 727.5 |
| Touch 1140×760 | 900×600 | 1064 |
| Touch 390×844 | 800×1730 | 385.125 |

Keyboard Tab then Enter reached the actual Mods route at 740×550; resizing
while viewing the mod list and clicking Back returned Home. A separate
touch context reached the same list by tapping Mods, resized and tapped
Back, then rotated to a narrow portrait layout. All eight observed
frames retained the authored status-strip color RGB 220,44,28 at the
corresponding transformed menu point, with the tested button rectangles
inside the viewport. No WebGL or uncaught page errors or external requests
were recorded. The fullscreen in-match logical dimension policy remains
740×550 in the desktop control case.

This verifies menu layout and input behavior using an authored browser
fixture; it does not qualify the exact art, layout files or gameplay of
installed RA2, YR or third-party mods, or native desktop platforms.
