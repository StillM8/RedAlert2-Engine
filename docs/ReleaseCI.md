# Cross-platform release CI

The release pipeline is `.github/workflows/release.yml`. It validates and
builds the engine for Android, Windows, Linux, and macOS. CI is intended to use
clean inputs, but local Vite builds copy all files in `redalert2/public/`,
including any locally extracted CSF tables. Inspect build inputs and final
artifacts before distribution; gitignore is not a packaging filter.

For a ready-to-play Apple Silicon release, see the [native Mac candidate and player gates](MACOS_ARM64_PLAYER_RELEASE.md). A cross-build and a checksum are not native gameplay evidence.

## Known-asset staging guard

The release workflow checks the built `redalert2/dist` before uploading the
frontend using `python3 scripts/check-release-assets.py redalert2/dist` from
the repository root. The check rejects known extracted string-table names,
`.mix` files, local bundle directories and symlinks; missing input is an error.
It is deliberately a **narrow denylist**, not a comprehensive asset, copyright,
license, or final-package scanner. Passing it does not authorize distribution.
Run it on local staged frontend copies too, including after `--no-web`; inspect
final APKs, native bundles and other artifacts separately.

### Retail string tables are removed from the build

`scripts/prepare-gameres.ts` extracts Westwood's English string tables
(`general.csf`, `generalmd.csf`) from the player's own installation into
`redalert2/public/`. Vite copies everything in `public/` into `dist/`, so a
local build would otherwise embed them in the distributable.

The `strip-retail-string-tables` Vite plugin removes them from the build
output, so a release artifact never contains retail-derived strings. The
committed JSON locale under `redalert2/public/res/locale/` supplies the
pre-import UI text instead, and the `LocaleCoverage` test keeps it complete.
Because of this, the iOS build no longer requires the local CSF files: it
warns when they are absent instead of failing, and a clean checkout can
produce a release build.

## Release contract check

`scripts/simulate-release.sh` mirrors the release workflow's own preconditions
so that a mismatch is caught before a release job fails. It checks that:

- the version in `redalert2/src-tauri/tauri.conf.json` agrees with
  `redalert2/src-tauri/Cargo.toml` and `redalert2/src/version.ts`;
- the tag scheme accepts that version, and the exact-source release policy
  rejects mismatched or ambiguous live tags using local Git refs and mocked
  GitHub commands;
- the artifact names the checksum job requires are the ones the packaging
  jobs produce;
- every CI artifact upload matches the download pattern the checksum and
  publish jobs glob;
- the packaging jobs locate the Rust binary at its current name;
- the frontend production build succeeds and still passes the asset guard.

It runs in CI as the `ci / release-contract` job.

## Maintainer prerequisites

- Permission to run GitHub Actions and, for publication, permission to create
  or update a GitHub Release.
- A source ref whose `redalert2/src-tauri/tauri.conf.json` version is the
  intended release version. That file is the version source of truth; keep
  `redalert2/src-tauri/Cargo.toml`, `redalert2/src/version.ts`,
  `redalert2/package.json`, the Android `versionName` fallback and the iOS
  `CFBundleShortVersionString` aligned with it.
- For publication with production signatures, the complete platform signing secret set below.
  Store secrets in GitHub Actions; never put certificate material or passwords
  in the repository or workflow inputs.

The workflow uses Bun 1.3.10, Rust stable, and platform build dependencies
declared in the workflow. It runs the complete `bun test` suite,
`bun run typecheck:entry`, and `bun run build` before packaging. Platform
jobs consume that validated frontend artifact rather than rebuilding it.

## Run modes

### Validation build

Use **Actions → Build Open RTS Engine all platforms → Run workflow**. Select the
source branch, tag, or SHA in `source_ref` and leave
**Publish/update a GitHub Release** disabled. This produces downloadable CI
artifacts but does not publish a GitHub Release.

### Published release

Either push a tag named `engine-v<version>` or `ra2-v<version>` that exactly
matches `tauri.conf.json`, or manually dispatch the workflow with publishing
enabled. A manual publish uses `engine-v<version>` as its release tag. Versions
containing a prerelease suffix (for example `-beta.1`) are marked as
prereleases; the manual prerelease input applies to non-prerelease versions.
The publish path requires the live tag to dereference to the exact resolved
build commit (including annotated tags). If the version's tag already points to
an older or different commit, publication fails before release edits or asset
uploads; advance the engine version for a new source, rather than retagging an
existing release. A same-source rerun may update that release. A missing tag
can be created at the exact source only when no release record already uses it.
The workflow preflights the tag before packaging and rechecks it at release
creation/edit/upload, serializes publication jobs, and verifies the downloaded
asset set against the SHA-256 manifest before writing. The write-access
publisher runs the policy from the workflow-definition commit rather than
executing a caller-selected build checkout.

