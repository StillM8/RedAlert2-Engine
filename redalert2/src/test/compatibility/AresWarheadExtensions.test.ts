import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { WarheadRules } from "@/game/rules/WarheadRules";
import {
    parseAresWarheadExtensionRules,
    selectAresCullingValues,
    shouldApplyAresCulling,
    shouldSuppressAresDeathWeapon,
} from "@/extensions/ares/AresWarheadExtensions";

/**
 * Antares 3.0p1 `[Warhead]` extension keys.
 *
 * The reference is `src/Ext/WarheadType/Body.cpp` and
 * `src/Ext/WarheadType/Hooks.Damage.cpp` / `Hooks.CellSpread.cpp`.
 */
describe("Ares warhead extensions", () => {
    test("a vanilla warhead carries no Ares payload", () => {
        const rules = new WarheadRules(new IniSection("VanillaWarhead"));
        expect(rules.aresExtension).toBeUndefined();
    });

    test("Culling uses the rank-specific band and chance", () => {
        const section = new IniSection("CullingWarhead");
        section.set("Culling", "yes");
        section.set("Culling.BelowHealth", "30");
        section.set("Culling.VeteranBelowHealth", "50");
        section.set("Culling.Chance", "100");
        const rules = new WarheadRules(section);
        const culling = rules.aresExtension?.culling;

        expect(culling).toBeDefined();
        expect(selectAresCullingValues(culling, 0)).toEqual({ belowHealth: 30, chance: 100 });
        expect(selectAresCullingValues(culling, 1)).toEqual({ belowHealth: 50, chance: 100 });
        // Antares' Promotable template falls back to the base value for the
        // ranks that author no key of their own.
        expect(selectAresCullingValues(culling, 2)).toEqual({ belowHealth: 30, chance: 100 });
    });

    test("Culling only applies inside the authored health band", () => {
        const section = new IniSection("CullingBand");
        section.set("Culling", "yes");
        section.set("Culling.BelowHealth", "30");
        section.set("Culling.Chance", "100");
        const culling = new WarheadRules(section).aresExtension?.culling;

        // A victim above the band is not culled.
        expect(shouldApplyAresCulling(culling, 0, 60, 1, 0)).toBe(false);
        // A victim at or below the band is.
        expect(shouldApplyAresCulling(culling, 0, 20, 5, 0)).toBe(true);
    });

    test("Culling.Chance below 100 can roll the kill away", () => {
        const section = new IniSection("CullingChance");
        section.set("Culling", "yes");
        section.set("Culling.BelowHealth", "100");
        section.set("Culling.Chance", "25");
        const culling = new WarheadRules(section).aresExtension?.culling;

        expect(shouldApplyAresCulling(culling, 0, 10, 5, 10)).toBe(true);
        expect(shouldApplyAresCulling(culling, 0, 10, 5, 40)).toBe(false);
    });

    test("DeathWeapon.Suppress stops the victim's own death weapon", () => {
        const section = new IniSection("SuppressDeath");
        section.set("DeathWeapon.SuppressVehicles", "yes");
        section.set("DeathWeapon.SuppressInfantry", "yes");
        section.set("DeathWeapon.Suppress", "RocketLauncher,FlakTank");
        const suppression = new WarheadRules(section).aresExtension?.deathWeaponSuppression;

        expect(suppression).toBeDefined();
        expect(shouldSuppressAresDeathWeapon(suppression, { isVehicle: () => true })).toBe(true);
        expect(shouldSuppressAresDeathWeapon(suppression, { isInfantry: () => true })).toBe(true);
        expect(shouldSuppressAresDeathWeapon(suppression, {
            rules: { name: "FlakTank" },
        })).toBe(true);
        expect(shouldSuppressAresDeathWeapon(suppression, {
            rules: { name: "Tank" },
        })).toBe(false);
    });

    test("a warhead without suppression never suppresses the death weapon", () => {
        expect(shouldSuppressAresDeathWeapon(undefined, { isVehicle: () => true })).toBe(false);
    });

    test("UnitLost.Suppress, DieSound.Override and VoiceDie.Override are parsed", () => {
        const section = new IniSection("DeathPresentation");
        section.set("UnitLost.Suppress", "yes");
        section.set("DieSound.Override", "GUNFIRE");
        section.set("VoiceDie.Override", "EVA_UnitLost");
        const extension = new WarheadRules(section).aresExtension;

        expect(extension?.unitLostSuppress).toBe(true);
        expect(extension?.dieSoundOverride).toBe("GUNFIRE");
        expect(extension?.voiceDieOverride).toBe("EVA_UnitLost");
    });

    test("CellSpread.MaxAffect, IonCannon and PreImpactAnim.Moves are parsed", () => {
        const section = new IniSection("MiscWarhead");
        section.set("CellSpread.MaxAffect", "3");
        section.set("IonCannon.Blast", "IONBLAST");
        section.set("IonCannon.Beam", "IONBEAM");
        section.set("PreImpactAnim.Moves", "yes");
        section.set("Temporal.HealthFactor", "0.5");
        section.set("IronCurtain.Flash", "no");
        const extension = new WarheadRules(section).aresExtension;

        expect(extension?.cellSpreadMaxAffect).toBe(3);
        expect(extension?.ionCannonBlast).toBe("IONBLAST");
        expect(extension?.ionCannonBeam).toBe("IONBEAM");
        expect(extension?.preImpactAnimMoves).toBe(true);
        expect(extension?.temporalHealthFactor).toBe(0.5);
        expect(extension?.ironCurtainFlash).toBe(false);
    });

    test("the extension parser returns nothing when no key is authored", () => {
        expect(parseAresWarheadExtensionRules(new IniSection("Empty"))).toBeUndefined();
    });
});
