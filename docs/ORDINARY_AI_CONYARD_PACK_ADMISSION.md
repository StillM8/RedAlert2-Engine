# Ordinary Standard AI construction-yard pack admission

The original v1 qualification below is historical (source 3a2e7ad). The
coastal-v2 discretionary same-pass follow-up at the bottom adds the separately
reproduced case without broadening the ordinary queue or human order path.

This is a bounded built-in AI reliability correction, not new strategy or a
claim of native retail/extension parity. It changes autonomous expansion in
single-human Standard (Battle id 1) games using the implicit `none`/`none`
NPatch/Phobos profile. The authored qualification uses a real Normal bot and
actual game turns, no retail files or synthetic state mutation.

## Reproduction on the previous runtime

At the ordinary six-minute expansion boundary, an owned working construction
yard, refinery and war factory support a valid expansion candidate. However,
the previous expansion factory scheduled the pack independent of active
construction, and set the cooldown on scheduling. The later Move caused a
legitimate conyard-to-MCV morph. Normal production prerequisite invalidation
then removed and refunded the building ticket, losing its progress/time.

* Structures and Armory separately: one $8,000 building ticket entered at tick
  18. At t5399 it was $7,054 paid; the factory scheduled at t5417, emitted Move
  t5436 and morphed t5446. At t5447 the original $7,116 paid head disappeared
  with its legitimate refund to $9,000; a new purchase began t5454. There was
  no missing money, but there was real lost production progress.
* With lobby MCV repacks disabled and no construction ticket, the previous
  runtime scheduled t5417 and repeatedly emitted invalid yard Move orders
  (14 through t5680) without a morph. The ordinary order itself correctly
  rejected repacking; the bot's mission and cooldown were wrong.
* Same-pass race: a genuine authored timer changed ownership of a prerequisite
  from the opposing house to the bot at t5430, after an idle pack had been
  scheduled t5417. At t5436 the normal construction mission/queue and the pack
  emitted a real Add and Move together while the pre-turn queue was still idle.
  The ordinary morph t5446 invalidated the newly paying head t5447 ($13 paid
  then refunded). A check of the live queue alone at pack emission is insufficient.
* Unbusy, permitted repack and `AIBaseNormal=yes` were positive baseline controls.

## Correction and scope

At planning and actual emission, the ordinary built-in pack checks the genuine
owned live, ready, operational BuildingType construction yard, valid reciprocal
base MCV, lobby repack option and both ordinary building-factory queues
(Structures and Armory). Both must be empty/idle. Neither queue is modified by
this check. Normal base-building requests already emitted in the same mission
pass take precedence over the later discretionary pack; the base-building
missions are installed at bot start, before expansion. A deferred pack consumes
no cooldown. An eligible pack emits one existing ordinary Move, then records
its actual emission tick; it does not repeat while BuildDown is in progress.
The human order path, ordinary queue cancellation/payment, world snapshot
validation, AIBaseNormal, other mode/edition policy and LAN order hash are not
changed. The conservative guard also protects building-category queues when
another yard exists, since it may not retain the selected yard's prerequisite;
only a sole-yard production loss is directly qualified here.

This specifically proves normal base-building mission requests and already
active/ready tickets. It does **not** qualify a same-pass *discretionary*
coastal-v2 queue-controller yard choice independent of a base-building request,
other strategy races, all AI difficulties, alternate modes, full native stock
or named-mod behavior. A separate actual control checks alternate Battle id 9
keeps its prior pack policy. This does not claim that policy is repaired.

## Genuine authored completion / deterministic replay

The same original tickets are preserved, not replaced. The candidate has no
direct action injection, forced current tick, health, credit or readiness:

| Authored case | Ready | Actual paid placement | One eligible Move | Morph |
|---|---:|---:|---:|---:|
| Standard coastal-v2 Structures | 6120 | 6121 | 6156 | 6166 |
| Standard without coastal marker, Armory | 6120 | 6126 | 6156 | 6166 |
| Standard without coastal marker, late prerequisite | 11538 | 11544 | 11574 | 11584 |

All three used the original single $8,000 purchase, actual building placement
value $8,000, ordinary queue removal while the yard was still live, and $1,000
remaining credits. Cooldowns are 6155/6155/11573 respectively (the eligible
emission turn, immediately before processing). The late prerequisite transfer
remains actual t5430. Disabled repack, idle allowed repack, active Structures,
active Armory, same-pass late prerequisite and AIBaseNormal controls remain
separately exercised through 5680 natural turns.