Do not move or delete release tags concurrently with publication: live checks
reduce the race window but are not a remote transaction against unrelated
maintainer edits. A nonpublishing validation build can reuse a version for
testing without making a tag or release change.

Do not start a publication run until the version, signing credentials, and
release notes/asset naming have been reviewed. A validation build is the safe
path for packaging checks without release publication.

## Signing configuration

When release signing secrets are absent, the Android APK is signed with a
temporary development keystore generated during the workflow, macOS uses
ad-hoc signing, and Windows artifacts are unsigned. These outputs are not
suitable for the production update/signing line. A validation build can also
exercise configured production-signing tools, without publishing.

All secrets for a platform are required together; a partial set always fails.
Manual publication without the full set requires the explicit
`allow_unsigned` option, while tag-triggered publication allows development
builds. The documented secret names are:

| Platform | GitHub Actions secrets |
| --- | --- |
| Android | `ANDROID_RELEASE_KEYSTORE_BASE64`, `ANDROID_RELEASE_KEYSTORE_PASSWORD`, `ANDROID_RELEASE_KEY_ALIAS`, `ANDROID_RELEASE_KEY_PASSWORD` |
| Windows | `WINDOWS_SIGNING_CERTIFICATE_BASE64`, `WINDOWS_SIGNING_CERTIFICATE_PASSWORD` |
| macOS | `MACOS_SIGNING_CERTIFICATE_BASE64`, `MACOS_SIGNING_CERTIFICATE_PASSWORD`, `MACOS_SIGNING_IDENTITY` |

The macOS certificate is expected to be a Developer ID Application
certificate exported as PKCS#12. The Windows certificate must support
Authenticode signing with `signtool.exe`. The workflow does not notarize
macOS artifacts. Signing verification is platform-specific: the APK signature
is checked, Windows Authenticode is checked in production mode, and Mac app
code signatures are checked with the expected Developer ID authority in
production mode. Linux package signatures and macOS notarization are not
established. The release notes do not infer a production signature from
secret presence or claim every artifact is signed. Check the actual platform
verification results; checksums establish byte integrity, not publisher identity.

## Output contract

The checksum job requires these eleven package/binary artifacts and publishes
`SHA256SUMS.txt` as a twelfth file:

| Platform | Artifact |
| --- | --- |
| Android | APK |
| Windows x64 | Portable EXE and NSIS setup EXE |
| Linux x64 | AppImage, DEB, RPM, and portable `.tar.gz` |
| macOS Apple Silicon | ARM64 DMG and `.app.zip` |
| macOS Intel | x86_64 DMG and `.app.zip` |
| All | `SHA256SUMS.txt` |

Artifact names include the release version and platform/architecture. The
development Android APK also includes `DEVELOPMENT` and the workflow run
number in its filename. The checksum step fails on a missing, empty, or
unexpected package file before creating the manifest.

## Review evidence and limits

Before sharing a validation build or publishing, retain:

1. The Actions run URL and source commit SHA.
2. Successful `validate`, platform build, and checksum jobs.
3. The downloaded artifact list and `SHA256SUMS.txt`.
4. For publication, the release page and confirmation that the expected
   versioned assets are attached.
5. For signing review, the workflow's platform verification results.

CI verifies package presence and selected format, architecture, alignment, or
signature properties. It does not install and launch every artifact on a
clean end-user machine, certify gameplay, or establish full content
compatibility. In particular, the Windows WebView2 runtime remains a target
machine prerequisite.

## Follow-up ownership

| Owner role | Gap | Done condition |
| --- | --- | --- |
| Release engineering / macOS distribution | macOS code signing is present for published builds, but notarization is not implemented. | Add a reviewed notarization/notary-stapling path and validate Gatekeeper behavior before claiming notarized distribution. |
| Platform QA | Packaging checks are not end-to-end install/launch smoke tests across clean operating systems. | Define a supported OS/architecture matrix and attach install-launch evidence for each supported installer/package. |
| Release maintainer | Branding, version, and package names must remain aligned across repository documentation and workflow outputs. | Review the identity notes in [`TauriBeta.md`](TauriBeta.md) before the next published release. |
