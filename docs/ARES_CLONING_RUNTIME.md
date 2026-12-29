# Ares 3.0 CloningFacility / Cloneable / ClonedAt / ClonedAs

## Pinned semantics

* [Ares 3.0 manual, Factories and Cloning](https://github.com/Ares-Developers/Ares-Docs/blob/84147a4f224d106f3b1ab503a4a07bf8fed3d6ab/_sources/new/buildings/factoriesandcloning.txt), exact gh-pages commit `84147a4f224d106f3b1ab503a4a07bf8fed3d6ab`. Normal infantry uses Cloning vats, vehicles use same-Naval CloningFacility, and explicit ClonedAt replaces the defaults. A valid substitute is of the same object category; blocked exits give no replacement or refund. A real Factory= building is not a cloning destination.
* [Antares BuildingExt::ExtData::KickOutClones](https://github.com/Phobos-developers/Antares/blob/9ae89e3296ac726b48863c634ea331e19eccf405/src/Ext/Building/Body.cpp#L1046-L1107), exact reference commit `9ae89e3296ac726b48863c634ea331e19eccf405`, confirms both default paths, explicit-only sources, object-category check and discard when kickout fails. The reference describes behavior, not code reused here.

## Runtime

The previous engine ran the legacy vat loop independently of the Ares implementation, which bypassed Cloneable/ClonedAt/ClonedAs. Its newer branch incorrectly required CloningFacility for explicit ClonedAt, accepted unintended category/naval sources, assumed a FactoryTrait on factory-less clone facilities, and could abort the tick after the original paid unit was created.

Both paths now share one source-selection and delivery routine after successful paid delivery and ticket accounting. Only owned, live deployed ready sources are considered; a directly named non-factory building needs no Cloning or CloningFacility tag. Infantry default selects ordinary vats; vehicle default selects matching Naval CloningFacility. Explicit ClonedAt replaces both defaults and accepts a legally exiting unit independently of the source's Naval flag. Declared non-matching or absent substitute rules suppress cloning, not the paid original. Registered substitute and source names use case-insensitive matching.

A clone is kicked out at a real immediately adjacent free cell around its source's foundation using existing terrain and occupancy queries. Infantry reserve an available subcell; blocked/restricted cells are not bypassed by distant placement. If no exit is available the tentative unit is disposed and ownership removed without a destroy/bounty/refund/extra queue or phantom unit. Successful clones use actual GameObject creation, normal ownership, Academy handling, spawn and production notification. The owner pays the original ticket once; no second production count is recorded. Legacy vats retain their existing trait identity but do not grant/enqueue ordinary paid infantry and never consume the paid queue. No fake FactoryType or own factory count is introduced for explicit or vehicle cloning facilities.

## Exact qualification

Recreated previously qualified eleventh historical commit `24001377d332611918bc801d3cf0738c71b523d0`, exact source tree `92b97bb8891f486b60aa1e05f07b54015f5e99b9`, local recreated commit `abc1dc797209183bcc1220fc780b15e56b15f17a`. Source-only delta; no retail data.

Authored GameFactory skirmishes use ordinary ActionsApi production and engineer capture through SoloPlayTurnManager. Paid product costs $100 in each positive test; one normal unit and only the expected free units emerge at the actual source locations. A $300 alternate infantry type is delivered for free in both explicit and default-vat branches. The real Factory= decoy, Cloneable=no, unknown/cross-category ClonedAs, blocked enclosure, and no-paid-factory cases all reject the relevant clone or order; a captured neutral-to-owner facility changes which combatant can clone. A partial paid ticket is independently recreated, deliberately advanced by seven ticks, strictly restores original credits, spent payment and progress (world and extension snapshots), and delivers exactly the same paid and clone units with no extra charge.

* 11 new actual-game tests all pass (0/11 on exact prior base); five source-selection tests corrected to the pinned contract.
* 100 focused tests / 714 expectations across 12 files, including BuiltAt, factory plants, production queues, permanent plans, previous upgrades/providers, NPatch selection and existing prerequisite controls.
* Entry TypeScript check passed.
* Twelve Chromium authored skirmishes passed via `scripts/qualify-ares-cloning.ts`.

Actual ground vehicle output and land-vs-naval source selection are verified. The opposite naval selection branch has a deterministic source-selection test; actual water-route naval production was not qualified here. Immediate legal kickout is runtime-functional; exact native per-art exit animation/routing/presentation, native grinder refund economics of free clones, every blocked-cell tie-break, original named mods, native save migration and native-client multiplayer remain separate. No blanket Ares completion claim.

Mixed authored checkpoint: paid SCOUT and the free $300-authored alternate
ALTINF come from actual paid production and the explicitly authorized clone
facility rather than injected units. With bounded NPatch Extended #169
AlternateFLH and ROF-delay burst options enabled, their distinct authored
weapons and base muzzle offsets generate real projectiles, each rotating the
same five alternate origins independently, and firing at 12-tick intervals.
After a seven-tick displacement of the partial paid ticket, strict restore
recovers the exact whole-game checkpoint; subsequent actual delivery,
projectile IDs/origins, HP and final hash are identical to uninterrupted
production and attack. The single $100 payment is unchanged; subsequent combat
adds no purchase charge. This is authored source behavior, not native mixed
extension or original-art fidelity.

### Ordinary vat delivery: regression boundary

A two-version authored skirmish with a real player rally order and paid
production found that the new common kickout initially lost **two old
behaviors**. Batch 12 accepted a vat rally at (32,25) and the free SCOUT
reached that cell. With `[Indigo] VeteranInfantry=SCOUT`, both the paid and
free soldiers were veterans. The initial batch 13 accepted the same order
but its free soldier stayed at (29,26) for 350 ticks and remained a rookie.

After a legal kickout, the vat now sends the clone to **its own** resolved
rally node. This is an ordinary move from the legal exit cell, not a second
factory production slot, fabricated placement, or reuse of the paid
factory's exit destination. The default, same-type infantry vat also honors
the owner's existing veteran-production rule; it never copies XP, never
downgrades an existing higher academy rank, and does not infer that a
different `ClonedAs` type inherits the original's rank. A plain explicitly
named facility has no vat rally or implicit legacy rank bonus. Units from
all four authored cases still cost the single $100 ticket. Unit and Chromium
gates cover a veteran ordinary vat, a rookie ordinary vat, a different
substitute from the vat, and a separately named plain building. These
checks preserve prior engine behavior; they are not an observation of the
retail binary's exact per-building exit animation or of every extension's
veterancy combinations.

### Custom-foundation exit boundary

Ordinary rectangular sources retain their existing first-legal exit ordering.
For a custom foundation, only neighbors of *occupied* foundation cells can
serve as immediate kickout tiles. Outline cells describe extra placement and
presentation geometry, not a second building footprint. Previously, the
outer ring of the outline was searched, which let a source at (32,32) jump
its clone to (34,34) over eight solid adjacent blockers. Two real production
orders with identical outlined art now prove that the complete enclosure
emits no clone and that leaving only (31,32) open emits exactly one free
clone there. Both orders still deliver the paid original with one $100
charge. No claim is made about the native tie-break between multiple free
neighbors of a complex footprint.
