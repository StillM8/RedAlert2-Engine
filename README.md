# Open RTS Engine

Cross-platform TypeScript engine and native shells for user-provided Red Alert
2, Yuri's Revenge, and compatible community content.

**[Download beta.15 technical preview](https://github.com/StillM8/RedAlert2-Engine/releases/tag/engine-v0.1.0-beta.15)** — Windows, Linux, macOS and Android installers. Bring your own lawfully obtained game files; see release notes for development signing, upstream permission status and gameplay limitations. Native CnCNet crossplay is not verified.

This repository contains the engine, platform integrations, import pipeline,
and development tools. It does **not** include retail MIX archives or full game
resource packs. Players provide their own game files through the platform's
import flow. Local setup can also extract English `.csf` string tables into
`redalert2/public/`; these generated, gitignored files are **stripped from
every production build** by the `strip-retail-string-tables` Vite plugin, so a
distributable never embeds Westwood's string tables. The committed JSON
locale under `redalert2/public/res/locale/` supplies the pre-import UI text.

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
their own content and select it from **Menu → Mods**. Local Vite builds may
include extracted CSF files from `redalert2/public/`; inspect artifacts before
distributing them.
Importing resources makes them available to the engine but does not establish
that every map, campaign, or mod feature is supported.

More desktop notes are in [`docs/TauriBeta.md`](docs/TauriBeta.md).

## Mobile builds

The native shells are documented separately:

- [Android build and import guide](android/README.md)
- [iOS and iPadOS build and import guide](ios/README.md)

Normal mobile build scripts omit the optional `GameRes` directory and retail
MIX archives. The web build still copies files from `redalert2/public/`, so
locally extracted, gitignored `general.csf` and `generalmd.csf` can be included
in `dist/` and staged into native packages. Remove or review these generated
inputs before packaging a distributable; gitignore is not a packaging filter.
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
