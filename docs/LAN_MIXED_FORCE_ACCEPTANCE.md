# Two-client mixed-force LAN gameplay acceptance

This fixture broadens the desktop local-relay smoke gate beyond lobby/chat
and movement. The stock-profile test arena is entirely authored for this
test: a two-human head-to-head match, ten starting buildings, purchasable
infantry, tracked land unit, surface naval unit and airport-based aircraft.
The raw map includes a genuine Format5 encoded terrain table with 56 water
cells. Both clients receive the exact same selected custom map; nothing in
the sim is converted into water after launch.

The fixture exercises the shipping sidebar production callback via simple
authored text product buttons instead of protected game artwork. All queue
tickets, money deductions, factory exits, airport delivery, movement, damage,
health calculation, dock repair, and game results use existing engine
mechanisms. The fixture issues normal game commands, not changes to hit
points, ownership, credits, or actions inside the simulation. The rules
represent fictional symbolic game interactions and do not model real
weapons, systems, vehicles or aircraft.

## Gate

From `redalert2/`:

```sh
bun test src/test/game/AuthoredLanCombat.test.ts
RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-lan-relay-combat.ts
```

Expected behavior:
- Both human players independently buy all four production categories and
  receive eight genuine paid factory deliveries in total. Each starts with
  2,000 credits and pays the authored costs (100, 220, 240, 300), leaving 1,140.
- A land-unit order deals 30 damage to an unarmored infantry target and 15
  damage to a heavy-armored vehicle with the same authored rules.
- Two surface vessels move to separate water tiles and deal actual
  reciprocal damage: 160 to 120 HP on both. A damaged vessel docks using
  the ordinary repair order and pays 12 credits for recovery to 160 HP.
- An airport-produced aircraft takes off, deals air-to-ground damage to a
  building, receives ground-to-air damage and air-to-air damage from the
  opposing paid aircraft, then returns to its actual airport dock. The
  aircraft-to-aircraft damage event is checked while both are in the air.
- Both land-to-naval and naval-to-land ordinary damage resolve. Subsequent
  ordinary army orders destroy the opponent's assets; the engine's regular
  end-condition check declares an actual winner and defeated player.
- The browser version runs two independent browser contexts with real
  private-loopback Bun WebSocket relay sockets, not mocked transport. Both
  independently load the selected map, submit ordinary game actions, and
  must produce the same authoritative hash on every advanced tick through
  the actual end of the match.

This is representative cross-domain game-functional evidence, not every
retail/Mental Omega unit or rule, submarine/carrier variations, native
rendering/audio parity, public matchmaking, or physical-device LAN coverage.
The browser arena intentionally uses authored content, not a retail or
Mental Omega installation. Retail play and mod parity require separate
owned-content qualification.

## Reproduced desktop-browser result

Chromium 147.0.7727.0, two isolated browser contexts, actual local WebSocket
relay: map CRC `8e746742`; eight paid units delivered (land/infantry/naval at
tick 57, aircraft at 58). Both banks reached 1,140 credits. The same tank
dealt 30 versus 15 damage to the two authored armor classes. Both vessels
were hit, the Blue vessel repaired from 120 to 160 HP at ticks 385–461 for
12 credits, and the paid aircraft flew, attacked, received both ground and
air damage, and returned to its airport. Cross-domain naval-to-land and
land-to-naval orders dealt 40 and 30 damage respectively.

All **1,587 authoritative per-tick hashes matched** between the two
independent worlds through the real match outcome: Blue alive with ten
assets, Amber defeated with no assets remaining. Final sampled hash
`530439934` is evidence from this run (room/game IDs and timestamps are
generated per session; compare the independent traces within each run,
not this number across fresh random game IDs). There were zero off-origin
requests and zero browser page errors. The two focused local tests also
passed with 41 assertions.
