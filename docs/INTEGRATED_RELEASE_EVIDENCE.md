# Release candidate evidence: base game, expansions and mods

**Decision, 24 December 2026: integration candidate, not a finished Mac game or a public release.** The engine renders player-supplied files. The setup screen is not a bundled copy of RA2 or Yuri's Revenge; the original game files and any mod data must come from the player. Importing an archive, rendering its art, winning a scenario and interoperating online are separate milestones.

## What was combined

| Component | Exact input commit |
| --- | --- |
| Campaign choices, timed objectives and cold saves | [5f341fd](https://github.com/StillM8/RedAlert2-Engine/commit/5f341fdb935f05e333574bef17aef540eb6a4675) |
| Loose theater art, sparse terrain and anchored overlays | [c401fbd](https://github.com/StillM8/RedAlert2-Engine/commit/c401fbd009af1639305f9f58d2e4e4c309ccf1be) |
| Installer dialog input, responsive sizing and keyboard navigation | [6839653](https://github.com/StillM8/RedAlert2-Engine/commit/68396531539730468f4c18be7bdd5d7ecd980903) |

The first three histories were previously [integrated together](https://github.com/StillM8/RedAlert2-Engine/commit/0431f7d1b00365f8882ba38c09146c3931ae4a63). This checkpoint retains those histories and adds the following two; it is neither a tag nor a release.

| Additional component | Exact input commit |
| --- | --- |
| Local CnCNet launch comparison, replay parity and YRRP v1 setup inspector | [1743b50](https://github.com/StillM8/RedAlert2-Engine/commit/1743b5019af228dcd881234c85ac4f5a146bb186) |
| Apple Silicon candidate build, installed-copy launch check and release evidence contracts | [0b0407e](https://github.com/StillM8/RedAlert2-Engine/commit/0b0407e594d43a677f914622a42259b62a6a0cd0) |

## Evidence matrix

| Target | Observed | Not established |
| --- | --- | --- |
| **Combined engine, cloud Chromium** | 2,347 unit/integration tests passed with 20,656 assertions across 377 files; 21 optional owned-content tests skipped, zero failed. Entry typecheck and production build passed after a clean, frozen dependency install. Nine real Chromium gates passed: six development journeys, an untouched compiled root on a plain static server, the compiled first-run UI and the compiled CnCNet inspector returning to the visible original-files chooser. The pristine root showed four setup buttons with no page errors or external requests. The frontend staging check found no *known* local game assets in `dist`. | An integrated player-ready Mac package, Safari/WebKit gameplay, licensing clearance, full performance or playthrough parity. |
| **Getting started and input** | Real first-run dialog at 320–1600 px and touch portrait/landscape: typing and a canceled picker retained the URL and did not start a download; an invalid ZIP surfaced a recoverable error; reload required a valid install. Checked the compiled build too. Real Home menu controls routed keyboard/mouse selections in a fixture. | A physical Mac file picker, a clean Mac import of a complete retail installation, or a completed match from that menu fixture. |
| **Player-supplied game art** | Seven authored folder/ZIP importer cases, using the bundled 7-Zip WASM and OPFS; all six theater suffixes survived byte-for-byte. On fresh pages the selected data-only terrain override changed actual WebGL pixels from green to blue with a red overhang. The original framebuffer returned byte-for-byte on unmount. | All tiles/theaters, depth occlusion parity, running native mod DLLs, or visual parity for an entire mission. The one-cell fixture still correctly reports a missing retail base. [Terrain gate](LOOSE_TERRAIN_GATE.md) |
| **Campaign logic and saves** | On the authored *Relay beacon*, selecting each one-shot courier at tick 23 activated a real objective. A save at tick 43 reopened in a fresh browser page; all 41 remaining ticks matched uninterrupted play. Both paths won at tick 84. The real score screen kept Hard difficulty and chose `ridge.map` or `river.map` as authored. | All retail saves or the original game's native save format. A locally triggered event that command-only catch-up consumes too early may still cause a cold load to refuse instead of silently changing the mission. [Campaign gate](RETAIL_CAMPAIGN_GATE.md) |
| **RA2, owned files (earlier checkpoint)** | Real `mp21s2.map` skirmish with AI construction/production; the engine's own save restored the same construction yard, owner, tile and 10,000 credits at tick 107, then a normal sale led to defeat and Score at tick 172. On Boot Camp, selecting its real GI enabled three follow-up objectives. | These owned assets were not available for this combined-tree run. No full Boot Camp completion, entire campaign, representative victory or all factions/maps. [Skirmish](RETAIL_SKIRMISH_GATE.md) · [Campaign](RETAIL_CAMPAIGN_GATE.md) |
| **Yuri's Revenge, owned files (earlier checkpoint)** | `xmp29u2.map` skirmish with AI production; the first Allied campaign's opening briefing/camera branch and a later reinforcement timer were observed in separate runs. | A complete YR campaign mission on this build, a mid-production save/cold resume on Mac, and parity for every YR mission. |
| **Mental Omega 3.3.6, owned data (earlier checkpoint)** | The patch-97 *Red Dawn Rising* mission showed its own briefing at tick 16 and remained active at tick 250 with all four protected structures alive, 2,703 objects and no false loss. | A completed mod mission, general Ares/Phobos parity, all versions or native extensions. An authored Ares-style engineer/lobby acceptance test is separate from this named-mod evidence. [Scoped evidence](DROP_IN_COMPATIBILITY.md) |
| **Reborn Community 1.0.31** | No exact installation available in the checked collection. No pass claimed. | Import, original mod artwork, a mod-specific playable unit and a real match outcome are still required. [Versioned acceptance procedure](DROP_IN_COMPATIBILITY.md#exact-reborn-gate-not-yet-run) |
| **CnCNet / multiplayer** | Direct lockstep and serialized replay both matched an independently written oracle across 305 frames, including the turn-300 checkpoint. The built web game's local inspector checks original-map bytes, seed, players and the generated map embedded in native-format YRRP setups. The client distinguishes matching and changed setups; these recordings and launches are authored fixtures, not captured stock-client sessions. [Replay gate](CnCNetReplayParity.md) · [Native recording scope](CnCNetNativeRecordings.md) | Public CnCNet interoperability, native replay command/simulation parity, mixed original-client lockstep and a private stock-client match remain unverified. No public gaming service was contacted. |
| **Mac handoff** | The [separate native ARM64 job on 0b0407e](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51336468426) built an ad-hoc DMG, mounted it, copied the app, ejected the image and observed the installed copy open a window. The merged source passes the seven Mac evidence-contract tests; its candidate job checks out its own exact commit on a public standard ARM64 runner. [Player release checklist](MACOS_ARM64_PLAYER_RELEASE.md) | A window is not a rendered match. The earlier receipt does not cover a different source or binary. No final Developer ID signing/notarization, ordinary clean-install player acceptance or original-game playthrough on that Mac has been established. No distribution. |

## Rerun this checkpoint

From the repository root, with Bun, Node, Python 3, curl and Playwright Chromium available:

```sh
(cd redalert2 && bun install --frozen-lockfile)
bash scripts/check-integrated-engine.sh
```

With an existing Chromium, set `RA2_CHROMIUM` to its executable. The optional `RA2_QUALIFY_PORT` and `RA2_QUALIFY_PREVIEW_PORT` must be different free loopback ports. The command neither downloads game content nor starts a public match; its browser inputs are redistributable fixtures. It runs the full test suite, independent replay oracle, Mac release-contract tests, entry typecheck, production build, narrow staging check, six local development browser gates (setup, menu, folder/ZIP import, mod terrain, engineer lobby and branching campaign), then first-run and the local CnCNet inspector against the compiled preview. The inspector tests the actual `/?tool=cncnet` entry and return to the regular game entry, with both opt-in directory reads stubbed locally. A separate Python static-server check opens the exact compiled root in a pristine Chromium profile with no browser routes, injected scripts or picker substitutions. It verifies the served HTML against disk and requires the visible original-files chooser rather than a blank body. During these offline fixtures the development server disables Vite's optional browser-to-terminal console forwarding. Otherwise its intercepted hot-reload socket can retransmit its own connection error in a loop; Chromium page-error assertions and the local-only request checks stay active. Normal development and production behavior are unchanged. The command prints the temporary log location. Existing owned-content tests are opt-in where the player has a suitable installation; report any skips rather than treating them as passes.

## Before a nontechnical Mac player gets a build

1. Verify the intended macOS architecture/version and artifact; open it from a clean user account using the normal macOS security flow. Record signing/notarization and Gatekeeper observations for the actual file.
2. On that Mac, use the native picker to import the player's own installation. Cold-start offline afterward. Check the game's own palette, terrain, unit sprites/models and sound in a real match rather than a menu frame.
3. Play a representative skirmish to an outcome, save midgame, quit, reopen and resume. Complete a scripted campaign mission. Repeat relevant gates with YR when claiming expansion support.
4. Claim a particular mod only after that exact release draws its own art, runs a mod-specific mechanic and reaches its own outcome. Only claim network compatibility once the separate controlled multiplayer milestone passes.
