import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import {
    createDefaultAresSpyEffectRules,
    parseAresSpyEffectRules,
    resolveAresSpyEffectRules,
} from "@/extensions/ares/AresSpyBehavior";

/**
 * Antares 3.0p1 `[BuildingType]` spy-effect keys.
 *
 * The reference is `src/Ext/BuildingType/Body.cpp` and
 * `src/Ext/Building/Body.cpp`.
 */
describe("Ares spy effect extensions", () => {
    test("a vanilla building carries the retail spy defaults", () => {
        const defaults = createDefaultAresSpyEffectRules();
        expect(defaults.keepRadar).toBe(false);
        expect(defaults.displayProduction).toBe(false);
        expect(defaults.legacyRadar).toBe(false);
        expect(defaults.infantryVeterancy).toBe(false);
        expect(defaults.vehicleVeterancy).toBe(false);
        expect(defaults.navalVeterancy).toBe(false);
        expect(defaults.aircraftVeterancy).toBe(false);
        expect(defaults.buildingVeterancy).toBe(false);
        expect(defaults.sabotageDelay).toBe(0);
        expect(defaults.superWeaponPermanent).toBe(false);
        expect(defaults.superWeapon).toBeUndefined();
    });

    test("the five explicit veterancy flags are read", () => {
        const section = new IniSection("SpyBuilding");
        section.set("SpyEffect.InfantryVeterancy", "yes");
        section.set("SpyEffect.VehicleVeterancy", "yes");
        section.set("SpyEffect.NavalVeterancy", "yes");
        section.set("SpyEffect.AircraftVeterancy", "yes");
        section.set("SpyEffect.BuildingVeterancy", "yes");
        const rules = parseAresSpyEffectRules(section);

        expect(rules.infantryVeterancy).toBe(true);
        expect(rules.vehicleVeterancy).toBe(true);
        expect(rules.navalVeterancy).toBe(true);
        expect(rules.aircraftVeterancy).toBe(true);
        expect(rules.buildingVeterancy).toBe(true);
    });

    test("SpyEffect.KeepRadar and SpyEffect.DisplayProduction are read", () => {
        const section = new IniSection("SpyBuilding");
        section.set("SpyEffect.KeepRadar", "yes");
        section.set("SpyEffect.DisplayProduction", "yes");
        section.set("SpyEffect.LegacyRadar", "yes");
        const rules = parseAresSpyEffectRules(section);

        expect(rules.keepRadar).toBe(true);
        expect(rules.displayProduction).toBe(true);
        expect(rules.legacyRadar).toBe(true);
    });

    test("SpyEffect.SabotageDelay and SpyEffect.SuperWeaponPermanent are read", () => {
        const section = new IniSection("SpyBuilding");
        section.set("SpyEffect.SabotageDelay", "900");
        section.set("SpyEffect.SuperWeapon", "Chrono");
        section.set("SpyEffect.SuperWeaponPermanent", "yes");
        const rules = parseAresSpyEffectRules(section);

        expect(rules.sabotageDelay).toBe(900);
        expect(rules.superWeapon).toBe("Chrono");
        expect(rules.superWeaponPermanent).toBe(true);
    });

    test("the resolver falls back to the retail defaults", () => {
        const resolved = resolveAresSpyEffectRules({});
        expect(resolved.keepRadar).toBe(false);
        expect(resolved.navalVeterancy).toBe(false);
        expect(resolved.sabotageDelay).toBe(0);
    });

    test("the resolver prefers the parsed payload", () => {
        const section = new IniSection("SpyBuilding");
        section.set("SpyEffect.NavalVeterancy", "yes");
        const resolved = resolveAresSpyEffectRules({ spyEffect: parseAresSpyEffectRules(section) });
        expect(resolved.navalVeterancy).toBe(true);
    });
});
