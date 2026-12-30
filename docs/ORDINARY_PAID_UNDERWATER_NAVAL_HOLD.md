# Ordinary paid underwater naval berth hold (v4)

This narrow existing-engine paid placement correction applies to otherwise
ordinary Drive/Float/Water vehicles with `Naval=yes` and `Underwater=yes`
delivered by the existing actual ordinary Ready/BuildUp naval provider. A
submerged hull has different combat state, not different physical Float berth
occupation. The existing pre-allocation legal berth search now protects this
paid hull. If no legal cell exists, keep the same fully paid Ready ticket
without allocating an ID, owner registration, birth, lifetime count, cue,
extra debit or cancellation. Use ordinary factory delivery when a legal cell
really opens.

Autonomous stock coastal AI remains surface-only, including both its ready-yard
and prospective paid-yard hull quotes. No change to factory selection, the
actual routed winner, legal early BuildUp timing, custom/timed/explicit-only
providers, spawner, transport, organic, FloatBeach/amphibious, reverse or
secret-lab plans, cloning or signed quota policy. No generic movement,
collision, snapshot or replay format change. This is not an autonomous
submarine strategy or a native paid-hull compatibility certification.

Exact published baseline `cf630433f6e88b7bf8fd1ca9d0dbaa28ebc9ec73`, tree
`c09f3ea42866f344a41c710a11368e54518e1d79`; exact verified source/test
candidate `336c66383718dc2d9212a66465c2317a7330ca26`, tree
`675bb4e07ebfe9ec7f8d043ae8c21c3a1f164e72`. All inputs are wholly authored
small maps and rules, not commercial game files, native executables or audio
assets. The previously qualified installed-stock **preplaced** submarine
hostile combat remains separate; it does not establish paid submarine
placement in that installation.

## Actual authored red to green

- **Baseline desired red:** ordinary narrow eight-Water-cell human fixture,
  real encoded Add3 and AddNext9 admit seven 300-credit products. Four
  legitimate distinct births at ticks 56/111/166/221. At tick 276 the
  unchanged engine consumes the actual fully paid Ready head, size 3,
  bank 1500, and creates ID 13 on occupied Water [25,26] even though its
  read-only legal berth query returns none. Births 14/15 at 331/386 overlap
  respectively two/three existing units. Seven paid births, four distinct
  positions, bank 900, Idle. Zero-berth variant has actual Ready provider,
  available product, four occupied Water foundation cells, internal rally
  [25,27], no legal candidate. Seven paid births on Clear [25,27], Float
  passability zero. Surface narrow and underwater wide/free controls
  remained green. Actual baseline intentionally exit 1, 2 pass/2 fail,
  21 Bun assertions.
- **Candidate green:** four legal births, then the exact same paid Ready
  head holds from tick 453 through 553, size 3, paid 300/progress 1, bank
  1500, next ID 13. Zero-berth variant holds Ready size 7, paid 300, bank
  2700, no new ID/birth. Wide free Water delivers all seven normally.
  Ordinary Cancel refunds precisely 300, with four original units and
  allocator unchanged. Actual controlled AI-owned paid queue likewise
  holds without an autonomous request. Every hull has the real
  SubmergibleTrait and starts not submerged; surviving hulls naturally
  submerge. Four already-submerged open-case movers compare 1,127 live
  Float cells each (4,508 total) against the pure preallocation query,
  excluding only the mover's own cell/reservations; identical obstacle
  results. Read-only probe leaves world hash, PRNG, ID allocator, credits
  and world count unchanged.
- **Genuine reopened berth:** at tick 553 actually submerged, legitimately
  visible hull 10, HP 100, Water [25,26], gets a normal enemy Select+Attack
  from 7. Authored TestProbe fires, deals 200 attributable damage and kills
  hull 10 at tick 560. At 561, same original paid head delivers ID 15 to
  exactly the freed Water cell via actual provider 5, zero obstacles,
  bank still 1500 at birth. Next pending head separately reaches Ready
  size 2, bank 1200; new hull naturally submerges. Repeated independent
  seeded worlds and a fresh record-only ReplayTurnManager (no world or
  extension snapshots) match exact actual action bytes, queue/birth/
  damage evidence, observed per-tick world/PRNG rows and original replay
  bytes through tick 712. Normal checkpoint 300=3153022003,
  600=964805179; final game hash 623671806. No forced reveal, damage,
  terrain, spawn, tick or outcome mutation.
