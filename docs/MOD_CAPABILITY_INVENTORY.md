# Mod capability inventory

The engine treats the underlying RA2/YR simulation family, the resource layout,
and the behavior required by a mod as separate compatibility concerns. A mod's
name or a successful installation does not certify its native gameplay.

The Mods screen now inventories the selected installed package using the actual
relative paths supplied by its storage provider. This replaces a fixed list of
twelve RA2/YR/MO INI names. Nested, arbitrary-named, and empty loose INIs are
included. The SDK manifest `modcd.ini` is not a rules source and is excluded.
Every report is advisory and intentionally does **not** represent the active
merged rules or a completed game.

For recognized extension features, the registry distinguishes declared support
from parser-only/partial behavior, unsupported and unregistered behavior.
Partial, unsupported and unregistered entries show a bounded sample of the
exact source path, line, section and key, alongside the registry's description
and limitations. Unclassified settings are review candidates rather than
confirmed missing functionality: ordinary INI fields and launcher settings can
also be unclassified. Raw authored INI values are not included in the report.

The scan only inventories MIX archive names; it never mounts them. It lists
native Windows program/module filenames (`.exe`, `.dll`, `.asi`) without
reading or executing them. These names are not dependency proofs. The browser
and desktop game share reimplemented data semantics, not arbitrary native
DLL execution. A package may need additional independently implemented
behaviors even if its files load.

The scanner is bounded by 20,000 inventory entries, 256 attempted INI reads,
2 MiB per INI, 8 MiB total text, and 120,000 lines. Cases that cannot be read,
case-insensitive path ambiguity, split INIs and other limits are reported.
If the provider cannot recursively enumerate paths, this is stated. Import
selection, ordinary selection and the currently active installed package
refresh the report; superseded scans are canceled and their results ignored.

## Qualification

- `bun test src/test/compatibility/ModManagerScan.test.ts`: authored packages
  with arbitrary names, nested sources, empty INIs, explicit unclassified
  evidence, MIX/native inventory, limits, incomplete storage enumeration and
  cancellation. No game assets are required.
- `bun scripts/qualify-mod-capabilities.ts` against a loopback Vite dev server:
  genuine Mods screen, 7-Zip archive importer, fresh Chromium OPFS and rendered
  report; the menu host and OS file picker are the test substitutions.
  Archive-only packages must not be reported as compatible by absence of
  declarations. Reopening the screen must still find the imported data.
- The full suite, build and browser gate are independent of named-mod gameplay
  qualification. They do not certify a specific release.

## Remaining work

The effective runtime report should use the active content's canonical file
aliases and archive precedence, the existing INI include/source provenance,
the selected mode/map layer, and the runtime's implemented-feature registry.
It must distinguish verified support, parsed-only data, rejected values,
ambiguous resources, unmapped native extension behavior and untested behavior.
Do not infer working native behavior solely from a DLL name or a parser
recognizing a tag. Continue implementing each documented extension mechanic
as shared data-driven behavior, with positive and negative gameplay fixtures,
then qualify exact user-owned mod releases separately.

The current inventory covers installed user packages, not arbitrary served
game installations or inactive files inside MIX archives. It explicitly
states these limitations rather than silently treating unseen declarations
as supported.

## Integrated generic compatibility checkpoint

The separate frozen source candidate passed 2,493 tests, 21 optional installed-content skips and no failures (396 files, 24,095 assertions). Entry and E2E typechecks, production build and local-asset staging guard, 305-frame same-engine replay oracle, 31 portable Python contracts, 22 authored loopback Chromium gate invocations and the separate Playwright first-run smoke passed.

The combined browser gate tests arbitrary package names, explicit profile selection in both importers, cold OPFS reload, base → package → base isolation, invalid and stale metadata rejection, and the advisory/Load-disabled state. The unresolved starting-vehicle and deployment-target rules use generic source provenance and refuse unsafe substitution; the named public-release harness described in [mod release qualification](MOD_RELEASE_QUALIFICATION.md) remains opt-in, separately qualified and not a guarantee of native parity. The pointer regression drives genuine authored two-column HUD mouse motion, clicks and serialized Add/Pause commands across CSS scaling and resize; it fixes the qualification harness's coordinate and pointer-lock handling, not ordinary player pointer mode.

This checkpoint keeps existing Home navigation and shell visuals. It does not establish arbitrary native extension execution, complete installed-mod gameplay, stock-client multiplayer, or a native Mac playthrough. Original game and mod package bytes remain outside source, CI and release artifacts.
