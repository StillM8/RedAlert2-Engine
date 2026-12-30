# Open RTS Engine

**A shared real-time strategy engine for your own game files.**

Play supported Red Alert 2 and Yuri’s Revenge content through a modern browser runtime, with expanding compatibility for Mental Omega and community mods. One engine powers the web client and desktop/mobile shell projects. Choose a supported installation from **Menu → Mods** rather than installing a different engine for every mod.

**January 1 showcase target · Private desktop prototype, not a full game release.** No retail game archives or full resource packs are provided. Use your own lawful game files. These games and mods are compatibility targets, not affiliated products.

[What works today](#what-has-been-demonstrated) · [Try the engine](#run-locally) · [Local multiplayer](#local-multiplayer) · [Developer reference](#developer-reference) · [Assets and attribution](#assets-and-attribution)

## What has been demonstrated

These are distinct observed qualification runs, not a claim that this checkout or every map, faction, unit, campaign or mod has passed.

| Scope | Demonstrated | Boundary |
| --- | --- | --- |
| **Red Alert 2** | Original Boot Camp completed through scripted victory, including reinforcement handoff, bridge repair and range combat. Original skirmish economy, AI production, paid buildings/units, and named hostile air-to-ground and naval-to-land attacks observed. | Not all campaigns, maps or military victories; no stock-native parity. |
| **Yuri’s Revenge** | Original content: MCV deployment, paid production, ore economy, attributable damage/paid repair, cold save/resume of a paid queue, genuine defeat and Score route. | Selected skirmishes; not the entire expansion or every mechanic. |
| **Mental Omega 3.3.6** | Actual patched installation: Foehn skirmish on Burning Streets, normal MCV deployment, real original unit art and an observed paid Knightframe movement/attack case. A separate corrected original Epsilon Archer/Bio Reactor lifecycle measured the authored +50/−50 power change on healthy boarding and evacuation. | Named original-data cases only; no attributed Archer combat, complete MO match or broad parity. Occupant casualty, generator health and temporal-warp corrections have separate authored qualification, not original-data combat proof. |
| **Local multiplayer** | Two independent Chromium clients using the real relay. Original-stock paid production and movement; real reciprocal enemy tank combat and matched replay records; separate original-stock surrender/Score/transport-close result. A complete authored mixed-force fixture matched all 1,587 authoritative tick hashes. | Competitive original-stock combat did not reach a military victory within its bounded run. No physical two-device or native CnCNet cross-play qualification. |
| **Community content** | Local folder/archive import, selected-profile persistence and generic data-driven Ares, Phobos and NPatch work. | Supported rules/mechanics only; native extension DLLs are not executed and arbitrary mod compatibility is not certified. |

### Exact verified checkpoint

**B95 qualified stable-runtime candidate:** [published beta da22674c](https://github.com/StillM8/RedAlert2-Engine/commit/da22674c1c4191d03f32c39335383f3eff5981af), tree `38f4b431abed72b4e568f5f534662ecdc91a77d3`, integrates the two development lines. Its confirmed changes are distinct from the original-content demonstrations above.

- **Import and startup:** the incorporated B93/B94 changes cover initial profile refresh after a complete first import, declared loose rule/art files and rooted map readiness, and explicit recovery from failed skirmish startup. B95 adds campaign catalog dependency recovery, safe retry/Home routing and rejection of stale startup navigation. These are scoped authored checks, not full installed-mod certification.
- **Phobos and naval compatibility:** a selected Phobos edition handles ordinary skirmish base-unit recovery from unit crates using its documented credit threshold and eligibility controls. Ordinary paid ship-locomotor production preserves a prepaid Ready ticket while legal water/berths are blocked, with tested cancellation, reopening and identity behavior. Historical simulation identities remain distinct; these are authored rules and scenarios, not native DLL execution or every naval case.
- **Exact final B95 source qualification:** 214 targeted tests passed, zero skips and zero failures across 12 files, with 10,154 assertions; both declared TypeScript checks and exact 305-row same-engine replay parity also passed. These are changed-scope local results, not a full local suite or a coverage percentage.

**Exact B95 hosted checks passed:** [standard](https://github.com/StillM8/RedAlert2-Engine/actions/runs/52740275793), all nine jobs (including hosted unit/compatibility tests, deterministic qualification, typecheck, production web build, Android debug compile/lint, iOS Simulator build and Tauri backend check); [asset-free browser](https://github.com/StillM8/RedAlert2-Engine/actions/runs/52740275785), all ten steps; and [Apple candidate](https://github.com/StillM8/RedAlert2-Engine/actions/runs/52740275815/job/163241981688), all eleven steps including runner/source verification, validated web bundle, actual native app/DMG build, mount/copy/eject and installed-app launch. These are exact beta-source checks, not results on the new main merge, native gameplay, signing or a public release.

**Private prototype and visual evidence remain B91:** the earlier [qualified a49169bc](https://github.com/StillM8/RedAlert2-Engine/commit/a49169bc912604482b4f1f84ce4da886dff6aba0) engine-only ZIP passed its exact package, launcher, local relay and same-profile cold reopening checks. A separate private owner-provided-stock browser rehearsal captured the authentic Home and lobby, MCV before/after movement and deployed construction yard. The rough time-preserved silent capture has low capture cadence and is not a performance benchmark. Neither owner game files nor those private visuals are distributed here; no B95 portable package or native gameplay is claimed.

**Historical evidence:** [stable B91 main aae26f6b](https://github.com/StillM8/RedAlert2-Engine/blob/aae26f6bfe4036f28de55c7e8fec44b48d10281d/README.md#exact-verified-checkpoint) preserves its exact prior regression, merged browser, private-package and hosted results; [stable B88 main 938ad1c](https://github.com/StillM8/RedAlert2-Engine/blob/938ad1cbc24c227f5d43a7779c9fb3fbe7d0468c/README.md#exact-verified-checkpoint) preserves the full earlier checkpoint and original-content demonstrations. Each result belongs to its recorded commit.

The [seven-target main compile/package workflow](docs/MAIN_NATIVE_COMPILE.md) independently checks web, Windows, Linux, both Mac architectures, Android debug APK and unsigned universal iOS Simulator on every main push; Apple Silicon is cross-compiled on an Intel host. This main merge needs its own hosted results. These checks do not establish native gameplay, physical-device crossplay, signing/notarization or redistribution clearance.

## Run locally

### From source

Requirements: Bun 1.3.10, Node.js 24 for development/qualification, a modern desktop Chromium browser with WebGL, and your own complete installed game folder.

```sh
git clone https://github.com/StillM8/RedAlert2-Engine.git
cd RedAlert2-Engine/redalert2
bun install --frozen-lockfile
bun run dev
```

Open the local address printed by Vite. The default development server uses HTTPS; use `RA2_HTTP=1 bun run dev` on Linux/macOS for the local HTTP development option at `http://localhost:4000/`.

1. Choose **Select folder…** and point to your complete installed RA2, RA2+YR or already-patched YR+MO folder.
2. Wait for import to finish; use **Menu → Mods** to select the installed profile. The current source refreshes a detected profile after a complete first import in scoped authored checks. If you use an older private prototype or the expected profile is not selected, use Menu → Mods and reopen the browser/launcher on the same origin and profile if needed.
3. Start with a local skirmish. Your files remain local; the project does not download the game for you.

### Private rehearsal package

If you have received a qualified engine-only prototype ZIP, verify its supplied checksum, extract the entire ZIP and run `Start-Prototype.cmd` (Windows) or `sh Start-Prototype.sh` (Linux/macOS) with an installed Node.js 18+ or Bun runtime. Open your own `http://127.0.0.1:4000/` in desktop Chromium. Keep the same browser profile and origin for private persisted content.

The package is a private rehearsal build, not an official installer or public download. See the [prototype operator guide](https://github.com/StillM8/RedAlert2-Engine/blob/f43c914e5237c53de332581ab24164667296f58f/docs/PROTOTYPE_PORTABLE.md).

## Local multiplayer

Use the same verified portable engine ZIP and matching installed game content on each client. The host runs Bun 1.3.10 and, in a second terminal in the extracted package, starts:

```sh
bun lan-relay.ts --listen 192.168.1.2 --port 4001
```

Replace the example address with the host’s real private IPv4 address. Both clients keep their own local engine URL. Host: **LAN → Create Room → choose map → Local Relay**; guest: **LAN → Local Relay**, using the separate guest code. Confirm matching build, map, content and readiness before starting. Use a fresh match and fresh room codes after updating both clients; do not reuse older prepared saves or replays across runtime identities. Host and guest codes stay private. Use only a trusted private LAN; do not port-forward, expose the relay publicly or bypass identity checks.

The observed two-client proof used independent browsers on one machine. Physical two-device LAN, public matchmaking, native CnCNet interoperability and complete native platform gameplay remain unqualified. If needed, demonstrate the local skirmish separately. [Read the LAN guide](https://github.com/StillM8/RedAlert2-Engine/blob/f43c914e5237c53de332581ab24164667296f58f/docs/LAN_LOCAL_RELAY.md).


## Assets and attribution

This project does not distribute retail game archives or mod resource packs. Do not commit user game data, original screenshots, soundtrack files or other unreviewed content. The current private rehearsal build is **not cleared for public redistribution**: inherited code licensing and some loose resource provenance require review. See [LICENSE](LICENSE) and [THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

The project grew from [RedAlert2-Mac-iOS-iPad](https://github.com/ammaarreshi/RedAlert2-Mac-iOS-iPad), with lineage through [Chrono Divide / RA2WEB](https://www.ra2web.com/), [huangkaoya/redalert2](https://github.com/huangkaoya/redalert2) and [supalosa-chronodivide-bot](https://github.com/Supalosa/supalosa-chronodivide-bot). It uses React, Three.js, TypeScript, Bun, Tauri, Kotlin and Swift. References to the original games and mods provide compatibility context and do not imply endorsement.

## Developer reference

The detailed project documentation is retained below for source and platform work.

Cross-platform TypeScript engine and native shells for user-provided Red Alert
2, Yuri's Revenge, and compatible community content.

This repository contains the engine, platform integrations, import pipeline,
and development tools. It does **not** include retail MIX archives or full game
resource packs. Players provide their own game files through the platform's
import flow. Local setup can also extract English `.csf` string tables into
`redalert2/public/`. The standard production Vite build uses the
`strip-retail-string-tables` plugin to remove the two named generated files,
`general.csf` and `generalmd.csf`, from the root of `dist/` after copying
public resources; it does not delete the local inputs. Verify the final staged
artifact separately before distribution. The committed JSON locale under
`redalert2/public/res/locale/` supplies the pre-import UI text.

**Open RTS Engine** is the neutral project name, and the Android, iOS, web,
and Tauri shells all ship under it. References to
Red Alert 2, Yuri's Revenge, Mental Omega, and other projects identify
compatibility targets only; they are not the application's name and do not
imply affiliation or endorsement.

## Project direction

The product is one shared engine with platform shells:

- **Windows, Linux, and macOS:** Tauri 2 desktop shell
- **Android:** Kotlin/WebView shell
- **iOS and iPadOS:** Swift/WKWebView shell

The selected content is managed in **Menu → Mods**. Selecting a game or mod
updates the persisted content route and reinitializes the shared engine. There
are no separate application builds for Red Alert 2, Yuri's Revenge, or each
mod.

## Engine lineage

The current engine work started from the iOS/iPad rewrite at
[`ammaarreshi/RedAlert2-Mac-iOS-iPad`](https://github.com/ammaarreshi/RedAlert2-Mac-iOS-iPad).
That project wrapped the Chrono Divide/RA2WEB TypeScript engine in a native
Swift shell. This repository has since grown into an independent,
cross-platform engine project rather than a branch intended to merge back into
that starting repository.

The broader lineage includes the original Chrono Divide/RA2WEB work and the
open engine tree that was used as an early reference:

- [Chrono Divide / RA2WEB](https://www.ra2web.com/)
- [`huangkaoya/redalert2`](https://github.com/huangkaoya/redalert2)
- [`Supalosa/supalosa-chronodivide-bot`](https://github.com/Supalosa/supalosa-chronodivide-bot)

The lineage is preserved for attribution and engineering context. The current
repository is the independent home for the shared engine and its platform
shells.

## Compatibility status

Compatibility is being built incrementally. The engine is an active
development project, not a complete replacement for the original game
executables; compatibility is not guaranteed for every campaign, map, rules
set, or mod.

| Target | Current scope |
| --- | --- |
| Red Alert 2 | Shared engine and user-imported content path are in active development |
| Yuri's Revenge | Shared engine support is in active development; YR content requires a YR base installation |
| Ares | Generic, data-driven compatibility layer in `redalert2/src/extensions/ares/`; behavior is implemented and validated incrementally |
| Mental Omega | Profile detection and compatibility work are in progress through the YR and Ares paths; full compatibility is not claimed |
| Other mods | Support depends on the rules, assets, and runtime features each mod requires; there is no blanket compatibility guarantee |

Ares is part of the shared engine as a compatibility layer. It is not a
separate DLL, a separate application, or a Mental Omega-only patch. The goal is
for code to respond to declared rules and capabilities rather than to hardcode
one mod's name.

See the [mod archive qualification matrix](docs/MOD_ARCHIVE_READINESS.md) for
the exact import, restart, and game-rules checks. The [retail skirmish gates](docs/RETAIL_SKIRMISH_GATE.md) run separate RA2 and Yuri’s Revenge matches against your own files, check actual opponent production, and verify an authored mod on a spawned unit. See [what has and has not been demonstrated](docs/PLAYABILITY_STATUS.md) before assuming compatibility.

## Branch policy

- [`main`](https://github.com/StillM8/RedAlert2-Engine/tree/main) is the
  release-oriented branch. It contains the most compatible product checkpoint,
  the single-app and Mods-menu workflow, platform shells, import pipeline, and
  verified fixes suitable for release testing.
- [`beta`](https://github.com/StillM8/RedAlert2-Engine/tree/beta) is the active
  compatibility-development branch. It contains the ongoing generic Ares and
  Mental Omega work before it is ready for the release line.

Neither branch claims full Ares or Mental Omega compatibility. New compatibility
work is developed and regression-tested on `beta` before selected changes are
considered for `main`; branch placement is not itself a compatibility
certification.

## Quick start: browser engine

### Requirements

- [Bun](https://bun.sh/) 1.3 or newer
- A modern browser with WebGL and Web Audio support
- Your own Red Alert 2 and/or Yuri's Revenge installation for gameplay

Install dependencies and run the web client:

```sh
cd redalert2
bun install
RA2_HTTP=1 bun run dev
```

With `RA2_HTTP=1`, open `http://localhost:4000`. Without this setting, the
Vite development server defaults to HTTPS; accept the local development
certificate if prompted.

Build and type-check the engine:

```sh
bun run typecheck:e2e
bun run typecheck:entry
bun run build
```

Run the browser qualification smoke test (it does not need game files and
only verifies that the legal user-content import prompt appears):

```sh
bun run test:e2e
```

The playable qualification and AI soak tests use a directory containing your
own installed Red Alert 2 or Yuri's Revenge files. The directory is exposed
read-only by the test server for the duration of the run; it is not copied
into this repository, included in a bundle, or committed:

```sh
RA2_E2E_ASSETS="/path/to/your/game" RA2_E2E_PROFILE=ra2 bun run test:e2e:assets
RA2_E2E_ASSETS="/path/to/your/game" RA2_E2E_PROFILE=ra2 bun run test:soak
```

Use `RA2_E2E_PROFILE=yr` for a Yuri's Revenge installation. The qualification
suite drives the real import, Mods/menu, skirmish lobby, map, economy,
production, combat, victory, and score-screen paths. The soak suite advances
an accelerated three-AI match and emits tick, seed, map, object, player,
hash, and recent-action diagnostics on failure. Install the Playwright browser
once with `bunx playwright install chromium` when setting up a new machine.

For a local asset-backed setup, run the importer from the repository root:

```sh
./scripts/setup.sh "/path/to/your/Red Alert 2 installation"
```

The importer reads the files you supply and writes local, gitignored
development output under `gameres-export/` and generated web resources. It
does not download or commit game archives.

## Desktop builds: Windows, Linux, and macOS

The desktop app uses the same TypeScript engine as the browser, Android, and
iOS shells. Install the platform prerequisites first, then run these commands
from `redalert2/`:

```sh
bun install
bun run tauri:beta:check
bun run tauri:dev
```

`tauri:beta:check` runs the engine type-check and production web build.

### Windows

Build the MSVC desktop target from Windows with Rust, MSVC C++ Build Tools,
and WebView2 installed:

```sh
cd redalert2
bun run tauri:build -- --target x86_64-pc-windows-msvc --no-bundle
```

The target machine needs the WebView2 runtime. The `--no-bundle` build emits
the portable executable instead of an installer bundle.

### Linux

Build on a Linux host with Rust and the WebKitGTK 4.1 development packages:

```sh
cd redalert2
bun run tauri:build
```

Distribution package formats depend on the installed Tauri/Linux packaging
dependencies.

### macOS

Build on macOS with Rust and Xcode Command Line Tools:

```sh
cd redalert2
bun run tauri:build -- --target universal-apple-darwin
```

The universal target contains Apple Silicon and Intel macOS binaries. The
Apple SDK and WebKit frameworks mean this target must be built on macOS; it is
not a Linux/WSL cross-build.

The desktop shell supports extracted folders and ZIP imports. Users import
their own content and select it from **Menu → Mods**. Local development can
access extracted CSF files in `redalert2/public/`; the standard production
Vite build strips the two named tables from the root of `dist/`. Inspect the
final desktop staging output before distribution.
Importing resources makes them available to the engine but does not establish
that every map, campaign, or mod feature is supported.

More desktop notes are in [`docs/TauriBeta.md`](docs/TauriBeta.md).

## Mobile builds

The native shells are documented separately:

- [Android build and import guide](android/README.md)
- [iOS and iPadOS build and import guide](ios/README.md)

Normal mobile build scripts omit the optional `GameRes` directory and retail
MIX archives. The standard production web build removes the two named CSF
tables from the root of `dist/` after copying public resources. Gitignore is
not a packaging filter: verify the actual native staging output, including
other local generated resources or stale manual output, before distribution.
See [release CI](docs/ReleaseCI.md).

## Documentation and team planning

- [Implementation handbook and engineering handoff](docs/IMPLEMENTATION_HANDBOOK.md)
- [Additional implementation work packages](docs/ADDITIONAL_WORK_PACKAGES.md)
- [Content loading and INI precedence workplan](docs/CONTENT_LOADING_WORKPLAN.md)
- [Campaign and trigger workplan](docs/CAMPAIGN_TRIGGER_WORKPLAN.md)
- [Ares catalog audit](docs/ARES_CATALOG_AUDIT.md)
- [Team backlog and validation workflow](docs/TEAM_BACKLOG.md)
- [Mental Omega compatibility](docs/MentalOmegaCompatibility.md) and
  [requirement report](docs/MentalOmegaRequirementReport.md)
- [Ares compatibility matrix](docs/AresCompatibilityMatrix.md)
- [Deterministic state coverage](docs/DeterministicStateCoverage.md) and
  [release CI](docs/ReleaseCI.md)

## Repository layout

```text
redalert2/       Shared TypeScript/React/Vite/Three.js engine and Tauri shell
android/         Kotlin/WebView Android shell
ios/             Swift/WKWebView iOS and iPadOS shell
scripts/         Import, build, and regression tooling
redalert2/e2e/   Playwright browser qualification and AI soak harness
docs/            Compatibility and engineering notes
gameres-export/  Local imported resources; gitignored and not distributed
```

Important commands and locations:

| Path or command | Purpose |
| --- | --- |
| `redalert2/src/engine/` | Rendering, audio, resource loading, and low-level engine services |
| `redalert2/src/game/` | Rules, objects, maps, triggers, AI, and gameplay systems |
| `redalert2/src/extensions/ares/` | Generic Ares-compatible parsing, adapters, handlers, and tests |
| `redalert2/src/gui/` | Main menu, Mods menu, lobby, HUD, and in-game UI |
| `scripts/setup.sh` | Local dependency setup and user-owned resource import |
| `scripts/build-android.sh` | Web build, Android staging, Gradle APK, optional device install |
| `scripts/build-ios.sh` | Web build, iOS staging, XcodeGen, and Xcode build |

## Verification

Before submitting engine changes:

```sh
cd redalert2
bun run typecheck:e2e
bun run typecheck:entry
bun test ./src/test
bun run build
```

The `bun test ./src/test` suite is the automated regression gate. It covers the engine's
rules parsing, simulation, determinism, Ares compatibility layer, and the
release asset guards.

> **Note on browser flow scripts.** Earlier revisions referenced
> `bun run debug:*` focused browser flows. Those scripts were never committed:
> a broad `scripts/` rule in `redalert2/.gitignore` excluded the whole
> directory, so the `package.json` entries pointed at files that did not exist.
> The rule is now scoped to build output, and the dead `package.json`
> entries have been removed rather than left pointing at missing files.
> The new Playwright browser harness replaces those missing scripts.

Run the separately scoped browser qualification harness:

```sh
bun run test:e2e
RA2_E2E_ASSETS="/path/to/your/game" RA2_E2E_PROFILE=ra2 bun run test:e2e:assets
RA2_E2E_ASSETS="/path/to/your/game" RA2_E2E_PROFILE=ra2 bun run test:soak
```

The asset-backed tests are local-only; see [the harness instructions](redalert2/e2e/README.md).
A passing type-check, test suite, or build does not imply complete retail,
Ares, or Mental Omega compatibility. Automated coverage is selective; imported
resources, gameplay, network sessions, and platform-specific workflows still
need targeted verification.

## Assets, licensing, and attribution

Do not commit or distribute proprietary Red Alert 2, Yuri's Revenge, or mod
archives. Import content from a copy the user is entitled to use.

The neutral application name and platform identifiers do not grant permission
to use third-party code, art, audio, names, or game content. Review
[`LICENSE`](LICENSE) and [`THIRD-PARTY-NOTICES.md`](THIRD-PARTY-NOTICES.md)
before redistributing code or builds. The notices document selected
third-party components and provenance issues; they are not a complete
dependency inventory or legal clearance. Bundled dependencies may have
additional attribution and license terms.
Red Alert 2, Yuri's Revenge, Mental Omega, and related trademarks belong to
their respective owners.

## Acknowledgements

- [`ammaarreshi/RedAlert2-Mac-iOS-iPad`](https://github.com/ammaarreshi/RedAlert2-Mac-iOS-iPad)
- [Chrono Divide / RA2WEB](https://www.ra2web.com/)
- [`huangkaoya/redalert2`](https://github.com/huangkaoya/redalert2)
- [`Supalosa/supalosa-chronodivide-bot`](https://github.com/Supalosa/supalosa-chronodivide-bot)
- The React, Three.js, TypeScript, Bun, Tauri, Kotlin, Swift, and open-source game-development communities
