# Startup art from local or served game data

An optional root-level `glsl.png` in a configured served installation is used
only when neither the selected local mod nor the local base supplies it. The
already-mounted directory's manifest must name exactly one root file (case
insensitive). Ambiguous paths, files in unrelated subdirectories, and omitted
files do not trigger any additional requests. A failed read retains the
existing splash. Explicit CDN mode keeps its existing URL selection.

Run from `redalert2`:

    bun test src/test/engine/ServedSplash.test.ts
    RA2_CHROMIUM=/path/to/chromium bun scripts/check-served-splash.ts

The browser gate uses the real GameRes.init startup/OPFS mounts and the real
React SplashScreen. Once background selection finishes, a fixture pauses
the subsequent retail resource loader for one actual rendered 48×48 crop,
then releases it. This is a startup display test, not a full game boot.
Every case uses fresh browser storage with small authored two-by-two images,
including an unselected OPFS mod. No retail image or soundtrack is used.

On Chromium 158.0.8127.0, before correction the served-only test displayed
the fallback RGB 28,32,40 and requested no art. After correction:

| Sources | Center pixel RGB | Served PNG requests |
| --- | --- | --- |
| Manifest-listed root art | 67,92,213 | 1 |
| Local root also has art | 31,177,89 | 0 |
| Active mod and both bases have art | 235,128,24 | 0 |
| Missing in manifest / nested-only / ambiguous | 28,32,40 | 0 in each case |
| Listed art responds 404 | 28,32,40 | 1 |

All seven browser cases finished with no uncaught page errors or external
requests. Native application behavior and installed commercial/mod splash
appearance require separate evidence.

## Align the picker and runtime served-manifest validation

The content picker requires a nonempty manifest list whose entries are
normalizable game paths. The old GameRes.init mount only checked whether
the list was an array. A configured manifest could therefore be rejected
by the picker while still being mounted alongside a complete local base.
A null entry would later fail normal layered archive enumeration even
though the picker correctly reported the local mod ready. Invalid served
inventories must not be partially accepted or affect local fallback.

ContentRegistry and GameRes now consume the same existing validation
contract, including a fresh manifest read. GameRes mounts a served
directory and records its inventory only when that contract succeeds.
The existing independently complete base requirement remains unchanged.

Run from redalert2:

    bun test src/test/content/ServedGameManifest.test.ts src/test/content/ContentRegistryServed.test.ts
    RA2_CHROMIUM=/path/to/chromium bun scripts/check-served-splash.ts --manifest-fallback

The authored browser gate has a complete local inventory (marker files),
an installed selected local mod with a genuine small numbered MIX,
and a configured HTTP manifest. It resolves the actual ContentRegistry
selection, performs real GameRes.init mounting and then exercises actual
VirtualFileSystem numbered-MIX discovery. It pauses the subsequent full
game resource load, so this does not certify a complete installed-game
boot. It renders the actual React splash.

On Chromium 158.0.8127.0 the uncorrected gate selected mod:splash-a but
threw Cannot read properties of null (reading 'slice') during VFS
enumeration. The corrected gate passed all four cases:

| Served manifest | Selected local member | Served-only member | Served archive reads |
| --- | --- | --- | --- |
| Complete-looking plus null | 42 | absent | 0 |
| Complete-looking plus number | 42 | absent | 0 |
| Complete-looking plus unsafe path | 42 | absent | 0 |
| Valid complete | 42 | 13 | 1 |

The local splash pixel remained RGB 31,177,89; each case read the manifest
twice (selection and runtime). The seven previous standalone splash cases
also passed. No uncaught page errors or external requests in either
corrected run. Only tiny authored bytes were used.

### Reject ambiguous served path identities consistently

An inventory also cannot advertise the same exact Windows-normalized game
path twice (including case, slash and redundant dot differences). The
previous readiness Set silently collapsed such entries while the runtime
HTTP directory correctly refused ambiguous exact lookups; a served-only
base could be marked ready despite a required archive being unreadable.

The shared parser now rejects these duplicated full path identities as one
invalid inventory, as it already did for non-string/unsafe paths. The
original spelling of valid entries is retained for HTTP reads. Distinct
full paths with the same leaf and file-provider copy-generation suffixes
remain governed by existing resource-layer lookup rules; they are not
collapsed or rewritten by the parser.

An independently complete local base and chosen mod remain ready even
when a duplicate makes the served inventory unusable. The authored test
uses actual ContentRegistry and RealFileSystem/HttpDirectory lookups
without network access. The existing --manifest-fallback Chromium gate
also includes the duplicate-root case, with local selected mod art and
numbered archive behavior checked through real runtime mounting.
