# Selected stock YR ordinary paid ground-depot repair pulses

## Pinned native rule

For a conventional vehicle in the community-matched YR1.001 source at
`gibbo101/ra2-decomp@c2166a428ebb1393ed1ec78b404eecdb1d9e803d`,
`src/techtype.cpp` 496–499 and 568–577 use the raw type Cost and the
integer divisions in Repair_Cost, followed by RepairPercent and a minimum
fee of one. The UnitTypeClass override still returns the configured
RepairStep (`src/unittype.cpp` 363–366). The percentage field is double
(`include/rules.h` 750–756), with defaults RepairStep=5, RepairPercent=.25,
URepairRate=.016 and ConditionGreen=1 (`src/rules.cpp` 730–736, 1236,
1780–1784).

`src/techno.cpp` 1029–1063 checks available money against the complete
fee before spending, then adds the independent full repair step and clamps
at max health. Insufficient money makes no health or wallet mutation.
`src/building.cpp` 4922–5100 shows the ordinary UnitRepair depot's radio
service path; the native FootClass checks that its client is not navigating
(`src/foot.cpp` 1864–1866). House Available_Money also includes stored
tiberium (`src/house.cpp` 626–631), so this selected engine correction is
limited to an ordinary cash-only owner with no stored-tiberium value.

The previous engine converted the fee back to HP, potentially repairing
less or more than the configured step, and allowed a partly affordable
pulse. The new quote separates fee and health amount, with exact positive
integer type strength/cost/step and conservative double/float-boundary
agreement. It charges the complete native fee for an affordable step
(including a clamped final tail), or does neither change if the bank
cannot cover it.

## Explicit scope and persistence

Only the mounted stock YR legacy profile, genuine recorded paid ground
vehicle release, current undiscounted raw nominal paid price, matching
same human owner/ordinary factory identity, legal explicit settled
single-berth depot route and actual original paid dock receipt qualify.
The selected host is a conventional full-health ready 4x3 ground depot
with no custom foundation, special naval/waterborne/absorption/grinding/
garrison/bunker/upgrade/other excluded trait, alternate geometry or
competing holder. Special raw flags, discounted/invalid authoring,
alternate profiles, preplaced units, aircraft, ships, free repairs and
other unproved routes retain their prior behavior.

The existing exact paid dock receipt may identify a native-qualified
underfunded or fractional-clock approach, but is not itself a successful
pulse receipt. The existing checkpoint codec still requires the exact
independently replayed successful full pulse and integer clock, exact
owner/lease/economy/movement receipts, and rejects unqualified marked
active phases (including underfunded, delayed-first, fractional-clock,
pre-pulse and full-tail). No generic trait codec, synthetic clock,
movement, extra lease, refund or fabricated successful pulse is added.
The ordinary settled path can use existing replay and checkpoint support.

The correction leaves current service cadence, animation, movement,
and departure logic unchanged. It does not claim native absolute frame
or animation parity. Mounted stock fingerprint marker:
`yr-ordinary-ground-depot-whole-pulse-v1`.

## Original authored game evidence

Normal paid ordinary tracked fixture actor, actual typed ForceAttack,
Stop and explicit Dock actions, real damage and sole acquired berth:

- Native-default step5/25%, raw and paid cost700, max300, actual 100HP
  wound: the old first pulse buys 3HP for2, new buys5 for2; 20 genuine
  full pulses cost40 rather than the old34 pulses costing68.
- Bank1 no longer purchases any fractional HP; bank2 funds exactly one
  genuine native pulse. Actual separate ordinary passive income of50
  later funds the same intact docked actor, not a synthetic wallet edit.
- Cost1500/max235/step10: native nested integer quote16 and full10HP,
  old15 fee and9HP; real full correction costs160 instead of180.
- Minimum native fee1 independently buys step5 on cost80/max300,
  rather than the old over-heal15. Exact funded and near-full legacy
  equivalent health/cash outcomes remain unchanged.
- Actual paid50% discount, water-bound/grinding/absorption/complex
  host authoring, custom/multidock/free/preplaced and unselected
  legacy/NPatch/Phobos/Ares/MO/RA2 controls are held.

The ordinary authored direct fixture and real mounted offline skirmish
browser runner exercise typed paid production, actual damage, legal dock,
strict checkpoint, independent recorded replay and content identity.
These source and original authored simulation checks do not demonstrate
retail asset equivalence, native execution, complete game parity, physical
device/LAN or native CnCNet interoperability.
