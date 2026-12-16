import { describe, expect, test } from "bun:test";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { hasAresVeteranAbility } from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/missions/squads/common";

/**
 * The Ares veterancy abilities in the AI's target choice.
 *
 * The `VeteranAbilities` and `EliteAbilities` lists decide what a rank
 * actually does for a given TechnoType. The AI has to read them rather than
 * assume what a rank means, or an ability only ever shows up as a stat.
 */
describe("the Ares veterancy abilities in the AI", () => {
    /** A unit with the given rank and ability lists. */
    function unitWith(
        veteranLevel: VeteranLevel,
        veteranAbilities: number[] = [],
        eliteAbilities: number[] = [],
    ): any {
        return {
            veteranLevel,
            rules: {
                veteranAbilities: new Set(veteranAbilities),
                eliteAbilities: new Set(eliteAbilities),
            },
        };
    }

    test("a plain unit has no ability", () => {
        const unit = unitWith(VeteranLevel.None);
        expect(hasAresVeteranAbility(unit, VeteranAbility.C4)).toBe(false);
    });

    test("a veteran has the abilities its list names", () => {
        const unit = unitWith(VeteranLevel.Veteran, [VeteranAbility.C4]);
        expect(hasAresVeteranAbility(unit, VeteranAbility.C4)).toBe(true);
        expect(hasAresVeteranAbility(unit, VeteranAbility.CLOAK)).toBe(false);
    });

    test("an elite has the abilities its own list names", () => {
        const unit = unitWith(VeteranLevel.Elite, [], [VeteranAbility.C4]);
        expect(hasAresVeteranAbility(unit, VeteranAbility.C4)).toBe(true);
    });

    test("an elite also keeps the veteran's abilities", () => {
        // An elite is at least a veteran, so the veteran's list still applies.
        const unit = unitWith(VeteranLevel.Elite, [VeteranAbility.CLOAK], []);
        expect(hasAresVeteranAbility(unit, VeteranAbility.CLOAK)).toBe(true);
    });

    test("a unit whose lists are missing is treated as having no ability", () => {
        const unit = { veteranLevel: VeteranLevel.Veteran, rules: {} };
        expect(hasAresVeteranAbility(unit, VeteranAbility.C4)).toBe(false);
    });
});
