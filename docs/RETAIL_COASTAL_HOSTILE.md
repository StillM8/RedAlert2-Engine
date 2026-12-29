# Actual stock hostile air-to-ground coastal acceptance

**Observed RA2 air-to-ground PASS; hostile naval remains unqualified.**

The earlier actual Depth Charge gate passed ordinary paid American airport,
ORCA scouting/return, shipyard and two Destroyers, water movement, controlled
friendly-force-fire damage and complete paid repair. It did **not** observe an
enemy air strike or naval hit. This independent, bounded opt-in does not use
that friendly-fire fallback, hidden enemy object IDs, scripted sight, free
objects, injected money/health or artificial simulation ticks.

## Exact authorized local candidate

The installed-stock catalog and locally mounted original multiplayer archive
were checked without external requests or exporting scenario bodies. The
selected candidate is the original `mp09t3.map` / Canyon Fodder, 3 slots,
71×82 local size, Standard-enabled, from the installed stock catalog. Raw
length 144,627 bytes; CRC `c7de0816`; SHA-256
`9cf2da0c7c6a0f34c36ba03b500b8f4b55f0bd047d619d7449f12282611eb6e5`.
Lobby-selected starts: American human slot 0 `[116,95]`, Russian Easy AI
slot 2 `[96,62]`, 53 cells Manhattan distance instead of the earlier 87-cell
Depth Charge pair. Explicit known lobby starts are allowed ordinary scout
destinations; no hidden opponent-object lookup is used for moving there.

The bounded metadata-only check identified one shared, locally bounded
component of 6,420 pure-Water tile-set cells, nearest Water 12/11 cells from
human/AI starts and a candidate 4×4 pure-Water foundation 12 cells from
human start. Nearest parsed ore-type overlay distance was 15/30. These are
conservative **preflight estimates**, not actual runtime path, production,
ore-mining or legal placement proof. The actual game validates every
foundation, movement and combat target. Starting $10,000 already covers the
6 paid principal air/naval purchases (800+2,000+1,000+1,200+1,000+1,000).

## Bounded ordinary acceptance

1. Same genuine stock UI/lobby and owner map/digest/source checks, MCV move
   and deployment, normal paid power/refinery, American AMRADR and ORCA.
   Earlier home-coast aircraft sight, flight and real airport return qualify
   independently of a genuine hostile impact.
2. Command the paid ORCA toward the known opposing lobby waypoint using the
   actual authored MoveToShroud permission. Observe genuine Air-zone travel.
   Only after normal sight, choose a real visible AI-owned nonallied ground
   object, not cloaked/submerged/disguised, with positive eligible ordinary
   AttackOrder and the stock `Maverick` weapon. Recheck visibility/eligibility
   immediately before issuing the ordinary Attack command. No force attack.
3. Require actual source-tagged WeaponFire in Air zone and the same ordinary
   projectile's positive attributed target HP loss. Verify the actual mounted
   stock weapon name, damage/range, warhead and target armor registry value,
   including exact authored-versus-runtime armor multiplier. Enqueue ordinary
   Stop after first attributed impact; use the actual airport for return if
   the aircraft survives. A legitimate loss or absent eligible opponent is
   reported, not repaired by a fixture. No enemy-strike claim from a mere
   flight.
4. Independently pay for a legal water-bound GAYARD and ordinary DEST if the
   actual revealed coast supports placement. Verify positive paid delivery,
   600 HP, heavy armor, Water zone. Choose an actual ordinary pathfinder-
   reachable Water tile near the known opposing lobby waypoint (candidate
   count bounded), instead of the prior monotonic greedy route. Issue a
   normal Move order and observe actual Water-zone arrival. Only a currently
   visible eligible genuine hostile ordinary `155mm` target is attacked.
   Record actual source WeaponFire in Water zone, exact source/armor/warhead,
   target HP before/after and positive impact. A land target is naval-source
   damage, not ship-vs-ship proof. No ASW spawned-special claim from this gate.
5. Pass only if at least one genuine enemy impact qualifies with zero page
   errors and final local HTTP/WebSocket isolation. Report air and naval
   separately, including absent/failed target selection; ordinary friendly
   force-fire is **never** used in this mode. No actual outcome, hostile ship
   class completeness, native, YR, MO or physical LAN parity is inferred.

Local authorized runner (one renderer, no public network, same silent source
and local isolation guards as the prior owned coastal gate):

