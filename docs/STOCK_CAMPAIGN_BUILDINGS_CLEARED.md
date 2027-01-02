# Stock Yuri's Revenge campaign Event 10 — standing building ownership

Selected mounted stock legacy YR solo campaign Event 10 ("Destroyed,
Buildings, All") is a standing ownership test, not a notification that a
building died. The following is a narrowly qualified engine behavior, not a
claim of matching installed retail execution.

## Native source basis

Community-matched YR 1.001 decompilation,
[`gibbo101/ra2-decomp@c2166a428ebb1393ed1ec78b404eecdb1d9e803d`](https://github.com/gibbo101/ra2-decomp/tree/c2166a428ebb1393ed1ec78b404eecdb1d9e803d):

- `src/tevent.cpp` 334–336: Event 10 polls the referenced house's
  `CurBuildings`; 659–671 excludes it from time-based events.
- `src/trigger.cpp` 187–205: only time-based eligible events are flagged as
  tripped on persistent triggers. Event 10 has to remain true when another
  condition eventually becomes true.
- `src/house.cpp` 3665–3758: ordinary score-counted building ownership
  contributes to `CurBuildings`. Insignificant, DontScore and specified
  deploy/undeploy variants do not use this ordinary count.
- `src/techno.cpp` 4767–4847: changing ownership removes the old house's
  tracking and adds the new house's; the building need not be killed.
- `src/building.cpp` 3898–4044 and 8715–8718, `src/builtype.cpp` 1894–1896:
  building capture calls the base ownership route and some undeploying
  structures are classified as vehicles.
- `src/taction.cpp` 2355–2372: the ordinary Create Building At action creates
  the named building for its house, attempts placement and opens it on
  success. The replacement-building control uses the actual engine action.
- `src/house.cpp` 4784–4792: native house reference selects the house whose
  class has the specified numeric house type. This is not an arbitrary
  display name, player slot, or inferred house alias.

## Admission and runtime

Use a canonical numeric one-operand Event 10 in the real authored map data,
not a parser default or named adapter. The base and merged country registry
must agree exactly, and the native numeric type must identify one actual
canonical non-neutral map house. Ambiguous countries/house aliases and
unselected RA2, extension, mod, online, or non-solo profiles retain their
existing policies. The trigger's own authored house must also resolve
canonically, but it is not substituted for the queried house.

Admission requires the actual initial ordinary owned building roster to
match the authored structures by identity and map tile. Only real live,
spawned, ordinary scoring non-morphing structures with consistent rule,
owner, and indexed-world identity qualify. Unproven initial special counts
retain the old condition; a selected witness encountering an unproven
subsequent roster holds false rather than approximating native special
counters. Current authoritative ownership is polled each turn: zero actual
ordinary buildings is true, a surviving/reacquired building is false.
Remaining enemy infantry is independent. No destruction event, extra
synthetic count, ownership history, movement, damage, or credits are created.

The selected old condition-progress scalar stays false; it is not a native
new latch. An offered true legacy destruction latch or event mark for a
selected standing Event 10 is refused before applying the trigger snapshot.
The selected deterministic content identity includes
`yr-stock-campaign-buildings-cleared-v1`; prior content identities are not
admitted as current.

## Authored qualification scope

`YrStockBuildingsCleared.test.ts` exercises real campaign map construction,
normal typed engineer/attack orders, actual building capture of the same
healthy structure, normal destruction, initial absent Guard building roster
(with surviving Guard infantry), delayed enable, remaining building,
authored ownership transfer back and second legitimate capture, and a
real authored structure creation after destruction. The latter demonstrates
why a once-true death latch cannot satisfy a later conjunction. Unsupported
references/types/profiles are held. Pure recorded replay, settlement save
resume and forged scalar/mark rejection exercise actual simulation entry.

`scripts/qualify-yr-stock-buildings-cleared.ts` compares the exact prior and
current source using identical inert authored rules/map/art and the actual
mounted-stock GameLoader, GameScreen, ScoreTable, Replay and OPFS
load/background paths, with no retail game assets, music or native runtime.
The fixture substitutes authored renderer/theater seams only. It does not
prove retail campaign timing, every building counter, multiplayer
interoperability or native CnCNet execution.
