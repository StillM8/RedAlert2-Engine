# Campaign and trigger engineering workplan

This is an implementation-oriented inventory based on the current working tree,
not a guarantee that any specific MO mission is playable. Trigger source data,
team behavior, producers, condition matching, action execution, presentation,
and save/network state must all work together. Existing test coverage proves
only its named synthetic scenarios. The local MO rules audit is **not** a
complete scan of every campaign map's triggers.

## Current code route

1. Map trigger event/action records are represented by
   `src/data/map/trigger/TriggerEventType.ts` and `TriggerActionType.ts` and
   parsed by the map readers. Check the raw fields and reader tests before
   interpreting an action argument as a cell, house, type, or waypoint.
2. `src/game/trigger/TriggerConditionFactory.ts` creates conditions under
   `trigger/condition/`; `TriggerExecutorFactory.ts` creates executors under
   `trigger/executor/`. A declared enum or factory case only proves dispatch,
   not that the event is produced or the behavior is correct.
3. `TriggerManager.ts` owns registration, event handling and trigger state;
   individual game systems must publish the right event at the right moment.
   Inspect lifecycle/ordering and target/source identity at the actual producer.
4. Relevant regression entry points: `TriggerReaders.test.ts`,
   `TriggerConditionCorrectness.test.ts`, `TriggerActionCorrectness.test.ts`,
   `TriggerSpringing.test.ts`, and feature-specific `Ares*Triggers.test.ts`.
   Search `src/test` for further tests; names alone are not evidence of coverage.

A mechanical comparison at this working tree found 81 declared action names
and a switch case for each. That does **not** establish 81 implemented
behaviors. `NoAction` and `AutocreateBegins` return `NoActionExecutor`;
`AllowWin` also returns it, but its hold semantics are managed elsewhere by
`TriggerManager`. Both factories throw for unmatched types. The condition
factory's apparent unmatched aliases for IDs 29 and 48 share numeric values
with handled cases, so counting names alone would be misleading. Event IDs 3
and 18 are not registered in the current event enum; their meaning, relevance
to target maps, and required handling must be established before implementation.

## P0: discover actual target coverage

**Inputs:** legally owned MO/YR installation, selected campaign/map versions,
and an author-supplied list of representative missions. The scanner in
`scripts/mental-omega-audit.ts` inventories rules roots, not all map behavior.

1. Build a local-only map inventory for each selected campaign and multiplayer
   map: filename/mission identifier, source archive layer, trigger and tag IDs,
   event/action numeric IDs, argument fields, referenced teams/task forces,
   waypoints, scripts and linked objects. Design output so reports can share
   counts and synthetic identifiers without copying protected map data.
2. Compare numeric IDs against readers, enum values, factory cases **and**
   producer/executor behavior. Classify as unknown ID, parse failure, declared
   but producer absent, no-op/partial, implemented but unverified, or qualified
   for a named scenario. Treat aliases as numeric equivalents.
3. Rank by mission-blocking impact and usage. For each unknown, capture the
   reference semantics/version and exact argument encoding; don't substitute a
   nearby event merely to get past a throw.
4. Add a minimal, independently authored map or test fixture that isolates
   each behavior. Add scanner coverage for malformed and missing references,
   duplicate IDs and map-specific overrides. Decide how unsupported events are
   surfaced to players and maintainers without silently corrupting mission flow.

**Done when:** a versioned inventory can be rerun locally; each selected
mission's used IDs are classified; the team has reproducible blocking issues;
and the tool doesn't publish private asset contents by default.

## Local loose-map inventory: first evidence, not mission qualification

Run `python3 scripts/inventory-map-triggers.py /path/to/owned/install` locally.
It emits JSON aggregate numeric-ID counts and malformed-record counts, without
filenames, trigger identifiers, raw arguments, or map content. It reads loose
`.map`, `.mpr`, and `.yrm` files recursively, skips symlinks, and does not
open MIX archives. The scanner follows the **current engine reader's** event
field-count convention and assumes eight fields per action; its counts are not
independent validation of the formats. It does not resolve duplicate INI keys,
includes, overlays, archive precedence, tag bindings, or references. Counts
represent records in files found, not unique missions or successfully loaded
maps. An unreadable file or directory yields a nonzero exit status; malformed
records are counted but omitted in full from ID counts. Review aggregate results
before sharing: even counts can disclose information about a private content set.

One local run against the supplied installation found 778 loose map files,
8,945 event records and 8,851 action records, with no structural record errors
or unreadable files reported by this limited scanner. Action 13 occurred 21
times. This warrants investigation but **does not prove** that those actions
are reached, that their behavior is observable in retail, or that the relevant
missions load in this engine. Event ID 35 appeared once and is not registered
in `TriggerEventType.ts`; community documentation identifies it as Enemy
In Spotlight (see the work package below). Determine its map context and
reference behavior before implementing it. Frequent IDs such as action 99 (8,373)
and actions 53/54 (4,385/3,361) are priorities for behavioral and producer
verification, not claims of missing functionality. These numbers are a dated
local observation, not a canonical MO release inventory; rerun against the
team's exact installation and version.

**Remaining scanner work:** add archive-aware effective-layer selection using
existing VFS readers, map-level private diagnostics, trigger/tag and team
reference validation, version identification, and an explicit classification
against runtime factory and producer behavior. Independently test the format
against authored fixtures and actual engine parsing, including duplicate keys
and malformed parameter counts. The current aggregate tool only completes a
small first step of P0 discovery above.

## Safety boundary for unknown events

`TriggerReader` still records unsupported event IDs in `unknownEventTypes`
for import warnings, but also marks the affected trigger as having unknown
events. `TriggerManager.update` skips its automatic condition evaluation:
otherwise dropping one unknown event would weaken a multi-event conjunction,
and an empty resulting list would be considered true. This is a conservative
safety measure, **not support for the event**: an affected mission may stall.
The existing explicit `forceTrigger` path deliberately retains its separate
behavior; retail semantics for forcing a trigger containing unknown events
have not been verified. See the synthetic regression in
`src/test/game/TriggerSpringing.test.ts`, including a parsed mixed-case
record passed through real manager initialization and ordinary ticks. The test
uses an observer in place of action execution and is not a full map launch.

Event and action records are associated with trigger IDs case-insensitively,
including the unknown-event marker; the original ID spelling is retained on
the parsed records. A mixed-case regression is in `TriggerReaders.test.ts`.
Runtime actions 12/22/53/54 (destroy/force/enable/disable trigger) likewise
match a full ID or display name without regard to case. In the synthetic
`src/test/game/CampaignTriggerReferences.test.ts` mission fixture, selecting
a tagged scout dispatches those actions and changes the expected local flags;
selecting an untagged scout changes none. This tests the parser, selection
event, manager and executors together, not a retail mission or native parity.

Map-placed technos and cell tags resolve their attachment against the full
case-insensitive key in `[Tags]`, not the tag's display name. The tag object,
target list and retirement record keep the authored key spelling. The authored
`CampaignTagIdentity.test.ts` scenario uses a mixed-case, leading-zero key
on a courier. Repeating the definition with different case keeps one tag with
the first spelling and the last definition's lifetime and label. Selecting a nearby courier with a display-name operand does
nothing, while selecting the tagged courier arms the objective, survives a
cold save, and wins the ridge route. A movement order onto a separately
mixed-case-tagged cell sets its local objective and retires that tag. This
qualifies these synthetic paths only, not retail mission progress or all
dynamic attachment and overlapping-object cases.

Map-placed infantry with an authored subcell bind to the actual placed
tag attachment and matching subcell, instead of the first same-named
infantry on the tile. In `CampaignCoincidentInfantryTags.test.ts`, the
untagged infantry sharing a cell with two identical tagged infantry
changes no objective when selected. The real action 14 (ChangeHouse) and
action 56 (local variable set) act on each intended target separately;
the other infantry and objective are unchanged. A strict cold save before
the transfer then repeats both selections with matching trigger hashes and
retirement records. This does not qualify overlapping bridge layers,
multiple same-tag targets sharing a fingerprint.

