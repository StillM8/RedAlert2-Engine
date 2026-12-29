# Importing mods on Android

In **Menu → Mods**, Android builds with both native document-picker capabilities now offer two separate actions:

- **Import ZIP…** opens the native picker for one or more local ZIP archives. The shell extracts the selected archives into a temporary private directory, using its existing same-path overlay policy, then hands the files to the shared mod importer.
- **Import Folder…** selects an already extracted mod folder. Select the directory containing the game/mod files themselves, not an outer library of several unrelated installations.

Previously the only Android import button preferred the folder picker, even when the shell exposed its ZIP picker. A shell supporting only one picker now displays only that supported action; the browser retains its ordinary archive picker and the desktop shell retains both controls. Cancelling a picker keeps the installed library unchanged.

Each selected ZIP is now checked independently. One unambiguous distribution wrapper is removed per archive, using the same root rule as the browser archive importer; authored game directories (such as MapsMO) and mixed-root packages retain their paths. Then the normalized files are overlaid in the existing case-insensitive filename order of the selected archives. Name the files so the base sorts before its patch; later archives override same-path files, including case-only spelling differences. This allows independently wrapped base and patch archives to share one intended game root. It does not guess how unrelated packages or multiple independent roots *within one ZIP* should be combined.

The Android extractor spools one compressed archive at a time into private scratch space and deletes that temporary copy before processing the next. This requires additional temporary free space for the currently selected ZIP. It rejects an empty, unreadable or malformed individual archive instead of silently ignoring a missing patch; validates path depth, size, entry counts and actual streamed length/CRC; and rejects duplicate and file-versus-directory collisions. Extracted and compressed totals are each limited to 8 GiB, with the existing 2 GiB per-file and 100,000-entry caps and an independent 64 MiB central-directory metadata ceiling. The native handoff's root `manifest.json` is reserved. Invalid imports never commit the scratch directory, and the Mods error dialog shows the rejected ZIP and native reason. The folder import remains rooted as selected. Older Android builds without the native normalization marker retain their previous single-wrapper fallback. No additional native archive formats are introduced.

To test the native ZIP extractor against real authored ZIPs using JDK 17+ (no Android device needed), run `bash scripts/test-android-mod-zip.sh` from the repository root.

To test the shared UI and content importer without retail files:

```sh
cd redalert2
bun test src/test/shell src/test/content/MenuModArchive.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-android-mod-picker.ts
```

The compiled browser gate uses real Mods screen callbacks, locale labels, touch activation, real origin-private file storage and tiny authored staged files. The Android bridge/extraction is simulated; it verifies that ZIP and folder use their own picker, handles cancellation and rejected handoffs, strips one ZIP wrapper, preserves exact overlay/folder bytes and restores the library on a fresh page. The separate JDK qualification exercises the Java extractor itself, including ordered wrapped packages, ZIP64, invalid/truncated/CRC-corrupt archives, count/size/metadata caps, collision/traversal rejection and cleanup. The browser gate also checks that a new native normalized manifest is not stripped a second time. Neither gate exercises a physical Android picker, the Android SDK package build, proprietary content or mod gameplay.
