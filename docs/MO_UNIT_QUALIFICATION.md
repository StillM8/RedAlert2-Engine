# Mental Omega unit qualification
## Installed multiplayer map identities
The previous MO owned browser source only exposed its campaign catalog. The
separate multiplayer qualification now also exposes the installed
`INI/MentalOmegaMaps.ini` and regular, bounded `.map` files inside
`MapsMO/` to the same ephemeral loopback browser origin. Native libraries,
executables, arbitrary INI files, symbolic links, private configuration,
and unrelated directories remain excluded. The campaign source is unchanged.
An installed map's relative path is its identity: do not substitute another
map with the same basename when a specific catalog entry is missing.
Full-path HTTP and VFS reads preserve a legitimate wrapper directory but reject
a missing path rather than silently substituting a different scenario.

Verify this without original assets:
```sh
cd redalert2
PLAYTEST_CHROME=/path/to/chromium bun scripts/qualify-mo-map-source.ts
bun test src/test/compatibility/PlaytestRetailSource.test.ts \
  src/test/engine/VirtualFileSystem.test.ts src/test/engine/MapList.test.ts \
  src/test/engine/EngineMapList.test.ts
```
The cloud Chromium gate loaded the authored Standard and Special versions of
`Twin Arena.map` through their exact distinct catalog paths, rejected the
missing third path and ambiguous bare HTTP basename, and made no non-loopback
requests or uncaught page errors. The test owns all its synthetic data and does
not make any claim about MO gameplay. The targeted suite passed 40 tests
(239 assertions).

## Owned MO 3.3.6 Knightframe acceptance gate (awaiting real installation run)
Use the existing read-only owned installation source. From `redalert2`,
start the local dev server as in [the retail gate](RETAIL_SKIRMISH_GATE.md) and
run:
```sh
PLAYTEST_URL=http://127.0.0.1:4000/ \
PLAYTEST_CHROME=/path/to/chromium \
PLAYTEST_RETAIL_PROFILE=mo-3.3.6 PLAYTEST_MO_UNITS=1 \
PLAYTEST_RETAIL_DIR="/path/to/your/owned/Mental Omega" \
bun scripts/playtest-match.ts
```
The gate requires the explicit version manifest, original archives and
multiplayer catalog. It records map digest and loaded rules provenance. The
ordinary skirmish lobby selects Foehn Guild2 and Pacific Front, an easy AI,
10,000 credits, and MCV-only starting options. It requires the actual MO
Knightframe (`KNIGHT`) rule entry, absent from original YR, with authored
strength, cost, primary and occupancy weapon fields. It must be unavailable
before its factory, then become purchasable after the normal player deploys the
MCV and builds/places the power structure and barracks through the normal
sidebar/production/placement commands.

A passing unit must be delivered with a new object ID through the real factory
event with the queue fully paid, have the installed MO archive's original
scene-attached sprite, reach a nearby tile after a real recorded movement
order, and inflict positive health damage attributed to that same actor with
its authored primary weapon. The same AI must have constructed a building and
produced a mobile unit beyond its initial counts. The gate fails closed if
any evidence is missing, including if there is no visible eligible ground
target. It never injects cash, units, shroud visibility, map flags, damage,
state or victory.

For an urban map available from the installed current-mode catalog, set
`PLAYTEST_MO_MAP` to its relative map identity and optionally
`PLAYTEST_MO_GARRISON=1`. The latter additionally requires the produced
Knightframe to enter an actual eligible neutral building via the recorded
Occupy order, with its authored garrison weapon. The map should provide
appropriate reachable targets. No map-specific assets are bundled.

This is a runnable opt-in acceptance gate, **not a pass on installed 3.3.6
units**. The original-data installation was unavailable on the cloud host
when implemented. Until an owned run completes, actual Foehn production,
movement/fire, garrison, Nanofiber Loom to Kingsframe conversion, version
comparisons, all other MO units, full campaign completion and native gameplay
parity remain open. The prior Red Dawn Rising opening evidence is separate.

### Qualification evidence for official map selections
The official catalog can omit the debug handle used for custom-map
imports. The local diagnostic helper distinguishes an actual retained
loaded-map handle from an exact installed map read, and requires the
chosen source to match the live lobby CRC and byte length before hashing
it. Any missing or mismatched source fails the evidence check. The
authored tests cover handle precedence and missing/mismatched results.

This is a qualification-harness correction, not an engine gameplay
result or a substitute for running the full opt-in unit gate. Private
installation-specific manifests, map fingerprints, timings and logs
are not included in the repository.
