# Ordinary Standard AI construction-yard pack admission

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
