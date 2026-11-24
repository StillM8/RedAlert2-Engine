# Content loading, INI precedence and cache workplan

This handoff records the behavior of the current **dirty working tree**; it is
not an independent specification of retail RA2, YR, Ares, or Mental Omega.
Establish a commit and content version before using it as a regression
baseline. Source code is under `redalert2/` unless otherwise stated. Existing
synthetic tests establish only their named cases.

## Trace: imported data to effective rules

1. The resource importer and real filesystem (`src/engine/gameRes/GameRes.ts`,
   `GameResImporter.ts`, `src/data/vfs/RealFileSystem.ts`) expose user-provided
   directories. File-provider duplicate copies and overlays need special handling;
   verify on each target OS rather than assuming every directory listing is
   ordered identically.
2. `src/data/vfs/VirtualFileSystem.ts` mounts archives and loose content.
   `src/data/vfs/ResourceLayer.ts` defines increasing priorities: base 0,
   expansion 100, extension 200, mod core 300, mod patch 400, loose 500,
   map 600. Higher explicit priority wins; current equal-priority ordering uses
   archive insertion order. Actual metadata/priority at each mount site matters;
   this list alone does not prove a particular file's winner.
3. `VirtualFileSystem.resolve(name)`/`explain(name)` lists the archive winner
   and shadowed candidates, along with layer/source/provenance. Normal loader
   paths also use loose-resource resolution; check the actual archive descriptors
   and loading phase before drawing conclusions from one explanation.
4. `src/engine/IniSourceLoader.ts` loads an INI through the VFS, then resolves
   `[#include]` entries depth first. It merges the current file before its
   includes, processes include values in listed order, and applies later
   values over earlier values; numeric-index sections follow the loader's
   append rule. It records missing, cyclic, duplicate, and unsafe includes in
   `effective.graph.diagnostics`, plus key history through `effective.explain`.
   These are current implementation rules; independently verify reference
   semantics for disputed cases, especially numeric section merge behavior.
5. `src/engine/Engine.ts` `loadRules()` obtains retail base, profile, and
   engine custom rules/art/AI, then uses ordinary or specialized merge functions.
   Read `mergeAresProfileRuleLayer`, `mergeAresBountyRuleLayer`, and the active
   profile's `replaceRuleSections`; do not assume every section uses the same
   merge rule. Map and mode-specific modifications require further tracing at
   match construction. `computeModHash()` hashes effective INI strings and engine
   version for its listed inputs; this is not a digest of every shipped asset.
6. `prepareMatchContent()` mounts deferred layers and calls `loadRules()` again.
   Campaign archive loading has a separate path through
   `src/campaign/CampaignService.ts`. Map browsing can also trigger deferred
   loading. Test timing across these transitions, not only one initial boot.

## Reproduced defect and scoped fix: effective-INI cache after mount changes

**Update:** the current working tree now increments a VFS content generation on
archive addition/removal and invalidates `IniSourceLoader` cached results when
that generation changes. A regression test covers root replacement, changed and
previously missing includes, removal, provenance, and reuse with no mount
change. The reproduction below describes the behavior *before* that fix.
In-place archive mutation and external filesystem changes are not tracked by
this mechanism; downstream caches and full engine-level qualification still
need investigation.

**Evidence:** `IniSourceLoader` caches successful loads by normalized filename.
It has a `clear()` method, but at the time of investigation a repository search found no call to
`iniSourceLoader.clear()` in the engine. `prepareMatchContent()` calls
`loadDeferredExtraMixFiles()` and then `loadRules()` without explicitly clearing
this cache. This does not prove the user's particular MO resources change the
winning rules file during that transition; it shows a concrete broken invariant
when they do.

From the `redalert2/` directory, this self-contained reproduction uses no game
assets:

```sh
bun -e 'import {IniSourceLoader} from "./src/engine/IniSourceLoader"; import {VirtualFileSystem} from "./src/data/vfs/VirtualFileSystem"; import {VirtualFile} from "./src/data/vfs/VirtualFile"; import {MemArchive} from "./src/data/vfs/MemArchive"; import {ResourceLayer} from "./src/data/vfs/ResourceLayer"; const v=new VirtualFileSystem(undefined,{info(){},warn(){},error(){}}); function add(name,val,layer){const a=new MemArchive(); a.addFile(VirtualFile.fromBytes(new TextEncoder().encode(`[Test]\nValue=${val}\n`),"rules.ini"));v.addArchive(a,name,{layer,source:"mod"})}; add("base.mix","base",ResourceLayer.BaseGame); const l=new IniSourceLoader(v); console.log("initial",l.loadEffectiveIni("rules.ini").ini.getSection("Test").getString("Value")); add("patch.mix","patch",ResourceLayer.ModPatch); console.log("vfs winner",v.resolve("rules.ini").winner.archive,"cached",l.loadEffectiveIni("rules.ini").ini.getSection("Test").getString("Value"));l.clear();console.log("after clear",l.loadEffectiveIni("rules.ini").ini.getSection("Test").getString("Value"));'
```