Solo campaign selection now reaches the simulation as a recorded action
(type 16, exactly one uint32 object ID) through the ordinary command queue.
Only a valid local, currently selectable, spawned, non-limbo owned object
can emit the selection event. Existing order-context SelectUnits is unchanged
and factories require both campaign metadata and explicit solo creation
before registering the new action; multiplayer-authored campaign maps
retain their existing selection hash and action contracts. The UI selection
remains local and its hash is no longer part of the campaign simulation
hash (the multiplayer hash is unchanged). Replay/catch-up ignores viewer/live
clicks while processing recorded selections at their original turns. An
observer-style game with no UI player uses the unique non-AI, non-neutral,
non-observer player with an authored map house from GameFactory, not a
guessed name or the replay-supplied actor alone. Both event dispatch and
event 33 use that canonical authored player without assigning the viewer
a fake local player. Foreign/missing actor and foreign-owned target controls
emit nothing. The recorded action resolves the transfer and objective before
snapshot restoration, with matching preturn/final hashes. Other campaign
actions that depend on UI player identity and ReplayScreen integration
remain outside this qualification. Standard
replay wire parsing is retained; old saves missing authoritative selection
actions may still diverge and are not repaired by the new action.

The authored co-located infantry test now copies the actual recorded actions,
events and preturn hashes alongside strict snapshots, as the shipping
GameScreen checkpoint does. The preceding baseline had no recorded selection
actions and failed the strict owner roster check after transfer. The
candidate reproduces both individual transfers after settled cold checkpoints,
including successive restore, exact owner rosters and trigger tombstones,
and matching full game hash. It also exercises the real ReplayTurnManager
with a preturn hash and ignored viewer click. These are realistic headless
recorded checkpoints using the GameFactory mission, not a full browser
GameScreen/ReplayScreen acceptance.

Immediately after an explicit solo campaign ownership change, the replay
can reconstruct the same pending events as the source snapshot. The
optional nested `pendingOwnerChanges` proof (version 1) carries the exact
tick and ordered tuple per event: event type, target stable object ID,
object type and name, previous owner PlayerList slot, current owner's slot.
It is emitted only for a nonempty queue of actual ObjectOwnerChangeEvent
instances with the exact known payload shape, targets resolving to the same
live world object, canonical previous/current roster slots and current
owner roster membership. Strict restore preserves the already-reconstructed
queue only if the entire proof and count match exactly. It does not dispatch
an event, rebind arbitrary object IDs, reconstruct missing events, or rely
on a hash or count alone. Old nonempty snapshots lacking proof still fail;
an unsupported or mixed queue cannot acquire a proof. Even an empty
declared queue with unrelated live pending events fails closed in explicit
solo campaign strict restore, rather than silently discarding them.
Non-solo strict and existing permissive behavior are unchanged.

The immediate checkpoint regression records two real ownership changes on
one turn, proves history-only replay reconstructs their order/payload
and trigger hash, restores the real strict world/extension snapshot, then
observes a linked captured-object trigger returning the intended infantry
exactly once on the next tick. Full game hashes agree through continuation.
Negative controls reject wrong tick/version, missing/count-zero proof,
wrong type, target ID/type/name, owner slots, reorder, truncation, unknown
fields, missing reconstructed queue and a live mixed unsupported event
queue without any state mutation. This qualifies the named headless solo
ownership-change case only; no general pending-event codec is implied.

A separate optional nested `pendingScriptedInfantryDeaths` proof (version 1)
qualifies another exact replay-matched queue shape. The authored fixture
uses recorded selection and action 32 to destroy a tagged infantry; its
actual emitted pair is ObjectDestroy (attackerInfo undefined, incidental
false) followed by ObjectUnspawn of the same dead object. The object has
been disposed and removed from both world and owner rosters, but an
enabled event-7 trigger and its live tag retain the same reference.
The proof carries the exact tick and ordered event tuples: type, object
ID/type/name, canonical owner slot, and the explicit absence of an
attacker/nonincidental flags for destruction. Eligibility requires the
real event classes and exact fields, a terminal destroyed/disposed/
unspawned infantry, no world/roster membership or competing identity,
and the enabled trigger's retained target. Paired ordering and identity
are checked; unsupported, attributed, incidental, mixed, unpaired,
unanchored or ambiguous queues fail closed. The event does not expose
unique action-source provenance: other structurally identical uncredited
nonincidental deaths might qualify, but only the action-32 fixture has
been verified. No dead object is manufactured or retrieved by saved ID.

The real recorded replay reconstructs the same absent-world dead
reference, losses, full game and trigger hashes. Strict restore preserves
both existing events without dispatching duplicates. The next linked
event-7 trigger extends the actual timer by two seconds exactly once;
the timer then decrements normally and losses remain one. Snapshot
and live-event tamper controls cover order, type, target ID/type/name,
owner slot, attacker, incidental flag, tick/version, missing/extra
fields, a stale or ambiguous retained target, missing/duplicated pair,
mixed queue and cross-proof confusion. The previous owner-change branch
and non-solo/permissive behavior remain unchanged. No attributed combat,
rubble/other object death, mixed event queue, or general pending-event
codec qualification is implied.

Run the separate authored offline Chromium gate
`RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-campaign-pending-scripted-destroy.ts`
from `redalert2/` (no Vite required). It exercises actual
GameScreen.saveGame, ReplayManager, OPFS file and manifest, a fresh
page cold restore at tick 4, and six exact matching continued ticks with
the linked timer, one loss and the original two death events. This
is shipping save/storage and simulation qualification through a small
DOM adapter, not full renderer, native or retail campaign acceptance.

The subsequent offline Chromium gate
`redalert2/scripts/qualify-campaign-pending-owner-save.ts` uses the real
`GameScreen.saveGame` prototype method, ReplayManager, ReplayStorageFileSystem,
RealFileSystemDir and browser OPFS file/manifest. No Vite server is needed
(Bun bundles an authored button adapter; all non-loopback requests and
WebSocket connections are blocked). The actual UnitSelectionHandler
multi-selection is queued and processed as two solo actions at tick 3.
The immediate tick-4 save carries both owner-change proof rows, and a
fresh page loads identical state. The linked trigger returns the intended
infantry exactly once at tick 4; the tick-5 repeat save has one remaining
ownership-change row. Another fresh page loads that state and all three
runs agree for five more turns including full hashes, owner roster, queue
and trigger state. This qualifies the named shipping save/storage and solo
replay paths on independently authored data, not the full rendered
GameScreen/ReplayScreen or original campaigns.

The browser initially reproduced a distinct failure: the human runtime
display name differs from the authored `Lead` map house, so the linked
action 14 set its objective but silently failed to return ownership. Named
campaign trigger house operands now prioritize unique exact authored
`houseName` / map house name or section name over display/country aliases.
Case is ignored, ambiguous authored names fail closed, and numeric and
noncampaign reference semantics are unchanged. The real GameFactory
collision test uses a human nickname matching the other house after
placement and verifies the trigger resolver and actual transfer choose the
authored house, not the nickname. The next authored launch fixture deliberately supplies the human's
runtime nickname as `Guard`, identical to a different authored enemy
house. Before the map-owner fix, the enemy DEPOT was assigned to Lead's
slot, Guard's authored alliance with Support was misassigned, and the
UI's generic name lookup rejected the duplicate display name.
`Game.getPlayerByHouseName` and `resolveMapOwner` now give unique exact
authored campaign identities precedence before old aliases; ambiguous
authored names stop resolution instead of falling through. Numeric,
country, neutral/passive and noncampaign fallback remain unchanged.
`Game.resolveLocalPlayerForSession` is used by both GameLoader and
GameScreen; only explicit solo authored campaign sessions can resolve
their uniquely authored human using the exact requested runtime nickname.
Generic PlayerList display-name ambiguity remains rejected, and replay
viewers with no local player are not assigned one. If no authored
combatant identity exists the historical strict lookup remains in place.

The actual GameFactory test checks initially distinct object rosters,
Guard-Support alliance (not Lead-Support), named/ambiguous/unknown and
legacy controls, recorded selection action player slot, strict immediate
cold ownership proof and next linked return exactly once. The existing
Chromium GameScreen save/ReplayManager OPFS gate additionally runs both
the ordinary Commander launch and the colliding Guard launch through the
same two saves at ticks 4/5 and three-way cold continuation. These are
authored offline fixtures with production simulation, local-session identity
resolver, save/storage and turn replay; no full GameLoader art-rendering
path, original campaign, native or co-op qualification is implied.

Unknown actions are also recorded on their trigger. Automatic firing and
explicit forcing both skip an affected trigger, without consuming its tag or
executing the known subset. This conservative policy avoids partial mission
mutations but may stall a mission; it is not verified retail behavior. The
reader still reports unknown IDs through `unknownActionTypes` for existing
import warnings. The synthetic regression is in `TriggerSpringing.test.ts`.

