# Player-provided terrain art: import to framebuffer

RA2 and Yuri’s Revenge theater assets often have a theater suffix, not
`.tmp`. The original-install folder importer, original-install ZIP importer,
and runtime loose-file VFS now recognize `.tem` (temperate), `.sno` (snow),
`.urb` (urban), `.ubn` (new urban), `.des` (desert), and `.lun` (lunar).
Filename case does not matter. The parser is selected by the consumer, not
by guessing that every file with one of these suffixes is a terrain tile.
The browser uses the player's actual tile and palette when supplied; this
change does not ship an imitation or redistribute game artwork.

## What the gates establish

- **Original install:** the existing folder and ZIP import checks include
  six authored loose tiles, one per suffix. Their resulting files must match
  the input bytes. The ZIP route runs the bundled 7-Zip WASM and the tests
  use temporary browser storage.
- **Selected mod artwork:** a wrapped ZIP containing a mixed-case replacement
  Urban New tile passes through **Mods → Import**, persists in OPFS and is
  listed after a reload. Three cold pages mount the source alone, the source
  with the installed mod, then the source alone again. They use the runtime
  VFS, theater INI, sparse TMP frame, palette, map tile layer and WebGL
  shader. Chromium reads actual framebuffer pixels: a green base diamond
  becomes blue, with a red marker extending below and right of the cell.
  Its base bounds stay within one rendered pixel and the original frame
  returns byte-for-byte when the override isn't mounted. The indexed bitmap
  tests separately compare every pixel, including all four overhang directions.
- **Sparse rectangular templates:** a zero entry in the tile offset table
  means absent, not “render the file header as a frame.” Sub-tile numbers
  keep their original indices. Missing cells are not drawn or counted toward
  lighting updates; an entirely empty map layer can still update without
  packing an empty texture atlas.

The isolated test mounts one authored map cell and one deliberately empty
slot. It does **not** start a retail mission, test every theater's visual
fidelity, certify Mental Omega or Reborn, or load native extensions. It
checks terrain colors and extents, not per-pixel depth occlusion. The mod's
published status correctly remains `needs-base` in this fixture: an owned,
complete YR installation is not present. Mod selection layers in the render
step are supplied explicitly; the preceding import action is the real menu
callback in a minimal host, with the OS picker replaced by a test file.
For versioned compatibility evidence see [the matrix](DROP_IN_COMPATIBILITY.md).

## Reproduce locally

From `redalert2/`, after `bun install --frozen-lockfile`:

```sh
bun test src/test/data/TmpTerrainCoverage.test.ts
RA2_HTTP=1 bun run dev --host 127.0.0.1
# Another terminal in redalert2/:
bun scripts/qualify-owned-art-import.ts
bun scripts/qualify-mod-archive.ts
```

Set `RA2_CHROMIUM` to a system Chromium if not using Playwright's browser, or
`RA2_PLAYTEST_URL` for a non-default loopback port. Set
`RA2_TERRAIN_EVIDENCE_DIR` to a writable empty directory to save the actual
rendered original, override and restored PNGs. No public game server or game
downloads are required. The gates use synthetic, redistributable bytes.
