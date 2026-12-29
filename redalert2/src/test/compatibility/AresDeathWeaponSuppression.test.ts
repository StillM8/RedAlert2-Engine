import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { WarheadRules } from "@/game/rules/WarheadRules";
import { ArmedTrait } from "@/game/gameobject/trait/ArmedTrait";
import { NotifyDestroy } from "@/game/gameobject/trait/interface/NotifyDestroy";

/**
 * Runtime integration for the Antares death-presentation keys.
 *
 * The reference is `src/Ext/WarheadType/Hooks.Damage.cpp`
 * (`TechnoClass_ReceiveDamage_SuppressDeathWeapon`,
 * `TechnoClass_ReceiveDamage_OverrideDieSound`,
 * `TechnoClass_ReceiveDamage_OverrideVoiceDie`).
 */
function warheadWith(section: IniSection): any {
    return new WarheadRules(section) as any;
}

describe("Ares death weapon suppression", () => {
    test("the killing warhead can suppress the victim's death weapon", () => {
        const section = new IniSection("SuppressDeath");
        section.set("DeathWeapon.SuppressVehicles", "yes");
        const rules = warheadWith(section);

        const fired: string[] = [];
        const armed = new ArmedTrait({
            veteranLevel: 0,
            rules: {
                weaponCount: 0,
                isGattling: false,
                weaponStages: 0,
                getWeaponAtIndex: () => undefined,
                getEliteWeaponAtIndex: () => undefined,
                combatDamage: {},
                guardRange: 0,
            },
        } as any, {
            combatDamage: {},
        } as any);
        (armed as any).deathWeapon = {
            fire: () => fired.push("fired"),
        };
        const gameObject: any = {
            rules: { name: "Tank" },
            isVehicle: () => true,
            isInfantry: () => false,
            crashableTrait: undefined,
            isCrashing: false,
            tile: { rx: 0, ry: 0 },
        };
        const target: any = { createTarget: () => ({}), createTarget: undefined };
        const context: any = {
            weapon: { warhead: { rules } },
            obj: undefined,
        };

        (armed as any)[NotifyDestroy.onDestroy](gameObject, target, context);
        expect(fired).toEqual([]);
    });

    test("without the key the death weapon still fires", () => {
        const rules = warheadWith(new IniSection("VanillaWarhead"));

        const fired: string[] = [];
        const armed = new ArmedTrait({
            veteranLevel: 0,
            rules: {
                weaponCount: 0,
                isGattling: false,
                weaponStages: 0,
                getWeaponAtIndex: () => undefined,
                getEliteWeaponAtIndex: () => undefined,
                combatDamage: {},
                guardRange: 0,
            },
        } as any, {
            combatDamage: {},
        } as any);
        (armed as any).deathWeapon = {
            fire: () => fired.push("fired"),
        };
        const gameObject: any = {
            rules: { name: "Tank" },
            isVehicle: () => true,
            isInfantry: () => false,
            crashableTrait: undefined,
            isCrashing: false,
            tile: { rx: 0, ry: 0 },
        };
        const target: any = { createTarget: () => ({}) };
        const context: any = {
            weapon: { warhead: { rules } },
            obj: undefined,
        };

        (armed as any)[NotifyDestroy.onDestroy](gameObject, target, context);
        expect(fired).toEqual(["fired"]);
    });
});
