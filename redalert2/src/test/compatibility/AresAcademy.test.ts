import { describe, expect, test } from "bun:test";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import {
    resolveAresAcademyBonus,
    resolveAresAcademyVeteranLevel,
} from "@/game/gameobject/trait/AresBuildingTrait";
import type { AresAcademyRules } from "@/extensions/ares/AresBuildingExtensions";

/**
 * Antares' academy system.
 *
 * Antares keeps a list of the academies a house owns and, whenever a unit is
 * created for that house, applies the best bonus every owned academy grants
 * for that unit's class. A whitelist restricts the types an academy trains
 * and a blacklist removes types from it.
 */

function academy(
    name: string,
    overrides: Partial<AresAcademyRules> = {},
): { name: string; rules: AresAcademyRules } {
    return {
        name,
        rules: {
            types: [],
            ignore: [],
            infantry: 0,
            aircraft: 0,
            vehicle: 0,
            building: 0,
            isAcademy: true,
            ...overrides,
        },
    };
}

describe("Antares academy bonus", () => {
    test("grants no bonus without an academy", () => {
        expect(resolveAresAcademyBonus([], "GI", "infantry", true)).toEqual({ bonus: 0 });
    });

    test("grants the class bonus of the owning academy", () => {
        const academies = [academy("ACAD", { infantry: 1 })];
        expect(resolveAresAcademyBonus(academies, "GI", "infantry", true).bonus).toBe(1);
        expect(resolveAresAcademyBonus(academies, "GI", "vehicle", true).bonus).toBe(0);
    });

    test("takes the best bonus over all academies, never their sum", () => {
        const academies = [academy("A", { infantry: 1 }), academy("B", { infantry: 2 })];
        const resolution = resolveAresAcademyBonus(academies, "GI", "infantry", true);
        expect(resolution.bonus).toBe(2);
        expect(resolution.academyName).toBe("B");
    });

    test("restricts an academy to the types it whitelists", () => {
        const academies = [academy("ACAD", { infantry: 1, types: ["Conscript"] })];
        expect(resolveAresAcademyBonus(academies, "Conscript", "infantry", true).bonus).toBe(1);
        expect(resolveAresAcademyBonus(academies, "GI", "infantry", true).bonus).toBe(0);
    });

    test("removes the blacklisted types from an academy", () => {
        const academies = [academy("ACAD", { infantry: 1, ignore: ["GI"] })];
        expect(resolveAresAcademyBonus(academies, "GI", "infantry", true).bonus).toBe(0);
        expect(resolveAresAcademyBonus(academies, "Conscript", "infantry", true).bonus).toBe(1);
    });

    test("never promotes a type that is not trainable", () => {
        const academies = [academy("ACAD", { infantry: 1 })];
        expect(resolveAresAcademyBonus(academies, "GI", "infantry", false).bonus).toBe(0);
    });

    test("matches the type name case-insensitively", () => {
        const academies = [academy("ACAD", { infantry: 1, types: ["conscript"] })];
        expect(resolveAresAcademyBonus(academies, "Conscript", "infantry", true).bonus).toBe(1);
    });
});

describe("Antares academy veteran level", () => {
    test("maps the bonus onto the discrete veteran ranks", () => {
        expect(resolveAresAcademyVeteranLevel(0, 2)).toBe(VeteranLevel.None);
        expect(resolveAresAcademyVeteranLevel(0.5, 2)).toBe(VeteranLevel.None);
        expect(resolveAresAcademyVeteranLevel(1, 2)).toBe(VeteranLevel.Veteran);
        expect(resolveAresAcademyVeteranLevel(2, 2)).toBe(VeteranLevel.Elite);
    });

    test("caps the bonus at the authored veteran cap", () => {
        expect(resolveAresAcademyVeteranLevel(2, 1)).toBe(VeteranLevel.Veteran);
        expect(resolveAresAcademyVeteranLevel(5, 2)).toBe(VeteranLevel.Elite);
    });

    test("ignores a non-finite bonus", () => {
        expect(resolveAresAcademyVeteranLevel(Number.NaN, 2)).toBe(VeteranLevel.None);
        expect(resolveAresAcademyVeteranLevel(-1, 2)).toBe(VeteranLevel.None);
    });
});
