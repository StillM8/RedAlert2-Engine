# iOS and iPadOS shell

This directory contains the Swift/WKWebView shell for the shared RTS engine.
The TypeScript simulation, renderer, resource importer, Mods menu, and Ares
compatibility layer live in [`../redalert2/`](../redalert2/); the iOS
target supplies the native lifecycle, bundle URL scheme, fullscreen landscape
window, and Apple device integration.

See the [repository README](../README.md) for project lineage, compatibility
scope, and the Windows/Linux/macOS builds.

## Requirements

- macOS with Xcode installed
- Xcode Command Line Tools
- [Bun](https://bun.sh/) 1.3 or newer
- [XcodeGen](https://github.com/yonaskolb/XcodeGen)
- An Apple developer team for a physical-device build
- `ffmpeg` is optional and is used by the local resource setup/import tools

Install the command-line prerequisites with Homebrew if needed:

```sh
brew install xcodegen ffmpeg
```

## Prepare local development resources

From the repository root, run the setup script with your own Red Alert 2
installation:

```sh
./scripts/setup.sh "/path/to/your/Red Alert 2 installation"
```

This installs web dependencies, verifies the files you supplied, and creates
local gitignored development resources. It does not download or commit game
archives.

Normal iOS builds omit the optional `GameRes` bundle and expect users to import
game files through the app. However, the build also copies `redalert2/public/`
into WebDist. This script requires locally extracted `general.csf` and
`generalmd.csf`, so those files can be packaged even without the QA option.
Treat such output as local development output until its contents and
distribution rights have been reviewed.

## Build

Build the web engine, generate the Xcode project, and build for the configured
iOS Simulator:

```sh
./scripts/build-ios.sh
```

Reuse an existing web build:

```sh
./scripts/build-ios.sh --no-web
```

For a local QA build that stages `gameres-export/` into the app bundle:

```sh
./scripts/build-ios.sh --bundle-local-gameres
```

Do not distribute `--bundle-local-gameres` output. For other builds, inspect
the staged WebDist and final artifact as well; omitting GameRes alone does not
guarantee that extracted content is absent.

Build for a connected iPhone or iPad:

```sh
RA2_TEAM_ID=<your-team-id> RA2_LIVENESS_OK=1 ./scripts/build-ios.sh --device
```

`RA2_TEAM_ID` is the Apple developer team identifier used for signing.
Device builds also require the repository's AI-liveness check to have been
run and confirmed. Follow the steps printed by the script before setting
`RA2_LIVENESS_OK=1`; the flag is an attestation, not an automated test. The script stages `redalert2/dist/`, generates
`ios/RA2.xcodeproj` with XcodeGen, and invokes `xcodebuild`.

The public application name is **Open RTS Engine**. The default bundle ID is
`io.stillm8.rtsengine.ios`; set `RA2_BUNDLE_ID` when building with an Apple
developer team that uses a different registered App ID. Changing the bundle ID
creates a new iOS application and does not migrate the previous bundle's
private storage automatically.

## Runtime content flow

Install the app normally, then choose the user's game folder in the in-app
import screen. iOS opens the Files folder picker and copies the selected game
files into app storage; Android uses its system folder picker for the same
flow. On phones and tablets, the game files must already be available through
the device's Files/storage provider (for example, Files or Downloads) before
the app can import them. The app does not scan another app's private storage or
a separate computer. On first launch after import, the app scans the files and
selects the
matching RA2 or Yuri's Revenge profile. A complete Mental Omega installation
is detected from its MO files and starts with the Mental Omega/Ares profile,
without a second folder import. Other separately packaged mods are imported
and selected from **Menu → Mods**; the selected profile's rules and country
loading art are used when loading a match.

Yuri's Revenge-based mods use a separately imported Yuri's Revenge base.
Mental Omega compatibility is **in progress** through the shared Ares layer;
the project does not claim full Mental Omega compatibility and does not bundle
Mental Omega files.

## Project files

| Path | Purpose |
| --- | --- |
| `Sources/GameViewController.swift` | WKWebView setup and app lifecycle integration |
| `Sources/BundleSchemeHandler.swift` | Serves the web engine, imported resources, and optional QA resources |
| `Sources/GameResourceStore.swift` | Manages app-private imported resources |
| `Resources/WebDist/` | Generated web build; gitignored |
| `Resources/GameRes/` | Optional local QA resources; gitignored |
| `project.yml` | XcodeGen project definition |
| `../scripts/build-ios.sh` | Reproducible web staging and Xcode build script |