- **Provider and neighbor controls:** real selected BuildUp underwater
  blocked hold stays held through actual BuildUp→Ready; an independent
  available legal berth retains actual ordinary paid early BuildUp
  delivery. Routed actual provider control: unrelated explicit-only B
  transferred tick 900, selected tick 911; winning ordinary A remains 5,
  underwater hold unchanged. Surface Ready/BuildUp/routed, actual
  adjacent special launch/repair, and autonomous stock/Coastal-v2
  underwater/spawner/passenger exclusion tests remain green.

## Same-version prepared identity

The shared `|ordinary-naval-paid-ready-hold-v3` fingerprint advances to v4.
The existing exact prepared match graph now rejects prior/omitted v1/v2/v3
markers without changing the app/replay layout or coastal-v2 and LAN ordered-v1
suffixes. Independently calculated CRC32 goldens cover all selected
profile/extension combinations; historical fingerprints remain separate.

Fresh actual independent Chromium 147.0.7727.0 independently compiled the
same committed authored skirmish and LAN fixtures from old cf630 and new
336c. The old/new prepared raw graph differs 300a9ec0→5dbbbc8b (shell
be59f9ae→d3e8dbe5), while app version 0.1.0-beta.14 and authored map CRC
c7539ae2 agree. Ordinary mode 1 retains the coastal-v2 suffix and mode 2
remains bare.

All 20 wrong-runtime refusals and 20 matching-runtime admissions across
manual load, direct GameScreen, replay selector/viewer, direct viewer and
automatic background paths passed. Wrong-runtime attempts construct no game
or restore snapshot; all twelve actual creator OPFS save/replay/background
records retain exact SHA-256, bytes and headers. Matching routes reproduce
save tick 54 through terminal 326. Actual composed LAN base graph
563146fe→3b8064b5 keeps the ordered-v1 suffix: both mixed directions
launch zero, both same-identity controls launch two. No outside requests
or sockets, no page errors. This is an actual identity-admission test,
distinct from the authored paid submarine simulation and not proof of
native or physical two-device LAN / CnCNet compatibility.

## Exact focused gate

Fresh independent rerun of the entire exact source/test candidate, after a
computer reset, with no inherited counts: **219 passed, zero failed,
6,699 Bun expect calls across 19 disjoint related test files**. Additional
node:assert checks are not represented in the Bun count. Both TypeScript
checks and fresh actual old/new browser exit 0. The exact tested source
tree remained unchanged; fresh source and browser logs/receipts were
independently retained and verified privately before publication.

From `redalert2/`:
```sh
bun test --timeout 60000 src/test/game/OrdinaryUnderwaterNavalReadyHold.test.ts \
  src/test/game/OrdinaryNavalReadyHold.test.ts src/test/game/OrdinaryNavalBuildUpPlacement.test.ts \
  src/test/game/OrdinaryRoutedNavalReadyHold.test.ts
bun test --timeout 60000 src/test/game/OrdinaryStockAiNavalBaseline.test.ts \
  src/test/game/OrdinaryCoastalAiYardV2.test.ts src/test/network/OrdinaryNavalAiPolicy.test.ts \
  src/test/network/LanCanonicalHashPolicy.test.ts src/test/game/OrdinaryAiPaidBuildingBuildupCheckpoint.test.ts
bun test --timeout 60000 src/test/game/NpatchEliteNavalLaunch.test.ts \
  src/test/game/NpatchNavalRepair.test.ts src/test/game/NpatchNavalCameoAfterSpy.test.ts \
  src/test/game/NpatchExtended169Rally.test.ts src/test/game/NpatchB16AlternateFactory.test.ts \
  src/test/compatibility/NavalTargetingSeven.test.ts
bun test --timeout 60000 src/test/compatibility/ExtensionProfileHashMarkers.test.ts \
  src/test/compatibility/LanContentIdentity.test.ts src/test/gui/LoadGameScreen.test.ts \
  src/test/gui/ReplaySelectionIdentity.test.ts
bun run typecheck:entry
bun run typecheck:e2e
```

No full new all-source suite, new distributable package, physical device,
actual installed paid submarine battle, native save interchange, all naval
types or full naval strategy parity claim.
