# Skirmish map selection and launch

With a playable data-only profile, Skirmish first tries the saved supported map/mode pair, then ordinary mode 1 if available, then another installed non-cooperative mode with at least two map starts. Map discovery and initial selection use the same catalog mode IDs as **Choose Map**. An empty catalog is still an error; the engine does not invent map data.

**Choose Map** no longer submits stale map bytes if a local map goes missing or two file reads complete out of order. A failed read or an unsupported map leaves the chooser and its buttons usable. Selecting a new map while submission is pending invalidates the old submission, and a double click cannot pop the screen twice.

## Reproduce with authored data

From `redalert2/`:

```sh
bun test ./src/test/gui/SkirmishInitialMap.test.ts ./src/test/gui/SkirmishMapPicker.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-skirmish-map-launch.ts
```

The browser gate clicks the rendered Skirmish/Choose Map controls. Its installed catalog has only mode 7. It recovers from a catalog entry whose file is absent, rejects an obsolete INI format through the normal map support check, then starts a different map. The selected file's actual CRC and size are verified at Start. An authored game with one human, one AI and four world objects advances to tick 5. The menu host, symbolic strings, local content and flat terrain are fixtures; the picker, validation, form callbacks, map parser and game simulation are production code. This is neither retail-content nor native-device or full-match qualification.
