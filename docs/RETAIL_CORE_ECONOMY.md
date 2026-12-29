# Owned-data stock skirmish core economy and combat acceptance

This opt-in gate observes actual gameplay in the user's local RA2 or Yuri's
Revenge data. It is distinct from AI-only production samples, synthetic
fixtures and the separate version-pinned Mental Omega gate. Neither retail
archives nor media, native executables, screenshots, generated replay files
or the user installation are added to the repository.

Run from `redalert2/` with a disposable local browser and an existing
**authorized** local installation, keeping the Vite source loopback-only:

```sh
RA2_HTTP=1 bun run dev --host 127.0.0.1 --port 4000 --strictPort
# In a terminal that can access that same loopback server:
PLAYTEST_URL=http://127.0.0.1:4000/ PLAYTEST_CHROME=/path/to/chromium \
PLAYTEST_RETAIL_PROFILE=ra2 PLAYTEST_RETAIL_DIR=/path/to/owned/install \
PLAYTEST_CORE_ECONOMY=1 PLAYTEST_CORE_OUTCOME=1 PLAYTEST_NO_AUDIO=1 \
  bun scripts/playtest-match.ts
```

Repeat with `PLAYTEST_RETAIL_PROFILE=yr` and the full original base and
expansion archive set. `PLAYTEST_CORE_OUTCOME=1` is optional and exercises
a real local short-game defeat by ordinary HUD building sales; it is not a
claim of winning a campaign or defeating a real multiplayer opponent.

- Real skirmish lobby sets US vs Russian Easy AI, explicit starts, $10,000,
  MCV-only, crates and supers disabled, and short game enabled. The live
  runtime profile and owned scenario byte length, CRC and SHA are verified.
- Deploy MCV via its ordinary recorded order; actual paid sidebar building
  queue and legal placement for power plant, barracks, refinery and war
  factory. The gate checks full queue payment and recorded placement.
- Wait for a real miner to collect cargo and empty it for a larger bank
  balance before spending on the next queue. No unit, ore, or credit
  injection. Verify genuine paid GI and Grizzly ticket delivery using the
  factory event, new actor ID, type, owner and paid queue amount.
- Use the paid Grizzly's ordinary force-fire order on the player's
  repairable construction yard. Match the actual WeaponFire source and
  selected Weapon to the damage event's WeaponInfo source and weapon,
  and verify genuine positive HP loss. Enqueue the normal Stop order
  immediately after the first real hit, even if attribution is missing.
  Enable the ordinary repair wrench and observe positive paid HP recovery;
  no direct health writes, debug orders, artificial ticks, or target spawns.
- Optional terminal match outcome verifies actual recorded HUD sales,
  canonical local defeat with one surviving AI, and the normal defeat score.

The local-only source serves the explicit allowed archives without changing
them. For this simulation check soundtrack archive names are omitted,
the dev-only GameMusic factory is suppressed before creating its source or
player, and browser audio starts/stops and media playback are suppressed.
The harness refuses an unverified music seam and rejects unexpected
off-origin HTTP or WebSocket attempts. Same-loopback Vite HMR may operate.
This gate does not qualify soundtrack playback or sound behavior.

## Observed owned RA2 evidence (runtime a150acf)

The current exact source started the actual supplied stock profile and
`mp21s2.map` (181,287 bytes, lobby CRC `7e6b4e0c`, installed-source SHA
`741b42f44a7f2019b57548b0157b7d37d5434031620b86139e26537a7c7f7d05`).
A silent Chromium run achieved the following ordinary player-paid results:

| Actor | Queue payment | Actual placement or delivery tick |
|---|---:|---:|
| GAPOWR power plant | 800 | 1025 |
| GAPILE barracks | 500 | 1685 |
| GAREFN refinery | 2000 | 3190 |
| GAWEAP war factory | 2000 | 5548 |
| E1 infantry | 200 | 5717, full 125 HP |
| MTNK vehicle | 700 | 6766, full 300 HP |