The reader also marks invalid counts, truncated records, and nonnumeric event
or action type fields as incomplete. Empty-count (`0`) records remain valid.
Malformed event records suppress automatic firing; malformed actions suppress
both automatic and forced execution. These flags are conservative parsing
safeguards, not a complete format validator. Trailing fields, parameter meaning,
unsupported parameter-count variants, absent sections and malformed trigger
headers still require a version-specific audit. Warnings for malformed records
are exposed as incomplete trigger ID sets on `MapFile` and invoke the existing
unsupported-trigger confirmation for map imports; raw IDs are normalized to
lowercase. Console warnings retain the raw record. This import confirmation
uses an existing localized string, whose wording should be reviewed for both
malformed and unsupported records. Campaign, replay, LAN and already-imported
map launch paths do not yet have equivalent verified UI diagnostics.

These boundaries do not address factory cases that are declared but
behaviorally incomplete, or warning visibility
on all campaign and resume paths. Audit those independently. In particular,
define a coherent load-time diagnostic and unsupported-action policy before
claiming arbitrary maps are safe to play. A scanner ID count cannot establish
whether an affected trigger is tagged, reachable, or critical to a mission.

## Work package: spotlight simulation and events 35/66

**Why this matters:** the loose-map scan observed event 35 once. Inspection of
that locally installed map found its trigger tag attached to four `NASPOT`
structures and a link to a spotlight-results sequence. No proprietary map rows
were copied into the repository. The local rules report also lists
`HasSpotlight`, `Spotlight.Distance`, and `Spotlight.StartHeight` on several
building definitions. `src/extensions/ares/AresFeatureCatalog.ts` catalogs the
spotlight tags. `AresSpotlightRules.ts` parses the per-type settings. Trigger
events 35 and 66 now parse and share a consumer condition; event 35 is marked
rememberable and event 66 explicitly is not. There is still no simulation
producer or rendering that can discover an enemy and dispatch that event.

**Local data-path check:** `bun scripts/mental-omega-integration.ts
"/path/to/owned/install"` checks the parsed `FASPOT` spotlight configuration
against the effective local MO rules. A run on the current local installation
resolved enabled=true, start height 400, and distance 1024 with no integration
failures. This is one definition in one local install, not an independent
reference implementation or proof of in-game spotlight behavior. The integration
script loads rules and assets; it does **not** exercise map trigger parsing.

The local installation contains Ares 3.0 (`Ares.dll` reports initialized
version `20.333.289`). It also contains the original Yuri's Revenge executable.
The current Linux environment has no Windows runtime configured, so local
reference-engine execution has not yet been performed.