The marked Structures run, an independent same-seed run, and a fresh actual
ReplayTurnManager viewer all matched every one of 6,500 pre-turn full Game and
PRNG hashes and all naturally emitted serialized pending bot action frames.
Final Game hash 3961778708, PRNG hash 1776100799. Ordered world trace SHA-256
`e5903c82a1cbe7955af7b4096f49be639178bbb72cf669cb0f672d652c5e35ea`;
ordered pending-action trace SHA-256
`012ea06e3019769e75c4f57f829a5730b65adf57906cc6034e39d8654994513a`.
The actual ReplayRecorder has 21 periodic checkpoints; no human actions were
needed and no world or extension snapshot was offered. The replay's serialized
bytes also matched; this simulation fixture uses an explicitly authored runtime
ID rather than claiming real UI identity admission from this viewer alone.

## Deterministic compatibility

`|ordinary-ai-conyard-pack-admission-v1` is appended to the implicit-profile
Engine content CRC only. On the independent empty-authored-INI fixture, the
prior `41324abd` becomes `0b9795d3`, with prior historical CRC vectors retained.
The alternate NPatch/Phobos profile streams remain byte-for-byte equivalent;
the existing `coastal-v1`, `coastal-v2`, and `ordered-v1` suffix meanings are
unchanged and layer on the raw identity as before. The plain implicit-profile
raw fingerprint changes even for excluded modes (and old unmarked records),
so old and new implicit builds must not be represented as compatible save or
LAN peers. Normal legacy shell/replay admission is still raw identity equality;
new prepared options still select their existing exact suffix. This is a
compatibility boundary, not a migration or relaxation of old checkpoint rules.
The focused admission regressions exercise exact independently calculated old
and new raw identities in both directions, matching controls, preserved stored
bytes and the existing room admission state machine.

## Exact qualification result

Pinned Bun 1.3.10: all 278 focused/adjacent tests passed, 14,665 assertions
across 16 files; both entry and e2e TypeScript checks passed. The authored
baseline had 3 desired failures / 2 positive controls in the five-case run,
and 1 desired failure in the independent same-pass race case. The final gate
retained all four desired corrections and the positive controls, including
actual paid completion and independent replay. The alternate Battle id 9
control also passed with the prior unchanged policy.

The separate `scripts/qualify-ai-conyard-pack-identity.ts` driver compiled the
previous and corrected source independently with the existing asset-free
browser fixtures. Actual Chromium 147.0.7727.0 stored genuine GameScreen
manual/background/terminal OPFS records for Standard coastal-v2 and FFA bare
prepared modes in both runtimes. The app version was `0.1.0-beta.14` and raw
authored map digest `c7539ae2` in every creator. The actual implicit prepared
base identity differed (`c205104c.yr.mod:none.none` to
`9f3a0c58.yr.mod:none.none`); the shell identity also differed (`b56eaf2c`
to `742dd868`). Both directions of the five ordinary admission paths
(LoadGame, direct GameScreen load, ReplaySel, direct ReplayScreen, background)
refused incompatible records: 20 refusals, no constructed game, no rewrite
of any record's bytes or parsed header. All 20 matching controls admitted and
replayed the original t54 save to genuine terminal t326 (viewers from t0),
matching each creator's simulation rows and terminal state. An explicitly
cloned legacy shell header, **not** a claimed genuine historical save,
provided four additional selector-only controls: two compatible and two
incompatible, with no game construction in these selector-only checks.

Both independently compiled runtimes also mounted the identical authored
LAN fixture. The prepared base IDs differed from `ec324a9b.yr.mod:none.none`
to `20a730e4.yr.mod:none.none`, each still using
`|lan-order-selection-ordered-v1`. Each runtime's real LanRoomSession state
machine accepted the matching pair (two launch envelopes and exact matching
launch seed) and refused the cross-build pair (no guest room and zero
launch envelopes). This is an authored room admission test with independently
observed prepared identities, **not** a physical two-device or actual mixed
runtime network match. The browser gate exited zero; the external request,
WebSocket attempt and page error lists were empty. No commercial content,
owner files or music/media are needed by these fixtures.


## Follow-up: discretionary coastal-v2 yard and final-pass admission

