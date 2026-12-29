# NPatch Extended #169: hostile targets and warhead effects

The [maintainer's 2010-12-30 manual](https://ppmforums.com/topic-29537/npatch-extended-finally-released/) (section 2, item 24) defines a negative enemy flag that affects more than damage: an enemy should not be selected as a target of a weapon whose warhead disallows enemies.

Both eager and on-demand warhead rule loading now carry the explicitly chosen edition. In #169 a true DoesntAffectEnemies blocks that warhead against hostile houses and excludes enemy objects from the weapon's target candidates; an eligible alternate weapon remains selectable. Bare ground is not a hostile unit. The existing world damage relation mask handles blasts there, independently consulting allies/owner behavior. False or missing values leave ordinary behavior intact, and another edition ignores this key. An explicit Ares AffectsEnemies=no is not expanded into a #169 target rule.

Qualification uses a three-house authored skirmish. The human-controlled Blue and Azure houses start on the same team while Amber is hostile. Without the fix, Blue fires the restricted weapon and the Amber subject takes damage even when Blue instead aims at nearby ground. Now Blue's direct attack fires zero shots when that is the only weapon, and uses an eligible secondary (Amber health 10 → 6) when one exists. A ground shot still fires and inflicts 3 damage on the Azure building when allowed, but leaves Amber at full health; switching AffectsAllies off also protects the Azure building. A non-#169 control still fires the primary and damages both. The gate counts emitted weapon-fire events in addition to checking health.

    cd redalert2
    bun test src/test/game/NpatchExtended169EnemyTargeting.test.ts
    bun scripts/qualify-npatch-mindcontrol.ts

The separate version-aware browser gate includes these five targeting scenarios with simulated player controls. Stock native target cursors and the order system's generic movement fallback after a rejected attack are not qualified here, nor are every special effect, mod and network path. No native binary or retail assets are included.
