# Elite infantry weapon selection in an occupied building

## Why this matters for Mental Omega

The previously scanned owned Mental Omega rules in
[MentalOmegaRequirementReport.md](MentalOmegaRequirementReport.md) contain
nine infantry definitions with `EliteOccupyWeapon`, including the
`KNIGHT` type. This is historical evidence that the authored field matters
to the mod; the owned installation was unavailable for the new test.

The published [YRpp InfantryTypeClass
interface](https://github.com/Phobos-developers/YRpp/blob/master/InfantryTypeClass.h)
distinguishes ordinary and elite occupied-structure weapon fields. The
engine's existing `TechnoRules` already parses both. Ares' [urban combat
documentation](https://ares-developers.github.io/Ares-docs/new/buildings/urbancombattrenches.html)
also documents configurable occupancy rules. No stock or mod asset was
used in the regression fixture.

The old engine implementation in beta `8a357f3eacfd2de3c851df61c0fcf314653a7f2b`
hardcoded the occupant's elite flag to false. An elite infantryman inside a
garrison therefore fired its ordinary occupant weapon; a later rank change
could never switch the weapon either.

The corrected garrison selects the first resident with an ordinary
`OccupyWeapon` as before, but
reads that unit's actual veteran rank. At elite rank it selects the
authored elite weapon, falling back to the ordinary occupant weapon when
none is authored. The building also detects rank changes within the garrison
and refreshes equipment without forcing the attack trait on; case-insensitive
weapon comparison prevents rebuilding the same weapon (and resetting its
cooldown) every game tick. Existing occupancy permissions and evacuation
remain authoritative.

This preserves the engine's first-armed-occupant approximation. It does
**not** implement exact independently firing mixed infantry, all rank
attribution, all damage/ROF multipliers, a Knightframe-to-Kingsframe
transformation, or complete stock/Mental Omega combat parity.

## Real browser combat evidence

Eight independent locally authored skirmishes execute actual occupation
and attack orders via the normal action queue and solo turn manager.
The rank-change cases use the shipping rank setter/reset method on the
occupied unit; this does not assert that the unit gained those ranks by
earning XP in combat.

The target is authored with 1,000 maximum health; one ordinary weapon
shot does 20 damage and one elite shot 50. The simulation reports normalized
health percentage:

| Case | Garrison weapon | Target health after attack |
|---|---|---:|
| Rookie | RookieShot | 98% |
| Veteran | RookieShot | 98% |
| Initially elite | EliteShot | 95% |
| Elite, no elite-specific weapon | RookieShot | 98% |
| Elite with mixed-case configured weapon ID | EliteShot | 95% |
| Promoted inside shelter | EliteShot | 95% |
| Rank reset inside shelter | RookieShot | 98% |
| Infantry forbidden by occupancy list | None | 100% |

All seven permitted entries also execute an ordinary evacuation order,
verify the garrison became empty and unarmed, then issue another attack
request to prove it cannot keep firing. The unit gate additionally checks
the mixed-case weapon does not bypass its cooldown.

Against the untouched baseline with the final eight tests, four cases failed: initially elite, mixed-case elite, in-garrison promotion and rank reset.
Chromium 158.0.8127.0 passed all eight corrected cases with no uncaught page errors or
third-party network requests. The browser control strip is a small authored
test UI, not a stock-game scene rendering.

## Reproduce

In `redalert2/`, install the pinned dependencies and run:

```sh
bun test src/test/game/EliteOccupyScenario.test.ts
bun test
bun run typecheck:entry
bun run build
```

Start a local Vite server with development console forwarding disabled
(which avoids a Vite 8 HMR-relay issue in network-isolated automated QA).
With `RA2_CHROMIUM` set to a local Chromium binary or Playwright Chromium
installed:

```sh
RA2_PLAYTEST_URL=http://127.0.0.1:4000 bun scripts/qualify-elite-garrison.ts
```

This gate does not download or access a commercial game, native game
extensions, music, or mod files. Named-mod, native Mac and stock-client
acceptance are still separate release gates.
