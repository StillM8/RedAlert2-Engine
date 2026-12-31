# Can I install my mod without repacking it?

Import an extracted mod or supported archive from **Main Menu → Mods**. Install
your own matching RA2/YR base separately. The SDK manifest is `modcd.ini`
(`[General]` → `ID`, `Name`, optional `Version`). Plain data overlays don't
have to invent a manifest. A single enclosing release folder is supported for
archives; subdirectories inside it retain their game-relative paths. Don't
combine several independent packages in one ZIP or put the manifest several
wrappers deep. Known game directories such as `INI/` and `MapsMO/` aren't
packaging wrappers.

The legacy/archive-download route also recognizes a manifest-less archive containing
only existing loose visual resource types (including theatre tiles), with the
same generic opt-in. This only admits the archive; it does not validate art or
guess the target game from a visual suffix. An otherwise ambiguous package
still defaults to RA2 under the existing profile detector. Use an SDK profile
declaration or existing game-identifying data for a YR overlay.

For terrain-specific original-folder, ZIP and in-browser rendering checks, see [Player-provided terrain art](LOOSE_TERRAIN_GATE.md).

See [the release-by-release compatibility matrix](DROP_IN_COMPATIBILITY.md) for original art, generic mod precedence, native extension limits, and Reborn.

**Original-install loose art (browser gate).** From `redalert2/`, start
`RA2_HTTP=1 bun run dev --host 127.0.0.1`; in another terminal run
`bun scripts/qualify-owned-art-import.ts` (optional: `RA2_CHROMIUM` and a
loopback `RA2_PLAYTEST_URL`). The gate calls the same public importer as the
picker, using a real OPFS directory handle and a ZIP File in fresh Chromium
storage. Both routes preserve the authored VXL/HVA/SHP/PAL bytes and skip the
unrelated .exe; the model and animation readers find the expected Body
section. A complete splash still produces a PNG; missing cosmetic art is
optional, while a missing local.mix or malformed index is rejected. Real
same-origin 7z WASM, no retail files or third-party page requests. This tests
import, not a native picker dialog, retail gameplay, or arbitrary mod compatibility.

## What is tested

| Scenario | Evidence | Boundary |
| --- | --- | --- |
| Flat and single-wrapper SDK ZIP containing mixed-case manifest, rules and nested INI | Six menu-import tests use newly authored ZIPs and the real bundled 7-Zip WASM. The SDK id, title and version survive import. Base fixture unit strength 10, overlay 25 and included rule 150 resolve to 150. | Effective rules data, not a rendered unit or timed battle. |
| Library after restart | A new registry recognizes the installed YR package, reports `needs-base` without YR and `ready` with the synthetic base filenames. | “Ready” here means required filenames detected, not authenticated retail bytes or a completed match. |
| Transactional archive/folder picker | Imports the SDK's identity rather than the ZIP label. An explicit destination still wins; a different source with a colliding ID gets a suffix. Invalid manifests fail before staging. | Applies to the shared TS picker, not a claim about every OS dialog or native SDK. |
| Manifest-less and competing packages | Generic import retains its opt-in on the legacy/archive-download path, handles case-variant existing IDs, rejects duplicate SDK ID without overwrite, preserves authored roots and mixed-root layout. | Mixed-root packages aren't automatically split or certified playable. The older fallback's overwrite is not transactional; prefer the main picker for replacing an existing mod. |
| Multi-ZIP picker, individually wrapped inputs | After each ZIP's optional wrapper is stripped, paths are compared case-insensitively in the final game-relative namespace. Different wrappers cannot hide a duplicate file or a file/directory conflict. An unrelated wrapper name does not reserve that folder in another ZIP. | One merged content source, not multiple installed mods or load-order overrides. Tested with authored ZIPs and the bundled 7-Zip WASM. |
| Native shells, campaign outcomes, multiplayer and full Ares/Mental Omega parity | Not demonstrated by these fixtures. | Never infer compatibility with arbitrary mod DLLs, complete campaigns or an entire mod from import success. |

**Observed on Linux/x86-64, Bun 1.3.10:** 2,216 tests passed, 20
owned-content tests skipped, entry typecheck and production build passed.
In a clean Chromium 147 context, clicking the actual Mods Import action selected
`mod:probe-fixture` from the wrapped ZIP. After reload it was still named
“Archive probe” v1.2, correctly required a YR base, and the runtime loose-file
VFS read the nested override as 150 with zero INI diagnostics. This was an
import-and-rules check in a minimal menu host, not a retail playthrough.

## Reproduce

From `redalert2/`, using the pinned Bun version in `package.json`:

```sh
bun install --frozen-lockfile
bun test src/test/content/MenuModArchive.test.ts src/test/content/ArchiveContentSource.test.ts src/test/content/InstalledContentImporter.test.ts
bun test
bun run typecheck:entry
bun run build
```

For a browser check, start `RA2_HTTP=1 bun run dev --host 127.0.0.1` and run
`bun scripts/qualify-mod-archive.ts` from another terminal. Use
`RA2_CHROMIUM=/path/to/chromium` if using a system browser, and
`RA2_PLAYTEST_URL=http://127.0.0.1:PORT` for a nondefault port. Otherwise
install the Chromium for the project's Playwright version. The probe uses a
fresh browser context, the real Mods import callback, WASM, OPFS, a reload,
and the runtime VFS/INI loader. Only the file picker and menu frame are
substituted. Nothing is written to a player's library and no game assets are
downloaded or distributed.

The [real retail skirmish gate](RETAIL_SKIRMISH_GATE.md) covers the next step from import to match start and observed computer-opponent production.

## Gates before expanding any compatibility claim

1. From clean storage, import a **personally owned** RA2 install and a YR
   install. Record engine commit, game edition, platform, mod revision and map.
2. Launch an unmodified skirmish and one data-only mod on each; verify observable
   unit stats, construction, resource collection, AI and a victory/defeat
   outcome. Repeat from a save. A visible menu is not gameplay parity.
3. Check one owned campaign mission with branching triggers and a real mod
   scenario (e.g. Mental Omega) against an independent playthrough. Record
   the first divergence, not just whether loading succeeded.
4. Only add platform, multiplayer or mod-support claims after a named
   platform test or two-peer replay. Keep commercial assets local.

### From import to a real unit

For a separate installed-content test, see [the retail skirmish gate](RETAIL_SKIRMISH_GATE.md#install-an-ordinary-mod-and-use-it-in-a-real-match). It imports a small ordinary ZIP through Mods, cold starts from a clean URL, launches a match from an owned RA2 installation and checks the authored stat on a real spawned vehicle. No retail content ships with that test.
