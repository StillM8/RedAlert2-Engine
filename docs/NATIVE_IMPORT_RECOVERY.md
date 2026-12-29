# Recovering a native game-folder import

The native app copies the player's selected folder into its private library, then prepares those files for the shared engine. If preparation fails, **Retry** rereads the existing native copy. **Choose game folder** reopens the native picker; canceling leaves the recovery screen available. Check free space or reselect an accessible local copy before retrying. Neither button downloads game files, launches a partial install, or deletes saved games.

To run the engine-only regression from `redalert2/`:

```sh
bun test src/test/shell
bun run build
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-native-import-recovery.ts
```

The browser gate opens the **compiled normal entry point** in a touch-enabled Chromium viewport with real origin-private file storage. Only the native mount and picker bridge are simulated. The fixture uses tiny, authored non-game files, including punctuation in a filename; reaching the original-files chooser rather than playing a match is intentional.

It checks an initial copy, a replacement whose second file is cut short, cancellation and rejection of the folder picker, retrying the old generation without accepting a mixed same-size copy, a cold restart without resource downloads, an unavailable file, an oversized response and a successful replacement picker. No physical Android/iOS/Tauri picker, mobile storage quota, real campaign, or commercial installation was tested. A physical acceptance run should import the player's owned installation, cold-reopen it, start a match and confirm that a canceled replacement keeps the original route available.