**Reference behavior:** [ModEnc's RA2/YR event table](https://modenc.renegadeprojects.com/Events/RA2YR)
identifies event 35 as an enemy unit entering the attached building's spotlight.
[Ares trigger events](https://ares-developers.github.io/Ares-docs/new/triggerevents.html#enemy-in-spotlight-now-66)
identifies 66 as the same discovery event, incidental and non-persistent,
whereas 35 is remembered. The [Ares spotlight specification](https://ares-developers.github.io/Ares-docs/restored/spotlights.html)
documents circling building lights versus forward-facing mobile lights,
height/distance, body/turret alignment, color flags, and visibility when
cloaked, deactivated, warped out, or burrowed. It does not establish every
detection boundary or whether a hidden visual necessarily disables detection.

Source review used the pinned Ares repository revision
[`4f1d929`](https://github.com/Ares-Developers/Ares/tree/4f1d929920aca31924c6cd4d3dfa849daa65252a)
(2016) and YRpp revision
[`61d0887`](https://github.com/Ares-Developers/YRpp/tree/61d0887eb6040cfb36af16d592e9770ceae4dfb2).
Ares `Hooks.Spotlights.cpp` creates and tracks `BuildingLightClass` objects,
positions mobile lights from their configured facing and distance, and changes
draw height/color flags. `Hooks.Deactivated.cpp` removes and recreates the light
on deactivation/reactivation. YRpp exposes `BuildingLightClass` and
`SpotlightClass` methods as jumps into the game executable, so these sources do
not reveal the native detection geometry or its target filters. The examined
Ares revision also predates the documented Ares 3.0 event 66 and is not enough
to establish its implementation path.

**Implementation sequence:**
1. Target version and the event-35 map attachment are now established from the
   legal local install. Keep the discovery note aggregate only. Next establish
   the exact event arguments, tag repeat behavior, discovery timing, and whether
   allied, neutral, cloaked, airborne, subterranean or destroyed units qualify.
2. Build on `AresSpotlightRules.ts` (per-type settings and defaults already
   parsed) by parsing general movement settings and establishing building versus
   mobile support and reference behavior for invalid values. The current parser
   clamps negative start heights to zero as a provisional safety policy, not a
   verified retail rule. Treat UI illumination as presentation, not the sole source of
   authoritative detection.
3. Implement tick-based deterministic spotlight state and discovery producer
   in the simulation, with stable object ordering and controlled randomness if
   reference tests require it. Specify circle geometry, movement, range, height,
   capture, owner/diplomacy changes, deactivation, removal and restoration.
   No empirical geometry should be presented as verified until compared to YR
   and the targeted Ares version.
4. The reader/factory/condition bridge is wired for both events: event 35 marks
   discovery as remembered, and event 66 consumes it only in the current event
   batch. Finish the producer and verify the live source/target pairing, then
   test the pairing with another delayed condition, multiple attached buildings,
   and repeated discovery.
5. Include authoritative spotlight state in hash and snapshot/restore, verify
   save continuation and two-peer lockstep, and implement rendering separately
   with documented visual-only fallbacks. Confirm one independently authored
   test map and one legal local MO scenario against a reference engine.

**Acceptance:** no longer classified as unknown, producer-to-action tests pass
for both persistence modes, failure cases and lifecycle transitions are covered,
and reference behavior plus target mission impact are recorded. Parsing tags
or displaying a light alone does not meet acceptance.

## P0: dynamic attachment and team lifecycle

The existing compatibility notes identify `mustTransfer` as retained but not
consumed for dynamically created/team-member trigger attachments. Preplaced
map objects/cells and a bounded team recruitment path exist; do not equate that
with complete mission scripting.

- Trace reading of the trigger field, team/task-force construction, member
  creation/recruitment, tag assignment, transfer and removal. Establish which
  object owns the attachment and when its lifetime starts/ends.
- Define reference behavior for reinforcement vs preplaced members, team
  disband/destruction, passenger/garrison transitions, object conversion,
  changing house, duplicate attachment and chained triggers. Specify whether a
  transferred tag is shared, copied, or moved; do not guess this from the name.
- Test a team spawned after trigger initialization, member death and recreation,
  repeated execution, a destroyed tag during dispatch, and save/restore while a
  transfer is pending. Verify stable object IDs and no duplicate subscriptions.
- Qualify the same script in two independently initialized peers and then in a
  legal target-content mission. Compare event order and tick, not just final UI.

**Dependencies:** map parser/reader and object lifecycle; stable team/object IDs;
trigger event producer and hash/snapshot coverage. **Exit evidence:** a focused
factory/host regression, deterministic continuation, and one documented target
scenario, with still-uncovered edge cases listed.

## P0: event delivery and action semantics

For each high-priority event/action issue, trace the full lifecycle:

```
authored numeric record → parsed parameters → trigger binding → producer
→ condition and house filtering → repeat/lifetime decision → executor
→ simulation mutation / presentation event → state hash / restore
```

Implement and test:

- **Ordering:** general vs specific-house events, callbacks causing nested
  events, deferred tag destruction, and a trigger disabling/destroying itself.
- **Lifetime:** volatile, semi-persistent and persistent tags; already-marked
  events, disabled and difficulty-gated triggers, and `ForceTrigger`.
- **House/object identity:** duplicate display names, neutral/observer houses,
  owner changes and removal during execution. Use player slots/object IDs.
- **Coordinates:** signed P7 integers/spreadsheet columns where supported,
  invalid waypoints and off-map cells; only apply a decoder to actions whose
  documented argument encoding actually uses it.
- **State:** local/global variables, timer values, pending events/destruction,
  `AllowWin` holds, AI-trigger gating and action-created objects. Test strict
  malformed-state rejection and restore continuation.
- **Unsupported behavior:** distinguish intentional no-op (`AutocreateBegins`
  currently) from behavior handled outside the executor (`AllowWin`). Record
  unsupported presentation or behavior rather than labeling a factory case
  as complete.

## Work package: investigate action 13 before implementing auto-creation

**Current evidence:** `src/game/trigger/TriggerExecutorFactory.ts` maps
`AutocreateBegins` (13) to `NoActionExecutor`, so dispatch returns without
changing state. This differs from `ProductionBeginsExecutor`, which resolves
P2's house and enables production. `src/game/ai/thirdpartbot/builtIn/bot/logic/ai-ini/aiTriggerDb.ts`
parses `TeamType.Autocreate`, but a source search finds no consumer of its
`autocreate` property. That database describes `Engine.ai`; map team
references instead use `src/game/trigger/TeamReference.ts` and
`TeamRuntime.ts`. The latter recruits on an explicit request; its map-object
`autocreate` field is not proof a scheduler exists. None of these paths makes
trigger 13 functional merely because the flag can be parsed.

**Reference caveat:** [ModEnc RA2/YR actions](https://modenc.renegadeprojects.com/Actions_(maps)/RA2YR)
describes P2 as the house and says the action initiates automatic creation,
but flags the underlying logic as partly or wholly obsolete in RA2/YR. Avoid
building a speculative timer or assuming Tiberian Sun behavior applies. First
find a version-matched controlled scenario that distinguishes no-op, gate-only,
and scheduled team production in YR/Ares with relevant MO mission content.

**Implementation plan once semantics are established:**
1. Inventory trigger-13 occurrences and referenced houses/team types in owned
   target maps without publishing proprietary map contents. Record whether the
   scenario uses reinforcement, AI triggers, preplaced recruitment, or factory
   production to create its teams. Establish per-house and difficulty defaults.
2. Model the reference gate in canonical house state only if it has observable
   effects. Use stable house indices; validate activation and repeated actions.
   Distinguish this gate from `productionEnabled` and AI-trigger enablement.
3. Trace team definition overlays (map, rules and AI), task-force counts,
   existing-unit recruitment, production requests, priority/max instances and
   script assignment. Use an explicit deterministic scheduler if one is needed;
   define tick order and PRNG draw consumption. Connect it to the actual bot or
   simulation host rather than leaving a parsed but unused flag.
4. Add hash and strict snapshot/restore coverage for gate/scheduler/team state,
   including removal, capture, dead factories, missing types and invalid houses.
   Avoid duplicate team creation after restore. Document behavior if the current
   AI architecture cannot execute a scripted team.
5. Test two houses where only one is enabled; before/after activation; repeated
   actions; available and missing task-force members; production disabled;
   mission script execution; snapshot continuation and two-peer fixed-input
   determinism. Compare with a reference and a local MO mission where available.

**Acceptance:** observable reference-backed behavior runs through the real
trigger-to-team-to-AI path, without unrequested immediate spawning or changes
to vanilla/skirmish behavior. If research establishes a retail no-op, record
that evidence and retain the no-op deliberately rather than inventing logic.

## P1: campaign AI and mission outcomes

Campaign AI-trigger gating differs from skirmish in the current implementation;
`AITriggersBegin`/`Stop` must be tested for the selected house and difficulty.
Investigate team membership consumption, production gates, mission scripts,
reinforcements and the `AllowWin` hold/release lifecycle with actual scenario
traces. Test AI with a fixed seed, ensure a disabled gate doesn't consume random
draws, and verify a match can terminate correctly when an unrelated tag persists
or an eligible tag is destroyed. The reference semantics for exceptions and
map-specific structures remain investigation tasks.

## Issue template

```
Title / priority / owner:
Baseline commit + dirty state; engine and content versions:
Scenario (sanitized): map class, house, trigger/tag, numeric ID and parameter types
Expected behavior + reference and version:
Observed behavior, first failing tick and log:
Parser / producer / condition / executor / UI / AI / save / network assessment:
Minimal synthetic reproduction and tests:
Dependency, acceptance cases, unsupported/unknown behavior:
Local target scenario results and platform:
```

Keep raw proprietary map content and personal paths out of public issues.


### Checkpoint before queued solo selection reaches the next turn

The authored Chromium gate initially saved at tick 3 just after selecting
two couriers, before the next simulation turn. The UI selection appeared
in the strict world snapshot, but the queue was absent from recorded
history. Cold load showed the original tick-3 state; the next live turn
transferred both couriers while the loaded turn transferred neither.

GameScreen checkpoints now capture a separate version-1
`pendingSoloCampaignSelections` payload in the extension snapshot only
for eligible explicit solo campaign input: tick, canonical local human
PlayerList slot, and ordered unique unit IDs matching the complete current
local selected set. Inputs must exclusively be CampaignSelectionAction
instances; mixed or other pending solo campaign actions, duplicate/stale
selection or missing strict snapshots reject the save rather than silently
keep a partial queue. Ordinary non-solo queues retain their prior behavior.
The background save catches this diagnostic and leaves the prior checkpoint
intact. No replay wire version changes and no speculative command is appended
to past action history.

On solo catch-up the payload must match the exact saved tick, canonical
authored local human, strict world and extension snapshots, an empty input
queue, and no historical action record at or beyond that frontier. The
fully reconstructed selected set must exactly match valid spawned owned
world objects and their actual owner roster references. The same queued
actions are re-enqueued in stored order without dispatching them or
advancing the simulation at restore. At tick zero the restore-only
frontier completes before the first simulation tick. The next live turn
then records and processes each action exactly once at that tick, after
which the future-input payload disappears. Re-saving at the same boundary
keeps the stored order even when the restored UI selection is sorted by ID.
Order is explicit saved future input, not authenticated prior replay history:
a valid permutation of the same selected set is allowed. Direct/manual
extension-state restores reject the payload; the actual solo-resume
callback must explicitly opt in to validating it, and the solo manager
enqueues only after both snapshots restore. Replay viewers explicitly
validate the canonical selected roster and tick but do not enqueue this
future input or fabricate a local player. Invalid shape/version/tick/owner, duplicate
or unrelated/missing target IDs, extra keys, conflicting future history,
missing world snapshot, non-solo session and an already populated queue
are rejected; validation has not been weakened.

The offline gate
`RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-campaign-queued-selection-save.ts`
from `redalert2/` uses actual GameScreen.saveGame, ReplayManager and OPFS
in a colliding-nickname authored campaign with a cold factory/solo
reconstruction. It saves tick 3 before processing selection, then saves
tick 4 after processing the two records and a fresh page continues with
both other runs. Five subsequent turns include the linked return exactly
once and exact full-state hashes. The headless tests also exercise
reverse ordered input, tick-zero restore-only behavior and safe rejection
of unsupported mixed/displaced/duplicate input. Full renderer/UI loading,
general future order queues and original missions remain unqualified.

The next authored ActionApi qualification confirmed a separate actual
ordinary command failure in the Guard/Guard display-name collision:
`ActionsApi.orderUnits` called the ordinary name lookup before queueing
SelectUnits (wire action 8) and OrderUnits (wire action 9), throwing the
PlayerList ambiguity error. It now uses the existing explicit solo
campaign local-session resolver only when the supplied sender is the
actual initialized local Player, and rejects a mismatched actor rather
than resolving a guessed nickname. All other sessions retain strict
display-name lookup. GameScreen constructs this API with its local
Player; BotManager's name-based wrapper path is unchanged and missions
skip that bot initialization; CombatantUi directly binds its Player
and remains unchanged. The separate alliance-target name lookup
continues to refuse ambiguous display labels. No generic PlayerList,
other target, order, or wire-format semantics are changed.

The actual authored campaign test processes and serializes both
ordinary move actions at canonical player slot 0 with their original
operands, confirms a history-only replay reconstructs the same state,
and strict cold-restores a settled checkpoint and an active MoveTask
checkpoint at tick 6. Full hashes, spatial trajectory, owner roster and
flags agree; ordinary order selection does not produce the campaign
selection event 33. A foreign colliding enemy, a name-only wrapper,
ambiguous alliance target, and non-solo duplicate name all reject
without queueing; a non-solo unique name retains the existing path.

The asset-free Chromium gate
`RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-campaign-ordinary-action-identity.ts`
(from `redalert2/`, no Vite server) runs the actual duplicate-Guard
ActionsApi, raw ordinary wire records (no action 16), actual
GameScreen.saveGame, ReplayManager/OPFS manifest and file, and fresh
page strict cold continuation of the active MoveTask. It compares
60 continued turns including another valid unoccupied-destination move,
canonical ownership, task, exact hashes and zero selection-trigger
side effects. This verifies the actual ordinary move and save/replay
route through the DOM adapter, not all action-specific semantics,
the full game renderer, original scenarios, native or stock multiplayer.


The existing NPatch defeat-structures qualification includes a synthetic
solo campaign control with Blue initialized as local but a separate
scripted enemy Amber command stream. It must not invoke the local-only
ActionsApi as Amber. The fixture now serializes the same Amber Capture
and Occupy SelectUnits/OrderUnits operands through the production action
factory, decodes them with the canonical remote player slot, and feeds
the explicit synthetic remote turn manager; the latter does not install
a UI selection sink. Its full campaign result is byte-for-byte unchanged
from the preceding source, final tick 188 and hash 2637606302. All original
NPatch gate assertions remain in place and the actual local ordinary-action
guard has not been weakened. This is a test harness, not permission for
a remote player to act through the shipping solo local UI API.

### Campaign replay raw-map admission

Campaign launch options intentionally start with no raw map CRC, since
the selected archive member is not read until GameScreen.onEnter. In the
previous implementation GameScreen only filled that option when Phobos
map include materialization produced a separate effective CRC. For an
ordinary authored mission with no includes, GameScreen recorded an empty
raw CRC and a real ReplayScreen.onEnter refused even the identical map
with TS:MapMismatch before the loader ran.

Explicit solo non-LAN campaign admission now binds a newly recorded
mission to the raw loaded VirtualFile CRC, after profile materialization
and parsing but before passing the options to the game loader. A supplied
nonempty raw CRC must match the loaded bytes, including on solo resume.
The optional Phobos effective digest remains independent and is checked
by its existing dependency-aware materializer. No noncampaign launch,
catalog choice, action wire format, simulation/profile hash or strict
checkpoint validator is changed. Legacy saves with unspecified raw CRC
retain the existing solo-load behavior without assigning historical
provenance to the newly loaded bytes; their replay-viewer admission
still refuses an absent/empty CRC. No-authored-house campaign fallback
is a separate concern: normal MapSupport validation already requires
an identifiable authored player house, so this change does not enable it.

From redalert2/:
```
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-campaign-replay-admission.ts
```

The independently authored fixture exercises GameScreen.onEnter, actual
MapFileLoader backed by a local in-memory archive, actual profile map
materialization and campaign-specific MapSupport validation, real
GameFactory construction, SoloPlayTurnManager, actual GameScreen.saveGame
and browser OPFS ReplayManager. The replay is admitted by the
ReplaySelScreen selected-replay loading handler from the actual serialized
header and then enters the actual ReplayScreen.onEnter, which constructs
its own ReplayTurnManager and strictly restores the final snapshots.
The rendering/audio-dependent HUD/world construction and game-loader
asset preparation boundaries use synthetic adapters; this is not a
full artwork/audio/UI renderer qualification. No retail resources,
gaming services, external requests or remote sockets are involved.

Stock raw CRC 630032c4 previously recorded as empty, causing actual
ReplayScreen refusal. It now records exactly 630032c4. A separately
materialized included map records raw a09ed620 and effective 4b5e6e27.
Both cases use a real authored Lead human displayed as Guard, with an
authored enemy also displayed as Guard. The viewer remains without a
local Player; its own selection does not affect simulation. At tick 3
it processes exactly two recorded action-16 operands in order, canonical
player slot 0 and actual targets 3/4, follows the linked return exactly
once, and agrees with every sampled live tick from 3 through 8 and the
strict final restore (full game/trigger hashes, ownership, rosters, flags).
The same saved replay resumes exactly in solo mode. Replacing raw bytes,
altering a dependency while preserving raw bytes, supplying a mismatched
launch CRC, or using an altered-map resume are all refused before game
construction. Viewer admission with empty raw CRC is refused; stock
legacy solo resumes with absent and empty metadata still work and do not
retroactively bind a digest. The test gates neither actual retail map
archives nor deferred content-identity changes that may need separate
qualification.

The raw-CRC binding is also explicitly excluded for options carrying
C&C Net session metadata, matching the pre-existing profile-map dependency
policy. The offline gate separately probes actual GameScreen.onEnter
with valid-shaped network-marked campaign options and an authored
`MultiplayerOnly=yes` solo skirmish map. Both retain their original
unspecified raw CRC at the GameLoader boundary. The probes deliberately
stop there, before asset loading or simulation/network setup: they
qualify admission scope, not a C&C Net game or complete skirmish run.

### Deferred map archive replay content identity

The shell already prepares deferred profile MIX layers before capturing
GUI consumer hashes, but local standalone MMX/YRO containers are
intentionally deferred until map selection/loading. Such containers may
also supply hashable simulation INIs at MapOverride precedence. A real
synthetic YRO fixture containing the authored mission and a replacement
rulesmd.ini exposed a separate bug: the loaded rules produced 67 HP
couriers and a new prepared identity, while GameScreen persisted its
pre-map shell identity. The actual Load Game screen admitted a fresh
shell with a changed archive, yet rejected the identical already mounted
archive. Neither result proved content equivalence.

For explicit single-human campaign recordings and their local replay/save
admission, the selected profile's deferred local map archive pass is
completed before refreshing the Engine identity. This uses the existing
idempotent VFS archive loader and Engine.prepareMatchContent generation
tracking, not a new archive policy or an eager shell dependency. New
GameScreen records and background markers use the actual prepared
identity; the direct solo resume, Load Game, replay list, ReplayScreen
and background recovery compare existing saved identity against the
prepared graph. The replay screen retains its separate raw-map CRC and
effective include digest checks. Construction is refused if the
prepared identity changes while loading. The preparation helper verifies
the same selected VFS/profile/engine/mod around asynchronous mounting.

The predicate requires explicit campaign options, one identified
non-observer human and no C&C Net session/initial alliance metadata;
the actual writer additionally requires a non-LAN single-player launch.
No new behavior is assigned to unknown or inferred legacy map flags.
Noncampaign and network replay identity comparison, version checks,
strict state validators, action format and profile compatibility hash
are unchanged. A saved stale pre-mount identity is rejected rather
than rewritten. Background recovery still checks version/profile/mod
metadata before reading the selected automatic checkpoint; hash comparison
uses the checkpoint's actual recorded options and occurs before launching.

From redalert2/, run:
```
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-campaign-deferred-identity.ts
```
The independently authored binary YRO contains the real map and the
overriding authored rules. The actual VirtualFileSystem loads it
through the deferred map archive pass, actual Engine rules preparation
refreshes identity, and GameFactory uses those rules. The baseline
shell identity was 27437af1.yr.mod:none.none versus the actual prepared
44c1dbd5.yr.mod:none.none (courier HP 67); the previous GameScreen
incorrectly recorded the shell identity. On the corrected source the
selected original archive saves and restores from a fresh shell and
an already-mounted graph. A replacement archive with the same mission
bytes but authored HP 73 prepares 9cf59e53.yr.mod:none.none, and is
refused. The actual browser OPFS save, LoadGameScreen route, strict
cold GameScreen resume, ReplaySelScreen, ReplayScreen playback and
strict final restore agree on tick, complete game/trigger hashes,
owner rosters and local variables. The real auto-checkpoint writer and
Gui background recovery agree on the prepared identity, refuse changed
or stale legacy content; a malformed binary-header options payload is
also refused. The earlier raw-map admission gate remains green.
The fixture substitutes only asset-dependent preparation, theater,
presentation boundaries and in-memory imported-file access; actual
archive parsing, generation, rules, profile hash, game, routes and
replay/checkpoint state are exercised. Native/retail and actual full
visual/audio loading remain unqualified.

### Immediate checkpoint after a single selected infantry move (Batch49)

An ordinary solo ActionsApi move queues two actions: SelectUnits (8) and
OrderUnits (9). Saving before the next simulation turn previously rejected
that pair as mixed input, even with a single already-selected infantry and
a valid ground destination. The checkpoint can now carry precisely that
future move. It neither advances the simulation to save nor writes the
unexecuted actions into historical records.

The existing pendingSoloCampaignSelections key uses a new strict version 2
for this case, with exactly tick, canonical playerId, singleton unitIds, rx
and ry besides the version. A v1-only reader rejects v2; old v1 selection
snapshots keep their original meaning. Both queued actions must have the
canonical human as their sender. The live, selectable, owned infantry
must still be the sole UI selection at the saved frontier. Only a running
explicit solo campaign, unqueued Move and canonical in-bounds map cell with
no object, bridge or explicit bridge mode qualify. A lone order that depends
on previously cached order selection, multiple units/pairs, a pending
Action16 mixed with the pair, alternate order/target types and waypoints
remain unsupported. This is not a universal right-click save codec.

A strict solo restore first replays the committed turns and restores its
world and extension snapshots, validates the selected actor and tile,
then rebuilds the two live inputs through the ordinary action factory.
At the next live turn both are recorded once, in order. A strict explicit
viewer validates the saved frontier without queueing either action. A
direct extension restore cannot consume future input. Neither action is
queued if the frontier, actor, tile or metadata are invalid. This does
not alter normal orders, simulation rules or replay action bytes.

Run `bun test src/test/campaign/CampaignQueuedMoveSave.test.ts` and
`RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-campaign-queued-move.ts`
from redalert2/. In the synthetic duplicate-Guard mission, the untagged
courier is selected at tick 0 and a move to (18,22) queued at tick 3.
The real GameScreen manual save in browser OPFS contains only the tick 0
history plus separate future input. A fresh page strictly restores it,
records the exact 8/9 bytes at tick 3, and agrees for 35 ticks through
arrival. The following save has no pending payload. The browser gate uses
authored local content and presentation adapters, not a retail mission.

### Strict tick-zero no-input campaign checkpoint (Batch50)

The previous solo turn manager recognized a zero-tick restore boundary only
when the saved frontier carried pending campaign selections or orders.
An actual freshly initialized authored campaign saved at tick zero with
ordinary world/extension snapshots and no pending action did not enter
catch-up at all: the first live turn advanced straight to tick one. A
snapshot with world version 987654 was therefore silently ignored instead
of going through the strict world restorer.

In an explicit canonical local solo campaign, a zero-tick save carrying
either snapshot now has one restore-only boundary even when its queue is
empty. Before applying either snapshot, the existing structural parsers
check both envelopes; the world snapshot must denote tick zero and a
started game. A snapshot-backed checkpoint cannot contain action history
at that frontier. Then the existing strict world and extension restorers
run in their original order and catch-up completes with no simulation
advance. The next live turn still records tick zero normally. A zero-tick
record-only legacy replay without any snapshot has no additional turn;
single-snapshot legacy payloads restore only the provided snapshot.
The older pending-selection and pending-move codecs and nonzero
record-only catch-up retain their previous behavior. This is not a
transactional rollback for arbitrary malformed semantic state: structural
envelope refusals happen before mutation, and existing semantic
validators continue to govern the remainder.

The independently authored deferred-YRO campaign browser gate writes an
actual GameScreen save into OPFS before the first simulation update,
with a synthetic UI-only control-group assignment through UnitSelection
as the visible restore probe. LoadGameScreen admits its real prepared
content identity, a fresh GameScreen constructs its solo turn manager,
and the same pre-animation catch-up loop as GameScreen.onGameStart
restores the group without advancing time. A plain live run and the
resumed run recall the group and record the same tick-zero selection,
with eight matching future tick hashes and game/trigger state samples.
ReplaySelScreen/ReplayScreen show the same committed tick-zero state,
including the group, without a local player or future-input injection.
Two parseable, same-identity OPFS saves corrupted at the world/extension
version refuse before either snapshot is applied, leave the fresh world
unchanged, and the next turn returns false. The viewer already refused
malformed zero-tick snapshots through its normal terminal restore; tests
retain that behavior without claiming viewer transactional rollback.

Run `bun test src/test/campaign/CampaignTickZeroSave.test.ts` and
`RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-campaign-tick-zero-save.ts`
from redalert2/. The browser fixture adapts only asset-dependent
initialization/presentation and explicitly drives the shipping
turn managers; it does not load retail content or native clients.

### Canonical scripted mission outcome identity (Batch51)

WinLoseExecutor already resolves an authored Win/Lose house to a player
and records both its display label and canonical slot in the in-memory
trigger outcome. The old Game.end chose the label first. In the authored
relay mission launched with player nickname Guard (also the enemy's
authored house), Win Lead completed as defeat and Lose Lead as victory.
Even a noncolliding nickname could not fix the independent viewer defect:
the replay has no local UI player, so the authored human's win looked
hostile and the AllowWin hold could be bypassed.

For an explicit solo campaign with a unique canonical human, Game.end
now consumes the already-resolved canonical slot as the player object
instead of doing another house/name lookup. A present invalid slot throws
rather than falling back to a colliding alias; the existing legacy path
without a resolved slot is unchanged. The outcome evaluator uses the
canonical authored human's perspective even when the viewer has no
local UI player. Friendly, allied and hostile target relationships and
AllowWin gating are then computed by the existing logic. Non-solo
campaigns keep their previous identity path. This does not modify the
wire action format, rename players, weaken lookup/restore checks, or
serialize an unverified pending outcome; replay reconstructs the
actual trigger and deferred request. Unscripted/ForceEnd fallback and
arbitrary unresolved authored house semantics are not newly qualified.

The authored mission regression covers the colliding and ordinary
nicknames, named Lead/Guard/Support wins and losses, and actual Win/Lose
actions held by AllowWin until an authored elapsed trigger destroys
the persistent hold tag. Both deferred cases save before the request
and again with the real pending outcome. Strict cold resumes and a
no-local-player replay viewer agree tick by tick with the uninterrupted
game's outcome, target, continuation, world and trigger hashes. The
defeat cases retain living human units; no destruction-based victory
heuristic substitutes for the script. A malformed present slot control
rejects before committing an outcome.

From redalert2/, run `bun test src/test/campaign/CampaignOutcomeIdentity.test.ts`
and `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-campaign-outcome-identity.ts`.
The latter uses the actual deferred synthetic YRO, GameScreen OPFS saves,
LoadGameScreen admission and strict solo catch-up, actual ReplaySelScreen
and ReplayScreen playback of a terminal save, and real ScoreScreen
presentation/routing from the authored result. Lead's held victory and
Guard's held loss both request the outcome on tick 64 and release it on
tick 121 (58 paired boundary samples each); Lead's actual scripted loss
ends tick 64 (42 paired samples). All use the colliding Guard nickname,
record a canonical slot-zero selection at tick 3, and yield the intended
Victory/Next Mission or Defeat/Retry. The fixtures adapt asset-dependent
initialization, rendering and score presentation boundaries; they do not
claim retail mission, native client, or full asset qualification.

### Automatic authored-human defeat without an explicit outcome action (Batch52)

The preceding scripted Win/Lose fix did not cover maps with no authored
Win, Lose, or ForceEnd action. In a new independently authored scenario,
selection arms the relay countdown. The eventual real action 119
(DestroyAll Lead) destroys the human's two infantry without attribution.
Guard and allied Support each retain one actual asset and remain hostile
to each other. The existing defeated-player update marks Lead defeated
at tick 78. Live play ends at tick 79 with the existing automatic
force-end loss (scripted=false); the no-local-player record-only replay
instead reached the same tick and simulation hash, yet left the game
Started with no result. A world snapshot could obscure that result
mismatch by supplying the saved Ended status.

The existing explicit solo campaign authored human now supplies the
automatic loss criterion and the unscripted fallback result perspective.
The earlier scripted outcome and pending AllowWin guards run first,
and the existing generic observer and no-hostile-player end policies
remain unchanged. No automatic victory is added to a sandbox/no-outcome
mission, and no observer qualifies as a human merely because they have
resigned or been defeated. The actual authoring factory assigns one
human, and here that human becomes defeated but **not** an observer:
the defeat update excludes them from combatants before checking for
remaining human conflict. Campaign single-player also disables the
voluntary Observe control. This fixture therefore does not establish
a separate observer-transition defect, and no observer eligibility
or voluntary resignation behavior is modified.

The strict save before the authored destruction, uninterrupted live
play, record-only viewer and strict terminal snapshot viewer match at
every compared tick and all report the same loss while both surviving
AI houses remain in conflict. Control cases preserve the same
no-script sandbox behavior when Guard or Support is destroyed, or
neither is lost; the authored non-solo path and explicit ForceEnd
remain unchanged. The earlier held Win/Lose, tick-zero checkpoint
and pending selection/move tests remain green.

Run `bun test src/test/campaign/CampaignExhaustion.test.ts` and
`RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-campaign-exhaustion.ts`.
The browser uses the actual deferred synthetic YRO, GameScreen
manual OPFS saves, LoadGameScreen admission and strict catch-up,
ReplaySelScreen/ReplayScreen for both record-only and terminal
snapshot replay, and real ScoreScreen showing Defeat and Retry
to beacon.map. All 57 samples from tick 23 through tick 79 match;
the replay contains one canonical slot-zero selection at tick 3.
These are authored/synthetic presentation-adapted checks, not
retail/native qualification. The terminal automatic replay writer's
in-turn recording frontier is a separate issue, not changed here.

### Automatic solo terminal replay recording frontier (Batch53)

The actual GameScreen on-end handler runs synchronously inside a solo
simulation turn. Previously it called Replay.finish(currentTick) and
ReplayManager.saveReplay before Game.update advanced the terminal tick.
This produced genuine automatic, record-only OPFS artifacts that stopped
one simulation turn early. On independently authored fixtures the held
scripted win recorded 120 instead of 121, the true scripted loss 63
instead of 64, and automatic human exhaustion 78 instead of 79. The
terminal viewer had no outcome despite the real game reaching its score
screen. A stock offline skirmish similarly recorded 47 instead of 48.

The existing solo turn manager now exposes a callback on the actual
successful synchronous turn commit. The GameScreen end handler still
stops simulation immediately and follows its original result/score path,
but finalizes and saves the automatic replay only after that current
turn has completed. No additional tick is run and no constant is added
to the timestamp. A terminal event outside a turn uses the existing
frontier; a failed update, failed strict catch-up or disposed turn
cannot publish its partial state through a stale deferred callback.
A zero-tick strict restore-only turn can commit without advancing time.
The automatic replay retains its original record-only format. There is
no change to past replay extent, manual/background checkpoints, quit
or disconnect saves, multiplayer turn managers or simulation identity.

The actual browser gate drives the shipping GameScreen onEnd handler,
automatic ReplayManager OPFS write, real five-second score-route
handoff, supplied ScoreScreen result view and retry/continuation, and
ReplaySelScreen/ReplayScreen playback. The held-win fixture also issues
a genuine second selection action on the terminal turn (tick 120);
both historical inputs (ticks 3 and 120) are strictly before the
saved actual frontier of 121. The record-only viewer matches every
sample through the terminal tick, including the outcome and captured
world (apart from UI selection) and extension snapshots. Scripted
loss and automatic exhaustion likewise match through their terminal
ticks. A separate actual stock offline skirmish, with ordinary serialized
SelectUnits/Move and authored destruction of the opponent, exercises the
same GameScreen automatic recording and ReplayTurnManager playback;
its terminal extent and simulation hashes match through tick 48.

Run `bun test src/test/network/SoloTurnCommitFrontier.test.ts` and
`RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-campaign-terminal-recording.ts`
from redalert2/. All content is independently authored and
asset-dependent presentation setup is adapted. This is not a
retail/native or live service test. The previous truncated replays
are not silently reinterpreted as longer histories.

### Solo campaign resume checks the recorded turn (Batch54)

The solo recorder samples simulation state **before** executing commands at
tick 300 (and each subsequent 300-tick interval). ReplayScreen checked those
samples, but GameScreen only copied them to the next recording: solo catch-up
never checked the history it was using. A save with a different, valid recorded
courier click proceeded past the first mismatch. With no snapshots the
unmodified engine accepted the wrong history at tick 310. With snapshots it
reached 310 and entered the strict restorers before an unrelated trigger
reference was rejected.

GameScreen now passes the recorded samples to SoloPlayTurnManager. Authored
solo campaigns check them before dequeuing or executing commands at the sampled
tick. A mismatch stops further turns there, before frontier snapshots, pending
input, or terminal replay publication. No samples are generated for old saves.
A separately supplied hash *at* finishedTick, if present, follows the viewer's
existing convention: it describes the post-restore frontier and is checked after
the restorers; its rejection does not roll them back. Beyond-frontier samples
and contradictory samples for one tick are refused. No game rules, hash
function, recording format or noncampaign resume policy changed.

Offline Chromium uses two independently played legal campaign histories. The
alternate click produces 1692530644 at tick 300; the primary click produces
1473671168. Substituting the actual other click's serialized action into a copy
of the OPFS save leaves both its player slot and operand valid. Both snapshot
and record-only variants now stop at 300, before the next recorded command and
before any terminal write. The untouched save (two genuine clicks, ticks 3
and 300) resumes at 310 and publishes its automatic record-only replay at 361.
All 52 sampled live, restored, and viewer frames match through the river-route
ending, with one stored pre-turn sample and unchanged action history. This
checks deterministic consistency, not file authenticity.

Run `bun test src/test/network/CampaignResumePreTurnHash.test.ts` and
`RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-campaign-resume-preturn.ts`
from redalert2/. No live service, retail content or audio is used. Solo chat
history was not qualified: the shipping game installs its chat recorder only
for server games; there is no supported solo event source for the proposed
chat/taunt history case.

### Offline skirmish record-only replay seed (Batch55)

The same solo terminal recording path covers offline skirmishes. The real
SkirmishScreen reserves game ID "0" and aligns its millisecond wall-clock
timestamp to a whole second for save compatibility. GameScreen stores whole
seconds in the replay header; LoadGameScreen already reconstructs milliseconds.
ReplayScreen instead passed seconds as the RNG seed sequence. ReplaySelScreen
also used seconds when resolving random player colours. The numeric ID matters:
Prng combines a numeric seed with its sequence, whereas nonnumeric IDs use
their CRC. LAN launches allocate UUIDs or timestamp-random IDs, and the server
topic protocol uses a game identifier containing the max-player digit at index
2; neither uses the offline lobby's "0" sentinel.

The viewer and matching-version replay details now reconstruct milliseconds only
for that exact reserved ID, one named human and a populated AI roster, with no
campaign, CnCNet-session or initial-alliance metadata. Other identifiers,
older-version informational details, network-marked and campaign records keep
their previous behavior. This is interpretation of the existing offline replay
header, not a format migration, seed change to live games or manual-load change.
Recordings made from older unaligned launch timestamps cannot recover the lost
subsecond seed and are not retroactively repaired. No checksum is weakened.

A silent asset-free browser gate calls the real skirmish start handler and
RootController, then GameScreen with a genuine Training Dummy AI, authored
terrain and random countries/colours. The aligned launch timestamp
1798358400000 is stored as 1798358400; actual SelectUnits and Move actions are
recorded at zero. The authored skirmish ends at committed tick 326, retaining
the tick-300 pre-turn hash 1466546460. The old selector showed the wrong player
colour and the viewer began with hash 3314312499 instead of 504945363, then
failed its stored hash at tick 300. The corrected selector shows the actual
human colour without modifying the displayed or stored timestamp, and the
real viewer reproduces all 326 simulation/PRNG/roster samples, including the
terminal frame, from the automatically saved OPFS record-only replay. The
world and extension snapshots are absent. The B54 campaign catch-up checks
and synthetic native-session controls remain separate.

Run `bun test src/test/network/ReplaySeedTimestamp.test.ts` and
`RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-skirmish-replay-seed.ts`
from redalert2/. Tests use only individually authored map/rules and an adapted
asset-dependent loading/presentation boundary; no retail/native content,
live service or audio was used.

### Keep ordinary match score routes outside campaign continuation (Batch56)

GameLoader's campaign metadata is absent for an ordinary skirmish, but
GameScreen fell back to Game.getCampaignState(), which always returns a
truthy object of default session values. The end handler then unconditionally
merged a second campaign-state object. ScoreScreen therefore interpreted
genuine stock matches as campaign missions. The visible win label was
correct but Continue navigated to CampaignSelection (screen 23), not the
original Skirmish menu (screen 1). An actual stock defeat showed Retry and
Return, and the Retry callback did nothing because no campaign launch existed.

Only a GameFactory-admitted campaign game now sets campaign state in
GameScreen. Both initial capture and terminal merge use the simulation's
explicit campaignMode flag, while preserving the original campaign merge,
result and scenario routing. The underlying simulation's default-state
getter, score table result rules, score navigation's legitimate campaign
contracts, terminal commit callback and replay format are unchanged.

The authored-only browser gate starts actual skirmishes through
SkirmishScreen and RootController, runs GameScreen to real terminal win
and loss, and passes its actual score route to ScoreScreen with the real
ScoreTable rendered in an adapted DOM shell. Both outcomes have one
Continue callback which sends the original Skirmish route and its exact
params, with no campaign state or fabricated retry. Each automatically
written record-only OPFS replay and actual viewer match all 326
simulation frames, including the genuine tick-300 checkpoint. Real
authored campaign win (alternate river route) and scripted defeat
(retry beacon) serve as separate controls through the same terminal
record-only replay and score-screen entry. A separate actual two-human
non-solo engine match ends through the GameScreen terminal handler with
an offline LAN transport adapter. It leaves the room once, uses ordinary
score report polling and continues to the exact supplied fallback route
without campaign context. No retail content or audio is needed. This is
not a LAN transport, native/platform or live service qualification.

Run `bun scripts/qualify-skirmish-score-route.ts` with the local Chromium
path in RA2_CHROMIUM. Focused regression:
`bun test src/test/campaign/CampaignProgression.test.ts src/test/network/SoloTurnCommitFrontier.test.ts src/test/network/ReplaySeedTimestamp.test.ts src/test/network/CampaignResumePreTurnHash.test.ts`.

### Isolate Ares campaign score background from ordinary match visuals (Batch57)

A side may declare both `CampaignScore.Background` and
`MultiplayerScore.Background`. ScoreScreen previously selected the campaign
image whenever it existed, regardless of the correctly resolved score route.
That meant Batch56 correctly returned ordinary matches to their menu, yet
displayed the wrong authored background beforehand. The side INI's campaign
background is now considered only while the score context is a campaign.
Ordinary skirmish and multiplayer score art follow the existing custom pair
and retail fallback selection; absent images continue to fall back normally.
This changes a visual selection only. Score result, retry/return, simulation,
replay, palette fallback policy and music/theme handling are unchanged.

The offline browser gate derives both backgrounds from actual side rules and
ends authored stock and two-human non-solo matches through the real
GameScreen terminal method. The latter uses an offline LAN transport adapter,
not a live LAN qualification. A real campaign's trigger selects its alternate
continuation via the same score route. Each enters production ScoreScreen,
renders its real ScoreTable and passes its actual selected sprite through
production JsxRenderer, SHP/palette decoding and WebGL batching. All images
and their tiny palettes are independently authored in memory. In baseline
stock and non-solo matches the wrong mission image produces 384 blue pixels
and no ordinary red pixels. The corrected ordinary match uses the authored
ordinary red background (384 pixels, zero blue); real campaign uses blue,
missing campaign image falls back to the authored ordinary pair, and an
ordinary match with campaign art present but its ordinary image missing uses
the fallback green pair. Missing all artwork yields no sprite. Score
buttons continue to route to their exact respective destinations. A focused
test reuses the same ScoreScreen instance for campaign, stock, non-solo and
another campaign; no mission background leaks between contexts.

Run from redalert2/:
`bun test src/test/gui/CampaignScoreBackgroundIsolation.test.ts` and
`RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-ares-campaign-score-background.ts`.
No audio is played or generated. This is not a full native renderer,
retail asset, live LAN or platform qualification.

### Campaign score background requires a complete image/palette pair (Batch58)

Batch57 qualified campaign-only background selection but intentionally left
its palette policy untouched. An authored campaign score SHP is paired with
the existing selected multiplayer score palette. Checking only for the
campaign image allowed a missing authored palette to reach the JSX sprite
renderer, which throws for the missing palette before rendering the result
table. An ordinary match already checked both members of its image/palette
pair.

The campaign candidate now uses the same existing pair-availability check
as ordinary score art. If the selected authored palette is missing, a
complete ordinary fallback pair is used; if none exists, the score table
and navigation still render without a background. A campaign image is
never silently recolored with an unrelated fallback palette. A complete
campaign pair still takes precedence, including when no ordinary image
exists. Scope is missing asset files, not malformed images, malformed
palettes, transition art or music. No game, replay, outcome or navigation
logic changed.

The extended authored offline Chromium score gate uses actual terminal
campaign score routing, actual ScoreScreen/ScoreTable and production JSX
SHP/palette/WebGL sprite rendering. Two new campaign cases retain the
mission image but omit its authored palette, with and without a complete
fallback pair. The former must show only the fallback graphic (384 green
pixels); the latter must show no sprite, while both still display the
actual result and route Next Mission to the authored river scenario. A
stock game with an incomplete authored pair remains an ordinary fallback
control, and all seven Batch57 cases remain in the gate. The focused
campaign test additionally retains the mission pair alone to establish
that the ordinary image is not necessary.

Run from redalert2/:
`bun test src/test/gui/CampaignScoreBackgroundIsolation.test.ts`
and `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-ares-campaign-score-background.ts`.
No retail assets or audio, native rendering or live transport are used.

### Honor explicitly authored Ares campaign score palette (Batch59)

The [pinned Ares score screen documentation](https://github.com/Ares-Developers/Ares-Docs/blob/84147a4f224d106f3b1ab503a4a07bf8fed3d6ab/_sources/new/sidescountries/scorescreens.txt) identifies
`CampaignScore.Palette` as the palette for campaign score artwork, distinct
from the ordinary multiplayer score palette. The engine's campaign score
rules parser and presentation descriptor omitted that key. As a result
even a complete authored mission image and separate palette were drawn
using the ordinary score palette, and a mission image with its own valid
palette could incorrectly be rejected when the ordinary palette was absent.

The optional, case-insensitively parsed and trimmed campaign palette now
flows through the actual side/country descriptor into ScoreScreen. Only
its campaign background pair uses that explicit palette; ordinary matches
continue using their own palette. If an explicitly requested campaign
palette or its image is absent, select an existing complete ordinary
pair, or no background if there is none. Do not reuse an unrelated palette
for a missing mission pair. If the key is absent or blank, preserve the
existing B57/B58 implicit palette behavior. The documented default
campaign artwork/palette combinations, palette-only default background
selection, transition/animation art and music remain outside this
explicit authored-background scope. No simulation or replay format changed.

The expanded browser qualification runs actual authored terminal games
and production ScoreScreen with the real score table and continuation.
The sprite uses the production Engine lazy resources over the authored
in-memory VFS, SHP/palette decoders, JSX sprite renderer and WebGL. The
ordinary palette's mission-image color index is deliberately yellow when
separate mission palette metadata exists; only the distinct authored
mission palette gives the correct 384 blue pixels. New cases cover both
complete pairs, mission-pair-only admission when the ordinary palette is
missing, explicitly missing mission palette with complete ordinary
custom/fallback pairs or no pair, missing mission image, and stock/LAN
palette isolation. All existing ten Batch57/58 controls stay in the same
gate. Focused tests additionally exercise the palette-only parser and
blank-key controls and actual score selection with independent pairs.

Run from redalert2/:
`bun test src/test/compatibility/AresSideExtensions.test.ts src/test/gui/CampaignScoreBackgroundIsolation.test.ts`
and `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-ares-campaign-score-background.ts`.
All art is independently authored synthetic data. This is not a full
retail campaign visual, native/platform or live-network qualification.

### Use complete documented default Ares campaign score artwork (Batch60)

The [pinned Ares score screen page](https://github.com/Ares-Developers/Ares-Docs/blob/84147a4f224d106f3b1ab503a4a07bf8fed3d6ab/_sources/new/sidescountries/scorescreens.txt)
specifies campaign background/palette defaults for the first two sides
and all remaining sides. Previously ScoreScreen considered only an
explicit campaign image; a complete default pair in the VFS was
ignored, even with an explicitly authored campaign palette. Actual
authored campaign scores consequently used unrelated ordinary art.

The campaign-only selector now resolves the documented filename pairs
by authored side order: first `ascrbkmd.shp`/`ascore.pal`, second
`sscrbkmd.shp`/`sscore.pal`, others
`sycrbkmd.shp`/`yscore.pal`. The existing legacy side adapter is
used if no usable side index/order exists. A palette-only declaration
can pair with its side's existing default image. Explicit image or
palette declarations remain authoritative: a missing explicit asset
does not fall back to another campaign image or recolor the default
image with an ordinary palette. If an authored campaign image omits
its palette, prefer its documented default palette when the pair
exists; retain the previous implicit ordinary-palette path only for
that older authored-image case when the default pair is unavailable.
When there is no complete candidate campaign pair, ordinary complete
pairs or the score table alone retain the prior fallback policy.
Ordinary matches do not resolve campaign defaults. No simulation,
score result, navigation, replay, transition or theme code changed.

The new asset-free Chromium gate mounts tiny independently authored
SHP and palette bytes under the documented names, including other-side
decoys, so selection is observable through the production lazy VFS,
JSX sprite decoding and WebGL pixels. Real authored terminal campaigns
with GDI, Nod and a custom fourth side reach ScoreScreen through the
actual GameScreen handler; the custom side's authored order is 3.
Baseline used ordinary art (384 red pixels) for each complete default
pair and the palette-only authored campaign. The corrected selector
must render the respective default pair, and a distinct explicit
palette on the default image when present. Controls include missing
image with explicit palette present, missing explicit palette with
default palette present, missing default image/palette, explicit
image-only legacy palette fallback, missing explicit image with an
existing default pair, no complete pair, and genuine stock/2-human
non-solo controls. Each uses the real result view and click callback
for its original Next Mission or Continue destination. Prior
Batch57–59 authored explicit-art, fallback and palette controls remain
separate in their original browser gate.

Run from redalert2/:
`bun test src/test/gui/CampaignScoreBackgroundIsolation.test.ts src/test/compatibility/AresSides.test.ts`
and `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-ares-default-campaign-score.ts`.
This is static background selection for authored side order and
recognizable existing file pairs, not sparse-index, malformed assets,
transition/animation, retail artwork, audio, native platform or
live LAN qualification.
