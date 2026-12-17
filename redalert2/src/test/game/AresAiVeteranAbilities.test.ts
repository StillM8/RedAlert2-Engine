import { describe, expect, test } from "bun:test";
import { VeteranAbility } from "@/game/gameobject/unit/VeteranAbility";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { getAttackWeight, hasAresVeteranAbility } from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/missions/squads/common";

/**
 * The Ares veterancy abilities in the AI's target choice.
 *
 * The `VeteranAbilities` and `EliteAbilities` lists decide what a rank
 * actually does for a given TechnoType, so the AI has to read them rather
 * than assume what a rank means.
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
        expect(hasAresVeteranAbility(unit, VeteranAbility.CLOAK)).toBe(false);
    });

    test("a veteran has the abilities its list names", () => {
        const unit = unitWith(VeteranLevel.Veteran, [VeteranAbility.CLOAK]);
        expect(hasAresVeteranAbility(unit, VeteranAbility.CLOAK)).toBe(true);
        expect(hasAresVeteranAbility(unit, VeteranAbility.CRUSHER)).toBe(false);
    });

    test("an elite keeps the veteran's abilities", () => {
        const unit = unitWith(VeteranLevel.Elite, [VeteranAbility.CLOAK], []);
        expect(hasAresVeteranAbility(unit, VeteranAbility.CLOAK)).toBe(true);
    });

    test("an elite has the abilities its own list names", () => {
        const unit = unitWith(VeteranLevel.Elite, [], [VeteranAbility.CRUSHER]);
        expect(hasAresVeteranAbility(unit, VeteranAbility.CRUSHER)).toBe(true);
        expect(hasAresVeteranAbility(unit, VeteranAbility.CLOAK)).toBe(false);
    });

    test("a cloaking target is worth more attention", () => {
        const attacker: any = {
            name: "M1",
            tile: { rx: 0, ry: 0 },
            primaryWeapon: { projectileRules: { isAntiAir: false, isAntiGround: true } },
            rules: { veteranAbilities: new Set(), eliteAbilities: new Set() },
            veteranLevel: VeteranLevel.None,
        };
        const plain: any = {
            name: "E1",
            type: 3,
            tile: { rx: 5, ry: 0 },
            zone: 0,
            hitPoints: 100,
            maxHitPoints: 100,
            rules: { veteranAbilities: new Set(), eliteAbilities: new Set() },
            veteranLevel: VeteranLevel.None,
        };
        const cloaking: any = {
            ...plain,
            rules: {
                veteranAbilities: new Set([VeteranAbility.CLOAK]),
                eliteAbilities: new Set(),
            },
            veteranLevel: VeteranLevel.Veteran,
        };
        const plainWeight = getAttackWeight(attacker, plain);
        const cloakingWeight = getAttackWeight(attacker, cloaking);
        expect(plainWeight).not.toBeNull();
        expect(cloakingWeight).not.toBeNull();
        expect(cloakingWeight!).toBeGreaterThan(plainWeight!);
    });
});
