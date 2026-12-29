import { describe, expect, test } from "bun:test";
import { ObjectType } from "@/engine/type/ObjectType";
import { getAttackWeight } from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/missions/squads/common";

/**
 * The Ares Urban Combat raid in the AI's target choice.
 *
 * A bunker that may be raided is worth taking, because the raider takes the
 * building over rather than merely killing it. The raid costs the infantry
 * that go in, so a tank gains nothing from it.
 */
describe("the Urban Combat raid in the AI", () => {
    /** An infantry attacker. */
    function infantryAttacker(): any {
        return {
            name: "E1",
            type: ObjectType.Infantry,
            tile: { rx: 0, ry: 0 },
            primaryWeapon: {
                projectileRules: { isAntiAir: false, isAntiGround: true },
            },
        };
    }

    /** A tank attacker. */
    function tankAttacker(): any {
        return {
            name: "M1",
            type: ObjectType.Vehicle,
            tile: { rx: 0, ry: 0 },
            primaryWeapon: {
                projectileRules: { isAntiAir: false, isAntiGround: true },
            },
        };
    }

    /** A building target. */
    function building(raidable: boolean): any {
        return {
            name: "BUNK",
            type: ObjectType.Building,
            tile: { rx: 5, ry: 0 },
            zone: 0,
            hitPoints: 100,
            maxHitPoints: 100,
            rules: {
                ...(raidable ? { aresUrbanCombat: { bunkerRaidable: true } } : {}),
            },
        };
    }

    test("a raidable bunker is worth more to infantry than an ordinary one", () => {
        const attacker = infantryAttacker();
        const ordinary = getAttackWeight(attacker, building(false));
        const raidable = getAttackWeight(attacker, building(true));
        expect(ordinary).not.toBeNull();
        expect(raidable).not.toBeNull();
        expect(raidable!).toBeGreaterThan(ordinary!);
    });

    test("a tank gains nothing from a raidable bunker", () => {
        const attacker = tankAttacker();
        const ordinary = getAttackWeight(attacker, building(false));
        const raidable = getAttackWeight(attacker, building(true));
        expect(ordinary).not.toBeNull();
        expect(raidable).not.toBeNull();
        expect(raidable!).toBe(ordinary!);
    });
});
