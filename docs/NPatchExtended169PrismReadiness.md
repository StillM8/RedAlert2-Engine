# NPatch Extended #169 B18: prism support provider readiness

**Evidence only, scoped existing behavior.** The pinned [NPatch #169
audit B18](NPatchExtended169Audit.json) checks that a building under
construction or being sold cannot supply a support beam. The exact
combined B64 source already explicitly gates the real provider's
BuildStatus on both initial network admission and subsequent edge
validation. The normal sale path immediately starts PackBuildingTask,
changing the live building to BuildDown. No runtime change, parser,
simulation marker or new native behavior was justified.

## Actual paid scenario

The authored GameFactory match uses an existing construction yard, an
ordinary implicit General.PrismType master, an enemy 1000-HP gauge and
a same-type provider added by actual player production. No provider
build status, attack-disabled flag, ownership, cooldown, target HP or
credit balance is set by the test. A normal Armory production request
produces a fully paid 120-credit ticket (1000→880) at tick 167. The
actual placement event at tick 167 has the same registered provider in
BuildUp, with its paid purchase basis, site and owner. Its real Ready
transition is tick 274, followed by the building's own ordinary attack
availability update. The ready control waits until both the real
Ready status and the real attack-disabled state permit ordinary operation.

Actual Attack and Stop orders are processed by the shipping solo turn
queue. The same provider is observed in each of its real lifecycle
phases; the master's ordinary game pulse is 40 HP and the implicit
#169 support modifier is 150%, so a valid ready feed gives 100 HP.
The test separately observes visual support events **and the actual
target HP transition**, rather than using a visual event to infer a
gameplay bonus.

| Phase | Actual state and behavior |
| --- | --- |
| Paid construction | Master emits tick 168 while provider is live BuildUp: no support event, 40 HP |
| Same-turn placement and attack | Master emits tick 167, after real paid placement and before provider's own update. Provider still BuildUp **with attack-disabled flag false**, but no support event, 40 HP |
| Same provider completed and ordinarily ready | Genuine support event tick 276 while provider Ready; actual master impact tick 277 gives 100 HP under #169 |
| Provider explicitly sold, after cooldown recovered | Actual BuildDown tick 298; master emits tick 299 while provider is still spawned and selling, no support event, 40 HP |
| Actual sale completion | Provider unspawns once, ObjectSell tick 405, 60-credit refund (880→940), no extra provider or support |

The stock lifecycle retains the same BuildUp/BuildDown rejection and
the same actual ready support event. As separately documented in B05,
the unprofiled implicit range recheck leaves the stock master at its
existing 40-HP result even when a Ready provider sends a visual event.
This is not interpreted as a new B18 error nor repaired here.

## Independent order/race controls

- Sale then attack, and attack then sale, are submitted in the same
  real queued turn (two separate paid worlds). In both, the real
  provider enters BuildDown tick 276 before the master fires that
  tick. The source provider is still spawned and its own attack-disabled
  flag is still false at the master emission; the explicit BuildStatus
  gate rejects the feed independently of that later flag update.
  There is no support beam; the master deals 40 HP. Actual resale
  completes tick 383 with one 60-credit refund.
- In a separate paid world, a fully Ready provider sends its actual
  support event at tick 276. The target has not yet lost HP, the
  provider's real reciprocal support master/receiver/sequence IDs
  and activated node are present, and its support cooldown is active.
  A genuine sale command enters the next turn, changing it to
  BuildDown tick 277 before the scheduled actual master discharge.
  The existing edge revalidation clears the assignment; the master
  deals 40 HP with no **new** support event while the provider is
  selling. The preceding beam occurred while Ready and remains part
  of the observed event history. This describes the present engine,
  not a claim of native rules for previously transmitted beams.
- A separately authored map-ready same-owner tower in range emits a
  normal support event and contributes the expected 100 HP. An
  otherwise Ready hostile foreign tower, Ready same-owner out-of-range
  tower and absent tower each yield no support beam and just 40 HP.

Thus the exact cases cover admission for a newly nonready provider,
exclusion while selling even before its attack-disabled update, and
revalidation of a real previously assigned provider in an in-flight
support sequence. All paid cases verify the actual payment, placement,
ordinary availability, live packing, unspawn and once-only resale;
credits stay 880 from placement through packing and reach 940 only
after the actual sale.

## Evidence and limits

The actual PrismSupportBeam event is subscribed by the shipping
PrismSupportFxHandler. The emitted support uses the real LaserFx
with the observed synthetic source/receiver positions and authored
32-unit visual height. The five genuine support events produce five
four-vertex meshes, each starting (5504,32,5760) and ending
(5760,0,5760). All nonready/foreign/range-absent cases produce
no extra support mesh. Offline Chromium actually draws those
synthetic Three meshes and reads red-dominant pixels near their
projected origin and midpoint; no original art is used.

Ten exact focused cases pass with 495 assertions. Independently
repeating every world without the presentation handler matches
2,882 complete game ticks: gameplay/PRNG hashes, actual credits,
HP, provider build status, support assignments/cooldowns,
production tickets and event traces. Every effect callback also
checks the real game hash before and after construction. The final
offline Chromium 147.0.7727.0 gate runs the ten cases and rejects
external origins, WebSockets and page/console errors.

The early exploratory probe treated the tick of Ready transition as
already fully operational; waiting for the actual attack availability
update is necessary for a valid ready control. An initial test-harness
assertion also incorrectly counted the pre-placement partial-payment
balance passing 940 as a sale refund. Its correction restricts
credit assertions to the actual paid placement and sale intervals.
Both issues were fixture errors, not production differences; the
unchanged exact source passes the final focused and browser tests.

Scope: ordinary implicit #169 prism provider, synthetic one-tile
buildings and regular paid placement/sale. No native build/sell
timing, original visuals, multi-hop/custom mixed-family forwarding,
active save/native/dedicated multiplayer parity or other editions
are qualified. No original game artwork, music/audio, native
executables or live game services accessed.

Commands from `redalert2`:

- `RA2_PRISM_READY_TRACE=yes bun test --timeout 60000 src/test/game/NpatchPrismReadiness.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-prism-readiness.ts`
