# Ordinary naval AI: versioned ready-yard policy

**Qualification scope:** authored, asset-free matches through actual game initialization, built-in Normal AI scheduling, ordinary paid production and delivery, replay and strict settled snapshot machinery. Separate actual `GameScreen`/OPFS admission qualification. No original owner data, installed-stock AI strategy, native game comparison, assets, audio or media are included. This is a private candidate checkpoint, not a claim that it was published to beta.

- Exact current public base at the start of qualification: `5ae38602d463b5deba6cd807f6df7d121297c5cb`, tree `2265b035e875d22ec2a5a78e80759b9203fd2c0a` (including marked LAN hash/terminal and foreground-yield changes).
- Exact support-only red baseline: `61fe42610ae6daeceb0d6d9dd3918b37e368da2b`, tree `57420a3cc77820c0b5d77ded609faa98bc6bf314`.
- Exact final candidate source/test commit: `8e712d3dd5c258252cb055172f3d134e7f82c132`, tree `0ea1a9ba2f3036ca8672a028e328203848fc3937`.
- Rebased held source-only checkpoint SHA-256 `81428c914be3a993a415abc47704bd2f5300faf0414e8f27a22d55cc0fa7793b`; its earlier fixture-mode-0 admission and old-executable compatibility gap are not carried forward.

## Observed gap and bounded behavior

The exact public-base built-in Normal bot never queued the offered ordinary surface hull at either an already owned actual ready GAYARD/NAYARD. The authored fixture had 16 genuine Float foundation cells, 20 free exterior Float berths, a legal actual launch resolver, ready at tick 46, 275 ready ticks and spare funds, but requested only a land tank at tick 6 and delivered it at tick 61. Both desired ready-yard ship cases were red; six other cases (fresh-yard limitation, land-only, unsupported mode, legacy replay, legacy strict snapshot) passed, 122 assertions. Each case used actual ordinary initialization and repeated 320-tick authoritative trajectories. Baseline source is separated from the candidate patch; do not apply both patches to one tree.

The shipped project `public/res/mpmodescd.ini` defines Standard as [Battle] **ID 1**, `mapFilter=standard`, not ID 0 (which is common in older authored-only fixtures). Team Game ID 9 is also Battle; FFA ID 2 also uses the standard map filter. Freshly admitted unmodded RA2/YR Standard solo games with a noncustom ordinary AI roster get `ordinaryNavalAi: "coastal-v1"` only when the actual registry is ID 1 + Battle + standard. New marked records also require the established prepared-offline-skirmish marker and raw map identity. Prior prepared or legacy unmarked games never gain the marker on resume. Campaign, named/extension mods, imported CnCNet, LAN/network, custom bot and other-mode records cannot mix with this policy. Both marker namespaces explicitly reject the mixed LAN/solo case.

Only after normal mission and background ground/air/economy choices yield, the bot may choose one discretionary Ships-queue request if its ordinary land economy is ready, it has spare credits reserved after existing committed non-naval payment, fewer than two owned naval vehicles, and its actual winning primary GAYARD/NAYARD is ready and can legally launch the selected ordinary basic surface hull. The candidate names are DEST/HYD/AEGIS; the existing ordinary-surface resolver remains authoritative. No random choice, allocated object, teleport, reveal, direct spawn, alternate delivery or forced action is added. Actual queue payment and factory delivery use the existing game path. The authored Allied DEST is an ordinary non-spawner fixture, not the original Destroyer's spawn-plane behavior. Explicit offered-but-excluded spawner, underwater and passenger controls are covered. No autonomous new-yard placement was introduced; fresh ordinary stock maps without an already ready owned yard retain the previous limitation. Naval combat strategy and installed-stock/native AI parity remain open.

## Actual authored gameplay results

| Case | Result |
|---|---|
| Allied ready GAYARD / ordinary DEST | Yard ready tick 46; paid ship requests 48/108, actual Float births 103/163, 150 each, two ships, bank 3620 at 320; 320 matched repeated hashes/actions |
| Soviet ready NAYARD / ordinary HYD | Identical schedule/cost, two Float births; land unit also delivered at tick 61; 320 matched repeated hashes/actions |
| Fresh legal yard, either side | No new yard; autonomous placement deliberately unchanged |
| Land-only, no legal berth, insufficient bank, unavailable TechLevel | No new ship request; deterministic old-policy controls unchanged |
| Genuine offered spawner, underwater and passenger hulls using stock names | No new Ships requests or births; identical marked/unmarked tick hashes and pending commands |
| Actual BuildLimit and independent policy cap | One boat when BuildLimit=1; exactly two when BuildLimit=5 even if type still offered |
| Ordinary human paid ship | Same actual 150-credit Float birth, ledger, actions and hashes marked/unmarked |
| Committed ground payments and same-pass priority | 1350 bank spends on ground first, holds 1270 with no naval request. Weighted case: ground/yard ready at 64, second land request at 66, navy only at 72/132; two paid land and two paid naval births |
| Legacy unmarked ordinary replay / strict settled snapshot | Actual replay/solo restoration regenerated all 320 tick hashes, pending/processed bot commands, final ledger/hash; one world and one extension restore |
| Marked ordinary replay / strict settled snapshot | Policy and suffixed identity persist in header, real paid boats and exact history reconstructed; settled strict restore preserves final state |

The frozen independent pre-policy projections on this public base matched the earlier captured hashes exactly (every authoritative tick, pending/processed bot action bytes, final economic ledger):