Observed: `initial base`, `vfs winner patch.mix cached base`, `after clear
patch`. A newly mounted archive can also alter an **included** file, even if
the root filename's winner is unchanged. Thus invalidation based only on the
root's descriptor is insufficient.

### Remaining implementation issue CL-01

**Goal:** after the effective VFS graph changes, every subsequent rules/INI
load and content hash observes a coherent set of winners. Preserve any existing
snapshot already in use by an active game unless a deliberate reload occurs.

1. Reproduce with a regression in `src/test/engine/IniSourceLoader.test.ts`:
   load a root, mount a higher-priority root, then verify updated content and
   provenance; repeat with only an included file changing. Add a case where a
   previously missing include becomes available. Assert both effective values
   and `graph.diagnostics` update.
2. Trace **all** archive add/remove and loose-storage refresh APIs, including
   deferred and campaign mounts. Decide whether an explicit invalidation at
   each transaction boundary is sufficient, or whether a monotonic VFS content
   generation should participate in the cache key. Include mount failures,
   retries and external file changes in the design. Do not clear only the one
   call site while leaving other mutation paths stale.
3. Audit `Engine.iniFiles` and any downstream cached merged rules/art/AI,
   map/mode lists and computed hashes; invalidating only `IniSourceLoader`
   does not necessarily refresh those objects. Define when observers switch
   from the old complete graph to the new one, avoiding half-mounted data.
4. Add an engine-level test covering menu load → deferred mount →
   `prepareMatchContent()` → final rules and mod hash, with unchanged input
   producing stable hashes. Test concurrent calls, a failed mount then retry,
   and campaign/overlay isolation. Include a vanilla non-regression test. The profile/include path has a synthetic engine-level regression; vanilla and failure paths still need explicit qualification.
5. Privately inspect one owned MO install's actual winning archives before and
   after deferred mounting; record whether an affected file changes and the
   result. Never attach extracted INIs or archives to public issues.

**Acceptance:** fresh loads reflect all changes in the mount graph; cached
results are reused when no relevant graph change occurs; include provenance,
diagnostics, game rules and content hash agree on the same graph; supported
active games are not silently mutated underneath simulation. Record whether
external edits while mounted are supported or explicitly require reimport.

## Verified and repaired: profile hashes omitted retail base INIs

An engine-level synthetic test demonstrated that changing `rulesmd.ini` could
change the final MO rules while leaving `computeModHash()` unchanged: the hash
listed the profile rules but omitted the separate retail base that `loadRules()`
merges beneath them. The working tree now also hashes distinct retail rules,
art, and AI INIs when a profile uses separate filenames. The regression in
`src/test/engine/EngineDeferredIni.test.ts` exercises a deferred included-file
change, concurrent preparation calls, fresh rules and hash, preservation of a
previous rules object, and a changed retail base. This changes hashes for
profiles with distinct base files; peers must run compatible engine versions.
It does **not** prove every simulation input is covered by the hash. A complete
multiplayer input audit, and separate tests for base art/AI and broader mount-failure cases remain open.

## Implementation issue CL-02 — diagnostics and precedence qualification

- Exercise root/include case variants, backslashes, nested paths, unsafe `..`,
  cycles, duplicate edges, missing files, and hash-only MIX entries; verify
  what is and is not supported by the reference. Existing tests are in
  `src/test/engine/IniSourceLoader.test.ts`.
- Surface graph diagnostics at the appropriate import or pre-match boundary;
  decide which missing inputs are fatal and which are warnings. A successful
  top-level import should not obscure missing gameplay-critical includes.
- Verify list-like numeric keys, repeated sections, empty values, quoted text,
  comments and case-insensitive keys with controlled fixtures. The current
  `IniParser` strips `;`/`#` in values and `IniSection.mergeWith()` has special
  numeric-array handling; whether each behavior matches a particular target is
  a research question, not a license to change all INI consumers at once.
- For each effective value displayed in diagnostics, distinguish source-file
  include history from later base/profile/custom/map merges. `explain()` on
  one `EffectiveIni` does not automatically explain the entire final rules
  graph assembled in `Engine.loadRules()`.
- Require a test with two installations or overlays that have identical names
  but different actual winners. Verify mod-hash agreement with what the match
  actually consumes and mismatch reporting between peers. Verify whether map
  overrides, include dependencies and other simulation-affecting inputs are
  covered before claiming multiplayer compatibility.

**Acceptance:** an engineer can identify the effective key, its layer and
source, shadowed values, include chain, and relevant diagnostics at the final
match boundary; tests protect precedence and fail visibly for incomplete content.
If provenance across final merges is not implemented, the UI/report must say so.

## Deferred-load failure isolation checkpoint