The original v1 correction could still permit a contradictory pack and
last-resort coastal yard Add in one bot update: a discretionary coastal yard
is chosen by QueueController, not by BaseBuildingMission. The exact
`85b3d09b8077c7a6fdf482e04ede693f66000f42` baseline reproduced this on one
natural authored Standard Normal AI match. The prior active/ready and current
base-building-request guards remained present. No gameplay asset was needed.

The authored map has 56 real water tiles and a ready sole NACNST, refinery,
war factory, and a weak ordinary ground unit permitting normal expansion.
NAYARD costs $1,200; a real timed prerequisite ownership transfer from the
opposing house to the bot occurs at t5430, after scheduling the pack t5417
(observed post-turn t5418). The actual ordinary site quote is [34,24] with
exterior Float berth [35,28]. Before any live queue item existed, the next
normal bot update emitted a Select+Move for that same conyard and a real
last-resort Structures Add for NAYARD, both processed at t5436. No structure
mission request had a location. The normal paid queue charged $1 by t5437
and $13 by t5446; the legitimate NACNST→SMCV morph t5446 removed the original
paid prerequisite-dependent ticket t5447, refunded the $13, and induced
another Add t5460. The baseline desired test was red (0 pass, 1 failure,
10 assertions). No credit, tick, object, health, queue, or readiness was
injected into the simulation.

The follow-up only defers the eligible marked coastal-v2 pack pair to the end
of the existing built-in bot update, after QueueController's genuine Add
choices. A read-only witness inspects actual pending own action objects for
positive-quantity BuildingType Structure/Armory Add; another actor's action,
unit/ship Add, or cancel is not such a witness. When present (or the witness
is unavailable), the pack is skipped and no false cooldown is armed. With
no pending building Add, the previous exact live admission is revalidated,
then one ordinary Move pair is emitted and the cooldown is recorded. The
factory does not schedule a duplicate candidate while a pack decision is held
in the same pass. Existing queue actions are neither removed nor reordered;
only the discretionary pack pair now waits until after those decisions.
Unmarked and coastal-v1 pack paths retain their prior direct policy. Normal
base-building, human orders, generic queue semantics, snapshots and LAN hash
protocol remain unchanged. The built-in emergency fallback adapter for
error/stalled conditions is a separate unchanged path and is not qualified
by this healthy ordinary Normal AI case.

On the corrected natural timeline the Add at t5436 remained exact and the
actual own pending-Building-Add predicate was true; no Move or cooldown was
emitted in that pass. The same original paid NAYARD head reached Ready at
6301 ($1,200, bank $7,800), placed normally at t6306 at [34,24] with actual
purchase value $1,200, and cleared the Structures head at t6307 with the old
construction yard still live, no refund or restart. A later genuinely idle
building queue permits one Move t6336, morph t6346 and cooldown t6335. The
already-paying Ship queue does not block the pack: two actual paid HYD births
at t6428 and t6541, $150 each, use the real Float berth [35,28]. At t7000
bank is $7,500. The identical map's coastal-v1 control continues not to buy a
discretionary yard and legally emits the existing Move t5436/morph t5446,
cooldown t5435. This does not claim full naval strategy or all AI parity.

The deterministic compatibility marker is revised from
`|ordinary-ai-conyard-pack-admission-v1` to
`|ordinary-ai-conyard-pack-admission-v2` in the implicit `none`/`none`
profile only. Existing external Wheel terrain and cloak markers keep their
positions and historical vectors. For the independent empty-authored INI
fixture the exact prior B106 CRC `272e4b58` becomes `7d4f7438` in implicit
profiles; all selected NPatch/Phobos/mixed vectors remain unchanged. This
raw change also fences implicit-profile records outside the corrected policy.
It does not reinterpret the existing coastal-v1/coastal-v2/ordered-v1
suffixes or weaken save/replay/checkpoint admission.

The corrected coastal run, an independent same-seed repeat, and a real
record-only ReplayTurnManager viewer match all 7,000 pre-turn full Game/PRNG
hashes and all 8 serialized pending bot action frames, including the actual
admission observations, placement, and paid births. Final Game hash
544136548, PRNG hash 4230652293. Ordered world trace SHA-256
`0586b0636cf835d75eb72cc0c9367ea2b7a6d2f7fefbcc07a3e0c76113765ddb`, ordered
action trace SHA-256
`93e8d138b0fdc229596d2e545c2be63cfbc46e330e74d7aa13dccf5c44f436ac`.
The actual ReplayRecorder records 23 periodic checkpoints, zero human
commands, and no world/extension snapshot. Its serialized bytes are equal
in both live runs and the independent viewer reconstructs the same history.
All ten original expansion controls still pass; the earlier marked ordinary
NAHAND 6500-turn world/action digests and final Game/PRNG hashes also match
exactly the v1 experiment documented above. This is deterministic authored
world/replay evidence; UI admission is qualified separately.

