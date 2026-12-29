# NPatch Extended #169 B81: demolition charge warning

LH_Mouse's [#169 manual, section 3 item 81](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) describes notifying a human player of C4 sabotage against a building they own. A new authored infantry order fixture demonstrates the missing alert in the engine's contact path.

The actual attack enters the building at tick 69 and plants a delayed charge with the building still at full 1000 HP. In both the single and repeated contact cases, the old engine planted and subsequently destroyed the building, but sent no base warning at all. A second infantry unit contacts the already-charged building at tick 128, beyond the original alert suppression window. It must not create another warning. Stock, deliberate friendly force attack, cancelled approach, protected target and ordinary gun controls already passed (2 failing of 8 original cases).

The candidate routes a successfully armed hostile conventional charge on an ordinary combatant-owned building through the existing `RadarTrait.addEventForPlayer` path. The owner receives the same base-attack event as normal gun damage; its usual spatial suppression and sound-handler audience remain intact. No alert is emitted on unsuccessful or already-armed entries, friendly force charges, bridges, neutral occupancy buildings, AI ownership or other profiles. Gun destruction before infantry contact and a legitimate nearby gun warning just before plant also qualify as controls.

The original and candidate seven scenario samples matched across all 1,841 tick hashes and all non-presentation fields. Radar active warning entries are presentation state, not canonical lockstep state: no action serialization, charge timer, damage, ownership, checkpoint codec or edition marker change. The protection control establishes a protected-target precondition using the existing trait; this is not a new qualification of the protection superweapon itself.

Reproduce from `redalert2`:

- `bun test src/test/game/NpatchDemolitionAlert.test.ts`
- `RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-npatch-demolition-alert.ts`

The offline fixture executes real orders and game ticks, and observes dispatch to both actual human houses using the existing local sound handler. Its symbolic sink records only warning identifiers. It requests no audio, game assets, or other unapproved resources. No native comparison, audio playback, exotic structures or active demolition checkpoint restore is claimed.
