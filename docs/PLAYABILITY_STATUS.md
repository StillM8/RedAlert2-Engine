# What has actually worked

This engine is an alternative runtime, **not yet a drop-in replacement** for every original game, map or mod. A passing parser test is not a completed match. These entry-point gates are opt-in and use a disposable Chromium profile. They neither copy commercial archives into the repo nor execute native mod DLLs.

| Scope | Demonstrated | Not covered by this evidence |
| --- | --- | --- |
| Original RA2 skirmish | Home → Skirmish → `mp21s2.map`; live ticks, human and AI, opponent constructs buildings and produces units | All maps/factions, exact original balance/visual timing, campaigns, network play |
| Original Yuri’s Revenge skirmish | Same menu path on `xmp29u2.map`, YR runtime, Yuri MCV rules and real AI production | Playing as Yuri in a representative battle, campaigns or any custom mod |
| Ordinary data-only SDK archive | Real Mods screen → wrapped ZIP → cold restart without an explicit selection URL → real retail skirmish; authored combat-vehicle health values reach a spawned unit; AI still operates | Arbitrary native extensions, all archives/overwrite paths, all assets or any named big mod |
| Mental Omega | Installed-content tests read the locally supplied rules/art/country/Ares data and targeted mechanics. The observed local mod reports 3.3.6 | No played MO mission, original-vs-engine outcome comparison or guarantee that this install matches a particular storefront/compatibility fix |
| Persistence and match outcome | On a real vanilla map: manually deploy the human MCV, save at tick 107, quit, cold reopen via Load Game, verify the same yard/owner/tile/10,000 credits, issue a normal sale and observe actual defeat at tick 172 with the opponent surviving and the Score screen. Mismatched content and snapshot boundaries also have targeted regressions | Native game `.sav` interchange, every campaign checkpoint, all mods or a full campaign playthrough |

[Actual commands and match observations](RETAIL_SKIRMISH_GATE.md) · [Archive import coverage](MOD_ARCHIVE_READINESS.md) · [Mission trigger work plan](CAMPAIGN_TRIGGER_WORKPLAN.md)

Next evidence should be tied to an observable original-game result:

1. Complete one deterministic mod/mission objective through normal inputs. Compare with a lawful, version-pinned original run: record edition, game patch, mod revision, local compatibility fix, map and expected action. Do not infer gameplay from successful asset parsing, or commit the source game files.
2. Check a second save/resume path with in-progress production, then a representative YR mechanic. Test a real campaign flag through its producer and consumer, not just the enum or parser.
3. Check desktop/native and mobile shells independently; browser evidence does not certify device packaging, touch input, audio or GPU rendering. Reproduce multiplayer/determinism separately with two genuine clients.

Qualification pass on the active compatibility branch: **2,277 tests across 361 files, 0 skipped, 0 failed** (14,850 assertions) with the two owned game directories available to the optional integration tests, plus a clean entry-point typecheck and production web build. The four browser scenarios above (vanilla production, expansion production, ordinary mod overlay, and save/outcome) are opt-in checks beyond the unit-test total. The full test count is not a percentage of original-game parity.