Exact focused/adjacent qualification: 350 passed, 0 failed, 15,918 assertions
across 18 files with pinned Bun 1.3.10. Both entry and e2e TypeScript checks
passed. The existing independently compiled authored OPFS/room driver also
passed on Chromium 147.0.7727.0 for the exact old85b and corrected runtime.

Four genuine GameScreen manual/background/terminal record creators (both
runtimes, Standard coastal-v2 and bare prepared FFA) used the same app version
`0.1.0-beta.14` and raw map digest `c7539ae2`. The actual prepared raw
identity changed from `667a6d56.yr.mod:none.none` to
`3c1b5236.yr.mod:none.none`, and shell identity from `56af990f` to
`ccea66f`. Both directions of normal LoadGame, direct GameScreen load,
ReplaySel, direct ReplayScreen and background admission refused all 20
wrong-runtime records without constructing a game or modifying any record
bytes or header. All 20 matching controls reproduced actual state t54 to
terminal t326 (viewer starting t0), with identical rows and terminal result.
Four additional legacy shell-header clone selector controls passed: two
matching and two incompatible, neither constructing a game. These header
clones are not genuine historical saves. Actual old/new prepared LAN fixture
base IDs `320bdc60.yr.mod:none.none` and `686ae300.yr.mod:none.none` retain
the existing ordered-v1 suffix; the real room state machine in each runtime
accepts its same-identity pair (both launch envelopes with the same exact
seed) and refuses the mixed pair (no guest room or launch). This is an
actual authored room admission check, not a physical two-device match or
cross-build network gameplay. External HTTP, WebSocket attempts and page
errors were absent. No commercial/owner data or media was used. The existing
packaged prototype is distinct from this source-only qualification.

## Composed source with the incoming B108 aircraft capacity refund

After the separately qualified pack-only correction, current beta advanced
to `b0bffa300d97f9c098f50e3cdd49ce32dc96d653`, adding an unconditional
`|ordinary-aircraft-capacity-refund-v1` marker immediately before the Engine
version and the real aircraft capacity refund callback. This composition
preserves that exact incoming ProductionTrait implementation and its authored
aircraft fixture/tests; the previously qualified coastal operating AI files
and expansion fixture are byte-for-byte unchanged. Only the overlapping
identity stream and its historical projections are reconciled. The implicit
pack-v2 marker replaces pack-v1 in its existing position before Wheel cloak;
all alternate profile and Wheel markers keep their order, and the new
aircraft marker remains unconditional and last before the version. For the
independent empty-authored INI fixture, the ordered exact CRC vectors are:

* Historical B108 aircraft-only parent: `dca71ed6,dca71ed6,0dd6d3c8,1049c3da,c96992bd,a511ab76,4025195e`.
* Pack-v2-only parent: `7d4f7438,7d4f7438,0ab7181c,0a697145,c9a114f1,956b2cda,35b87170`.
* Composed current: `2e063b7a,2e063b7a,0dd6d3c8,1049c3da,c96992bd,a511ab76,4025195e`.

Both single-policy parents and B106 historical projections are tested by
independent marker replacement/omission; neither missing implicit pack
revision nor missing aircraft marker may admit an otherwise matching
prepared record. Selected alternate profiles are unchanged by the pack-v2
revision relative to the incoming aircraft-only parent. The existing
coastal/ordered-v1 suffixes remain independent layers.

Incoming B108 exact parent focused baseline passed 44 tests / 2,024
assertions across all four authored capacity-sale cases, nearby actual F04
aircraft and marker tests. The composed source independently observed the
same genuine paid capacity refund witnesses: after one $300 aircraft, a
second $250-paid front at t102 is removed when the empty pad is sold at t103
($100 sale, cap1→0, bank0→350 stable t111). The surviving-tail case retains
the same head while cap2→1, $150→152 paid and $98 bank at t30, and conserves
the $250 bank-plus-committed total. Prerequisite cancellation already returns
$150 once before the sale/capacity callback t57, leaving bank250 stable t65,
with no duplicate refund. Replacement case then genuinely buys a $200 field
(t167, bank150, capacity1), and a fresh $5-paid ORCA head t168 (bank145).
No new production, payout, queue or checkpoint logic is introduced in this
composition and no commercial game assets are involved.

