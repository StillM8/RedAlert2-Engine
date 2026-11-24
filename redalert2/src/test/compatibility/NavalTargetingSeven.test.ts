import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { NavalTargeting } from "@/game/type/NavalTargeting";
import { LandTargeting } from "@/game/type/LandTargeting";
import { LandType } from "@/game/type/LandType";
import { WeaponTargeting } from "@/game/WeaponTargeting";
import { WeaponType } from "@/game/WeaponType";

describe("YR NavalTargeting=7", () => {
    test("preserves the authored numeric value through TechnoRules", () => {
        const section = new IniSection("SyntheticSub");
        section.set("NavalTargeting", "7");
        section.set("LandTargeting", "2");
        const rules = new TechnoRules(ObjectType.Vehicle, section, 0, {}, new ArmorRegistry());
        expect(rules.navalTargeting).toBe(NavalTargeting.NavalPrimary);
        expect(rules.landTargeting).toBe(LandTargeting.LandSecondary);
    });

    test("matches existing naval mode 5 and keeps land weapon restrictions independent", () => {
        const shooter: any = { owner: {}, rules: { navalTargeting: NavalTargeting.NavalPrimary, landTargeting: LandTargeting.LandSecondary } };
        const target: any = { owner: {}, isTechno: () => false, isUnit: () => false };
        const create = (weapon: WeaponType) => new WeaponTargeting(weapon, { isAntiGround: true, isAntiAir: false }, { damage: 1 }, {}, shooter, {} as any);
        for (const weapon of [WeaponType.Primary, WeaponType.Secondary]) {
            const targeting = create(weapon);
            const water = { landType: LandType.Water };
            shooter.rules.navalTargeting = NavalTargeting.NavalAll;
            const existing = targeting.canTarget(target, water);
            shooter.rules.navalTargeting = NavalTargeting.NavalPrimary;
            expect(targeting.canTarget(target, water)).toBe(existing);
            expect(targeting.canTarget(target, { landType: LandType.Clear })).toBe(weapon === WeaponType.Secondary);
        }
    });
});