The refinery's actual CMIN carried ore at tick 3632, then emptied cargo
by 4203, increasing the balance from 6,700 to 7,200. The two ordinary
delivered units were both proven paid by the real factory event.
This is **partial** acceptance, not a finished RA2 gate: the first repair
probe incorrectly treated the damage event's WeaponInfo as a bare actor,
missed attribution, and let the real force-fire order continue until
the yard was removed. This is a test defect, not evidence of broken
engine damage/repair. The corrected probe uses the actual WeaponInfo
source/weapon and bounds the order on the first positive hit. RA2
repair and terminal outcome need a clean rerun with that corrected probe.

The separate first attempt's audio suppression shim caused a presentation
exception when a native source's Stop was called without Start; the
second run corrected scheduled-node start/stop suppression and omitted
the actual music producer. It reached the six paid actors and ore
payout without those presentation errors. Do not report the aborted
attempt as an engine audio defect.

No native executable comparison or exact retail patch level is inferred
from the archive filenames.

## Observed owned Yuri's Revenge evidence (same runtime)

The separate expansion runtime reported profile `yr`, engine 4, and the
actual Yuri PCV rule with Strength 1000, so the RA2 run was not relabelled.
`xmp29u2.map` matched live lobby CRC `d88807cf`, 83,573 bytes, installed
source SHA `f72fb392f0c7ffda02fd5a3db157c079598a204a66df70e125be772c112d23fd`.
The ordinary Allied MCV id932 became actual 1000-HP construction yard id935
at tick290. The real power plant cost 800 and was placed at tick901;
the real barracks cost 500 and was placed at tick1316. The human's
remaining balance was 8,700. Music creation was suppressed and the
actual local map/content identity verified.

The refinery was offered and clicked but its ready state was not observed
within the bounded 180-second wait; the game debug bridge was no longer
present on failure. YR therefore also remains **partial**: the refinery
queue, subsequent products, paid repair and terminal outcome do not have
a completed owned-YR acceptance receipt. The harness now captures the
recorded queue admission, expected active queue item, early match/score
exit, and explicit stage diagnostics so a rerun can distinguish a missed
input, unavailable queue, actual opponent defeat or another live failure.
Do not infer a specific engine bug from the earlier timeout alone.

The fixture-only source allowlist check passes 7 tests / 123 assertions,
including explicit rejection of optional theme archives in silent mode.
The harness builds to the Bun target. No owned assets or recordings are
committed. These are actual play observations with separately identified
unfinished evidence, not a whole-game or native-parity completion claim.

## Next YR rerun: legitimate alternative stock lobby

The failed YR attempt ended its observation during the refinery READY wait.
The prior game references are cleared by GameScreen.onLeave; that is
consistent with a normal match leaving its screen, but the original probe
did not retain the score/defeat event. It cannot distinguish an unanswered
queue click, early match defeat or another route from this evidence. The
next harness preserves real PlayerDefeated and game-end observations before
the production/score screen disposes its debug bridge.

For the stock ground/economy rerun choose the actual installed Standard
map xmp03t4.map through the real normal map picker, closing the unused
player slots and selecting opposite start waypoints 0 and 2:

    PLAYTEST_CORE_MAP=xmp03t4.map PLAYTEST_CORE_AI_START=2 \
    PLAYTEST_RETAIL_PROFILE=yr PLAYTEST_CORE_ECONOMY=1 PLAYTEST_CORE_OUTCOME=1 \
    PLAYTEST_NO_AUDIO=1 PLAYTEST_URL=http://127.0.0.1:4000/ \
    PLAYTEST_RETAIL_DIR=/path/to/owned/install PLAYTEST_CHROME=/path/to/chromium \
      bun scripts/playtest-match.ts

Read-only analysis of the provided expansion's missionsmd.pkt and map
metadata (not a playthrough) confirmed this is a four-player Standard
map in its installed catalog, with starts [28,88] and [141,81] for
indices 0 and 2. Their straight map-coordinate separation is about 113
compared with about 78 for the default xmp29u2. Interpreting actual map
overlay IDs using the merged stock list order reports 45 tiberium overlay
cells within Chebyshev distance 10 of start 0, nearest 5, compared with
zero within 10 and nearest 12 on the previous map. This is an ordinary
choice of a larger battlefield with a closer ore field, not a guarantee
of defense or pathfinding. Allied/Soviet Easy opponent, credits, rules
and gameplay remain unchanged. Actual runtime map identity, recorded
queues, paid damage/repair and terminal outcome still must pass the
real browser gate. The RA2 repair rerun uses its earlier proven scenario
and the corrected combat provenance/ordinary first-hit Stop.

