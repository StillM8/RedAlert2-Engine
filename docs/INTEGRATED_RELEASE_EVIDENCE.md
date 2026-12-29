# Release candidate evidence: base game, expansions and mods

**Decision, 24 December 2026: integration candidate, not a finished Mac game or a public release.** The engine renders player-supplied files. The setup screen is not a bundled copy of RA2 or Yuri's Revenge; the original game files and any mod data must come from the player. Importing an archive, rendering its art, winning a scenario and interoperating online are separate milestones.

## What was combined

| Component | Exact input commit |
| --- | --- |
| Campaign choices, timed objectives and cold saves | [5f341fd](https://github.com/StillM8/RedAlert2-Engine/commit/5f341fdb935f05e333574bef17aef540eb6a4675) |
| Loose theater art, sparse terrain and anchored overlays | [c401fbd](https://github.com/StillM8/RedAlert2-Engine/commit/c401fbd009af1639305f9f58d2e4e4c309ccf1be) |
| Installer dialog input, responsive sizing and keyboard navigation | [6839653](https://github.com/StillM8/RedAlert2-Engine/commit/68396531539730468f4c18be7bdd5d7ecd980903) |

The first three histories were previously [integrated together](https://github.com/StillM8/RedAlert2-Engine/commit/0431f7d1b00365f8882ba38c09146c3931ae4a63). The [network and Mac integration checkpoint](https://github.com/StillM8/RedAlert2-Engine/commit/d1e4c88931d3d09f66f77ecca75984e02fe233a0) retained those histories. The beta development branch carries these inputs and the three following independent changes. No release is published by updating beta. The generic CI's one-day frontend build handoff is checked for known local game assets in that same job. The native Mac job publishes nothing.

| Additional component | Exact input commit |
| --- | --- |
| Local CnCNet launch comparison, replay parity and YRRP v1 setup inspector | [1743b50](https://github.com/StillM8/RedAlert2-Engine/commit/1743b5019af228dcd881234c85ac4f5a146bb186) |
| Apple Silicon candidate build, installed-copy launch check and release evidence contracts | [0b0407e](https://github.com/StillM8/RedAlert2-Engine/commit/0b0407e594d43a677f914622a42259b62a6a0cd0) |
| In-match clicks, control groups and between-frame marquee selection | [08e5ca3](https://github.com/StillM8/RedAlert2-Engine/commit/08e5ca3c2cd61e760f4d047ca758b9ec0f1bc155) |
| Local native-order stream and bounded repair/sell action mapping | [87ab42e](https://github.com/StillM8/RedAlert2-Engine/commit/87ab42e76efae625515e6b5907edb229a69284bf) |
| Original-folder/ZIP loose WAV/theme imports, source precedence and jukebox | [bdff227](https://github.com/StillM8/RedAlert2-Engine/commit/bdff2274c41371b9011737fa38e2ac89d2f2290e) |

## Evidence matrix

| Target | Observed | Not established |
| --- | --- | --- |
| **Combined engine, cloud Chromium** | 2,375 unit/integration tests passed with 20,793 assertions across 381 files; 21 optional owned-content tests skipped, zero failed. Entry typecheck and production build passed after a clean, frozen dependency install. Eleven real Chromium gates passed: seven development journeys, a separate compiled in-match controls fixture, an untouched compiled root on a plain static server, the compiled first-run UI and the compiled CnCNet inspector returning to the visible original-files chooser. The pristine root showed four setup buttons with no page errors or external requests. The frontend staging check found no *known* local game assets in `dist`. | An integrated player-ready Mac package, Safari/WebKit gameplay, licensing clearance, full performance or playthrough parity. |
| **Getting started and input** | Real first-run dialog at 320–1600 px and touch portrait/landscape: typing and a canceled picker retained the URL and did not start a download; an invalid ZIP surfaced a recoverable error; reload required a valid install. Checked the compiled build too. Real Home menu controls routed keyboard/mouse selections in a fixture. | A physical Mac file picker, a clean Mac import of a complete retail installation, or a completed match from that menu fixture. |
| **In-match controls** | Four actual browser journeys from Home through campaign selection: modern click/Shift/group recall/right-click movement; classic empty selection does not issue a move; a marquee between frames selects both units; the real mission rules win at tick 84 and select the river continuation. [Controls evidence and fixture limits](BROWSER_MATCH_CONTROLS.md) | Authored visual geometry and two couriers, not a retail map or Mac controls session. |
| **Loose mod themes** | Original-folder and real 7-Zip import preserve the WAV and playlist INIs. With no converted music directory the jukebox plays 0.5 seconds from the base, 1 second after mounting an override, then 0.5 seconds after removal; Stop is checked in all three. Only authored digital silence was tested. [Theme gate](ORIGINAL_THEME_GATE.md) | Commercial soundtracks, all codecs, every packed mod and Mac audio remain unqualified. |
| **Player-supplied game art** | Seven authored folder/ZIP importer cases, using the bundled 7-Zip WASM and OPFS; all six theater suffixes survived byte-for-byte. On fresh pages the selected data-only terrain override changed actual WebGL pixels from green to blue with a red overhang. The original framebuffer returned byte-for-byte on unmount. | All tiles/theaters, depth occlusion parity, running native mod DLLs, or visual parity for an entire mission. The one-cell fixture still correctly reports a missing retail base. [Terrain gate](LOOSE_TERRAIN_GATE.md) |
| **Campaign logic and saves** | On the authored *Relay beacon*, selecting each one-shot courier at tick 23 activated a real objective. A save at tick 43 reopened in a fresh browser page; all 41 remaining ticks matched uninterrupted play. Both paths won at tick 84. The real score screen kept Hard difficulty and chose `ridge.map` or `river.map` as authored. | All retail saves or the original game's native save format. A locally triggered event that command-only catch-up consumes too early may still cause a cold load to refuse instead of silently changing the mission. [Campaign gate](RETAIL_CAMPAIGN_GATE.md) |
| **RA2, owned files (earlier checkpoint)** | Real `mp21s2.map` skirmish with AI construction/production; the engine's own save restored the same construction yard, owner, tile and 10,000 credits at tick 107, then a normal sale led to defeat and Score at tick 172. On Boot Camp, selecting its real GI enabled three follow-up objectives. | These owned assets were not available for this combined-tree run. No full Boot Camp completion, entire campaign, representative victory or all factions/maps. [Skirmish](RETAIL_SKIRMISH_GATE.md) · [Campaign](RETAIL_CAMPAIGN_GATE.md) |
| **Yuri's Revenge, owned files (earlier checkpoint)** | `xmp29u2.map` skirmish with AI production; the first Allied campaign's opening briefing/camera branch and a later reinforcement timer were observed in separate runs. | A complete YR campaign mission on this build, a mid-production save/cold resume on Mac, and parity for every YR mission. |
| **Mental Omega 3.3.6, owned data (earlier checkpoint)** | The patch-97 *Red Dawn Rising* mission showed its own briefing at tick 16 and remained active at tick 250 with all four protected structures alive, 2,703 objects and no false loss. | A completed mod mission, general Ares/Phobos parity, all versions or native extensions. An authored Ares-style engineer/lobby acceptance test is separate from this named-mod evidence. [Scoped evidence](DROP_IN_COMPATIBILITY.md) |
| **Reborn Community 1.0.31** | No exact installation available in the checked collection. No pass claimed. | Import, original mod artwork, a mod-specific playable unit and a real match outcome are still required. [Versioned acceptance procedure](DROP_IN_COMPATIBILITY.md#exact-reborn-gate-not-yet-run) |
| **CnCNet / multiplayer** | Direct lockstep and serialized replay both matched an independently written oracle across 305 frames, including the turn-300 checkpoint. The built web game's local inspector checks original-map bytes, seed, players and the generated map embedded in native-format YRRP setups. The client distinguishes matching and changed setups; these recordings and launches are authored fixtures, not captured stock-client sessions. The compiled inspector also decodes bounded original-format orders and displays specific repair/sell target IDs; converting such orders requires external identity bindings, and does not run a native replay. [Replay gate](CnCNetReplayParity.md) · [Native recording scope](CnCNetNativeRecordings.md) | Public CnCNet interoperability, native replay command/simulation parity, mixed original-client lockstep and a private stock-client match remain unverified. No public gaming service was contacted. |
| **Mac handoff** | The [separate native ARM64 job on 0b0407e](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51336468426) built an ad-hoc DMG, mounted it, copied the app, ejected the image and observed the installed copy open a window. The merged source passes the seven Mac evidence-contract tests; the candidate job is now attached to the beta development branch and checks out its own exact commit on a public standard ARM64 runner. [Player release checklist](MACOS_ARM64_PLAYER_RELEASE.md) | A window is not a rendered match. The earlier receipt does not cover a different source or binary. No final Developer ID signing/notarization, ordinary clean-install player acceptance or original-game playthrough on that Mac has been established. No distribution. |

## Rerun this checkpoint

From the repository root, with Bun, Node, Python 3, curl and Playwright Chromium available:

```sh
(cd redalert2 && bun install --frozen-lockfile)
bash scripts/check-integrated-engine.sh
```

With an existing Chromium, set `RA2_CHROMIUM` to its executable. The optional `RA2_QUALIFY_PORT` and `RA2_QUALIFY_PREVIEW_PORT` must be different free loopback ports. The command neither downloads game content nor starts a public match; its browser inputs are redistributable fixtures. It runs the full test suite, independent replay oracle, Mac release-contract tests, entry typecheck, production build, narrow staging check, a separate compiled in-match controls journey and seven local development browser gates (setup, menu, folder/ZIP import, mod terrain, engineer lobby, branching campaign and silent theme playback), then first-run and the local CnCNet inspector against the compiled preview. The inspector tests the actual `/?tool=cncnet` entry and return to the regular game entry, with both opt-in directory reads stubbed locally. A separate Python static-server check opens the exact compiled root in a pristine Chromium profile with no browser routes, injected scripts or picker substitutions. It verifies the served HTML against disk and requires the visible original-files chooser rather than a blank body. During these offline fixtures the development server disables Vite's optional browser-to-terminal console forwarding. Otherwise its intercepted hot-reload socket can retransmit its own connection error in a loop; Chromium page-error assertions and the local-only request checks stay active. Normal development and production behavior are unchanged. The command prints the temporary log location. Existing owned-content tests are opt-in where the player has a suitable installation; report any skips rather than treating them as passes.

## Before a nontechnical Mac player gets a build

1. Verify the intended macOS architecture/version and artifact; open it from a clean user account using the normal macOS security flow. Record signing/notarization and Gatekeeper observations for the actual file.
2. On that Mac, use the native picker to import the player's own installation. Cold-start offline afterward. Check the game's own palette, terrain, unit sprites/models and sound in a real match rather than a menu frame.
3. Play a representative skirmish to an outcome, save midgame, quit, reopen and resume. Complete a scripted campaign mission. Repeat relevant gates with YR when claiming expansion support.
4. Claim a particular mod only after that exact release draws its own art, runs a mod-specific mechanic and reaches its own outcome. Only claim network compatibility once the separate controlled multiplayer milestone passes.

## Later beta qualification: original tutorial, matched YR lobby and CI lifecycle

The earlier evidence table above remains a snapshot of the first integrated
candidate. Beta `23133e9` reconciled all seven historical playable-beta
qualification commits. The next checked runtime tree
`5baeadd8bb410de587daab749725f760e1ddcef5` adds original-data skirmish defaults,
scripted campaign team handoffs, and CI trigger/concurrency policy. The
cloud check on that runtime passed **2,386 tests, 21 owned-content skips,
0 failures**, 305 independent replay checkpoints, both typechecks, eleven
real Chromium gates, the seven Mac evidence contracts, the production build
and the asset staging check. A fresh asset-free Playwright smoke also passed
after the victory documentation was added.

Independently, on the owned-data runtime tree
`057f46e8104a1619ad769b9a89bb34cca788ef53`, the original Boot Camp mission
reached its authored victory after normal movement, reinforcement handoff,
bridge repair and range combat. A matched original YR skirmish cold-loaded
its actual paid production queue, finished the building, and reached the
normal defeat score screen. See [campaign evidence](RETAIL_CAMPAIGN_GATE.md)
and [matched Yuri skirmish evidence](RETAIL_SKIRMISH_GATE.md) for scope and
observed ticks. The original stock Windows battlefield was not successfully
rendered in the isolated comparison environment. This does not establish
stock-game combat/timing parity, native save interoperability, stock
multiplayer, or a complete campaign.

CI investigation distinguished actual failures from lost runner
qualifications. The older December 17 beta had one failed locale test;
its missing keys have been corrected. On
[the earlier integration CI run](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51532120685)
and [the native-order CI run](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51532428958),
eight jobs each succeeded but their iOS jobs were canceled without a
recorded failed step. Their canceled jobs' logs were not available, so the
precise runner reason is unconfirmed. The previous beta's
[native Apple Silicon run](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51533392036)
did build, mount, copy, eject and launch its installed ad-hoc app. That
receipt is specific to that earlier source and binary.

Routine pushes and PRs now target the maintained beta/main branches for
the generic and asset-free checks, while the no-upload native candidate
remains beta-only. Per-ref concurrency retains a running check;
GitHub may still replace a pending run with a newer pending run. All
existing job steps, release guards, permissions and manual/tag release
routes remain unchanged. No build or retail assets were distributed by
these qualification changes.

## Additional beta qualification: outcome UI, original menu art, mod production and recorded observations

The next combined runtime tree
`66244cf0de68670cc596abfbfdda98025e0943cf` builds on beta `a8ad68b`.
Its fully sequential cloud run passed **2,416 tests, 21 owned-content skips,
0 failures** (21,193 assertions in 387 files); 305 independent replay
frames, entry and Playwright typechecks, the built frontend and local-asset
staging check, 15 real Chromium gate invocations plus a separate
asset-free Playwright smoke, and 27 portable Python regressions (including
21 Mac release/player-route contracts). No hosted workflow or release
route changed in this increment.

- The actual score component now receives the authored outcome rather than
  inferring victory from a surviving house. In Chromium the authored
  two-courier mission cold-restored tick 43 and reached actual victory at
  tick 84 along either route. Both uninterrupted and resumed results
  displayed **Victory!**. A separate authored Lose trigger while the
  local house survived displayed **Defeat!** and Retry. A direct score
  route for a nonterminal local abort displayed **Match abandoned**.
  These score tests mount the shipping HtmlView's React component in
  an authored shell; the original-data Save/Quit/Load/Sell gate now also
  asserts the actual score labels when rerun with the player's files.
- [Original menu art scope](RETAIL_MENU_ART_GATE.md): stock YR uses a
  mounted original SHP/palette pair rather than recoloring the shared
  shell. Chromium's authored WebGL checks observed five cases, including
  route return, invalid art and non-stock/mod fallback, with unchanged
  geometry. The actual original art pixel check is still pending with
  the owned installation. No retail art is in this patch.
- [Ares production scope](ARES_PREREQUISITE_OVERRIDE_GATE.md): real
  authored simulation/action paths produced four allowed Scouts and
  rejected all five forbidden requests. The independent unchanged
  baseline failed six regression cases; the candidate passed them.
  Complete named-mod behavior, including Mental Omega and Reborn,
  is not established by these authored fixtures.
- [Native recording scope](CnCNetNativeRecordings.md): the compiled
  inspector decodes independent original-format simple-deploy events
  and house observations, with explicit object/house bindings, matching
  sampled phase, and first differing credit/defeated state or coverage
  diagnostics. The 305-frame same-engine oracle still passed. The
  authored records are not a captured stock match, a live mixed-client
  connection, or evidence of full simulation parity.
- [Mac route protocol](MACOS_ARM64_PLAYER_RELEASE.md): the portable
  contracts now cover opt-in installed-binary setup, user-selected
  original import, save/relaunch/resume and a genuine named-map score
  route. Current compiled browser tests observe an authored incomplete
  directory through the ordinary file input and a stubbed native desktop
  IPC rejection with its concrete missing-file error. These tests and
  Python contracts do not execute an Apple picker, original Mac
  gameplay, or a signed/notarized release. The previous beta's
  [generic platform CI](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51537942716),
  [browser smoke](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51537942812)
  and [native ARM64 installer-launch smoke](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51537942719)
  all completed successfully before starting this next increment.

The currently unavailable owned-data cases remain skips, not passes. Do
not promote to a player release until the real installed Apple Silicon
playthrough and distribution criteria are independently met.

## Additional beta qualification: exact mod maps and elite garrison combat

The next frozen combined runtime tree
`18b87e2c370507e07346342d2f35f78e8c053142` integrates the exact served MO
map/catalog fixes and the elite infantry occupation-weapon behavior. The
sequential cloud run passed **2,426 tests, 21 owned-content skips, 0
failures** (21,284 assertions in 388 files). All previous gates and the
two additional ones passed: 17 Chromium gate invocations plus independent
asset-free Playwright smoke, 305 independent replay frames, both
application/harness typechecks, a separate typecheck of the opt-in owned
match runner and map browser module, production build/staging, and 27
portable Python contracts. These changes do not alter hosted workflows
or release routes.

- [Exact mod maps](MO_UNIT_QUALIFICATION.md): a local Chromium fixture
  exercised the real loopback HTTP-directory reader and VFS. Both
  directory-qualified authored `Twin Arena.map` entries decoded their
  distinct selected contents; a missing path and ambiguous bare name
  were rejected. The optional acceptance runner for installed Mental
  Omega 3.3.6's Knightframe requires original unit artwork, paid factory
  production, movement, actual weapon damage, and the same AI's production
  progress. The frozen run above did not include original data; a later
  [actual installed 3.3.6 qualification](MO_UNIT_QUALIFICATION.md) on the
  Deadline8 runtime passed genuine paid Foehn buildings and Knightframe
  production, original scene-attached art, ordinary movement, an exact
  authored 50 HP hit, and opponent AI production. This does not establish
  full mod parity, native interoperability, or a physical LAN match.
- [Elite garrison weapon](ARES_ELITE_GARRISON_GATE.md): eight independent
  Chromium authored skirmishes used the real garrison/attack/damage paths.
  The selected authored rookie weapon did 20 damage and its elite
  variant 50; entry at elite rank, promotion in the garrison, case
  normalization, downgrade, evacuation, and armed/unarmed eligibility
  were covered. The untouched previous implementation failed four of
  those eight; the corrected one passed all. This is not a run of
  actual installed Knightframe or a representative named MO match.
- Previous beta's [generic CI](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51541014359)
  (including platform jobs) and [browser smoke](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51541014353)
  completed successfully. Its [native Apple Silicon candidate](https://github.com/StillM8/RedAlert2-Engine/actions/runs/51541014450)
  remained in its runner queue during this local qualification. GitHub
  recorded workflow failure at 08:14:55 UTC, approximately 15 minutes
  after creation at 07:59:53 UTC; its only smoke job was canceled with
  no recorded steps, and the canceled-job logs were unavailable.
  This is consistent with a runner allocation timeout, not an observed
  native test/code failure; GitHub did not expose the exact cancellation
  reason. No job was manually canceled or blindly rerun. The earlier
  exact `a8ad68b` installed-app smoke succeeded; that receipt is not
  transferable to a new candidate.

The actual installed MO unit/match, owned YR-art comparison, named Reborn
version, actual signed Apple Silicon gameplay and stock multiplayer
remain independent acceptance gates. No original game or mod data was
included in this source update.

## December 29 exact delivered prototype full source regression

The previous engine-only desktop rehearsal delivered on December 29 was source
commit `e23ae0ef5d381b55717b47aa35aef1623e8c8a80`, tree
`aa90ced52c8240f40785b13ac6f08779d5973fa8`. An independent full serial run
against a clean detached checkout of this exact source with locked Bun 1.3.10
completed with **6,335 passes, 21 optional owner-content skips, zero failures,
and 132,944 assertions**. All 785 distinct test files were observed once across
23 disjoint shards (22 groups of 35, final group of 15). The run used a 60-second
per-test timeout, omitted owner-content environment variables, and verified
all 51 evidence checksums after completion. The private coverage and plan
SHA-256 values are respectively
`30c7ab7ff52decfb5f467b441b1e2e14a473b602eb0ec42ca5ce0ed60b3742da` and
`d8f5fbedd0103aeb662e0ed0218fa548e15149b2bf6403fc9f6e1d3733d5b7e7`.

Three independent GitHub workflows for that exact source also succeeded:
[asset-free browser smoke](https://github.com/StillM8/RedAlert2-Engine/actions/runs/52499050766),
[standard checks](https://github.com/StillM8/RedAlert2-Engine/actions/runs/52499050732),
and [native Apple Silicon candidate, not a release](https://github.com/StillM8/RedAlert2-Engine/actions/runs/52499050789).
The exact delivered ZIP has separately verified secure local launcher,
original stock folder import and persistent restart, ordinary MCV movement
and deploy, and package-bound relay identity. The two-client original stock
movement/checkpoint acceptance used the same production runtime; the complete
authored mixed-force LAN match was also qualified independently. See the
[showcase matrix](JAN1_SHOWCASE_QUALIFICATION.md) for the precise scope and
operator prerequisites.

The evidence/test-harness changes before the terminal synchronization
correction did not alter this tested production runtime. The later correction
changed the LAN runtime, so the preceding counts are retained as a distinct
historical result rather than carried forward to the replacement package.
These counts are not a claim of full retail/Mental Omega parity, completed
original-stock multiplayer matches, actual physical-device LAN, native
gameplay or stock CnCNet interoperability. No original media or game archives
were included in the distributable package or regression suite.

## December 29 corrected prototype full source regression

The replacement engine-only rehearsal is source commit
`da2976c03cd2ff0cf22587f9bb15297459cb2ec8`, exact tree
`44a28a303c1a0a4619c96ee4b0781abf49d0cf3e`. A fresh complete serial run on a
clean detached checkout of this exact source, using locked Bun 1.3.10,
completed with **6,345 passes, 21 optional owner-content skips, zero failures,
and 133,026 assertions**. All 786 distinct tracked test files were observed
exactly once across 23 disjoint shards (22 groups of 35, final group of 16),
with no missing or duplicate files. Each test used a 60-second timeout;
owner-content environment variables were omitted. All 51 evidence checksums
were independently verified after completion, and the source identity and
tracked cleanliness were rechecked. The coverage, plan and evidence checksum
manifest SHA-256 values are respectively
`d40625e70cff2d26c0f32dbedb815dc7b0224562596b56b8d20338dcb6af3b97`,
`1a6e704fc813493da8d2879aa65a5fd8d7aef6cd1b13e0d20c5460de728f7c54` and
`dccf798bb7c714652ea278f27b8bd12738d001d9a0866470175622cf6ec9455b`.

The run includes all ten new LAN terminal barrier tests (82 assertions),
accounting for the exact difference from the separate prior `e23ae0ef`
full run above. The corrected actual-stock voluntary surrender and normal
score/return flow were qualified separately: see the
[original stock LAN terminal red/green result](OWNED_STOCK_LAN_TERMINAL_8B1A7EA4.md).
The new source-only run does not requalify older named original-content or
CI runs on different exact source identities, bundle original assets, or
establish complete game/mod parity, physical LAN, native installations or
stock CnCNet interoperability. See the
[showcase qualification](JAN1_SHOWCASE_QUALIFICATION.md) for the precise
operator scope and remaining boundaries.

## December 29 exact published Bio Reactor and fired-Weapon focused qualification

The exact subsequently published beta commit
`e1f2d489a06ebed44f1b342d2e10a9639d41f730`, tree
`27300b3e58bc32e6488203ad38745d6972d6a6bf`, was independently fetched and
matched byte-for-byte at the Git tree level to the locally validated combined
source. It includes the existing Bio Reactor `ExtraPower` correction, the
separate battery-occupant fatal casualty power update and the concrete fired
`Weapon` attribution correction. All validation below used that same combined
local source tree with Bun 1.3.10; tracked files were unchanged during the
gates. This is a focused affected-surface run, **not** a new complete source
regression or a newly delivered portable ZIP. The earlier 6,345-test full run
at `da2976c` remains independent.

Three non-overlapping focused sets completed with **166 passes, zero failures,
5,713 assertions across 26 distinct test files**, and both TypeScript entry and
e2e configurations passed:

| Set | Files | Passes | Assertions |
| --- | ---: | ---: | ---: |
| Bio Reactor authored amount, actual authored paid casualty and concrete weapon attribution, owned ordinary order/hit, urban projectile hook | 5 | 19 | 992 |
| Projectile animation/extensions, warhead parity/damage, trench traversal, owned map/source validation | 7 | 43 | 247 |
| Garrison/checkpoints, authored power/occupancy, child/ripple impacts, actual authored LAN outcome and terminal barrier, owned queue/camera | 14 | 104 | 4,474 |
| Total | 26 | 166 | 5,713 |

Seven independent Chromium 147.0.7727.0 browser gates also completed with
exit code 0 each, using original test-authored data, bounded local execution
and no external requests or uncaught page errors:

- `qualify-lan-terminal.ts`: real local WebSocket host/guest, delayed final
  turn consumption, identical committed terminal tick 16 and hash 1630350254,
  ordinary Score route and graceful transport close.
- `qualify-lan-relay-combat.ts`: real local WebSocket, two independent
  browser contexts, eight paid mixed-force deliveries, ordinary ground,
  naval and air damage/dock repair, consistent victory/defeat, 1,587 matching
  tick hashes, final hash 556294032, no external/page errors. This complete
  match uses original test-authored content, not the original stock assets.
- `qualify-npatch-bunker-penetration.ts`: all 15 authored bunker matches,
  including battery occupants and shield/attach-effect/status-only controls.
- `qualify-npatch-garrison-experience.ts`: nine actual authored firing and
  occupant-credit cases with 133 settled continuation hashes.
- `qualify-npatch-last-occupant.ts`: seven authored last-garrison-occupant
  scenarios, including 134 matching strict continuation hashes.
- `qualify-npatch-impact-airburst.ts`: 23 authored child-impact scenarios,
  including the existing concrete fired child weapon kill/experience path.
- `qualify-npatch-impact-ripple.ts`: eight authored offline F17 scenes,
  ordinary actual damage and GPU framebuffer ripple displacement.

The actual installed 3.3.6 **Epsilon** evidence is separately scoped to the
prior corrected runtime `85b19bb`: paid normal PCV→yard, reactor, barracks and
Archer, original sprite, same paid actor entering and evacuating, authored
+50/−50 owner/reactor power instead of erroneous +100/−100, and five real
ordinary scout movements. Its later strictly bounded primary-hit probe found
no eligible visible target and the overall runner did not pass; no attributed
Archer attack result or original-content victory is asserted. The earlier
Foehn Knightframe combat receipt remains distinct. The new casualty and
concrete-weapon corrections were verified with **authored** paid casualty
fixtures and these exact combined affected gates; they are not a rerun of
that installed Epsilon opening, native/client interoperability, packaged
full-game, original audio or physical-device LAN qualification. See
[MO evidence](MO_UNIT_QUALIFICATION.md) and
[battery casualty evidence](BIO_REACTOR_CASUALTY_POWER_GATE.md).

## December 29 ordinary positive-generator temporal warp focused qualification

The separate [ordinary power warp gate](ORDINARY_POWER_WARP_GATE.md)
reproduced a genuine paid damaged generator producing ghost power while
temporally warped and even after ordinary attributed temporal erasure.
The prior health-only exact tree had six genuine failures and 17 controls
passing (23 cases, 1,387 assertions). The narrowed correction does not
activate unrelated world warp subscribers. The initial affected run
passed 137 tests in 13 files (2,666 assertions), and eight unchanged
cross-build event/hash projections agreed across 642 tick samples.

Following the type-safe call-only refinement, rebase on published
`28cb3d3f52ba992cdb52c7f54444f0954533548a` (tree
`4ac3d8e760b3797263ca3029701d7161e4c53cab`), and the independent MO
packaging README correction, the exact combined tree
`612d05f64a575b23daab0db83f5e7b395ffb72ad` passed both TypeScript
configurations, all 27 final focused core/ExtraPower tests (1,673
assertions), 60 Python packaging/workflow tests and five fresh
Chromium 147.0.7727.0 gates:

- Ordinary health/warp: 12 authored cases, 1,017 matching repeat ticks.
- Ares EMP/temporal: 13 cases, 942 attached/detached simulation samples.
- Phobos power plants: 15 worlds, 295 strict continuation ticks.
- Real local relay terminal: tick 16, hash 658491211 equal across two peers,
  delayed consume, identical final replay/Score flow and transport close.
- Real local relay mixed-force: complete authored ordinary combat and
  outcome, 1,587 matching authoritative tick hashes, final hash 3492891749.

The separated evidence documents do not change the validated runtime/test
or package-source files. These are source-only authored focused gates;
the older full exact `da2976c` run remains independent. Neither the actual
stock paid power health probe nor the original MO healthy reactor probe
is an installed-content temporal-warp qualification.

## December 29 exact published 112dc complete source-only regression

The exact published source commit
`112dc0d5eadff5ac2b23eee2228b3c2204b51c99`, tree
`12c37e1ac597c1b9adbab5b0a8b94f289a54b29f`, includes the separate
Bio Reactor amount, paid occupant casualty and concrete fired-weapon
corrections; ordinary generation health and temporal warp corrections;
LAN diagnostic trace improvements; and the separate MO operator README
update. A fresh detached checkout of this exact source, with Bun 1.3.10
and frozen dependencies, completed a full source-only regression:

| Metric | Exact observed result |
| --- | ---: |
| Unique tracked test files, observed exactly once | 790 |
| Disjoint serial shards | 23 (22 × 35 + 20) |
| Tests passed | 6,376 |
| Optional owned-content tests skipped | 21 |
| Tests failed | 0 |
| Assertions | 138,392 |
| Evidence checksum entries verified | 51 |

Every shard completed successfully with the expected distinct file
headers, matching Bun summary/footer, zero failures and exact recorded
log hash. Final coverage had no missing or duplicate files and no
pending shards. All 790 per-file SHA-256 checks and tracked source
identity were independently rechecked after the run. Owner-content
and diagnostic environment switches (`RA2_*`, `MO_*`, `PLAYTEST_*`)
were removed from the source-only test environment. No original game
archives, music, media, native execution or browser renderer were
used in the full regression.

An earlier run was interrupted by cloud workspace replacement before
completion. Its unavailable historical records were **not** counted:
this qualification was restarted from zero on a fresh exact source
checkout. The new run backed up stable verified shard checkpoints,
then resumed only its own checksum-validated completed records.
The final source-only evidence archive was saved privately and
independently re-materialized, matched byte-for-byte and all 51 evidence
checksum entries verified again after extraction. No private logs or
archive contents are included in the repository.

Exact integrity receipts (SHA-256):

| Evidence | SHA-256 |
| --- | --- |
| Frozen Bun lockfile | `b1d056fe48416908ef2fe4bb05e846e9fdab1c24b3107efe247031532ab15fa5` |
| Pinned Bun executable | `3632a4fae998deaad2358e22ae74d1fd6c673b9be760a470e3a0044267cb4438` |
| Disjoint test plan | `363ef663cea3c2ab2a2c5730dd247d450b94f7a144e438b226c49b3fa4baecc4` |
| Per-file test checksum manifest | `9bca719ed95c68485916361dcf530edf9bc2819416a4a7ab0e69bbb5ea9cd43c` |
| Complete coverage receipt | `b85399dc3fa8590e40d6ddb189c51d646ef914f59140f520875353f5ecb3ab2e` |
| Evidence checksum list | `63ca1804a028e0a9df30ac927f684c4bca77a761d243ec577cbfa381c1d7eddd` |
| Privately retained final evidence archive | `d1222323de63bc9cf3e9a3d2451227f98e317974f1330c4daf21777f9958acc9` |

This is a new complete automated qualification of the exact source,
not a claim of native parity, original-content temporal combat,
physical-device LAN, arbitrary map/mod behavior or qualification of a
particular packaged ZIP. Earlier full passes on `da2976c`
(6,345/21/0, 133,026 assertions, 786 files) and `e23ae0e`
(6,335/21/0, 132,944 assertions, 785 files) remain separately scoped
to their exact runtimes; none of their counts were merged into this
receipt.
