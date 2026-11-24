# Compatibility work backlog

For detailed implementation paths, scenarios, and acceptance checklists, use
the [implementation handbook](IMPLEMENTATION_HANDBOOK.md).

This is a starting point for issue planning, not a claim that all other work is
complete. Assign an owner and record a baseline commit, target-content version,
reproduction, expected behavior, and evidence in each issue. The working tree
may contain uncommitted changes; assess the current code before starting.

| Priority | Workstream | Next deliverable | Acceptance evidence / dependencies |
| --- | --- | --- | --- |
| P0 | Mental Omega playability | Exercise a clean import, menu, skirmish and representative campaign missions; log blockers separately. | Record platform, content version, exact steps and expected/actual result; keep game files private. Requires a legally obtained MO/YR installation. |
| P0 | Ares capability coverage | Triage high-usage incomplete features from the requirement report, starting with superweapons, armor/foundations, projectiles, EMP and AttachEffect. | Per feature: authored-key fixture, reference behavior, runtime regression and an explicit list of remaining AI, presentation, save and network cases. |
| P0 | Triggers and campaign | Classify missing or partial events/actions and investigate mission-blocking scripts. | Synthetic trigger tests plus reproducible local mission scenarios; document any unsupported event and fallback. |
| P1 | State and multiplayer | Audit future-affecting state and qualify restore and synchronized continuation for changed systems. | Hash/snapshot/restore tests, two-peer lockstep scenarios, and recorded limitations. An equal fingerprint alone is not proof of determinism. |
| P1 | Presentation and content | Validate cameos, palettes, effects, audio and loading screens against local content. | Repeatable visual/audio comparison and a platform-specific regression where feasible; do not redistribute assets. |
| P1 | AI | Test mod-defined build, production, targeting and superweapon behavior. | Reproducible matches and focused tests; distinguish supported rules parsing from actual AI use. |
| P2 | Platform and release | Verify clean installs, import, lifecycle and release artifacts on each target. | Platform/device and version matrix, logs and signed-release checklist; see [release CI](ReleaseCI.md), [Android](../android/README.md), and [iOS](../ios/README.md). |

## Evidence and issue workflow

1. Read [Mental Omega compatibility](MentalOmegaCompatibility.md), the
   [Ares matrix](AresCompatibilityMatrix.md), and the generated
   [requirement report](MentalOmegaRequirementReport.md). Counts reflect a
   specific local scan, not universal compatibility.
2. Check `redalert2/src/extensions/ares/AresFeatureCatalog.ts` and the relevant
   implementation and tests; do not infer runtime support from parsing alone.
3. Reproduce with a minimal synthetic fixture where possible. Keep local retail
   and mod content out of Git and public bug reports.
4. Define the remaining work and proof for each dimension before closing an
   issue. Passing synthetic tests does not establish target-content or live
   multiplayer certification.

## Reproduction commands

From the repository root, with a local installation path:

```sh
bun scripts/mental-omega-audit.ts "/path/to/RA2 MO"       # report to stdout
bun scripts/mental-omega-audit.ts "/path/to/RA2 MO" --write # update report
bun scripts/mental-omega-integration.ts "/path/to/RA2 MO"
cd redalert2
bun run typecheck:entry
bun test
bun run build
```

The static audit classifies data; it does not establish gameplay parity. The
integration script is also narrower than an interactive playthrough. Preserve
any manually maintained report checkpoint when regenerating, and review the
resulting diff for stale claims and proprietary information before sharing.

## Release blocker: asset and provenance audit

- **Local build contamination:** `scripts/prepare-gameres.ts` extracts
  `general.csf` and `generalmd.csf` into `redalert2/public/`; Vite copies public
  files into `dist/`, and platform scripts stage that output. These files are
  ignored by Git, not excluded from packages. Establish a reproducible clean
  build and automated artifact-content checks; inspect every release artifact
  for prohibited resources and document the approved input policy.
- **Rights and attribution:** Resolve the source and license uncertainties in
  [third-party notices](../THIRD-PARTY-NOTICES.md) with the appropriate rights
  holders before public distribution. A repository license file or automated
  build is not proof that all upstream code or content may be distributed.
- **Branding:** Tauri `productName` and Android `app_name` currently say
  `Red Alert 2`, while the README describes the intended neutral project brand.
  Agree on a name and align package metadata, labels, and release artifacts.
- **iOS build workflow:** The current script requires locally extracted CSF
  files even when the optional GameRes bundle is disabled. Decide and implement
  a rights-reviewed approach, then validate a clean device and simulator build.

## Specific reproduction to triage

An earlier local MO integration emitted `BSUB NavalTargeting=7` as an invalid
value. The engine now recognizes it and the local data integration no longer
emits that warning; synthetic parser and targeting tests pass. This does not
certify live weapon-selection parity. See [WP-01](ADDITIONAL_WORK_PACKAGES.md#wp-01--qualify-navaltargeting7-in-owned-mo-data)
for the reference, conflicting historical descriptions, and remaining tests.
