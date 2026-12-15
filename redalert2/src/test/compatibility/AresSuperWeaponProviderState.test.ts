import { describe, expect, test } from "bun:test";
import {
    aresSuperWeaponProviderBlocksFire,
    aresSuperWeaponProviderScore,
    readAresSuperWeaponProviderState,
} from "@/extensions/ares/AresSuperWeaponProviderState";
import { normalizeAresSuperWeaponProviders } from "@/extensions/ares/AresSuperWeaponProviders";

function provider(
    name: string,
    superWeapon: string,
    options: { alive?: boolean; operational?: boolean } = {},
): any {
    return {
        name,
        rules: { name, superWeapon },
        alive: options.alive ?? true,
        operational: options.operational ?? true,
    };
}

describe("Ares superweapon provider state", () => {
    test("reads the provider state of a superweapon from the authored list", () => {
        const buildings = [
            provider("POWER", "MOBlast"),
            provider("GENERATOR", "MOBlast"),
            provider("OTHER", "MOSomething"),
        ];
        const state = readAresSuperWeaponProviderState("MOBlast", buildings);
        expect(state.buildingCount).toBe(2);
        expect(state.aliveCount).toBe(2);
        expect(state.operationalCount).toBe(2);
        expect(state.online).toBe(true);
    });

    test("a dead provider is no longer online", () => {
        const buildings = [
            provider("POWER", "MOBlast", { alive: false, operational: false }),
        ];
        const state = readAresSuperWeaponProviderState("MOBlast", buildings);
        expect(state.buildingCount).toBe(1);
        expect(state.aliveCount).toBe(0);
        expect(state.operationalCount).toBe(0);
        expect(state.online).toBe(false);
    });

    test("the second and the ordered provider slots are read too", () => {
        const buildings = [
            { name: "A", rules: { name: "A", superWeapon2: "MOBlast" }, alive: true, operational: true },
            { name: "B", rules: { name: "B", superWeapons: ["MOBlast"] }, alive: true, operational: true },
        ];
        const state = readAresSuperWeaponProviderState("MOBlast", buildings);
        expect(state.buildingCount).toBe(2);
        expect(state.online).toBe(true);
    });

    test("a weapon with no provider building is never blocked", () => {
        // A content that authors no provider relationship for a weapon keeps
        // the vanilla behaviour: the AI fires it.
        expect(aresSuperWeaponProviderBlocksFire("MOBlast", [])).toBe(false);
        expect(aresSuperWeaponProviderBlocksFire("MOBlast", [provider("OTHER", "MOSomething")])).toBe(false);
    });

    test("a weapon whose provider fell is blocked", () => {
        const buildings = [provider("POWER", "MOBlast", { alive: false, operational: false })];
        expect(aresSuperWeaponProviderBlocksFire("MOBlast", buildings)).toBe(true);
    });

    test("a weapon with a live provider is not blocked", () => {
        const buildings = [provider("POWER", "MOBlast")];
        expect(aresSuperWeaponProviderBlocksFire("MOBlast", buildings)).toBe(false);
    });

    test("a weapon with several providers survives losing one", () => {
        const buildings = [
            provider("POWER", "MOBlast", { alive: false, operational: false }),
            provider("GENERATOR", "MOBlast"),
        ];
        expect(aresSuperWeaponProviderBlocksFire("MOBlast", buildings)).toBe(false);
    });

    test("a single-provider weapon scores higher than a redundant one", () => {
        const fragile = [provider("POWER", "MOBlast")];
        const robust = [provider("POWER", "MOBlast"), provider("GENERATOR", "MOBlast")];
        expect(aresSuperWeaponProviderScore("MOBlast", fragile)).toBeGreaterThan(
            aresSuperWeaponProviderScore("MOBlast", robust),
        );
        expect(aresSuperWeaponProviderScore("MOBlast", [])).toBe(0);
        expect(aresSuperWeaponProviderScore("MOBlast", robust)).toBe(0);
    });

    test("the provider state agrees with the runtime's provider normalisation", () => {
        const rules = { superWeapon: "PrimarySW", superWeapon2: "primarysw", superWeapons: ["SecondSW"] };
        const providers = normalizeAresSuperWeaponProviders(rules);
        expect(providers.map((entry) => entry.name)).toEqual(["PrimarySW", "SecondSW"]);
    });
});
