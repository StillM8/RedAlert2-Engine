# Importing mods on Android

In **Menu → Mods**, Android builds with both native document-picker capabilities now offer two separate actions:

- **Import ZIP…** opens the native picker for one or more local ZIP archives. The shell extracts the selected archives into a temporary private directory, using its existing same-path overlay policy, then hands the files to the shared mod importer.
- **Import Folder…** selects an already extracted mod folder. Select the directory containing the game/mod files themselves, not an outer library of several unrelated installations.

Previously the only Android import button preferred the folder picker, even when the shell exposed its ZIP picker. A shell supporting only one picker now displays only that supported action; the browser retains its ordinary archive picker and the desktop shell retains both controls. Cancelling a picker keeps the installed library unchanged.

A native ZIP whose staged files share one unambiguous distribution wrapper is imported using the same common-root rule as the browser archive importer. The underlying native staging paths are preserved for reading file bytes. The selected extracted-folder root is not stripped. ZIPs extracted by the native shell into different independent wrappers are still not merged by stripping each wrapper separately; place those files under a common intended game root before importing. This change does not add native support for other archive formats.

To test the shared UI and content importer without retail files:

```sh
cd redalert2
bun test src/test/shell src/test/content/MenuModArchive.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-android-mod-picker.ts
```

The compiled browser gate uses real Mods screen callbacks, locale labels, touch activation, real origin-private file storage and tiny authored staged files. The Android bridge/extraction is simulated; it verifies that ZIP and folder use their own picker, handles cancellation and rejected handoffs, strips one ZIP wrapper, preserves exact overlay/folder bytes and restores the library on a fresh page. No physical Android picker, archive extraction, proprietary content or mod gameplay is claimed.
