# Mental Omega and Ares implementation handbook

This document is a working handoff for engineers extending the shared engine.
It describes the present architecture, actionable slices, and acceptance tests;
it does **not** certify Mental Omega (MO), Ares, networking, or retail parity.
The repository had substantial uncommitted implementation and test changes when
this handbook was written. Capture your actual baseline with `git status` and
`git rev-parse HEAD` before treating any checkpoint as reproducible. Do not
throw away another contributor's work.

## Mission and constraints

The immediate goal is to run user-supplied MO on the shared Yuri's Revenge
engine by implementing its required generic Ares and stock-game behaviors.
The `mental-omega` profile selects content and the Ares runtime; it must not
become a collection of hardcoded map, unit, or mod-name exceptions. Vanilla
RA2/YR must continue to work. The engine does not load the original Windows
Ares DLL: it reproduces selected behavior in TypeScript.

**Evidence vocabulary:**

| Term | What it establishes | What it does not establish |
| --- | --- | --- |
| Parsed | A key can be read and normalized, with a defined default. | That anything uses the value. |
| Runtime slice | Some simulation or presentation path consumes it. | All related cases, AI, multiplayer, or a complete feature. |
| Synthetic test | A controlled fixture exercises specific cases. | Parity with every real mod or original engine version. |
| Local content check | Owned MO data was mounted/read in the named environment. | A rendered match, all missions, or permission to distribute the data. |
| Qualified | A specific scenario and environment have recorded evidence. | Universal compatibility; always state the scenario. |

The [requirement report](MentalOmegaRequirementReport.md) is a generated data
inventory with preserved manual checkpoints; its counts describe one 3.3.6
installation and can become stale. The registry and feature catalog describe
independent parser/model/runtime/AI/presentation/save/network/test statuses.
Check implementation and tests at your baseline, not a status label alone.
Unknown behavior in this document is an investigation task, not permission to
invent original-engine semantics.

## Getting started and protecting content

```sh
# repository root; inspect before changing anything
git status --short --branch
git diff --stat
cd redalert2
bun install --frozen-lockfile
bun run typecheck:entry
bun test
bun run build
RA2_HTTP=1 bun run dev
```

Open `http://localhost:4000`. A browser with WebGL is required. The app needs
locally supplied game data; use the import UI or the root `scripts/setup.sh`
with your own installation. For an MO audit, from the repository root:

```sh
bun scripts/mental-omega-audit.ts "/path/to/RA2 MO" > /tmp/mo-audit.md
bun scripts/mental-omega-integration.ts "/path/to/RA2 MO"
```

The first command reports effective INI usage, not behavior. The second
checks a limited model/content integration path, not gameplay. `--write` on
the audit updates the checked-in report and preserves selected manually
maintained sections; review the complete diff. Do not copy proprietary MIX,
CSF, media, extracted game data, private local paths, or raw target content
into commits, issue attachments, screenshots, or CI logs without permission.
A synthetic fixture should be minimal and independently authored. Local
extracted CSF files under `redalert2/public/` can be copied by Vite into
`dist/` and native packages even though gitignored: inspect inputs and output
before sharing. Licensing/provenance issues are tracked in
[third-party notices](../THIRD-PARTY-NOTICES.md).

## Architecture map: where a change belongs

1. **Content selection/import:** `src/content/ContentRegistry.ts`,
   `InstalledContentImporter.ts`, and `src/engine/GameProfile.ts` select and
   persist content. Platform shells import files; the profile controls the
   rules/art/AI aliases and overlay expectations.
2. **Resources and INI:** `src/engine/gameRes/`,
   `src/data/vfs/VirtualFileSystem.ts`, and `src/engine/IniSourceLoader.ts`
   mount and resolve assets and effective INI. Preserve precedence and
   provenance; an unclassified key is not automatically an Ares key.
3. **Rules/model:** `src/game/rules/` and `src/extensions/ares/` normalize
   authored values. Decide omitted vs explicit default, ranges, enum behavior,
   list order, case sensitivity and bad-reference behavior before runtime work.
