import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { TechnoRules } from "@/game/rules/TechnoRules";
import {
    parseAresDrainRules,
    parseAresHarvesterExtensionRules,
    parseAresInsigniaExtensionRules,
    parseAresParaDropRules,
    parseAresPromotionTypeRules,
    parseAresSurvivorRules,
} from "@/extensions/ares/AresTechnoTypeExtensions";
import { resolveAresPromotionTypeConversion } from "@/extensions/ares/AresPromotionTypeConversion";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";

/**
 * Antares 3.0p1 `[TechnoType]` extension keys.
 *
 * The reference is `src/Ext/TechnoType/Body.cpp` and
 * `src/Ext/Techno/Hooks.Veterancy.cpp`.
 */
describe("Ares TechnoType extensions", () => {
    test("a vanilla TechnoType carries no Ares payload", () => {
        const rules = new TechnoRules(ObjectType.Vehicle, new IniSection("Vanilla"), 0, {});
        expect(rules.aresPromotionType).toBeUndefined();
        expect(rules.aresInsigniaExtension).toBeUndefined();
        expect(rules.aresDrain).toBeUndefined();
        expect(rules.aresHarvesterExtension).toBeUndefined();
        expect(rules.aresSurvivor).toBeUndefined();
    });

    test("Promote.VeteranType and Promote.EliteType name the converted type", () => {
        const section = new IniSection("Promoting");
        section.set("Promote.VeteranType", "VeteranTank");
        section.set("Promote.EliteType", "EliteTank");
        section.set("Promote.VeteranExperience", "100");
        section.set("Promote.EliteExperience", "250");
        const rules = parseAresPromotionTypeRules(section);

        expect(rules?.veteranType).toBe("VeteranTank");
        expect(rules?.eliteType).toBe("EliteTank");
        expect(rules?.veteranExperience).toBe(100);
        expect(rules?.eliteExperience).toBe(250);
    });

    test("the promotion conversion resolves per rank", () => {
        const section = new IniSection("Promoting");
        section.set("Promote.VeteranType", "VeteranTank");
        section.set("Promote.EliteType", "EliteTank");
        section.set("Promote.VeteranExperience", "100");
        const target = { name: "VeteranTank", type: ObjectType.Vehicle };
        const resolve = (name: string) => name === "VeteranTank" || name === "EliteTank"
            ? { ...target, name }
            : undefined;

        const veteran = resolveAresPromotionTypeConversion(
            { aresPromotionType: parseAresPromotionTypeRules(section), type: ObjectType.Vehicle },
            VeteranLevel.Veteran,
            resolve,
        );
        expect(veteran?.targetName).toBe("VeteranTank");
        expect(veteran?.experience).toBe(100);

        const elite = resolveAresPromotionTypeConversion(
            { aresPromotionType: parseAresPromotionTypeRules(section), type: ObjectType.Vehicle },
            VeteranLevel.Elite,
            resolve,
        );
        expect(elite?.targetName).toBe("EliteTank");
    });

    test("a promotion into a different object category is refused", () => {
        const section = new IniSection("Promoting");
        section.set("Promote.VeteranType", "SomeInfantry");
        const resolve = () => ({ name: "SomeInfantry", type: ObjectType.Infantry });

        expect(resolveAresPromotionTypeConversion(
            { aresPromotionType: parseAresPromotionTypeRules(section), type: ObjectType.Vehicle },
            VeteranLevel.Veteran,
            resolve,
        )).toBeUndefined();
    });

    test("Insignia and InsigniaFrame use the Ares base key", () => {
        const section = new IniSection("Insignia");
        section.set("Insignia", "custompip");
        section.set("InsigniaFrame", "12");
        section.set("Insignia.Elite", "elitepip");
        const rules = parseAresInsigniaExtensionRules(section);

        expect(rules?.rookie.file).toBe("custompip");
        expect(rules?.rookie.frame).toBe(12);
        expect(rules?.veteran.file).toBe("custompip");
        expect(rules?.veteran.frame).toBe(12);
        expect(rules?.elite.file).toBe("elitepip");
    });

    test("Drain.Amount is read", () => {
        const section = new IniSection("Draining");
        section.set("Drain.Amount", "-50");
        expect(parseAresDrainRules(section)?.amount).toBe(-50);
        expect(parseAresDrainRules(new IniSection("Empty"))).toBeUndefined();
    });

    test("the harvester keys are read", () => {
        const section = new IniSection("Harvester");
        section.set("Harvester.KickDelay", "120");
        section.set("Harvester.ScanCorrection", "256");
        const rules = parseAresHarvesterExtensionRules(section);

        expect(rules?.kickDelay).toBe(120);
        expect(rules?.scanCorrection).toBe(256);
    });

    test("ParaDrop reads the delivered types and their count", () => {
        const section = new IniSection("Paradrop");
        section.set("ParaDrop.Types", "GI,E1");
        section.set("ParaDrop.Num", "3");
        section.set("ParaDrop.Aircraft", "PDPlane");
        const rules = parseAresParaDropRules(section);

        expect(rules?.types).toEqual(["GI", "E1"]);
        expect(rules?.num).toBe(3);
        expect(rules?.aircraft).toBe("PDPlane");
    });

    test("the older pilot count name is accepted as well", () => {
        const section = new IniSection("Survivors");
        section.set("Survivor.PilotCount", "3");
        expect(parseAresSurvivorRules(section)?.pilots).toBe(3);
    });

    test("the Survivor keys are read, including the per-side override", () => {
        const section = new IniSection("Survivor");
        section.set("Survivor.Pilots", "2");
        section.set("Survivor.VeteranPilotChance", "70");
        section.set("Survivor.RookiePassengerChance", "25");
        section.set("Survivor.Side0", "Conscript");
        const rules = parseAresSurvivorRules(section);

        expect(rules?.pilots).toBe(2);
        expect(rules?.pilotChance.veteran).toBe(70);
        expect(rules?.pilotChance.rookie).toBe(-1);
        expect(rules?.passengerChance.rookie).toBe(25);
        expect(rules?.bySide[0]).toBe("Conscript");
    });
});
