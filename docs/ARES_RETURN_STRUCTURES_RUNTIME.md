# Ares ReturnStructures / Returnable

## Pinned reference

* Ares 3.0 manual, gh-pages commit
  `84147a4f224d106f3b1ab503a4a07bf8fed3d6ab`, published
  [Tech Structures Return to Neutral](https://ares-developers.github.io/Ares-docs/new/buildings/techstructures.html).
  In multiplayer, captured tech or occupiable structures may survive their
  owner's defeat or resignation and return to their original
  MultiplayPassive=yes house. General ReturnStructures defaults to no;
  BuildingType Returnable overrides or inherits it. Campaign ignores it.
* Public Antares `9ae89e3296ac726b48863c634ea331e19eccf405`,
  `src/Ext/House/Hooks.cpp`, HouseClass_DestroyAll_ReturnStructures:
  check initial owner, not current country; skip campaign; kill occupants,
  which can itself change owner; if still owned by the departing house,
  give the building back, guard, and disable engineer-required tech.
  `src/Ext/Rules/Body.cpp` and `src/Ext/BuildingType/Body.cpp`
  read the global and per-type flags. Source was consulted for semantics
  rather than reused as implementation.

## Implemented behavior

The existing parser already supported both settings. The former cleanup path
only returned NeedsEngineer, non-garrison buildings to the first civilian
house regardless of original owner, and even did so in campaigns.
It now uses the exact first PlayerList house of a returnable building,
stored at first acquisition alongside (not in place of) FactoryOwners'
original-country field. The original house must still resolve, be passive,
and not defeated/resigned. Unknown provenance is deliberately not guessed:
native's null-owner fallback assumes genuine absence of an original owner;
an unresolved engine checkpoint isn't evidence of that.

Explicitly authored multiplayer passive map houses with a registered passive
CountryType get their own deterministic house records. Multiple house names
can share the same country without collapsing identities. The canonical
default civilian and ordinary aliases remain available without creating a
new unrequested roster. This does not infer undeclared special aliases or
add passive houses to human player/AI slots. Exact named authored house
identity wins against a lobby nickname.

Defeat/resign removes occupants using the ordinary destruction lifecycle;
temporary garrison reversion is respected, and otherwise the normal ownership
change resets orders/guards and updates engine traits and economics. Returned
NeedsEngineer tech is disabled for a passive owner regardless of that owner's
power ledger, until captured again. Originally player-owned or enemy-owned
structures and Returnable=no are not rescued by this option. Unrelated
wall/transport cleanup remains the existing path.

The original-return-house index is part of canonical world state and affects
hashes where it differs from current owner. Invalid/out-of-roster references
are rejected by snapshot validation; replay-backed older state can keep
provenance captured at actual scenario acquisition, while a newly materialized
unknown origin fails closed. An occupied save uncovered and fixes two narrow
lifecycle omissions: the world trait context didn't resolve a garrison
occupant's host building ID, and an accepted GarrisonBuildingTask left its
approach frozen in limbo instead of completing. Successful entry now
completes on the same actual tick. No blanket in-progress garrison approach
task codec or native save migration is claimed.

## Evidence

Nine authored GameFactory skirmish/campaign cases use actual ActionsApi and
SoloPlayTurnManager input, including serialized engineer capture, urban
occupation, opponent attack killing the remaining short-game defeat assets,
remote-player resign on the receiving peer, recapture, deployment evacuation.
No retail assets, mod-specific names, outcome flags, or shortcuts for those
ordinary gameplay paths.

* Former same-country passive districts A and B own separate structures
  before capture, retain distinct provenance through the combatant's genuine
  capture, and receive their exact buildings after defeat and resignation.
  Two real garrison occupants die, the urban building survives empty, and
  the previous owner has no surviving occupants. Own and enemy-origin
  structures and explicit Returnable=no are destroyed instead.
* Global-off plus explicit per-type yes is tested, as are normal campaign
  defeat, ordinary single neutral house (no extra house records), and
  engineer-required power-disabled return. In a three-combatant match a
  genuine subsequent recapture re-enables tech, another infantry occupies
  the returned urban structure, and actual D-key evacuation leaves it empty
  back with its district and the infantry alive outside.
* Fail-closed controls deliberately invalidate provenance or mark the
  original passive owner defeated (neither is a normal player action); then
  actual resignation destroys that structure rather than inventing a
  recipient. Unrelated valid district structures still survive.
* Fresh independent scenario recreation and identical real captures and
  occupancy establish the destination graph. Displace the first original
  house index from 3 to 4 (different same-country district), observe a
  different building hash, reject an out-of-roster 9999 index, restore
  strict world+extension state with intact occupied building. Original
  index and building hash are restored and actual resignation results are
  identical. The combined generic radar checkpoint gate additionally advances
  the fresh occupied world by five genuine simulation ticks before the strict
  restore, displacing both its exact initial house and world radar deadline.
  Canonical world and extension snapshots, immediate full game hash, and all
  eight subsequent settled state/hash rows then match the uninterrupted
  world. Actual player resignation returns the same two distinct districts,
  with no surviving departed garrison occupants. This does not qualify
  arbitrary moving-object rollback or native save-format migration.

Focused: 141 tests / 1,292 assertions across 25 files, including state,
garrison, campaign, power, previous Ares upgrade/Cash/KeepAlive and NPatch
garrison penetration controls. Eight new tests / 77 assertions (all eight
fail on the previous base; normal neutral and campaign exercise the old
cleanup without extra authored houses). Chromium: nine authored scenarios
passed; entry typecheck passed. No duplicate full suite here.

## Remaining bounds

This is runtime multiplayer/skirmish behavior with source-authored house
identity; not native visual parity, complete neutral roster simulation for
undeclared aliases, custom neutral per-house economic/AI policies, exact
native save migration, mixed-version determinism or native multiplayer
interoperability. Existing broad stock and mod compatibility still needs
integration and installed-game qualification.
