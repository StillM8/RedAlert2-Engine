# Apple Silicon: candidate is not ready-to-play

A compiled arm64 app or a passing Chromium run is not a release for a player. The old all-platform workflow builds arm64 on an **Intel** Mac; a complete packaging job does not show that it opened, rendered a match, or handled input on Apple Silicon. The version at this checkpoint is **0.1.0-beta.14**. Do not distribute a beta, CI artifact, or this implementation branch as a finished player build.

## What runs where

* The standard public-repository `macos-15` job in [the candidate workflow](../.github/workflows/macos-arm64-candidate.yml) runs on a native arm64 VM, checks the host, source revision, frozen web install, tests/typecheck/build, known bundled asset paths and the real Rust folder-copy path (invented bytes; not a retail game). It builds from the shared Tauri shell, stamps the source commit/release version in Info.plist before signing, and makes a local ad-hoc DMG. Nothing is published. Avoid paid/larger runners or enabling CI on a private fork without separate approval. [GitHub runner architecture and pricing](https://docs.github.com/en/actions/reference/runners/github-hosted-runners).
* On macOS, the verifier checks the exact named DMG hash, verifies and mounts it read-only, copies the application out using `ditto`, ejects it, and verifies bundle ID, stamped revision/version, signature and arm64 slice. LaunchServices must start **that installed copy**, as ARM64, with a visible normal game window for five seconds, and quit normally. A headless/no-window session is a **failure**, not a skip. It uses the QA account's own application profile; run in an unused test account/VM, never someone’s live game profile. No quarantine changes or Gatekeeper exceptions. This smoke gate is explicitly **not** a test of rendered pixels, controls, actual gameplay or distribution trust.
* `smoke` permits an ad-hoc/beta candidate. A new private JSON receipt is emitted on success; a missing/pending/skipped native job means not verified. The candidate job uploads no binaries or original assets. It must not be used as a public release link.
* The usual release workflow also stamps the revision in future Mac bundles. Stamping is not signing or notarization. Later build the final clean, stable-version DMG with the release owner’s existing Developer ID signing setup; separately have the release owner sign/notarize/staple the final distribution as required by [Apple](https://developer.apple.com/documentation/security/notarizing-macos-software-before-distribution) and [Tauri](https://v2.tauri.app/distribute/sign/macos/). None of those external submissions are made by this gate. Do not reuse receipts across a changed DMG or a re-sign/re-staple.

## Bringing your own Windows game files to the Mac

The engine does not include either game. If your existing installation is on a Windows PC, locate the installed Red Alert 2 / Yuri’s Revenge folder there (Steam: **Library → the installed game → Manage → Browse local files**). For disc or other licensed editions use the installed data directory, not the installer, shortcut or Windows executable alone. Copy the full folder with its original names and subdirectories to your own USB drive or private local-network share. Copy it from there to a folder on your Mac. Keep a clean unmodded original; import mods separately from copies so the base remains identifiable. Do not upload retail files to this repo or attach them to a public release. An account without an installed, importable copy of the original game cannot use it as a drop-in replacement.

Launch the Mac app and choose the local folder at its game-data prompt. Select the directory containing the original .mix archives, not an individual file. RA2 and Yuri’s Revenge have different data requirements: importing the base game alone is **not** proof the expansion can run. Incomplete selection should leave a working earlier import intact. This is a maintainer acceptance route until real owned installs have passed; there is no expectation that a player troubleshoot a beta.

## Private acceptance on the final artifact

Test on a real supported Apple Silicon Mac with a fresh, non-developer user. Get the DMG from its intended, unexpired public distribution link using ordinary download/quarantine. Verify its SHA-256 against the release checksum. Install by dragging to Applications, eject, then launch normally, with no shell commands or security overrides. Use your **own licensed local installations** for both games; do not include them or send them to other players. This requires the maintainer/QA, **not** the intended player, to complete the following and record observed results:

| Check ID | Observable acceptance criterion |
|---|---|
| download_install_no_override | Same DMG downloads, installs, launches without exceptions, and launches again offline. |
| owned_ra2_import | Stock RA2 imports with the normal macOS folder picker; original terrain, units and text render after relaunch. Record edition and game patch. |
| owned_yr_import | Independently import owned Yuri's Revenge and confirm its assets/third faction; incomplete selection leaves good data intact. Record version. |
| ra2_skirmish_outcome | Build, produce, move, attack and finish a real stock RA2 match with a legitimate victory/defeat screen. Record map, faction and outcome. |
| yr_skirmish_outcome | Complete a separate stock YR match; see original art, real input and AI. Record map, faction and outcome. |
| campaign_progression | Verify intended campaign content, genuine objectives, progression, victory/defeat and scripted transitions in both titles. Record missions, endings and exclusions; do not claim all campaigns from their openings. |
| cold_save_resume | In each game, save with production underway, quit, relaunch, load and finish; state/progress must survive. |
| input_audio_fullscreen | Test click/drag, keyboard, hotkeys, right click, scrolling, speech/music/SFX, resize, Retina scale, fullscreen and focus/return on the target Mac. |
| stable_session | At least one uninterrupted normal-length match/session with no crash, freezes or unplayable frame pacing. Record duration, device, viewport and observed frame behavior. |
| switch_profiles | Switch RA2/YR and installed supported mods through the normal menu; no leaked rules, art or lost saves. Record named mod versions; do not generalize to untested releases. |
| upgrade_preserves_saves | On a separate profile with real saved progress, replacing the old app with the final build preserves saves/imports. |
| asset_distribution_review | Review final package and actual build inputs for private data/licensed assets, confirm all redistributable payloads and notices. The staging-path denylist alone is not legal clearance. |
| advertised_features_review | For every advertised feature/version (including campaigns, mods and any advertised stock CnCNet crossplay), link specific evidence, record exclusions and close known blockers. An offline replay match is **not** online stock crossplay. |

Use a private file with schema number 1, fields `source_sha`, `dmg_sha256`, `version`, `architecture` ("arm64"), `tester`, `mac_model`, `macos_version`, `test_date`, `open_release_blockers` (list), and `checks` (object with every ID above mapped to `{"result":"passed","observed":"specific result and private evidence reference"}`). Missing, skipped or mismatched evidence blocks the distribution check. Never commit original game files, playthrough recordings containing unlicensed content, personal contact information, signing credentials or private evidence. A JSON attestation checks completeness and artifact identity, **not** the truth of someone's assertions: the release owner must inspect the actual evidence.

Use a separate unused Mac QA account for the final technical check (the manual upgrade check runs on another profile). Run in a trusted checkout matching the candidate SHA:

```sh
python3 scripts/macos-arm64-gate.py --mode distribution \
  --source-sha "$SOURCE_SHA" --dmg "$FINAL_DMG" \
  --expected-sha256 "$VERIFIED_DMG_SHA256" --team-id "$EXPECTED_TEAM_ID" \
  --acceptance "$PRIVATE_PLAYTHROUGH_JSON" --receipt "$NEW_PRIVATE_RECEIPT"
```

Distribution mode additionally rejects prerelease versions, requires the expected Developer ID team, an accepted Gatekeeper assessment for the DMG and installed app, and a valid stapled DMG. Review both technical receipt and genuine player-route evidence. No publication or email is triggered by this command; only after the release owner confirms the actual final download is the *identical tested artifact* should a stable player link be considered. A real build, native launch, final distribution trust and genuine playthroughs are four separate claims.

## Optional installed-app player route (maintainers; local only)

Use this **before**, not instead of, final acceptance. There is no additional workflow or CI dispatch. [Tauri's external desktop WebDriver](https://v2.tauri.app/develop/tests/webdriver/) does not drive the unmodified macOS WKWebView. This gate uses [Apple Accessibility](https://developer.apple.com/documentation/applicationservices/axuielement) from a separate local helper. It **does not** add a WebDriver server, inspection port, test URL, storage seed, or a custom IPC command to the player build.

Use a fresh English-language Apple Silicon QA account for **each** run with the normal Apple developer tools. Use only an exact local DMG with a verified SHA-256. The QA terminal must already have Accessibility approval; no script requests/bypasses it. Do not try to fix missing permissions by disabling Gatekeeper or modifying the TCC database. Disconnect the QA machine from the network after obtaining prerequisites; choose only local files. These checks examine the installed app's own normal window and accessibility controls. They don't read credentials, unrelated windows, screenshots, field values or filenames in the open panel. An inaccessible window, unexpected result, unresolved picker or timeout **fails**, never skips or certifies.

Common invocation (Bash under the QA account; the receipt path must not exist):

```sh
base=(python3 scripts/macos-arm64-gate.py --mode smoke --source-sha "$SOURCE_SHA"
      --dmg "$LOCAL_DMG" --expected-sha256 "$VERIFIED_DMG_SHA256")
"${base[@]}" --native-route setup --receipt "$PRIVATE_QA/installed-setup.json"
```

Three separate routes, all against the **copied, ejected, signature-checked app** from the specified DMG:

* **`setup` (unattended)**. Launch that exact ARM64 process; find the rendered WebKit title and enabled **Select folder… / Select archive…** controls. Activate Select folder; identify the real macOS folder panel, cancel it and require the same functional web setup to reappear. Just seeing an empty window is not a pass.
* **`fixture` (one local picker selection)**. In a new QA account, use `--native-route fixture --receipt "$PRIVATE_QA/installed-fixture.json"`. The runner repeats the native cancel check, opens the picker again and prints the path of its own temporary, harmless directory containing only `QA-ONLY.txt`. Select exactly that folder. The app must report the missing original archives (`language.mix`, `multi.mix`, `ra2.mix`). After the error is dismissed and the app quits normally, another verified native PID must return to the original-files prompt. This tests a **rejected import**, not a playable game with invented retail files.
* **`skirmish` (maintainer plays)**. Use an unused account and an expressly authorized, local licensed game installation. Reserve a separate account/run for YR. Choose the exact English **display title** of your two-player map, not its filename. The QA operator, not the eventual recipient, does the normal player inputs. For example:

```sh
"${base[@]}" --native-route skirmish --map-title "$DISPLAYED_MAP_TITLE" \
  --expected-outcome Defeat --receipt "$PRIVATE_QA/installed-ra2-match.json"
```

Follow the terminal prompts. Select the local game folder normally, wait at Home, select the requested map and start a 1v1 Short Game with an AI opponent. Deploy the MCV, move a unit, note the yard, position and credits, then open the pause menu. The observer activates the actual **Save Game** control and waits for **Game saved**. It selects **Abort Mission → Quit**, verifies **Match abandoned** on the same map, then quits the application normally and launches the same installed bytes in another process. This stops a background auto-resume from masquerading as a manual load. It opens **Load Game**, rejects ambiguous or unrelated saves, checks the exact `[SAVE] <map> - <n>min` label, and loads that slot. The operator must compare restored units, position and funds. Open the pause menu again. The probe resumes play; sell your last yard through the HUD for a short actual defeat (or play to a real win with `--expected-outcome Victory`). The observed score must contain the chosen outcome, matching map, Kills and Losses. A quit confirmation, an abandoned match, new lobby or different score isn't a substitute. Record map/side, inputs, imported edition, before/after details, and any defects in the private acceptance file.

The route receipt binds the observations and native PIDs to the DMG SHA-256 and stamped source/version. It cannot see motion inside the canvas, verify exact simulation hashes, prove all campaign missions, validate the provenance of the game files, or establish stock multiplayer parity. Do not claim those from matching visible labels. A native authored **full match without any original data** is not available at this point: the redistributable authored fixtures test engine components, not a complete bootable original-file install. Do not package fake MIX archives or game assets to make that test appear green.

Local reproducibility checks from Linux (no claim of macOS execution):

```sh
python3 -m unittest discover -s scripts/tests -p 'test_mac*py' -v
cd redalert2
bun run build
bun scripts/qualify-clean-boot.ts
bun scripts/qualify-clean-boot.ts --directory-fallback
bun scripts/qualify-clean-boot.ts --desktop-bridge-error
```

The first Chromium case observes the compiled entry point's accessible controls. The second runs Chromium with the OS directory API disabled (no application mock) and selects an authored, incomplete folder using its real directory input, checks the reported missing original, and verifies recovery after a reload. The third checks that a Rust string rejection is actually shown to the player, with only desktop IPC stubbed. None of these browser cases exercises an Apple picker or signs/notarizes a DMG; the native routes need to be run on Apple Silicon.
