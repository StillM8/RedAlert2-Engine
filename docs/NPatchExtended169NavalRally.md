# NPatch Extended #169: shipyard rally destinations

The [maintainer's #169 manual](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (2010-12-30, bug fix 17) excludes dry land as a player's shipyard rally point. The patch rejects that destination rather than quietly moving the marker to a different coastal cell.

This uses the [same version-qualified opt-in](NPatchExtended169PassengerXP.md). A human player's naval vehicle factory checks the target cell's land type before ordinary or forced Move orders reach the rally machinery. Ground-factory rallies, AI orders, internal shipyard initialization and non-#169 packages do not acquire this rule. The pointer and minimap report the same rejection as the simulation. This is a content-identity change for #169 only.

A mixed-terrain, source-authored GameFactory skirmish reproduces the old behavior: a shipyard accepted the inland cell (24,22) in place of its existing water rally (21,23). The #169 run now preserves the water cell for both kinds of rejected order and still lets a land factory accept the same land cell. The separate default-profile run still accepts the original land order. This tests normal player selection, command queue, game ticks, the rally state and both pointer modes on clear land and open water. It does not establish native executable parity for beaches, bridge decks, shroud or every coastal tile set. No DLL or game data included.

    cd redalert2
    bun test src/test/game/NpatchExtended169Rally.test.ts
