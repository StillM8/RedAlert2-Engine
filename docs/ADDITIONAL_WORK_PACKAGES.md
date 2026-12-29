# Additional implementation work packages

This is an engineering handoff for areas not expanded in the main
[implementation handbook](IMPLEMENTATION_HANDBOOK.md). It reflects the **dirty
working tree**, not a released build or a promise of compatibility. Paths are
relative to the repository root. Catalog notes and synthetic tests are leads,
not independent proof of original-engine parity. An assignee should record the
commit, local changes, content version, and actual test results on each issue.

Read [the catalog audit](ARES_CATALOG_AUDIT.md) before interpreting its counts;
its documentation-leaf records and MO implementation slices are different
inventories. Read [campaign work](CAMPAIGN_TRIGGER_WORKPLAN.md) for trigger
and map-team tasks. Do not implement unknown semantics by guessing: find a
version-matched primary reference or construct a controlled comparison using
legally owned game content, and record the result and confidence.

## Order and cross-cutting rules

1. Resolve observed import warnings and establish reproducible map fixtures.
2. Prioritize bugs that block loading, mission progression, combat or AI in a
   target MO scenario; reproduce the impact before assigning a severity.
3. For each mechanic cover effective INI parsing, defaults and inheritance,
   references, runtime consumption, relevant AI/UI, lifecycle, and deterministic
   state. A parser test alone is not a feature test.
4. Use small synthetic public fixtures for CI. Keep proprietary MO maps, MIX,
   art, sound, strings and copied INIs out of commits and public artifacts.
   A local private run can record filenames, versions, key names and outcomes;
   do not paste proprietary file content into issues.
5. Every package below is a proposed scope, not evidence that everything in it
   is broken. Confirm each claim against current code and tests before coding.

## WP-01 — Qualify `NavalTargeting=7` in owned MO data

**Status:** a previous local MO integration run reported an invalid value for
`BSUB NavalTargeting=7`. `NavalPrimary = 7` is now recognized in
`redalert2/src/game/type/NavalTargeting.ts`; `WeaponTargeting.ts` applies the
same water-zone branch as existing mode 5 while `LandTargeting` remains
independent. Synthetic tests in `NavalTargetingSeven.test.ts` cover parsing and
water/land primary/secondary decisions. A subsequent run of
`bun scripts/mental-omega-integration.ts '/mnt/misc/Games/Red Alerts/RA2 MO'`
returned `failures: []` and no warning matching the previous diagnostic. This
was not a rendered match.

