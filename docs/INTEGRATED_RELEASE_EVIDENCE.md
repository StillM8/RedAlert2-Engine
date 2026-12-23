# Release candidate evidence: base game, expansions and mods

**Decision, 23 December 2026: integration candidate, not a finished Mac game or a public release.** The engine renders player-supplied files. The setup screen is not a bundled copy of RA2 or Yuri's Revenge; the original game files and any mod data must come from the player. Importing an archive, rendering its art, winning a scenario and interoperating online are separate milestones.

## What was combined

| Component | Exact input commit |
| --- | --- |
| Campaign choices, timed objectives and cold saves | [5f341fd](https://github.com/StillM8/RedAlert2-Engine/commit/5f341fdb935f05e333574bef17aef540eb6a4675) |
| Loose theater art, sparse terrain and anchored overlays | [c401fbd](https://github.com/StillM8/RedAlert2-Engine/commit/c401fbd009af1639305f9f58d2e4e4c309ccf1be) |
| Installer dialog input, responsive sizing and keyboard navigation | [6839653](https://github.com/StillM8/RedAlert2-Engine/commit/68396531539730468f4c18be7bdd5d7ecd980903) |

The three histories were merged without replacing one branch with another. This checkpoint includes neither a newer CnCNet checkpoint nor a separate macOS packaging change.

## Evidence matrix

| Target | Observed | Not established |
| --- | --- | --- |
| **Combined engine, cloud Chromium** | 2,316 unit/integration tests passed; 21 optional owned-content tests skipped. Entry typecheck and production build passed. Eight browser gates passed: the six development journeys below, the compiled game's full first-run UI, and a separate untouched load of the compiled root on a plain static server. The frontend staging check found no *known* local game assets in `dist`. | A Mac package, Safari/WebKit behavior, licensing clearance, full performance or playthrough parity. |
| **Getting started and input** | Real first-run dialog at 320–1600 px and touch portrait/landscape: typing and a canceled picker retained the URL and did not start a download; an invalid ZIP surfaced a recoverable error; reload required a valid install. Checked the compiled build too. Real Home menu controls routed keyboard/mouse selections in a fixture. | A physical Mac file picker, a clean Mac import of a complete retail installation, or a completed match from that menu fixture. |
| **Player-supplied game art** | Seven authored folder/ZIP importer cases, using the bundled 7-Zip WASM and OPFS; all six theater suffixes survived byte-for-byte. On fresh pages the selected data-only terrain override changed actual WebGL pixels from green to blue with a red overhang. The original framebuffer returned byte-for-byte on unmount. | All tiles/theaters, depth occlusion parity, running native mod DLLs, or visual parity for an entire mission. The one-cell fixture still correctly reports a missing retail base. [Terrain gate](LOOSE_TERRAIN_GATE.md) |
| **Campaign logic and saves** | On the authored *Relay beacon*, selecting each one-shot courier at tick 23 activated a real objective. A save at tick 43 reopened in a fresh browser page; all 41 remaining ticks matched uninterrupted play. Both paths won at tick 84. The real score screen kept Hard difficulty and chose `ridge.map` or `river.map` as authored. | All retail saves or the original game's native save format. A locally triggered event that command-only catch-up consumes too early may still cause a cold load to refuse instead of silently changing the mission. [Campaign gate](RETAIL_CAMPAIGN_GATE.md) |
| **RA2, owned files (earlier checkpoint)** | Real `mp21s2.map` skirmish with AI construction/production; the engine's own save restored the same construction yard, owner, tile and 10,000 credits at tick 107, then a normal sale led to defeat and Score at tick 172. On Boot Camp, selecting its real GI enabled three follow-up objectives. | These owned assets were not available for this combined-tree run. No full Boot Camp completion, entire campaign, representative victory or all factions/maps. [Skirmish](RETAIL_SKIRMISH_GATE.md) · [Campaign](RETAIL_CAMPAIGN_GATE.md) |
| **Yuri's Revenge, owned files (earlier checkpoint)** | `xmp29u2.map` skirmish with AI production; the first Allied campaign's opening briefing/camera branch and a later reinforcement timer were observed in separate runs. | A complete YR campaign mission on this build, a mid-production save/cold resume on Mac, and parity for every YR mission. |
| **Mental Omega 3.3.6, owned data (earlier checkpoint)** | The patch-97 *Red Dawn Rising* mission showed its own briefing at tick 16 and remained active at tick 250 with all four protected structures alive, 2,703 objects and no false loss. | A completed mod mission, general Ares/Phobos parity, all versions or native extensions. An authored Ares-style engineer/lobby acceptance test is separate from this named-mod evidence. [Scoped evidence](DROP_IN_COMPATIBILITY.md) |
| **Reborn Community 1.0.31** | No exact installation available in the checked collection. No pass claimed. | Import, original mod artwork, a mod-specific playable unit and a real match outcome are still required. [Versioned acceptance procedure](DROP_IN_COMPATIBILITY.md#exact-reborn-gate-not-yet-run) |
| **CnCNet / multiplayer** | The lobby form fixture checks a host/guest setting without a live service. | Public CnCNet interoperability, original-client lockstep and a match with a friend are **not** proven by this integration. No public service was contacted for the playtests. |
| **Mac handoff** | The same frontend builds on the cloud and its production setup flow was tested in Chromium. | No install-and-play result on a clean Mac, signed/notarized/stapled release or packaged end-to-end WebKit run is established here. Do not send this branch as a finished game. |

## Rerun this checkpoint

From the repository root, with Bun, Node, Python 3, curl and Playwright Chromium available:

```sh
(cd redalert2 && bun install --frozen-lockfile)
bash scripts/check-integrated-engine.sh
```

With an existing Chromium, set `RA2_CHROMIUM` to its executable. The optional `RA2_QUALIFY_PORT` and `RA2_QUALIFY_PREVIEW_PORT` must be different free loopback ports. The command neither downloads game content nor starts a public match; its browser inputs are redistributable fixtures. It runs the full test suite, entry typecheck, production build, narrow staging check, six local development browser gates (setup, menu, folder/ZIP import, mod terrain, engineer lobby and branching campaign), then first-run against the compiled preview. A separate Python static-server check opens the exact compiled root in a pristine Chromium profile with no browser routes, injected scripts or picker substitutions. It verifies the served HTML against disk and requires the visible original-files chooser rather than a blank body. The command prints the temporary log location. Existing owned-content tests are opt-in where the player has a suitable installation; report any skips rather than treating them as passes.

## Before a nontechnical Mac player gets a build

1. Verify the intended macOS architecture/version and artifact; open it from a clean user account using the normal macOS security flow. Record signing/notarization and Gatekeeper observations for the actual file.
2. On that Mac, use the native picker to import the player's own installation. Cold-start offline afterward. Check the game's own palette, terrain, unit sprites/models and sound in a real match rather than a menu frame.
3. Play a representative skirmish to an outcome, save midgame, quit, reopen and resume. Complete a scripted campaign mission. Repeat relevant gates with YR when claiming expansion support.
4. Claim a particular mod only after that exact release draws its own art, runs a mod-specific mechanic and reaches its own outcome. Only claim network compatibility once the separate controlled multiplayer milestone passes.