`Engine.loadRules()` now constructs rules, art, AI and the hash in local
variables and publishes them only after all four operations succeed. The
synthetic engine test simulates an archive-mount failure followed by a retry,
and a later missing hash input: in both failures the prior rules/art/AI objects
and hash remain published. A partially mounted VFS may nevertheless have changed;
this is not a rollback of archive mounts or a guarantee that unrelated VFS
readers see an atomic graph. Coordinate full mount-transaction semantics and
final identity as part of CL-01/CL-03.

### Concurrent preparation isolation

`prepareMatchContent()` captures the VFS, profile, engine and active mod before awaiting
deferred mounts. If any changes during the wait, the old task fails rather
than publishing rules against the new graph. Its failure clears the shared
promise only when it still owns that slot, so it cannot cancel a newer VFS's
preparation. `EngineDeferredIni.test.ts` exercises this interleaving using
controlled promises. Changing engine or mod invalidates a cached preparation;
destroy also clears it. An invalidation epoch catches away-and-back transitions
while a mount is pending, even if the final engine or mod name matches. After a
successful preparation, a later VFS archive add/remove invalidates the cached
preparation on the next call and causes a rule/hash refresh; concurrent callers
share the refresh. This relies on the VFS mount generation and does not detect
in-place archive mutation or out-of-band edits. This does not roll back mutations already made to the old
VFS, detect in-place changes to a profile or mounted archive, freeze content, or
resolve the stale identities in CL-03 below.

## High-priority open issue CL-03 — identity is captured before final content

**Source trace (partially addressed):** `src/Gui.ts` now calls the retryable
`Engine.prepareMatchContent()` before constructing `GameScreen`, `ReplayScreen`,
or the main-menu sub-screens that capture `Engine.getContentIdentity()`. This
removes the boot-time stale-hash window for normal GUI startup and retries one
failed mount before showing a recoverable error. The lifecycle remains open for
non-GUI entry points and for content that is mounted after startup.
`GameScreen.onEnter` compares a LAN launch identity before calling
`Engine.prepareMatchContent()` later in the same method; the preparation can
mount additional layers and `loadRules()` replaces `modHash`. `GameScreen`
then uses the constructor-captured `engineModHash` in game-server
create/join calls, replay metadata, and background-resume metadata.
`src/gui/screen/mainMenu/lan/LanSetupScreen.ts` constructs `LanRoomSession`
with another captured identity; `src/network/lan/LanRoomSession.ts` keeps it
readonly and uses it for room/launch checks. Replay selection/playback and
resume also compare identities at pre-match entry points.

The engine regression `src/test/engine/EngineDeferredIni.test.ts` demonstrates
that deferred content can change the hash. The GUI startup fix is covered by
source-level ordering and the existing preparation tests, but a browser-level
launch test is still needed to prove that every constructed screen receives the
final identity. Non-GUI callers and content mounted after startup still require
explicit lifecycle coverage. This does **not** establish a specific
live desync in an owned MO session. It does mean passing a menu/room comparison
is insufficient evidence that final match inputs match. A former `getContentIdentity` comment claimed different installs "never match";
it was corrected because CRC32 has collisions and not all simulation inputs
are proven covered.

**Required design and implementation:**
1. Select one lifecycle boundary at which the effective match content graph is
   complete and frozen for the session. Prepare it *before* advertising,
   joining, accepting a launch, or checking replay compatibility; ensure any
   map/campaign-specific mounts that alter simulation inputs are handled in a
   separately identified content phase. If the game cannot obtain the final
   identity at discovery time, make it an explicitly provisional indicator and
   perform a mandatory final handshake before simulation starts.
2. Thread a single finalized identity through LAN room/launch descriptors,
   online create/join, replay write/read, and background checkpoint metadata.
   Prevent stale instances from caching a previous profile or pre-deferred
   identity. Do not simply replace the LAN check with a later comparison while
   the room still advertises the earlier identity; that would reject valid
   sessions when mounting changes it.
3. Define user-visible error handling and cancellation when preparation fails;
   avoid leaving a half-created room, locked input, or stale loading screen.
   Preserve boot performance deliberately, measuring startup/mount I/O rather
   than silently turning every menu entry into a full content load.
4. Specify compatibility/migration for old replay and room identity formats,
   including a clear mismatch message. Do not claim replay determinism from a
   content identity alone. Continue a separate audit of map bytes, INI layers,
   scripts and any other simulation-affecting assets and assess whether a
   stronger digest/versioned manifest is required.
5. Synthetic integration tests must include two peers with identical initial
   menu layers but different deferred overrides (must reject before game
   simulation), identical final content (must proceed), changed base/profile
   INIs, matching replay and mismatch, profile switch, failed mount and retry,
   and single-player resume. Check the serialized identity actually used by
   the room, server and replay, not merely `Engine.computeModHash()`.

**Acceptance:** the same finalized identity is compared and recorded at every
relevant boundary, mismatch/failure paths leave the application usable, and the
supported cases above have end-to-end evidence. Until then, multiplayer and replay
content matching remain **unqualified** even after the base-INI hash fix.