4. **Simulation:** `src/game/` owns world state, game objects, actions,
   targeting, production, triggers and traits. Feature helpers under
   `src/extensions/ares/` must be called by real game lifecycle paths.
5. **Presentation:** `src/engine/renderable/`, `src/engine/sound/`, and
   `src/gui/` consume presentation state/events. Cosmetic randomness must not
   alter deterministic simulation state or PRNG draw order.
6. **Persistence/network:** `src/game/state/`, `Game.getHash()`, replay and
   lockstep code must account for future-affecting state using canonical IDs.
   `Game.getHash()` is a fingerprint, not proof of complete state coverage.
7. **Tests and status:** `src/test/compatibility/`, `src/test/game/`,
   `AresFeatureCatalog.ts`, `AresFeatureRegistry.ts`, and
   `AresCapabilityDependencies.ts` provide tests, metadata and dependencies.
   Update status dimensions only after actual call-site and test evidence.

The [catalog audit](ARES_CATALOG_AUDIT.md) inventories every document-leaf
record and the separate MO implementation slices; the [campaign and trigger
workplan](CAMPAIGN_TRIGGER_WORKPLAN.md) provides a dedicated map-to-runtime
triage procedure.

## P0: establish an end-to-end MO baseline

**Deliverable:** a repeatable private test record that distinguishes boot,
import, menus, loading, simulation and presentation failures.

1. Record commit, local dirty-tree summary, OS, browser/shell version, renderer,
   MO/YR version and content profile. Start with a clean app data directory or
   document its prior state; do not destroy a user's existing data.
2. Import the owned installation, check the selected profile and rules/asset
   provenance, launch a minimal skirmish, then exercise representative campaign
   missions. Record exact steps and first observable failure. Test vanilla YR
   alongside the same change to detect profile contamination.
3. Create one issue per reproducible blocker. Record authored key/category,
   relevant object/trigger, expected behavior and its source, actual behavior,
   error/log, and whether it occurs before or after saving. Reduce to a synthetic
   fixture whenever feasible.
4. Exit criteria for the baseline is a reproducible test matrix and prioritized
   failures, **not** a claim that the whole campaign is complete. Do not turn a
   successful import, content audit, or menu render into a gameplay claim.

