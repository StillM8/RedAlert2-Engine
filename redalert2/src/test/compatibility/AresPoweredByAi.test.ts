import { describe, expect, test } from "bun:test";
import {
    aresPoweredByIsPowered,
    aresPoweredByOnlineProviderCount,
    aresPoweredByProviderIsCritical,
} from "@/extensions/ares/AresAiData";
import {
    aresPoweredByTargetBonus,
    getAttackWeight,
    type AresAttackWeightingContext,
} from "@/game/ai/thirdpartbot/builtIn/bot/logic/mission/missions/squads/common";

/**
 * Ares PoweredBy AI behaviour.
 *
 * Ares' `PoweredBy` names the building types that power a unit. The relation
 * is an OR: one online provider is enough. So a provider only matters when
 * it is the LAST one standing — the AI must know that killing the last
 * provider shuts the dependent unit down, otherwise it wastes its units on
 * the dependent rather than on the building that keeps it alive.
 */

const poweredBy = (providers: string[]) => ({ providers, relation: "any" as const });

describe("Ares PoweredBy AI", () => {
    test("the last online provider is critical", () => {
        const providers = [
            { id: "POWERPLANT", online: true },
            { id: "GENERATOR", online: false },
        ];

        expect(aresPoweredByProviderIsCritical(
            poweredBy(["POWERPLANT", "GENERATOR"]),
            providers,
            "POWERPLANT",
        )).toBe(true);
    });

    test("a provider with another online provider standing is not critical", () => {
        const providers = [
            { id: "POWERPLANT", online: true },
            { id: "GENERATOR", online: true },
        ];

        expect(aresPoweredByProviderIsCritical(
            poweredBy(["POWERPLANT", "GENERATOR"]),
            providers,
            "POWERPLANT",
        )).toBe(false);
    });

    test("a building that is not an authored provider is never critical", () => {
        const providers = [{ id: "POWERPLANT", online: true }];

        expect(aresPoweredByProviderIsCritical(
            poweredBy(["POWERPLANT"]),
            providers,
            "SOME_OTHER_BUILDING",
        )).toBe(false);
    });

    test("the provider match is case-insensitive", () => {
        const providers = [{ id: "powerplant", online: true }];

        expect(aresPoweredByProviderIsCritical(
            poweredBy(["PowerPlant"]),
            providers,
            "POWERPLANT",
        )).toBe(true);
    });

    test("a content with no PoweredBy list has no critical providers", () => {
        const providers = [{ id: "POWERPLANT", online: true }];

        expect(aresPoweredByProviderIsCritical(
            poweredBy([]),
            providers,
            "POWERPLANT",
        )).toBe(false);
        expect(aresPoweredByProviderIsCritical(
            undefined,
            providers,
            "POWERPLANT",
        )).toBe(false);
    });

    test("the online provider count follows the OR relation", () => {
        const providers = [
            { id: "POWERPLANT", online: true },
            { id: "GENERATOR", online: false },
            { id: "OTHER", online: true },
        ];

        expect(aresPoweredByOnlineProviderCount(
            poweredBy(["POWERPLANT", "GENERATOR"]),
            providers,
        )).toBe(1);
        expect(aresPoweredByIsPowered(poweredBy(["POWERPLANT"]), providers)).toBe(true);
        expect(aresPoweredByIsPowered(poweredBy(["GENERATOR"]), providers)).toBe(false);
        // No authored list means the unit is always powered.
        expect(aresPoweredByIsPowered(poweredBy([]), providers)).toBe(true);
        expect(aresPoweredByIsPowered(undefined, providers)).toBe(true);
    });

    test("a critical provider outranks an identical ordinary building", () => {
        const context: AresAttackWeightingContext = {
            isCriticalPoweredByProvider: (target) => target.name === "POWERPLANT",
        };
        const plain = {
            id: 2,
            type: "Building",
            name: "PLAIN",
            rules: { cost: 500, harvester: false, isBaseDefense: false },
            tile: { rx: 10, ry: 10 },
            zone: "Ground",
            maxHitPoints: 100,
            hitPoints: 100,
        };
        const provider = { ...plain, id: 3, name: "POWERPLANT" };
        const attacker = {
            id: 99,
            type: "Vehicle",
            name: "Hunter",
            rules: { cost: 500, harvester: false, isBaseDefense: false },
            tile: { rx: 5, ry: 5 },
            zone: "Ground",
            primaryWeapon: {
                rules: {},
                projectileRules: { isAntiAir: false, isAntiGround: true },
                minRange: 0,
                maxRange: 5,
            },
            maxHitPoints: 100,
            hitPoints: 100,
        };

        expect(aresPoweredByTargetBonus(context, provider as any)).toBeGreaterThan(0);
        expect(aresPoweredByTargetBonus(context, plain as any)).toBe(0);
        expect(getAttackWeight(attacker as any, provider as any, false, context)!)
            .toBeGreaterThan(getAttackWeight(attacker as any, plain as any, false, context)!);
    });

    test("without a resolver the plain target weighting is untouched", () => {
        const provider = {
            id: 3,
            type: "Building",
            name: "POWERPLANT",
            rules: { cost: 500, harvester: false, isBaseDefense: false },
            tile: { rx: 10, ry: 10 },
            zone: "Ground",
            maxHitPoints: 100,
            hitPoints: 100,
        };
        const attacker = {
            id: 99,
            type: "Vehicle",
            name: "Hunter",
            rules: { cost: 500, harvester: false, isBaseDefense: false },
            tile: { rx: 5, ry: 5 },
            zone: "Ground",
            primaryWeapon: {
                rules: {},
                projectileRules: { isAntiAir: false, isAntiGround: true },
                minRange: 0,
                maxRange: 5,
            },
            maxHitPoints: 100,
            hitPoints: 100,
        };

        expect(aresPoweredByTargetBonus(undefined, provider as any)).toBe(0);
        expect(getAttackWeight(attacker as any, provider as any, false)).not.toBeNull();
    });
});
