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