## Completed owned YR rerun, exact Deadline9 runtime

The subsequent silent owner-data Chromium 147.0.7727.0 gate passed with
exit code zero on runtime commit d863ef6dbd6d44f4bb1eddc7e3d55fd6adde54d7,
tree 176f2a3103665bc82b39eb5c2517f13930fc2850. This supersedes the earlier
**partial YR acceptance**, not the separately unfinished RA2 repair
rerun. The normal Choose Map picker actually selected installed official
Standard map xmp03t4.map, human US start 0 and one Easy Russian AI start
2, with the same ordinary $10,000 MCV-only lobby. The live profile was
YR, engine 4, with the actual 1,000-HP Yuri PCV rule. The official
installed map matched the active CRC c99e3996, length 156269 bytes, and
SHA-256 7a390de363f79743dd54897a49302869a795f839f3387ff03e8c0b70a519e17e.

The real AMCV id1806 became GACNST id1810 at tick 394, full 1000 HP.
The building receipts bound the exact ordinary human queue-add commands,
the actual completed paid tickets, and their corresponding recorded
placement/spawn:

| Structure | Exact admission tick | Paid | Ready tick | Placed tick |
|---|---:|---:|---:|---:|
| GAPOWR | 485 | 800 | 995 | 1083 |
| GAPILE | 1475 | 500 | 1748 | 1775 |
| GAREFN | 1910 | 2000 | 3155 | 3215 |
| GAWEAP | 4417 | 2000 | 5675 | 5735 |

In particular the previous ambiguous refinery phase is now demonstrably
admitted, paid, and placed, without altering the engine, AI or rules.
CMIN id1835 observed cargo while gathering at tick 3425. It actually
emptied its cargo by tick 3995, raising the human bank from 6700 to
7200 (+500), and resumed GatherOreTask. The next genuine paid factory
deliveries were E1 id1857 at tick 6233 (200, 125/125 HP) and MTNK id1862
at tick 6936 (700, 300/300 HP).

The delivered Grizzly's real 105mm WeaponFire event at tick 7039 matched
the actual WeaponInfo source and selected weapon for the yard's positive
damage event at tick 7050: HP fell from 1000 to 961. The ordinary Stop
was enqueued at that first real hit and independently observed in
recorded orders. Actual paid wrench repair started at 7145: HP 961 to
967 while credits fell from 5800 to 5797. Subsequent real pulses were
974, 980, and 987 HP with credits 5794, 5791, and 5788 respectively.
No synthetic HP writes, credit grants, or artificial game turns occurred.

Five normal HUD sell actions later produced genuine short-game local
defeat at tick 7319, with only the Russian AI surviving. The independent
terminal observer retained that event and status after the normal
defeat ScoreScreen (22 recorded player actions). This controlled
sale-driven match outcome is not a claim of military victory over the
AI or complete campaign/native-game parity.

The actual dev GameMusic module suppression was confirmed, theme
archives were not served and media/audio playback was suppressed.
There were no browser exceptions or unexpected off-origin network
attempts in the qualified run. Only this evidence description is
committed; the owned archive files and gameplay are not included.

## Completed owned RA2 rerun: health-scaled paid generation

The subsequent silent owner-data browser gate passed with exit code zero
on the exact published beta runtime 3411351bf93771cbafe740f192068e487f3c294f,
tree 4bfbd6c138a9a2c6545fc0166fcf6a49d14f3c0a (local equivalent
185892a8688eabc8eb8c7d10fccadd52bf159eb4). Only the opt-in test harness
changed for this qualification; the runtime source was the published
health-ledger candidate. This supersedes the earlier unfinished RA2
repair probe with a completed original-stock ground economy, controlled
own-force-fire, paid repair and generation probe. The separate authored
health regression remains the baseline-red/candidate-green proof; this
actual owned-content gate is a candidate pass, not an original-asset
baseline rerun or a native-engine comparison.