**Reference and confidence:** [ModEnc² NavalTargeting](https://modenc2.markjfox.net/NavalTargeting)
reports that YR's 7 follows the same branch as 5, based on reverse engineering
and tests, and says land selection is controlled separately. Other older guides
describe 7 differently; this is community evidence, not a verified local retail
binary experiment. The engine's existing mode 5 is permissive for both weapon
slots; the new code mirrors that existing behavior and does not claim complete
retail weapon selection parity.

**Remaining:** compare 5 and 7 with a version-matched reference in live play,
including underwater, surface, beach, cloaked and non-naval targets and final
weapon selection; test all values 0–6 for regressions. Resolve any distinction
between target eligibility and actual weapon selection and record the fixture,
PRNG/input and result. Assess structured diagnostic handling for invalid values.
A unit test of the branch alone does not complete this qualification.

## WP-02 — Urban combat, bunkers and occupants

**Entry points:** `redalert2/src/extensions/ares/AresUrbanCombat.ts`,
`AresUrbanCombatRuntime.ts`, garrison/projectile call sites, and
`src/test/compatibility/AresUrbanCombat{,RuntimeAdapter,ProjectileHook,GarrisonIntegration}.test.ts`
under `redalert2/`. Existing code includes chance-based pass-through and
occupancy decisions; some adapter comments describe future integration even
though integration tests exist, so trace actual production callers rather than
assuming either comment is authoritative.

**Build:** create a data-to-hit trace for `UC.PassThrough`, `UC.FatalRate`,
`UC.DamageMultiplier`, `SubjectToTrenches`, `Bunker.Raidable`, and any
MO-used related keys. Check whether the combat path selects an occupant and
consumes random numbers on every branch in reference order. Investigate empty,
full, neutral, allied, hostile and mind-controlled occupancy, owner changes,
occupant death, building destruction, and ejection; distinguish building
health from occupant damage. Record behavior for weapon/warhead exceptions.

**Acceptance:** live projectile → occupied building → chosen occupant tests
with deterministic fixed seeds, including 0% and 100% boundaries, failed
entry and death/ejection; no duplicate hit or loss of a unit. Run identical
sequences on two games, compare hashes/PRNG state, checkpoint mid-scenario
where supported, and run a private MO mission or skirmish encounter. AI bunker
entry and all unverified reference cases remain separate checklist items.

## WP-03 — Abduction and passenger lifecycle

**Entry points:** `redalert2/src/extensions/ares/AresChronoPrisons.ts`,
`AresChronoPrisonRuntime.ts`, `AresChronoPrisonBridge.ts`,
`AresChronoPrisonIntegration.ts`; `src/game/trigger/condition/AbductionCondition.ts`
and `src/game/event/AresAbductionEvent.ts` under `redalert2/`.
The catalog reports live vehicle holds and trigger events 71–74 but leaves AI,
persistence and full network certification open.

**Build:** map `Abductor`, `Abductor.Temporal`, `Abductor.ChangeOwner`,
health limits, `PassengerTurret` and `ImmuneToAbduction` from parsing through
impact/temporal erasure into hold operations. Preserve conventional damage on
rejected attempts where reference behavior requires it. Investigate target
owner change, immunity, capacity/size limits, mind control, destruction,
unloading, transport death and nested/invalid passenger states. Document
whether references require ownership and credit attribution before or after
transfer. Verify event order 72→71 and 74→73 on the actual event path, not just
a standalone decision function.

**Acceptance:** synthetic end-to-end tests for successful and rejected normal
and temporal abduction, event ordering, capacity and death/unload cases; strict
snapshot and continuation with occupied hold if the involved task/trait codecs
are supported; deterministic peer replay. Add private target-content evidence
and explicitly report any rejected checkpoint case rather than claiming save
support.

## WP-04 — Firestorm walls and operational providers

**Entry points:** `redalert2/src/extensions/ares/AresFirestorm.ts`,
`src/game/gameobject/trait/AresFirestormWallTrait.ts`,
`src/game/trigger/executor/AresFirestormExecutor.ts` and
`src/engine/renderable/fx/handler/FirestormWallFxHandler.ts`, all under
`redalert2/`; corresponding `AresFirestorm*.test.ts` tests.
Catalog notes describe linking, activation and interception slices but leave
animation slots, persistence, synchronization and some AI behavior open.

**Build:** trace owner-scoped wall connectivity and recalculation after build,
sell, capture, destruction and power changes. Verify active versus idle art,
projectile crossing at edges/corners, direct contact and charge damage against
reference. Check actions 92/93 restrictions, generator availability, charge
exhaustion and auto-deactivation. Determine which mutable timers, animation
state (only if simulation-affecting), active state and links must survive
restore; derive caches from canonical state where safe.

**Acceptance:** table-driven wall shapes and different owners; activation,
low-power/lost-generator and repeated activation; projectile and unit contact
at boundaries; strict snapshot/continuation and equal peer hashes across a
state transition. Add presentation snapshots only after authentic, legally
owned resources and reference behavior are available.

## WP-05 — Operators, PoweredBy and IFV modes

**Entry points:** `redalert2/src/game/gameobject/trait/AresOperatorTrait.ts`,
`AresPoweredByTrait.ts`, `GunnerTrait.ts`, ObjectFactory and the tests
`AresOperator*.test.ts`, `AresPoweredBy*.test.ts`,
`AresIfvRuntimeIntegration.test.ts`, `AresVoiceIfvRepair.test.ts` in
`redalert2/src/test/compatibility/`.

**Build:** verify passenger add/remove, `_ANY_` and specific operator types,
provider alternatives and owner changes through the real trait lifecycle.
Audit power output and superweapon availability rather than assuming the
powered-unit trait handles every building service. Test low-power, EMP,
transport death, spawn, capture and deploy transitions. For IFVs enumerate
MO-used passenger modes, 1-based `WeaponTurretIndex*`, weapon/tooltips and
repair voice selection. Confirm selection updates when the passenger leaves,
dies, changes owner or is restored. Determine AI boarding/provider decisions
and whether presentation distinguishes unoperated from unpowered state.

**Acceptance:** real object-factory integration tests for each transition,
including restore after passenger/provider changes and a peer determinism run;
reference-backed expected gun/turret/voice mappings for sampled target content.
Avoid storing a redundant selected mode when it can safely be derived; if it
cannot, register and hash a stable codec. This work depends on passenger,
provider and object identity contracts, not MO-specific unit names.

## WP-06 — Secret lab boons and rewards

**Entry points:** `redalert2/src/extensions/ares/AresSecretLabs.ts`,
`AresSecretLabRuntime.ts`, `src/test/compatibility/AresSecretLabs.test.ts`,
`src/game/state/WorldStateSnapshot.ts` under `redalert2/`. Existing catalog
notes describe money and unit delivery, eligibility and serialized grant
records; remaining boon vocabulary, presentation and AI are not certified.

**Build:** inventory boon kinds actually referenced in the local installation
without copying content into Git. Establish reference semantics for eligibility,
roll timing, recapture, grant failures and unknown entries. Implement generic
handlers with explicit results; keep the roll and attribution deterministic and
never silently re-roll after a failed placement. Separate payout simulation from
SECRETLAB animation, sound and map-reveal presentation.

**Acceptance:** table tests for allowed/forbidden houses, first and repeated
capture, fixed seed, no valid placement and unknown boon; compare uninterrupted
and strict-restore continuations including PRNG and recorded delivery outcome.
For each additional boon, supply an observed expected effect and a local MO
scenario. Unknown boon types remain visibly reported, not silently treated as
successful.

## WP-07 — Armor, foundations and custom Ivan bombs

**Entry points:** `redalert2/src/extensions/ares/AresArmor.ts`,
`src/game/type/ArmorType.ts`, `src/game/art/Foundation.ts`,
`src/extensions/ares/AresIvanBombs.ts`, `src/game/action/DetonateIvanBombsAction.ts`;
tests `AresArmor.test.ts`, `AresFoundation.test.ts`, `AresIvanBombs.test.ts`,
`AresIvanDeathBombLifecycle.test.ts`, and `src/test/game/DetonateIvanBombsAction.test.ts`
(all under `redalert2/`). Existing tests demonstrate slices, not all behavior.

**Build armor:** trace custom armor name resolution and warhead effectiveness
into actual damage and targeting; test unknown names, inheritance, zero/negative
multipliers and ordering only where reference-defined. **Build foundations:**
trace art footprint into placement, occupied cells, pathfinding, map edges,
rotation/theater assumptions and teardown; validate irregular footprints and
not just dimensions. **Build bombs:** follow attachment, ticking, ownership,
detonation, host death, disarm, transport and destruction; decide which
bomb/owner/timer fields require hash and snapshot. Investigate custom keys and
defaults against the relevant Ares version before expanding parser support.

**Acceptance:** a live warhead-versus-custom-armor scenario; placement and
pathing test for an irregular multi-cell building with removal/capture; bomb
attach→checkpoint→detonate and host-death scenarios with deterministic credit
and no double explosion. Include invalid input and vanilla non-regression.

## WP-08 — Snapshot boundaries and replay qualification

**Entry points:** `redalert2/src/game/state/WorldStateSnapshot.ts`,
`src/game/Game.ts` (`getHash`), `src/network/gamestate/Replay.ts`,
`src/test/game/WorldStateSnapshot*.test.ts`; read
[deterministic state coverage](DeterministicStateCoverage.md). The world
snapshot currently uses version 1; this is not the replay format version.
`captureWorldState` collects world and owned limbo objects, players, PRNG,
alliances, optional selection/team/secret-lab state and registered trait-owner
state. This is a defined graph, not evidence every future-affecting field or
active task is covered. Strict restore can reject unresolved or unregistered
state; that is safer than silently inventing state.

**Build:** for each package above, list canonical mutable fields, owner/object
references, timer units and sorted iteration order. Trace capture, validation,
strict restoration, rollback on failure and `Game.getHash()` separately.
Distinguish deterministic simulation from local presentation; prove any
recomputed cache gives identical future behavior. Register task/trait codecs
only with stable identifiers and validate malformed references/duplicates.
Investigate in-flight trigger payloads and unsupported task types using the
existing coverage document; don't equate a matching hash with a full save.

**Acceptance:** for each new codec, compare an uninterrupted game against a
fresh restored game for multiple future ticks and significant transitions,
including PRNG and hashes; reject corrupted snapshots transactionally; test
old-version handling explicitly. Run the same input stream through two peers
and a replay, separately documenting what was actually exercised. Full save,
network resynchronization and long MO campaign certification require their own
end-to-end evidence.

## WP-09 — Release content and branding gate

**Observed paths:** `scripts/prepare-gameres.ts` extracts game strings into
`redalert2/public/general.csf` and `generalmd.csf`; Vite's public directory
can enter `redalert2/dist`, and `scripts/build-android.sh` and
`scripts/build-ios.sh` copy that dist into native resources. The iOS script
currently requires both CSFs. Gitignore does not prevent build output from
containing these files. Native title/label settings should also be reviewed in
`redalert2/src-tauri/tauri.conf.json` and
`android/app/src/main/res/values/strings.xml`.

**Build:** agree a legally reviewed redistribution policy and a runtime
user-supplied-content import flow. Separate developer-local content from release
inputs; change builds and iOS prerequisites together rather than deleting a
file and silently breaking startup. Add a release job that inspects the final
web archive and native packages, not only the Git index, against an approved
allowlist and fails when prohibited assets are present. Cover variants that
reuse an old `dist` (`--no-web`). Audit names, icons, metadata and third-party
notices. See [release CI](ReleaseCI.md) and
[third-party notices](../THIRD-PARTY-NOTICES.md).

**Acceptance:** clean-room build from approved inputs; inspect the *actual*
release artifacts for content and branding, exercise user import on every
supported platform, and record human review of licensing/provenance. Until then,
do not distribute packages as clean. Do not delete the user's installation or
local assets as a cleanup step.

## Issue template and evidence

```text
Package / specific behavior:
Baseline commit, dirty status, platform, engine profile:
Reference/version and confidence (link or private experiment record):
Small reproducible setup and actual vs expected behavior:
Effective INI fields / source precedence and defaults:
Code paths and existing tests inspected:
Simulation, AI, presentation and trigger effects:
State/PRNG/hash/restore and network consequences:
Implementation steps and dependencies:
Automated acceptance tests and negative tests:
Local MO scenario and result (no proprietary content attached):
Open questions / follow-up issues:
```