```sh
RA2_HTTP=1 RA2_BROWSER_QA=1 bun run dev --host 127.0.0.1 --port 4000 --strictPort
# In another terminal with access to this same loopback source:
PLAYTEST_URL=http://127.0.0.1:4000/ PLAYTEST_CHROME=/path/to/chromium \
PLAYTEST_RETAIL_PROFILE=ra2 PLAYTEST_RETAIL_DIR=/path/to/owned/install \
PLAYTEST_OWNED_NAVAL=1 PLAYTEST_OWNED_HOSTILE=1 PLAYTEST_NO_AUDIO=1 \
  timeout --signal=INT --kill-after=10s 600s bun scripts/playtest-match.ts
```

Approaches, damage wait and factory admission are explicitly bounded; the
outer ten-minute limit prevents an indefinite renderer. Actual prior source
renderer full paid coastal gate took under four minutes on the test machine.
The measured air-only hostile pass ran inside the ten-minute bound; no
naval-completion performance claim is made.
No owner archives, recordings, screenshots, original music, map body or
installation path are included in this repository. The actual measured result is below, with separate naval boundary.

## Actual installed stock RA2 result (29 December): scoped PASS

Exact tested source `c85ebac9fbccf8df12d1536ed19fe6a1097759e2`, tree
`f966dd1a4ec957a73c75ec18ba81dea6ce093577`. One actual Chromium world
opened the original official three-slot Canyon Fodder Standard picker entry,
validated the same 144,627-byte CRC/SHA and original mounted stock rules, and
reported 8,533 live Water cells (the preflight pure-Water component estimate
was deliberately more conservative). No authored synthetic map, debug reveal,
free actor or forced enemy spawn was used.

| Actual ordinary event | Receipt | Tick |
| --- | --- | --- |
| MCV deployed after genuine coast Move | `[116,95]` → `[117,98]` | 373 arrival |
| Power plant placed | 800 credits; 750 HP | 1226 |
| Refinery placed | 2,000 credits; 1,000 HP | 2881 |
| American AMRADR placed | 1,000 credits; 600 HP; original airport ID 958 | 3627 |
| Genuine paid ORCA factory delivery | 1,200 credits; 150 HP; light armor 3; actor 959 | 4654 |
| Three actual airborne coastal scout movements | Air zone, natural sight | 4763, 4955, 5230 |
| Ordinary home airport return | Ground zone, 150 HP | 5477 |
| Ordinary Move toward known opposing start | Actual Air arrival `[98,66]` | 5769 |
| Ordinary non-force Attack admitted | Revealed real Russian AI NACNST 937 | 5996 |
| Actual Maverick WeaponFire | Source 959, Air zone | 6145 |
| Matching attributed enemy damage | Enemy concrete armor 8, HP 1,000→888, positive 112 loss | 6184 |
| Ordinary Dock order and return | Surviving ORCA 150 HP, original paid airport 958 | 6664 return |

The selected hostile was a genuinely revealed, non-allied Russian AI-owned
land construction yard at `[95,61]`, with 16 visible foundation cells.
At order admission the live target's armor was concrete (8), as in the
installed stock target rule; the actual ORCA primary `Maverick`, raw damage
150, `ORCAAP` warhead and 0.75 concrete multiplier matched the mounted stock
authored rule values. The normal Attack order was neither Ctrl-force-fire
nor a visibility override. The actual `WeaponFire` and `InflictDamage`
receipts matched the same local paid ORCA, player, weapon and target; positive
112-point damage event and actual target HP reduction were both verified.
The ordinary Stop/Dock commands followed and the aircraft returned alive.

The run exited **0**, printed scoped `PASS actual owned stock hostile
air-to-ground`, reported **zero uncaught page errors** and completed the
final HTTP/WebSocket local-only isolation check with soundtrack generation
and playback disabled. Private text log (not bundled) SHA-256:
`cc15b939fb59d0941186d224ffd52b3145ec33876419e6ed43ab962152d43bbb`.

**Separate naval boundary:** the actual construction worker did not find a
legally visible naval foundation on this selected Canyon Fodder start after
ordinary coastal and hostile aircraft sorties. The hostile naval branch
explicitly reported `no-legally-visible-water-foundation` and did not buy a
shipyard, spawn a vessel, force placement, attack an unseen object, or use
friendly-force-fire. There is no hostile naval impact, ship-vs-ship or
complete dual-domain pass from this run. The earlier, different actual
Depth Charge match remains a separate qualified paid naval production,
water movement, ordinary controlled damage and genuine repair proof; its
damage was not hostile. Prior authored mixed-force relay enemy-combat
proof is also distinct from this owned stock qualification.