Exact composed parent b0b qualification: 446 passed, 0 failed, 17,067
assertions across 28 focused/adjacent files; both entry and e2e TypeScript
checks passed. The composed source's six actual ordinary and coastal
live/repeat/viewer traces match the previously independently measured
pack-only parent **exactly** (6500/7000 full Game+PRNG preturn hashes,
serialized pending action frames, final world digests and exact paid
NAYARD/Float hull events). All four incoming aircraft sale cases and 39
nearby actual F04 aircraft cases passed, together with ordinary queue, dock
sale/reload/disposal, aircraft death and repair controls.

The existing exact independently compiled authored OPFS and room driver
passed on Chromium 147.0.7727.0 using b0b versus the composed source. A
separate independent CRC suffix oracle, calculated from the prior measured
actual world graph digests, matched all four old/new raw graph values:

| Actual authored raw graph | aircraft-only parent | composed |
|---|---|---|
| Skirmish prepared | `f552cf53` | `7f3eaff` |
| Skirmish shell | `9c8f3e2c` | `6e2e1b80` |
| LAN prepared | `37b6dc0f` | `c517f9a3` |
| LAN shell | `ed81cebd` | `1f20eb11` |

Four genuine OPFS creators (both runtimes, bare prepared FFA and Standard
coastal-v2) had identical app version and raw map digest. All 20 wrong-
runtime paths refused without construction or rewriting stored record bytes,
and all 20 matching paths reproduced the actual t54→326 continuation
(viewers from t0). Four legacy-header clone selector controls also passed.
Both actual room-state-machine matching pairs produced two launch envelopes
with exact seed; both mixed pairs refused with no guest room and no launch.
The LAN ordered-v1 suffix and coastal-v2 suffix remain layers on the changed
raw fingerprints. This is source-only authored admission evidence, not a
physical LAN match or packaged original game qualification. No external
requests, WebSockets, page errors, commercial game content or media.

## Nonoverlap UI composition on the current selection/Load Game parent

Incoming beta then advanced to `721430c83579c7cf02a8a1c3c1a1b66f92602558`.
A complete recursive source tree comparison (4,170 entries in the previously
qualified composed source, 4,171 in this nonoverlap composition, 4,166
identical common blobs) showed only five incoming paths: modified
UnitSelectionHandler, SelectNextUnitCmd, LoadGameScreen and its test, and the
new StockNextPreviousUnit test. All nine composed candidate blobs were
byte-identical before the qualification-only documentation update; neither
operating AI nor aircraft production, replay state, identity stream, nor the
authored ordinary/coastal simulation tests changed. The previous exact
446-test behavior and independent trace qualification therefore remains
scoped to those unchanged bytes, **not** a claim that the full 28-file suite
was rerun on the new UI parent.

The exact new composed source passed a targeted 26-file selection, Load Game,
Replay, LAN/identity and aircraft-adjacent gate: 243 passed, 0 failed, 12,356
assertions. All four actual stock Next/Previous live selection/wrap/anchor/
rejected-no-pan cases and all four new actual root Load Game transition
rejection/retry/stale/back controls passed, along with neighboring selection,
replay/controller and checkpoint checks, the four B108 capacity refund cases
and 39 F04 aircraft cases. Both entry and e2e TypeScript passed.

The single independently compiled authored browser test on exact 721430
versus this composed source passed Chromium 147.0.7727.0, including the
updated actual LoadGame route. The independent raw CRC oracle again matched
all four old/new prepared and shell fields exactly as in the preceding b0b
qualification table. All four genuine OPFS creators and 20 wrong-runtime
no-construction refusals left stored bytes/headers unchanged. All 20
matching paths reproduced t54→326 (viewers t0→326). The four separately
labelled cloned legacy-header selector controls and four actual authored
room identity pairs passed; the two matching room pairs launched both
players with identical seed, and the two mixed pairs admitted no guest or
launch. The actual browser/HTTP/WebSocket/page error lists were empty.
No physical-device, commercial content, media or packaged prototype claim.
