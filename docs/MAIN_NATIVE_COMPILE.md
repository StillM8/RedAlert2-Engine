# Main cross-platform compile/package checks

The nonpublishing main workflow runs for each push's head SHA on standard
GitHub-hosted runners. If multiple commits arrive in a single push, the head
is the tested revision; GitHub does not emit a separate push for the preceding
commits. There is no path filter and no shared ref-level concurrency group
that can replace a pending main compile. The existing CI, asset-free smoke,
beta Mac gate and manual/tag release workflow are separate and unchanged.

| Job | Generated locally | Verification |
| --- | --- | --- |
| Web / Ubuntu 22.04 | Production frontend | Exact source, locked dependencies, engine-only staging guard, index and tree digest |
| Windows / windows-2025 | x64 portable EXE, NSIS setup EXE | Portable PE x64 identity, exactly one installer, nonempty files and SHA-256 |
| Linux / Ubuntu 22.04 | x64 ELF, AppImage, DEB, RPM | ELF and AppImage architecture, DEB/RPM container queries, outputs and hashes |
| Apple Silicon / macos-15-intel | Cross-compiled arm64 .app and DMG, ad-hoc signature | Confirmed Intel build host and exact arm64 Mach-O architecture, exact embedded source commit, local codesign validation, application tree and DMG hashes; no Apple Silicon execution |
| Intel Mac / macos-15-intel | x86_64 .app and DMG, ad-hoc signature | Native host and exact Mach-O architecture, exact embedded source commit, local codesign validation, application tree and DMG hashes |
| Android / Ubuntu 22.04 | Developer/debug APK | SDK build, debug signature and alignment, archive CRC, expected engine payload and local-content guard |
| iOS / macos-15-intel | Unsigned universal simulator .app (arm64 and x86_64) | Intel host, explicit simulator SDK/architecture build, both exact executable slices via lipo, simulator platform identity, binary/engine payload and application tree digest; no simulator execution |

All jobs build the frontend independently on their own runner. They check
out the exact push SHA without persisting GitHub credentials, use a
read-only contents token, pass the Cargo lock to the actual native builds, and run the existing release-assets guard before
platform staging. No built packages or native binaries are uploaded by this
workflow. A job summary records output types, sizes and hashes only. The
existing separate CI web handoff is not changed by this workflow.

This is a compile-and-package checkpoint, not a public installer or signing
pipeline. No publishing, tag creation, deploy, signing certificates, signing
secrets, owner assets or native gameplay are part of the new workflow.
Android uses the developer debug application identity; it is not a
production update. The iOS simulator app is **not a device-installable IPA**.
Production Windows/macOS signing and notarization, iOS device provisioning,
and distribution require separately approved prerequisites and provenance
review. The frontend and archive guards detect known local content; they are
not third-party license clearance.

Only public-repository jobs run here, to avoid consuming paid minutes if
repository visibility changes. Standard hosted runner labels, including
macos-15 (ARM64) and macos-15-intel (Intel), are documented in
[GitHub-hosted runners reference](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).
The existing actionlint runner-label configuration supports the Intel label.
The five non-ARM jobs built on main, but both standard ARM-host jobs failed
to acquire a runner twice before executing a step. The compile-only workaround
uses the previous release workflow's Intel-hosted Apple Silicon cross target.
It retains the arm64 binary requirement and does not count as a native Apple
Silicon launch. The separate beta native Mac candidate remains unchanged.

The [Intel macOS 15 runner image](https://github.com/actions/runner-images/blob/main/images/macos/macos-15-Readme.md)
documents Xcode 16.4 and the iOS 18.5 Simulator SDK. The simulator job uses
that installed toolchain, requests arm64 and x86_64 with active-architecture-only
disabled, then rejects any result not containing both simulator slices.
[Apple's Xcode build settings](https://developer.apple.com/documentation/xcode/build-settings-reference)
and [simulator binary guidance](https://developer.apple.com/documentation/xcode/creating-a-multiplatform-binary-framework-bundle)
describe the architecture settings and simulator-specific slices. This target
contains Swift source and system frameworks, not a dependency on a device-only
or single-architecture prebuilt framework. No simulator runtime download,
device signing or auto fallback/retry is added. A changed toolchain, missing
slice or build failure is a failed qualification; actual hosted logs must
confirm the proposed cross-compilation.

The rollout is: merge reviewed workflow to main, observe all seven
platform results for the exact commit, fix actual build failures on a safe
development branch, then requalify. Do not distribute unsigned or ad-hoc
packages merely because this compile pipeline is green.
