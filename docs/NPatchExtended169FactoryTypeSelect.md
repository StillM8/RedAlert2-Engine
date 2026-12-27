# NPatch Extended #169: factory type selection

The [maintainer's #169 manual](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) identifies cross-type war-factory grouping and treating cloning vats like barracks in bug fix 78. This scoped change follows those two cases using the explicit YR package edition selection described in [the passenger-experience notes](NPatchExtended169PassengerXP.md). It does not assume every other factory category has the same behavior.

The common keyboard/HUD Type Select handler now uses actual production traits rather than faction-specific names. Different land war factories share a selection category; infantry factories and cloning vats share another. Explicit Ares/Antares GroupAs values retain priority if a package authors them. Categories cannot collide with authored group names. Naval factories, enemy-owned buildings, other factory categories and stock profiles do not acquire the new implicit groups.

An authored game uses three different local war factories (two visible, one outside the simulated viewport), a hostile same-type factory, shipyard, barracks, cloning facility, and explicit authored selection groups. It exercises the actual key command, world ownership, production traits and selection model. Before implementation, the two new grouping cases failed, while the vanilla control passed. After implementation the first type-select command adds the second visible war factory, the second reaches the third elsewhere on the map, and barracks/clones select together from either direction. Explicit GroupAs and default-profile controls also pass. The viewport/raycast list is a test fixture, not a physical native render comparison. No change to the action packet shape or simulation rule semantics: the selection command emits the same concrete object IDs through the existing route.

Unqualified: original #169 click/render behavior, all building-type cases in B78, MCV/conyard selection distinctions (B45); no native binary or mod asset included.

    cd redalert2
    bun test src/test/game/NpatchExtended169SelectionGroups.test.ts src/test/gui/WorldInteractionGesture.test.ts src/test/game/MultiEngineerScenario.test.ts
