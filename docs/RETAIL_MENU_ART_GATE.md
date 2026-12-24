# Original Yuri's Revenge skirmish backdrop

## Identifying the existing art (not a new imitation)

On a licensed local Yuri's Revenge 1.001 installation, the stock skirmish
lobby showed the purple parachute illustration. The previous engine used
the red generic `mnscrnl.shp` / `shell.pal` menu plate on every static
menu screen.

The original filename reference in the YR executable's static menu
resource strings and the actual game resource reader identify a set of
named 632 × 568 one-frame plates, each with a corresponding palette in
`ra2md.mix → ntrlmd.mix`:

- `mnscrnlcoopgamesetup.shp` + `mnscrnlcoopgamesetup.pal`
- `mnscrnlcustomizebattle.shp` + its palette
- `mnscrnlcustommatchlobby.shp` + its palette
- `mnscrnlmyinformation.shp` + its palette

Reading these resources via the existing MIX, SHP and PAL code and
comparing their decoded pixel colors against a locally captured native
1024 × 768 skirmish lobby gave an unambiguous match to
**mnscrnlcoopgamesetup**: at 1.28× scale, origin (0, 0), 87.35% of its 925
nonblack stratified samples were within total absolute RGB error < 15.
The other candidate plates, including the generic RA2 plate, achieved
at most 5.54% on that same capture (best placement among the sampled
scale/origin choices). The controls overlay the art in the native shot,
so 100% matching over the entire plate is not expected.

This identifies the artwork on the tested retail build, not every
original game's screen resolution, every YR version or every menu art
state. No original artwork, palette, native binaries or screenshots are
included. The engine's existing implicit MIX loading already mounts
`ntrlmd.mix` in YR alongside the normal RA2 `neutral.mix`; no new
resource fetch or archive import is needed.

## Corrected runtime

On the stock YR profile **Skirmish** route only, MainMenu switches the
normal plate to the actual named pair in the mounted VFS. A missing,
unreadable, malformed, blank or differently sized image/palette keeps
the existing shell. Existing RA2, Mental Omega and a selected custom
YR mod keep their previous art. The image and palette are resolved
together, without applying the new palette to the sidebar, status bar
or generic plate. Form geometry, controls and video behavior are not
changed. A map-selection route shows the default plate; returning to
Skirmish restores the correct plate, and Back restores the default.

## Reproducible credential-free gate

From `redalert2/`, with the locked dependencies installed:

```sh
bun test src/test/gui/SkirmishBackdrop.test.ts
RA2_HTTP=1 RA2_BROWSER_QA=1 node node_modules/vite/bin/vite.js --host 127.0.0.1 --port 4499 --strictPort
# In another terminal:
RA2_PLAYTEST_URL=http://127.0.0.1:4499 bun scripts/qualify-skirmish-backdrop.ts
# Optionally set RA2_CHROMIUM to a local Chromium binary.
```

The second gate uses the real VFS reader, SHP/PAL decoders, MainMenu
sprite-switching method, MainMenuController navigation, JSX renderer,
mesh batching and Chromium WebGL with an independently authored tiny
fixture (not a complete playable game installation). In the stock YR
Skirmish route, the fixture's previous red 384 pixels become exactly
384 blue pixels with identical spatial bounds (x=7–30, y=6–21);
20 green pixels representing a neighbouring control remain fixed at
x=39–43, y=9–12. Returning from map selection reproduces the selected
plate and Back reproduces the home frame. RA2, MO, selected YR mod and
corrupt-palette cases preserve the original pixels. There are no
WebGL errors, page errors or external requests in the gate.

## Owner-supplied visual qualification

In the normal running game, import your own original RA2/YR installation,
select the **Yuri's Revenge** base profile without selecting a mod, and
enter Skirmish. Compare the central plate against a locally captured
original-game skirmish lobby using the logical 800 × 600 menu viewport,
excluding overlaid controls and accounting for rendering size/center
offset. Verify Choose Map, then Back to Skirmish, then Back to Home,
re-entering Skirmish and starting a real match. A licensed image can be
rendered solely from these mounted resources, never copied into the
project. Keep the captures local; report numerical comparisons and
visible route behavior rather than distributing the original image.

The authored gate is not a fresh original-content gameplay parity
claim; actual stock-art rendering and the original game comparison on
a user's own data are separate evidence.