- Soviet ready-yard and unchanged unsupported fixture SHA-256 `f3ead06f311df5fc18dc2766b6b09da0247ec26d316945be13b310628929a4b7`; final hash 2560385446.
- Soviet land-only SHA-256 `c9764abf9d675fa049813c0d27967e136b0e8406426e7dc51956e034c6b56f6f`; final hash 2008408844.

## Marked-only identity, exact old/current admission

The new deterministic policy carries the replay-specific prepared identity suffix `|ordinary-naval-ai-coastal-v1`. The global `Engine.getContentIdentity`, engine version, ordinary legacy/campaign fingerprints, independent LAN `ordered-v1` identity and binary replay/snapshot layout are unchanged. Live fresh writer resolves the policy first; marked resume, Replay Selection, Replay viewer, Load Game and automatic background resume derive the same validated suffix from the actual prepared graph. After GameLoader mounts additional archive generations, marked solo admission/viewer refresh actual content and dispose a constructed game if the final identity changes. Unknown/mixed markers and marked/bare vs unmarked/suffix combinations reject, not silently downgrade or upgrade.

Asset-free Chromium 147.0.7727.0 used the actual screen methods and OPFS files with the authored map/rules and presentation-only fixture stubs. For the same prepared raw graph `8056a3aa.yr.mod:none.none`:

- Actual fresh Standard mode 1 wrote policy and the suffixed ID in both live options and replay. FFA mode 2 and Team Battle mode 9 wrote the bare identity, no policy.
- Marked manual save and background marker were stored at tick 54, authoritative hash 1508604986. Cold pages restored that frontier and all subsequent 272 ticks to actual authored terminal tick 326, hash 100085544; terminal record-only viewer matched. This UI fixture uses a stationary ordinary AI and proves marker, content admission and OPFS persistence, not naval production in the rendered original game (the real paid AI births are the separate core tests above).
- Independently bundled exact prior 5ae38602 same-version production runtime, with only the identical authored browser fixtures copied for the test, saw the **same raw prepared graph** and rejected the marked manual save, Replay Selection, direct Replay viewer and background recovery with zero constructed simulations. The unmarked prepared bare-identity record still restored and continued identically on the old runtime. New-client unmarked prepared and legacy shell admission also remained unchanged.
- Actual new-client Load Game, direct GameScreen resume, Replay Selection, direct ReplayScreen and automatic background routes rejected both marked/bare and unmarked/suffixed records. Unknown future or mixed LAN/solo records, changed content and changed raw map were refused. Late actual resource-graph drift changed `8056a3aa` to `a88cec05` after one constructed game; live resume and direct viewer each disposed that game exactly once and admitted no simulation. Zero uncaught page errors or unexpected off-origin traffic; expected deliberate refusal logs only.

## Repeatable qualification

Final **exact** candidate: 63 tests passed, 0 failed, 3569 assertions across 9 files, 135.46 seconds; both entry and e2e TypeScript gates exit 0; dual actual old/current authored browser exit 0. The earlier pre-suffix candidate had 169/169 focused/adjacent tests across 11 files, 2953 assertions, including existing routed naval hold/build-up and F04 land/air neighbors; that is separately scoped supporting evidence, not a final-exact full-project regression claim. The final 63-case rerun includes actual stock-ready-yard cases, marked/unmarked snapshot/replay, policy gates, GUI identity admission, ordinary Normal AI checkpoints, exact replay seed behavior and B78 canonical LAN actual 301+ terminal history.

For the baseline, apply only the support/red fixture patch to exact public base and run `bun test src/test/game/OrdinaryStockAiNavalBaseline.test.ts` (expected 6 pass/2 fail). For the candidate, apply the source/test patch directly to the exact public base; do not apply the red baseline patch on top. From `redalert2` run:

```sh
bun test src/test/game/OrdinaryStockAiNavalBaseline.test.ts \
  src/test/network/OrdinaryNavalAiPolicy.test.ts \
  src/test/network/LanCanonicalHashPolicy.test.ts \
  src/test/network/LanCanonicalSelectionHash.test.ts \
  src/test/network/ReplaySeedTimestamp.test.ts \
  src/test/engine/GameLoaderLocalSession.test.ts \
  src/test/game/OrdinaryAiPaidBuildingBuildupCheckpoint.test.ts \
  src/test/gui/LoadGameScreen.test.ts src/test/gui/ReplaySelectionIdentity.test.ts
bun run typecheck:entry
bun run typecheck:e2e
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-skirmish-prepared-replay.ts
```

For the old-client comparator, make a separate checkout of exact 5ae38602. Copy only candidate `scripts/fixtures/campaign-replay-admission.browser.ts` and `scripts/fixtures/skirmish-prepared-replay.browser.ts` to that checkout. From its `redalert2` directory, build the old test-only browser bundle (no changes to old production source):

```sh
bun -e 'const r=await Bun.build({entrypoints:[process.cwd()+"/scripts/fixtures/skirmish-prepared-replay.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});if(!r.success)throw Error(r.logs.map(x=>x.message).join("\n"));await Bun.write("/tmp/old-authored-fixture.js",r.outputs.find(x=>x.path.endsWith(".js")))'
```

Then run the candidate browser qualifier with `RA2_OLD_CLIENT_BUNDLE=/tmp/old-authored-fixture.js` and the local Chromium path. Both bundles use the same isolated loopback origin and authored OPFS records. This optional old bundle is not distributed; only test source, source patches and this evidence are saved. No complete-game, original naval AI strategy, fresh-yard placement, original-stock military victory, native or multiplayer AI parity claim is made.
