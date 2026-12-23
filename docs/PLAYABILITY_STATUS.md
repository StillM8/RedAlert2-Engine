# What has actually worked

This engine is an alternative runtime, **not yet a drop-in replacement** for every original game, map or mod. A passing parser test is not a completed match. These entry-point gates are opt-in and use a disposable Chromium profile. They neither copy commercial archives into the repo nor execute native mod DLLs.

| Scope | Demonstrated | Not covered by this evidence |
| --- | --- | --- |
| Original RA2 skirmish | Home → Skirmish → `mp21s2.map`; live ticks, human and AI, opponent constructs buildings and produces units | All maps/factions, exact original balance/visual timing, campaigns, network play |
| Original Yuri’s Revenge skirmish | Same menu path on `xmp29u2.map`, YR runtime, Yuri MCV rules and real AI production | Playing as Yuri in a representative battle, campaigns or any custom mod |
| Original campaigns | Version-pinned RA2 Boot Camp and first Allied YR mission launch with the correct human house. Selecting the tagged GI enabled three authored Boot Camp follow-ups; the YR opening briefing enabled its camera branch at tick 31 | Completion of either mission or campaign, native AI/timing parity, campaign checkpoint compatibility, physical mouse/UI hit testing |
| Ordinary data-only SDK archive | Real Mods screen → wrapped ZIP → cold restart without an explicit selection URL → real retail skirmish; authored combat-vehicle health values reach a spawned unit; on RA2 the live MCV renders the owner’s original bus VXL/HVA supplied as loose overrides; AI still operates | Arbitrary native extensions, all archives/overwrite paths, all assets or any named big mod |
| Mental Omega 3.3.6 | In the original patch-97 Red Dawn Rising scenario, the real local briefing reached the HUD at tick 16. Mission still active at tick 250 with 2,703 world objects, four protected buildings alive and its loss branch disabled. Existing owned-content tests also read rules/art/countries and selected Ares mechanics | Completing Red Dawn Rising or any other MO mission, the mod's whole Ares/Phobos surface, native executable or storefront-fix equivalence, full audio/visual parity |
| Persistence and match outcome | On a real vanilla map: manually deploy the human MCV, save at tick 107, quit, cold reopen via Load Game, verify the same yard/owner/tile/10,000 credits, issue a normal sale and observe actual defeat at tick 172 with the opponent surviving and the Score screen. Mismatched content and snapshot boundaries also have targeted regressions | Native game `.sav` interchange, every campaign checkpoint, all mods or a full campaign playthrough |

[Skirmish commands and results](RETAIL_SKIRMISH_GATE.md) · [Campaign commands, exact revisions and trigger evidence](RETAIL_CAMPAIGN_GATE.md) · [Original-asset and mod compatibility matrix](DROP_IN_COMPATIBILITY.md) · [Archive import coverage](MOD_ARCHIVE_READINESS.md) · [Mission trigger work plan](CAMPAIGN_TRIGGER_WORKPLAN.md)

Next evidence should be tied to an observable original-game result:

1. Complete one **full** mission and compare at least one player-driven objective in an actual named mod. Compare with a lawful, version-pinned original run: record edition, game patch, mod revision, local compatibility fix, map and expected action. Do not infer gameplay from successful asset parsing, or commit the source game files.
2. Check a second save/resume path with in-progress production, then a representative YR mechanic. Test a real campaign flag through its producer and consumer, not just the enum or parser.
3. In a separate named-mod gate, use an actual player order to capture an original neutral tech building that is now enemy-owned. Check cursor eligibility, owner before/after, and exactly one capture event under the [documented Ares MultiEngineer behavior](https://ares-developers.github.io/Ares-docs/restored/multiengineer.html). Do not turn a mod rule into a vanilla default.
4. Check desktop/native and mobile shells independently; browser evidence does not certify device packaging, touch input, audio or GPU rendering. Reproduce multiplayer/determinism separately with two genuine clients.

The earlier skirmish checkpoint ran 2,277 tests across 361 files and four opt-in browser scenarios (vanilla production, expansion production, ordinary mod overlay, vanilla save/outcome). This campaign pass adds three distinct real scenario gates. They use the actual owned RA2, YR and Mental Omega content; the regression suite primarily uses synthetic data. Neither the test count nor passing three mission openings is a percentage of gameplay parity.

**Campaign and Mental Omega checkpoint:** The complete Bun suite passed **2,290/2,290 tests**, with zero skipped or failed, across 365 files (15,822 assertions). The entry type-check and production build also passed. The three Chromium campaign checks above are separate live runs, not part of that unit/integration test count.
