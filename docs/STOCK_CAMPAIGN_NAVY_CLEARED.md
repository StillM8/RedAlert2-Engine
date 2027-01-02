# Stock Yuri's Revenge campaign Event 55 — standing ordinary naval ownership

Selected mounted stock legacy YR solo campaign Event 55 ("Destroyed, All
Naval Units") is a standing native house counter condition. A surviving
passenger-capable naval vehicle does not keep the native `OwnedNavy`
counter positive. Neither a prior destruction notification nor weapon
availability is the owning condition. This is scoped engine parity from
matched source and actual original authored gameplay, not installed native
execution or whole-navy compatibility.

## Pinned source basis

Community-matched YR 1.001 decompilation,
[`gibbo101/ra2-decomp@c2166a428ebb1393ed1ec78b404eecdb1d9e803d`](https://github.com/gibbo101/ra2-decomp/tree/c2166a428ebb1393ed1ec78b404eecdb1d9e803d):

- `src/techtype.cpp` 170, 293, 881, 888: `MaxPassengers` defaults to zero,
  `Naval` defaults false, and the `Passengers` and `Naval` rule keys are
  read into those actual native fields.
- `src/house.cpp` 3665–3758: ordinary score-counted `RTTI_UNIT` ownership
  changes increment/decrement `CurUnits` and adjust `OwnedNavy` only when
  `Naval` is true and `MaxPassengers == 0`. Insignificant/DontScore units
  leave the ordinary path. The weapon selector and occupied passenger count
  are not used.
- `src/tevent.cpp` 342–350: Event55 polls `OwnedNavy`. Event56 polls
  `CurUnits - OwnedNavy` and `CurInfantry`, a separate rule.
  659–671 excludes these from time-based events. `src/trigger.cpp`
  187–205 only flags eligible time-based events as tripped.
- `src/house.cpp` 4784–4792: the reference is a numeric house type, not a
  map/lobby/display-name guess.

## Exact admitted slice

The actual authored canonical numeric Event55 operand must resolve
unambiguously through the preserved base/merged country registry to one
ordinary map house, including exact initial authored/live vehicle roster.
The trigger's owning house must also be canonical, but is not substituted
for the referenced house.

Every currently owned vehicle must be proved through the authoritative
owner index, live world, rule identity and ordinary runtime body. Require
unambiguous raw `Naval` and nonnegative canonical integral `Passengers`
(defaults false/zero). The qualified shapes are conventional surface
Ship/Float/Water, positive-capacity Hover/Hover/Amphibious ferry, and
conventional non-naval tracked Drive/Normal ground unit. A zero-passenger
naval body qualifies for the count without a weapon inference. The
passenger-capable hull requires actual registered ordinary transport
capacity; cargo is either empty or actual settled ordinary same-owner
foot infantry in the host's hold, with exact live/limbo/ownership and size
agreement. No cargo is moved or synthesized by this predicate.

Initial unverified special/morphing/underwater/airborne/Drive-naval,
noncanonical fields, ambiguous references and out-of-profile paths retain
the existing condition. A later unproved vehicle or cargo representation
holds false rather than estimating zero. The source-backed predicate
rechecks the actual roster; no synthetic counter or destruction event
latch is introduced. The selected existing progress scalar stays false;
forged true latch or fabricated event-mark restore is refused. The
selected content identity appends `yr-stock-campaign-navy-cleared-v1`.
All other profiles and Event56 are unchanged; specifically, an existing
Event56 result with a surviving transport is not a claim of matching the
native `CurUnits` rule.

## Actual authored qualification

The fixture encodes 60 flat water tiles in the map's actual original
Format5/LZO records before normal MapFile parsing. It uses genuine typed
Ships production, ordinary factory delivery/exit, reciprocal combat, and
ownership rather than direct state/event injection.

- Paid ordinary CUTTER: $100, real paid birth with 600 HP, legal settled
  factory exit to water, ordinary typed Attack, reciprocal 40/20 HP hits,
  real last PATROL destruction while paid CUTTER survives at 560 HP.
  A living real two-capacity FERRY and other ordinary Guard assets do
  not prevent the selected cleared-navy objective.
- Earlier absence, delayed enable, actual newly reinforced PATROL after
  destruction, armed and unarmed zero-passenger surviving bodies, and
  real live PATROL ownership transfer control standing rather than
  latched behavior.
- Paid ordinary Hover ferry: $150, full 300 HP, actual normal move to
  shore, same owner's Engineer enters and remains in the real hold,
  actual loaded ferry moves back to water and settles before delayed
  evaluation. A genuinely loaded tracked vehicle in the alternate
  case remains an unsupported complex cargo hold. A later malformed
  passenger field introduced through actual normal reinforcement is
  not inferred as a cleared count.
- Canonical positive capacities, ordinary tracked ground, initial
  malformed/special/ambiguous/native-shape alternatives, stock checkbox
  vs alternate content policy, and unchanged Event56 form explicit
  held/positive controls.

`YrStockNavyCleared.test.ts` exercises actual recorded simulation,
settled strict cold save, and forged scalar/mark refusal.
`scripts/qualify-yr-stock-navy-cleared.ts` qualifies actual mounted-stock
GameLoader/GameScreen/Score, pure recorded viewer, OPFS manual/background
save/load, and cross-content refusal on old/current original authored
content. Renderer/theater descriptors only are substituted, not map,
simulation lifecycle, action, trigger, or replay behavior. No retail
game assets, music/audio, native runtime, external peers, or native timing
and crossplay equivalence are claimed.
