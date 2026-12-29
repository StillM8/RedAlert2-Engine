# Combined transport, network and resource qualification

The frozen combined runtime tree
`1bf2ba30f51a038cda5f4e75a22e356ca2f93042` builds on beta `f17536cb`.
The sequential, authored-only cloud qualification passed **2,448 tests,
21 optional content-dependent skips, zero failures** (21,431 assertions
in 392 files). It also passed both application and browser-harness
typechecks, a separate typecheck of the optional match/served-map/CnCNet
reference scripts, 305 independent replay oracle frames, production
build/staging, 18 actual Chromium gate invocations plus a separate
Playwright smoke, and 31 portable Python regressions.

## What the authored and source checks establish

- [Open-transport weapon selection](OPEN_TRANSPORT_WEAPON_GATE.md):
  nine independent simulation battles exercised rank-aware passenger
  selection, synthetic global damage factors, unsupported or absent
  secondary weapon selection, and restoration of the carrier's own
  weapon after unloading. The default damage of the carrier remains
  unaffected. The existing strongest-passenger proxy does not constitute
  independent mixed-passenger weapon simulation.
- [Version-specific CnCNet setup](CnCNetCrossplay.md): authored inputs
  exercise the upstream-pinned option precedence and official MapID
  comparison. Production Chromium confirms effective generated-map
  equality/mismatch even when the original map identity agrees, stale
  result reset and the ordinary entry-point return. This compares
  caller-provided files locally; it does not generate or launch a stock
  multiplayer session.
- [Official map evidence](MO_UNIT_QUALIFICATION.md): authored fixtures
  verify the retained loaded-handle and exact installed-source evidence
  paths, rejecting a missing or mismatched live map identity. This is
  an opt-in acceptance-harness correction, not an original-data unit pass.
- [Large-catalog startup bounds](MO_LARGE_CATALOG_BOOT_GATE.md):
  large building/animation catalogs no longer require speculative
  eager texture warming, and a workerless sound system avoids an
  unused eager lookup. The authored tests verify threshold borders,
  small desktop/mobile behavior and worker-enabled/workerless cases.
- [Nested archive storage](NESTED_MIX_MEMORY_GATE.md): fixed-size member
  views avoid materializing entire nested MIX backing storage during
  internal reads. Tests verify exact offsets, bounds, independent
  cursors, endian-aware copying and detached public byte exports. All
  prior authored archive, terrain, media, setup and combat browser
  regressions passed again.

The resource changes are partial improvements. They do not establish
sustained rendering, a paid named-mod unit-production run, complete
named-mod gameplay, native Apple Silicon gameplay, or stock mixed-client
interoperability. Installed-data probes, manifests and measurements are
not included in this source update. No original game content is shipped.

## Platform workflow policy

The previous beta's public
[browser check](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51543873898)
and [ARM64 candidate smoke](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51543873931)
completed successfully. Its [generic platform run](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51543873948)
had eight successful jobs; only the iOS simulator job was canceled after
roughly 15 minutes with no runner name or recorded test/build steps.
Canceled-job logs were unavailable; there is no observed compiler
failure and the exact runner cancellation reason is not exposed. No
run was manually canceled or retried.

The [iOS scope policy](CI_IOS_SCOPE.md) keeps all existing build steps,
generic/browser/native ARM checks and release/tag routes. It defers an
iOS simulator allocation only for a complete known shared-simulation,
tests and docs-only beta push; PR/main, unknown or platform-sensitive
changes still require the actual check. The policy-containing update
itself requires iOS. Tests cover conservative scope, multi-commit range,
renames and an exact manual dispatch SHA guard. The manual dispatch
route is configured but has not been exercised live. A deferred platform
check is not counted as passed.

Do not distribute a stable player release until actual installed-game
acceptance and signed/notarized native gameplay are independently
qualified.