**Naval targeting checkpoint:** the earlier MO integration warning for
`BSUB NavalTargeting=7` is addressed by an explicit YR mode and a synthetic
parser/targeting test. The local data integration subsequently produced no
matching warning. Reference confidence and remaining live-game parity work are
recorded in [WP-01](ADDITIONAL_WORK_PACKAGES.md#wp-01--qualify-navaltargeting7-in-owned-mo-data).

## P0: implement an Ares feature without stopping at the parser

For each issue, use this vertical slice as its implementation checklist:

1. Identify the keys and reference semantics, including defaults, override
   precedence, units, lists, invalid inputs and interactions. Record unresolved
   cases explicitly. Find the effective value and source layer in the VFS.
2. Extend the normalized rules model, not a MO-specific branch. Test absent,
   explicit false/zero, valid boundaries, malformed values, inheritance and
   conflicts. Inspect dependency order in `AresCapabilityDependencies.ts`.
3. Locate the actual simulation call site: creation, tick, damage, ownership,
   destruction, activation, or mission transition. Avoid a helper that no
   runtime path invokes. Add a host-level test in addition to helper tests.
4. Decide whether the feature affects AI choices, UI/audio, future simulation,
   and/or peer synchronization. Implement or mark each dimension missing.
   Do not let purely visual effects consume the simulation PRNG.
5. Add adversarial lifecycle and ownership tests, deterministic same-seed
   continuation, snapshot/restore where applicable, and a vanilla regression.
   Compare a small local MO scenario with a reference implementation when
   legally and practically available. Document version and differences.
6. Update catalog/registry/matrix and backlog with exact coverage, tests and
   remaining cases. Run `bun run typecheck:entry`, focused `bun test <path>`,
   full `bun test` and `bun run build` before review.

### AttachEffect

**Entry points:** `AresAttachEffect.ts`, `AresAttachEffectRuntime.ts`,
`AresAttachEffectState.ts`, `AresAttachEffectCombat.ts`, and
`game/gameobject/trait/AresAttachEffectTrait.ts`. Existing lifecycle, combat,
identity, presentation and restore tests are named `AresAttachEffect*.test.ts`.

**Next work:** exercise effect attribution and expiration through entry/exit of
transports and garrisons, temporal warp, deactivation and reactivation, object
ownership changes, death and removal, including save/restore in each state.
Compare authored animation and stacking behavior, identify AI consequences,
and run local content and peer continuation scenarios. Existing synthetic
lifecycle seams do not prove all real-world transitions.

**Acceptance:** one fixture per transition, original versus restored state and
future ticks agree, no duplicate application/expiration, owner/source identity
is stable, visual changes don't alter gameplay randomness, and unsupported
semantics remain visible in the catalog.

### Chronoshift and dependent superweapons

**Entry points:** `AresChronoshift.ts`, `game/superweapon/ChronoSphereEffect.ts`,
`AresSuperWeapon*`, and `AresChronoshift.test.ts` / `AresChronoWarp.test.ts`.

**Next work:** define and test transport passengers, moving units and in-flight
references, buildings with unusual foundations, occupation and collision,
kill/affect filters, source/destination dependencies, and building side
effects. Qualify pending source selections and aftereffects across save/restore
and peer execution. Reproduce blocked or invalid destinations without losing
objects or silently changing ownership.

**Acceptance:** each eligibility and placement outcome is deterministic and
matches a documented reference, including failure/rollback, cargo and
building cases; compare original/restored continuation and two peers.

### Custom superweapon host, AI and effects

**Entry points:** `AresSuperWeapons.ts`, `AresSuperWeaponProviders.ts`,
`AresSuperWeaponTargetPlanner.ts`, `AresSuperWeaponAI.ts`,
`game/trait/SuperWeaponsTrait.ts`, `game/SuperWeapon.ts`; host tests include
`AresMentalOmegaSuperWeaponHost.test.ts` and `AresSuperWeaponAIHost.test.ts`.

**Next work:** enumerate MO-authored `Type` values and map each to the host
handler, including unsupported internal effect logic. For every handler trace
provider availability → charging → target validation → effect execution →
presentation → expiry → cleanup → save/restore. Make AI select and schedule
only legal targets under the same rules as manual activation. Explicitly handle
unsupported types without misleadingly reporting success.

**Acceptance:** valid/invalid target and insufficient-resource cases, charge
and provider loss, dependent activation, affected-house/target filters, AI
selection, effect cleanup, persistence, and same-seed peer tests, with local
MO scenarios for each prioritized handler. Shared host tests are not proof
that every custom effect is implemented.

### EMP, drivers, thieves and triggers

**Entry points:** `AresEMP.ts`, `game/gameobject/trait/EmpTrait.ts`,
`AresKillingDrivers.ts`, `AresVehicleThief.ts`, `TriggerManager.ts`, trigger
factories and `game/trigger/condition/` / `executor/`. Relevant tests include
`AresEMP.test.ts`, `AresEmpTriggers.test.ts`, `AresKillingDrivers.test.ts`,
and `AresVehicleThief.test.ts`.

**Next work:** validate disable/recovery timing and prior mission restoration,
deployed/undeployed transfer, building subsystem notifications, aircraft and
hover behavior, event ordering, target/source house, occupants, ownership and
cleanup. Campaign trigger coverage needs a separate inventory of events and
actions actually used by target maps; unsupported events must be reported,
not silently marked complete. Include re-entrancy, once/repeating tags and
object destruction during callback.

**Acceptance:** per event/action a minimal map or synthetic trigger with the
correct firing count, order, house and lifecycle; save/restore and peer tests
for persistent trigger state; a vanilla regression and target mission evidence.

### Damage particles, cameos and presentation

**Entry points:** `AresParticleSystems.ts`, `AresDamageParticles.ts`,
`AresSmokeEmissionSchedule.ts`, `engine/renderable/entity/plugin/DamageSmokePlugin.ts`,
`engine/renderable/fx/`, and `AresPcxCameos.ts`. Tests include
`AresDamageParticlesRenderIntegration.test.ts` and `AresPcxCameos.test.ts`.

**Next work:** compare threshold selection, emission cadence, sampling,
lifetime, fade, motion, spark dispersion and wind-down with a reference;
cover units, infantry and buildings and repair/destruction transitions.
For PCX, verify actual HUD display, dimensions, transparency, palette and SHP
fallback across selected assets and platforms. The current HUD has a PCX path with SHP fallback; that wiring is not visual
certification.

**Acceptance:** deterministic scheduler fixtures where required, render
integration tests, recorded visual comparisons with versions, invalid/missing
asset fallback, and no simulation PRNG coupling. Never commit game images.

### Bounty, reverse engineering and veterancy

**Entry points:** `AresBounty.ts`, `AresBountyRulesLayer.ts`, production and
player state, `AresVeterancy.ts`, and reverse-engineer/trigger tests in
`src/test/compatibility/`.

**Next work:** verify original versus current owner for mind-controlled victims,
rank and override precedence, payout/display eligibility, and destruction
paths. Test reverse-engineered output plans, infiltrator reset, event ordering,
EVA behavior and AI decisions. Complete veteran passenger/occupier lifecycle,
visual and persistence cases. Do not assume a credit field persisting proves
the whole bounty mechanism or replay/network lifecycle is certified.

**Acceptance:** ownership/rank/enabler matrix, multiple destruction causes,
first/repeated unlocks and resets, save/restore and peer continuation, plus
recorded reference comparison for disputed semantics.

## P1: canonical state and multiplayer

For each mutable field ask: can different values change a future simulation
result? If yes, define its stable identity and ordering; include it in the
appropriate hash and snapshot/restore codec or record why it is derivable.
Reject invalid snapshots without partially mutating the destination. Do not
serialize live object references or display names as identities. Cover absent
older state and unknown newer schema according to the actual version policy.
Run a same-seed test through the transition, save, reconstruct, and continue
both worlds for multiple ticks; compare behavior as well as hashes. Then run a
real two-peer scenario. Equal hashes alone cannot prove equal futures.
`docs/DeterministicStateCoverage.md` and `docs/DeterministicIdentity.md`
contain the existing inventory and identity invariant.

## P1: AI, UI and platform QA

- **AI:** test resource recovery and a full build/attack loop, target selection,
  Ares prerequisites and superweapon activation under each difficulty.
  Distinguish a rule being parsed from the AI consuming it. Keep tests bounded
  and record seeded decisions where deterministic.
- **Presentation:** test selected profile, loading screen, cameo, palette,
  sound/EVA, effect and fallback paths with actual assets locally. Record display
  device and compare a specific scenario; use permission-safe evidence.
- **Platforms:** on browser, Tauri, Android and iOS separately test clean import,
  storage exhaustion/interruption, resume after background or restart, content
  replacement/rollback and selection persistence. Capture OS, device, shell,
  profile and exact reproduction. Platform build success is not device QA.
- **Release:** resolve branding and upstream rights, ensure clean artifact
  inputs, audit package contents, check signing and checksums, and perform
  clean installation smoke tests. `ios/scripts` are not a separate pipeline:
  use root `scripts/build-ios.sh` and the platform guides.

## Definition of done for an issue

A reviewer should be able to see: scope and reference/version; code path from
input to runtime; explicit defaults, invalid-input and lifecycle behavior;
unit and host-level tests; vanilla regression; state/AI/presentation/network
assessment; commands and results; and remaining known cases. For a user-facing
claim, add a reproducible target-content scenario and platform details. If any
of these are missing, leave the relevant status partial or unverified and open a
follow-up with an owner rather than silently closing the gap.
