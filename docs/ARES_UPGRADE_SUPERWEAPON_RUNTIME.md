# Ares installed building-upgrade superweapon providers

## Pinned behavior

* Ares 3.0 published manual (gh-pages commit
  `84147a4f224d106f3b1ab503a4a07bf8fed3d6ab`),
  [Availability](https://ares-developers.github.io/Ares-docs/new/superweapons/availability.html):
  superweapon availability considers house eligibility, auxiliary buildings,
  player/AI eligibility and the shell switch. An installed upgrade can provide
  a superweapon, but the upgrade itself does not satisfy AuxBuilding,
  SW.AuxBuildings or SW.NegBuildings. The later 0.9 availability page is the
  controlling description, rather than the earlier 0.1 bugfix text.
* Public Antares reference `9ae89e3296ac726b48863c634ea331e19eccf405`:
  `src/Ext/SWType/Hooks.Update.cpp` enumerates installed upgrade slots and the
  host independently for ownership, available/powered/charging status; the
  house-wide switch makes marked superweapons unavailable outside campaign.
  `src/Ext/Building/Body.cpp`, `BuildingExt::ExtData::HasSuperWeapon`
  explicitly checks host and installed slots when requested.
  `src/Ext/SWType/Body.cpp`, `SWTypeExt::ExtData::IsAvailable`, independently
  checks legacy AuxBuilding, any modern auxiliary building, and absence of
  every negative building. The Type IDs and native calls are reference
  behavior, not native code reused by this engine.

## Implemented boundary

A paid, placed upgrade slot supplies SuperWeapon, SuperWeapon2 and
SuperWeapons through its live parent. Ordered, deduplicated logical provider
views are derived from the existing serialized slots; these are not additional
world traits, buildings, ownership counters, or independently saved state.
Install, spawn, unspawn and owner-change notifications grant or remove the
appropriate owner's weapon without resetting a weapon already provided by the
host or another source. Global Ares availability reconciliation keys its cache
on actual slot contents as well as ownership and host rules. Aux and negative
building checks continue to see physical owned building types only; original
AuxBuilding is evaluated independently of the modern any-of list. Shell
DisableableFromShell gates provider grants outside campaigns (the existing
gift-grant preservation behavior is unchanged).

A live upgrade-only provider supplies the host's launch center and existing
superweapon activation and charge system. Its charge stops when the host is
offline, no longer ready or under EMP/warp, including non-house-powered
upgrade-only specials. The existing Ares range/designator/target filtering
and world auto-fire provider lookup consume the same installed slot data.
Existing ordinary provider behavior and same-name host identity are retained.

## Qualification

Synthetic authored skirmishes create real GameFactory worlds, issue ordinary
production/placement, activation, capture and sale ActionsApi commands via
SoloPlayTurnManager, and let game ticks complete them. No retail/mod assets,
preloaded native binaries, forced charge, scripted victory, remote systems or
named-mod rule exceptions.

* Paid module costs $120; hosted slot is occupied with no separate world
  building. The ordinary host special retains the exact instance, including
  case-insensitive duplicate authorship. Two paid copies of the slot retain
  the same granted special instance.
* An installed UnitDelivery weapon charges for 45 ticks, far activation
  consumes neither charge nor shot, and a near activation delivers a real
  owned unit. Capturing the parent loses the prior house's provider and
  starts a new owner charge at 45 ticks; the powerless host keeps it paused
  and rejects delivery. Capture of an actual separate power source restores
  charging. Capture of the separate second auxiliary facility satisfies
  both legacy and modern prerequisites. A country-restricted special never
  appears for the capturing foreign country. A native-type upgrade-only
  special also pauses while its host is offline.
* Installed slots do not satisfy either positive auxiliary spelling and do
  not trigger negative building checks. A shell-disabled classified special
  is absent when the skirmish switch is off; the paid module and other
  configured specials are unaffected. Sale revokes the final provider and
  prevents later delivery.
* Independently recreate the actual game, pay/place the same module, displace
  the special's charge from 37 to 32 ticks, then restore strict world and
  extension snapshots. Charge is exactly 37 and a subsequent activation
  makes the identical unit and recharge state. This is an engine checkpoint
  regression, not native Westwood save migration.

A mixed authored Phobos 0.4.0.2 online-effect fixture uses this same paid
provider. The installed module adds 15 nominal power; the ordinary recipient
armor causes 20, 40 and 20 HP losses while online, newly captured/offline,
and online again after capture of AUX. The damage-scaled owner power ledgers
are 115/25, 13/25 and 112/25, respectively. Actual UnitDelivery activation
makes one unit for the first owner, none while offline, one for the next owner
after power restoration and none after the parent is sold. The same $120 paid
slot and host identity survive capture and strict checkpoint replay. Exact
canonical world and extension payloads, owner/power/armor/provider state,
**immediate full world hash and the entire idle/recovery hash trace** are
checked after deliberately displacing the checkpoint by five ticks. The
former world radar cadence gap is closed for this fixture by its generic
canonical extension-state codec; the mixed gate no longer tolerates a radar
hash mismatch. This is not native Westwood save compatibility or a complete
arbitrary in-flight world rollback guarantee.

Tested helper `src/test/helpers/AresUpgradeSuperWeaponSkirmish.ts`,
`AresUpgradeSuperWeaponSkirmish.test.ts`, and
`scripts/qualify-ares-upgrade-superweapons.ts` exercise all these paths.

## Limits

This is runtime ownership, availability, charge, delivery and lifecycle
qualification for the installed single-slot upgrades the engine already
supports. It does not establish original mounted upgrade animations, EVA or
sidebar pixel parity, native exact charge rounding, all specialized launch-site
types (e.g. physical-projectile, EMP cannon or carrier launch internals), full
bot target strategy support, native save-format migration, named-mod parity,
or stock-client multiplayer interoperability. The broad Ares runtime remains
partial.
