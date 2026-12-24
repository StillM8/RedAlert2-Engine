# Declarative package profile selection

A package's display name, engine family, required original game data and
declared extension behavior are separate concepts. The generic package
descriptor is data, not executable code and not a declaration of full
compatibility.

Both the Mods menu's legacy archive picker and the platform/transactional
importer validate the same optional SDK fields in `modcd.ini`. An arbitrary
package can declare its base/runtime even when its contents have no conventional
filename signature:

```ini
[General]
ID=example-package
Name=Example Package
Version=1.0
BaseProfile=yr
RuntimeProfile=yr
Extensions=ares,phobos,example-capability
```

- `BaseProfile`: required original RA2 or YR data; the required base is never
  weakened below the selected engine's requirements.
- `RuntimeProfile`: a **registered** engine/content profile, not the mod name.
  A legacy `Profile` or `ProfileId` is accepted as an equivalent spelling;
  different runtime declarations are rejected.
- `Extensions`: optional, comma-separated capability identifiers. On the
  transactional platform import, the equivalent metadata input is an array of
  strings. Identifiers are normalized and deduplicated. They are declarations,
  not proof that the named extensions are implemented. The engine does not run
  a DLL because the package declares an extension.

No per-mod conditional is needed to declare a normal RA2/YR runtime. Packages
that omit these fields retain initial filename-based profile detection and
existing registered profile behavior. Explicit import options may override the
same SDK field; contradictory effective runtime aliases still fail validation.
A base-only declaration remains valid. An RA2 runtime may deliberately require
YR assets; a YR runtime cannot declare only the RA2 base.

The successfully selected content carries the validated descriptor as data for future capability adapters. The generated installation record is not an unchecked hint. Its schema version,
directory identity, display name and runtime/base declaration must validate
before it can enter the playable library. An invalid or unknown declaration
does not silently load that package through RA2. The package remains visible
with a diagnostic and a disabled Load button. A rejected explicit or persisted
selection recovers to another valid selection or the available builtin, with an
explicit recovery reason; the splash preview does not consume the persisted
rejection before Home can show it. Missing completion records or interrupted
installs are not promoted to playable based on their display manifest.

Invalid import declarations are rejected before replacing an existing package
or staging its payload. This protects the previous installation against a
malformed profile declaration even when replacement was requested.

## Qualification

- `bun test src/test/content/PackageProfile.test.ts src/test/content/ContentRegistryServed.test.ts src/test/content/MenuModArchive.test.ts src/test/content/InstalledContentImporter.test.ts` covers generic SDK declarations, filename fallback, legacy aliases, malformed/stale schema, ID mismatch, unknown/conflicting runtime and bad extension declarations, both import routes and preservation of an existing install on rejected replacement.
- `bun scripts/qualify-mod-capabilities.ts` additionally verifies the real Mods
  screen, 7-Zip imports, both browser import paths, OPFS, selection and cold
  restore for a generic declared YR package, explicit invalid metadata recovery
  and a disabled Load button. The menu host/picker are substituted and base
  availability is represented by authored filenames only; this is **not**
  original game loading or gameplay qualification.

## Remaining compatibility boundaries

This descriptor chooses the shared engine family and records data capability
declarations; it does not add a new simulation engine, execute native binary
code, declare every possible mod feature implemented or replace the separate
effective rule/resource provenance diagnostics. Nonstandard resource aliases
and content-specific menu/campaign layout should be represented by separately
validated declarative adapters and use the shared archive/rules/simulation
paths. Preserve established profile behavior while migrating those descriptors;
do not add new special-case checks scattered through the engine.