The ordinary Choose Map picker selected installed official Standard map
mp21s2.map, US start 0 and one Easy Russian AI start 1, with the normal
$10,000 MCV-only lobby. The live profile was RA2, engine 3. The original
installed map matched active CRC 7e6b4e0c, 181287 bytes and SHA-256
741b42f44a7f2019b57548b0157b7d37d5434031620b86139e26537a7c7f7d05.
AMCV id688 deployed into full-HP GACNST id691 by tick 361. The actual
human queue-add, paid ticket and exact recorded placement receipts were:

| Structure | Exact admission tick | Paid | Ready tick | Placed tick |
|---|---:|---:|---:|---:|
| GAPOWR | 515 | 800 | 1031 | 1134 |
| GAPILE | 1389 | 500 | 1673 | 1738 |
| GAREFN | 1837 | 2000 | 3083 | 3119 |
| GAWEAP | 4139 | 2000 | 5398 | 5449 |

Before the paid power plant, the actual house ledger was 0 generation,
0 drain (tick 432). The newly placed GAPOWR id698 had full 750/750 HP,
authored output 200, actual nominal contribution 200 and house total
200, drain 0 (tick 1243). CMIN id713 actually gathered cargo at tick
3562 and emptied it by tick 4106, increasing credits from 6700 to 7200
(+500) and resuming GatherOreTask. Factory delivery E1 id718 cost 200,
125/125 HP, tick 5630; MTNK id721 cost 700, 300/300 HP, tick 6150.

After building the ordinary base, generation was 200 and drain 85.
The actual human SelectUnits/ForceAttack wire at tick 6224 named the
paid MTNK and exact power plant target. The tank's genuine 105mm
WeaponFire event at tick 6240 matched the weapon and source recorded
in the single positive InflictDamage event at tick 6247 (42 HP).
An ordinary Stop was queued at that real hit and recorded at tick 6248.
The normal wrench action targeting the same plant was recorded at tick
6367. Actual plant and house totals, paid healing, and same-tick
PowerChange notifications were:

| Tick | Plant HP | Plant nominal/house generation | Constant drain | Credits |
|---|---:|---:|---:|---:|
| 6205, healthy before attack | 750 | 200 | 85 | 5300 |
| 6247, actual attributed hit | 708 | 189 | 85 | 5300 |
| 6367, first paid wrench pulse | 714 | 191 | 85 | 5299 |
| 6383 | 720 | 192 | 85 | 5298 |
| 6398 | 726 | 194 | 85 | 5297 |
| 6414 | 733 | 196 | 85 | 5296 |
| 6429 | 739 | 198 | 85 | 5295 |
| 6444 | 745 | 199 | 85 | 5294 |
| 6460, fully repaired | 750 | 200 | 85 | 5293 |

Every changed output independently matched `ceil(200 * HP / 750)`;
all damage/heal power transitions were observed in actual same-tick
PowerChange events. No other generator or house drain changed during
the controlled probe, and no synthetic health writes, grants or turns
were used. Power remained sufficient throughout; this is not a low-power
threshold or hostile-combat acceptance claim. Five normal HUD sell
commands then produced true local short-game defeat at tick 6599 with
only the Russian AI surviving, the normal defeat ScoreScreen and 22
recorded player actions. This is an intentionally sale-driven terminal
outcome, not a military victory.

Reproduce with your own lawful stock RA2 data and a loopback dev server:

    PLAYTEST_CORE_MAP=mp21s2.map PLAYTEST_CORE_AI_START=1 \
    PLAYTEST_RETAIL_PROFILE=ra2 PLAYTEST_CORE_ECONOMY=1 \
    PLAYTEST_CORE_POWER_HEALTH=1 PLAYTEST_CORE_OUTCOME=1 PLAYTEST_NO_AUDIO=1 \
    PLAYTEST_URL=http://127.0.0.1:4000/ \
    PLAYTEST_RETAIL_DIR=/path/to/owned/install PLAYTEST_CHROME=/path/to/chromium \
      bun scripts/playtest-match.ts

The opted-in plant gate requires the separate actual RA2 core scenario;
otherwise the original yard repair path is unchanged. It reads actual
ledger/health state, does not invoke the production power calculation,
and checks exact human recorded commands plus actual weapon provenance.
The actual GameMusic source factory was suppressed before theme lookup,
theme archives excluded and media playback suppressed. Exit zero
included no unexpected off-origin network requests or browser exceptions.
Only test source and this redacted evidence are committed; no owned
archives, media, screenshots or native executables are included.
