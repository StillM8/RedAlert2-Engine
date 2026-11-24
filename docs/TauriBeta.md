# Tauri desktop beta

`redalert2/src-tauri/` is the Tauri 2 desktop shell for Windows, Linux, and
macOS. It hosts the existing Vite/TypeScript/Three.js client; simulation,
rendering, resource import, and mod selection remain in the shared engine.
Game archives are not intentionally bundled, but local Vite builds copy
`redalert2/public/`, including any extracted CSF tables. Inspect build inputs
and final artifacts before distribution.

## Requirements and local workflow

Common requirements are Bun 1.3 or newer and Rust. Platform package/build
requirements are listed below; Linux package formats also require their
corresponding Tauri packaging dependencies. See the matching job in
`.github/workflows/ci.yml` or `release.yml` for the CI dependency list.

From `redalert2/`:

```sh
bun install
bun run tauri:beta:check
bun run tauri:dev
```

`tauri:beta:check` runs `typecheck:entry` and a production Vite build. It does
not compile or package the Rust/Tauri shell; `tauri:dev` is the local native
shell workflow.

## Build targets

Run the command from `redalert2/`.

| Platform | Command | Host requirements |
| --- | --- | --- |
| Windows x64 portable executable | `bun run tauri:build -- --target x86_64-pc-windows-msvc --no-bundle` | Windows, Rust target, MSVC C++ Build Tools, and WebView2 |
| Linux x64 | `bun run tauri:build` | Linux, Rust, and WebKitGTK 4.1 development packages; bundle formats need their packaging tools |
| macOS Apple Silicon | `bun run tauri:build -- --target aarch64-apple-darwin` | macOS, Rust target, Xcode Command Line Tools |
| macOS Intel | `bun run tauri:build -- --target x86_64-apple-darwin` | macOS, Rust target, Xcode Command Line Tools |

macOS bundles must be built on macOS; the Apple SDK and system frameworks are
not available in Linux/WSL. Release CI builds ARM64 and x86_64 artifacts in
separate runner jobs. The repository README also documents a local universal
macOS target.

For Windows, `--no-bundle` builds the portable executable without an
installer. The target machine still needs the WebView2 runtime; it is not
included in the executable. Release CI separately builds and validates the
portable EXE and NSIS installer. Local signing/build outputs are not
equivalent to the production signing checks described in
[`ReleaseCI.md`](ReleaseCI.md).

## Import and content selection

The desktop Mods screen exposes **Import ZIP...** and **Import Folder...**.
The Rust shell extracts a selected ZIP or reads the selected folder, and the
shared TypeScript importer handles content registration. The selected profile
is persisted and used by the engine on subsequent launches. Import requires
user-provided content; no RA2, Yuri's Revenge, Mental Omega, or other game
archives are intentionally part of the bundle; verify the actual artifact.

Use **Menu → Mods** to select or manage imported content. Do not create
per-game executable variants or treat a profile name as a separate desktop
product.

## Release identity and known gap

Current identifiers are:

| Setting | Current value |
| --- | --- |
| Tauri version | `0.1.0-beta.1` |
| Rust package version | `0.1.0-beta.1` |
| Bundle identifier | `io.stillm8.rtsengine.desktop` |
| Tauri `productName` and window title | `Red Alert 2` |
| Release artifact prefix | `Red-Alert-2-` |

There is a branding mismatch to resolve: the repository README describes
**Open RTS Engine** as the public application brand, but the current Tauri
`productName`, window title, and release filenames say **Red Alert 2**. The
iOS build uses **Open RTS Engine**. Until the release/product owner aligns
these values, describe desktop package branding using the current Tauri
configuration rather than claiming the package already uses the README brand.

For the next beta, update `version` in
`redalert2/src-tauri/tauri.conf.json` and `redalert2/src-tauri/Cargo.toml`
together. Release tags must exactly match the Tauri config version; see
[`ReleaseCI.md`](ReleaseCI.md).

| Owner role | Follow-up | Done condition |
| --- | --- | --- |
| Product/release owner | Choose the public desktop product name and align Tauri window/package metadata, release filenames, and README. | A validation build has the approved visible name and package naming before the next published release. |
| Desktop QA | Keep platform build checks distinct from compatibility claims. | Record OS/architecture, imported profile, install/launch result, and any platform-specific limitations with each beta qualification. |

Tauri is desktop-only. Android continues to use the Kotlin/WebView shell and
iOS/iPadOS the Swift/WKWebView shell; those implementations are not replaced
by the Tauri application.
