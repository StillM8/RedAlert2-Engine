import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import {
    ARES_DEFAULT_DOCK_UNLOAD_FACING,
    convertAresDockUnloadFacingToDegrees,
    parseAresBuildingExtensions,
    resolveAresBuildingBuildupTime,
    resolveAresBuildingSellTime,
} from "@/extensions/ares/AresBuildingExtensions";
import { TechnoRules } from "@/game/rules/TechnoRules";

/**
 * Antares 3.0p1 BuildingType extension keys.
 *
 * The reference is the Antares `BuildingTypeExt::ExtData` (src/Ext/BuildingType/
 * Body.cpp and Body.h). Every key must be inert when the content does not
 * author it, so a vanilla ruleset has to produce the Antares defaults.
 */

function section(entries: Record<string, string>): IniSection {
    const result = new IniSection("AntaresBuilding");
    for (const [key, value] of Object.entries(entries)) {
        result.set(key, value);
    }
    return result;
}

function building(entries: Record<string, string>): TechnoRules {
    return new TechnoRules(ObjectType.Building, section(entries), 0, {}, new ArmorRegistry());
}

describe("Antares BuildingType extension parsing", () => {
    test("produces the Antares defaults for an un-authored building", () => {
        const parsed = parseAresBuildingExtensions(new IniSection("Empty"));

        expect(parsed.dockUnloadCell).toBeUndefined();
        expect(parsed.dockUnloadFacing).toBe(ARES_DEFAULT_DOCK_UNLOAD_FACING);
        expect(parsed.solidLevel).toBe(1);
        expect(parsed.cloningFacility).toBe(false);
        expect(parsed.factoryExplicitOnly).toBe(false);
        expect(parsed.gateUpSound).toBeUndefined();
        expect(parsed.gateDownSound).toBeUndefined();
        expect(parsed.isPassable).toBe(false);
        expect(parsed.academy.isAcademy).toBe(false);
        expect(parsed.academy.types).toEqual([]);
        expect(parsed.academy.ignore).toEqual([]);
        expect(parsed.lostEvaEvent).toBeUndefined();
        expect(parsed.messageCapture).toBeUndefined();
        expect(parsed.messageLost).toBeUndefined();
        expect(parsed.degrade).toEqual({});
        expect(parsed.immuneToSaboteurs).toBeUndefined();
        expect(parsed.aiBuildCounts).toEqual([]);
        expect(parsed.aiExtraCounts).toEqual([]);
        expect(parsed.buildupTime).toBeUndefined();
        expect(parsed.sellTime).toBeUndefined();
        expect(parsed.fake).toBe(false);
        expect(parsed.massSelectable).toBeUndefined();
        expect(parsed.produceCashDisplay).toBe(false);
        expect(parsed.unitSell).toBeUndefined();
        expect(parsed.engineerRepairable).toBeUndefined();
        expect(parsed.aiInnerBase).toBeUndefined();
        expect(parsed.aiBaseNormal).toBeUndefined();
        expect(parsed.cursorSpy).toBeUndefined();
        expect(parsed.tunnel).toBeUndefined();
        expect(parsed.prerequisiteOverride).toBeUndefined();
        expect(parsed.isDesolatorRadDependant).toBeUndefined();
    });

    test("parses the docking cell and facing with the Antares validation", () => {
        const parsed = parseAresBuildingExtensions(section({
            "DockUnloadCell": "2,3",
            "DockUnloadFacing": "12",
        }));
        expect(parsed.dockUnloadCell).toEqual({ x: 2, y: 3 });
        expect(parsed.dockUnloadFacing).toBe(12);

        // A facing of 32 or more is rejected and keeps the Antares default.
        const rejected = parseAresBuildingExtensions(section({ "DockUnloadFacing": "32" }));
        expect(rejected.dockUnloadFacing).toBe(ARES_DEFAULT_DOCK_UNLOAD_FACING);

        const negative = parseAresBuildingExtensions(section({ "DockUnloadFacing": "-1" }));
        expect(negative.dockUnloadFacing).toBe(ARES_DEFAULT_DOCK_UNLOAD_FACING);
    });

    test("reads the INI keys case-insensitively", () => {
        const parsed = parseAresBuildingExtensions(section({
            "dockunloadcell": "4,5",
            "DOCKUNLOADFACING": "6",
            "solidlevel": "3",
        }));
        expect(parsed.dockUnloadCell).toEqual({ x: 4, y: 5 });
        expect(parsed.dockUnloadFacing).toBe(6);
        expect(parsed.solidLevel).toBe(3);
    });

    test("parses the solid level as a non-negative integer", () => {
        expect(parseAresBuildingExtensions(section({ "SolidLevel": "0" })).solidLevel).toBe(0);
        expect(parseAresBuildingExtensions(section({ "SolidLevel": "-2" })).solidLevel).toBe(1);
        expect(parseAresBuildingExtensions(section({ "SolidLevel": "2.7" })).solidLevel).toBe(1);
    });

    test("parses the cloning and explicit-factory flags", () => {
        const parsed = parseAresBuildingExtensions(section({
            "CloningFacility": "yes",
            "Factory.ExplicitOnly": "on",
        }));
        expect(parsed.cloningFacility).toBe(true);
        expect(parsed.factoryExplicitOnly).toBe(true);

        const off = parseAresBuildingExtensions(section({
            "CloningFacility": "no",
            "Factory.ExplicitOnly": "false",
        }));
        expect(off.cloningFacility).toBe(false);
        expect(off.factoryExplicitOnly).toBe(false);
    });

    test("parses the gate sounds, passability and decoy flag", () => {
        const parsed = parseAresBuildingExtensions(section({
            "GateUpSound": "GateOpen",
            "GateDownSound": "GateClose",
            "IsPassable": "yes",
            "Fake": "yes",
        }));
        expect(parsed.gateUpSound).toBe("GateOpen");
        expect(parsed.gateDownSound).toBe("GateClose");
        expect(parsed.isPassable).toBe(true);
        expect(parsed.fake).toBe(true);
    });

    test("parses the academy training lists and veterancy", () => {
        const parsed = parseAresBuildingExtensions(section({
            "Academy.Types": "GI, Conscript, gi",
            "Academy.Ignore": "E1",
            "Academy.InfantryVeterancy": "1",
            "Academy.AircraftVeterancy": "2",
            "Academy.VehicleVeterancy": "0.5",
            "Academy.BuildingVeterancy": "1.5",
        }));
        expect(parsed.academy.types).toEqual(["GI", "Conscript"]);
        expect(parsed.academy.ignore).toEqual(["E1"]);
        expect(parsed.academy.infantry).toBe(1);
        expect(parsed.academy.aircraft).toBe(2);
        expect(parsed.academy.vehicle).toBe(0.5);
        expect(parsed.academy.building).toBe(1.5);
        expect(parsed.academy.isAcademy).toBe(true);
    });

    test("parses the messages, EVA event and degradation", () => {
        const parsed = parseAresBuildingExtensions(section({
            "LostEvaEvent": "EVA_TechBuildingLost",
            "Message.Capture": "TXT_BuildingCaptured",
            "Message.Lost": "TXT_BuildingLost",
            "Degrade.Amount": "5",
            "Degrade.Percentage": "40%",
        }));
        expect(parsed.lostEvaEvent).toBe("EVA_TechBuildingLost");
        expect(parsed.messageCapture).toBe("TXT_BuildingCaptured");
        expect(parsed.messageLost).toBe("TXT_BuildingLost");
        expect(parsed.degrade.amount).toBe(5);
        expect(parsed.degrade.percentage).toBe(0.4);
    });

    test("parses the sabotage immunity, AI counts and timing", () => {
        const parsed = parseAresBuildingExtensions(section({
            "ImmuneToSaboteurs": "yes",
            "AIBuildCounts": "3,2,1",
            "AIExtraCounts": "1,0,2",
            "BuildupTime": "0.5",
            "SellTime": "1.5",
        }));
        expect(parsed.immuneToSaboteurs).toBe(true);
        expect(parsed.aiBuildCounts).toEqual([3, 2, 1]);
        expect(parsed.aiExtraCounts).toEqual([1, 0, 2]);
        expect(parsed.buildupTime).toBe(0.5);
        expect(parsed.sellTime).toBe(1.5);
    });

    test("parses the remaining per-building flags", () => {
        const parsed = parseAresBuildingExtensions(section({
            "MassSelectable": "yes",
            "ProduceCashDisplay": "yes",
            "UnitSell": "no",
            "EngineerRepairable": "yes",
            "AIInnerBase": "yes",
            "AIBaseNormal": "no",
            "Cursor.Spy": "SpyTech",
            "Tunnel": " AlliedModern ",
            "PrerequisiteOverride": "GACNST, GATECH",
        }));
        expect(parsed.massSelectable).toBe(true);
        expect(parsed.produceCashDisplay).toBe(true);
        expect(parsed.unitSell).toBe(false);
        expect(parsed.engineerRepairable).toBe(true);
        expect(parsed.aiInnerBase).toBe(true);
        expect(parsed.aiBaseNormal).toBe(false);
        expect(parsed.cursorSpy).toBe("SpyTech");
        expect(parsed.tunnel).toBe("AlliedModern");
        expect(parsed.prerequisiteOverride).toEqual(["GACNST", "GATECH"]);
    });

    test("wires the parsed building data into the TechnoType rules", () => {
        const rules = building({
            "CloningFacility": "yes",
            "SolidLevel": "4",
            "Academy.InfantryVeterancy": "2",
            "DockUnloadFacing": "16",
        });
        expect(rules.aresBuilding?.cloningFacility).toBe(true);
        expect(rules.aresBuilding?.solidLevel).toBe(4);
        expect(rules.aresAcademy?.isAcademy).toBe(true);
        expect(rules.aresBuilding?.dockUnloadFacing).toBe(16);
    });

    test("leaves a non-building type without Antares building data", () => {
        const rules = new TechnoRules(
            ObjectType.Infantry,
            section({ "CloningFacility": "yes" }),
            0,
            {},
            new ArmorRegistry(),
        );
        expect(rules.aresBuilding).toBeUndefined();
    });

    test("resolves the build-up and sell durations against the global value", () => {
        const authored = building({ "BuildupTime": "2", "SellTime": "3" });
        expect(resolveAresBuildingBuildupTime(authored, 1)).toBe(2);
        expect(resolveAresBuildingSellTime(authored, 1)).toBe(3);

        // Without an authored sell time the build-up time is used, and without
        // either the global value applies.
        const buildOnly = building({ "BuildupTime": "2" });
        expect(resolveAresBuildingSellTime(buildOnly, 1)).toBe(2);

        const plain = building({});
        expect(resolveAresBuildingBuildupTime(plain, 1)).toBe(1);
        expect(resolveAresBuildingSellTime(plain, 1)).toBe(1);
    });

    test("converts the Antares dock facing into the engine's degrees", () => {
        // Antares stores the facing as a 32-step clockwise value whose zero is
        // North. The engine counts counter-clockwise from North, so the
        // conversion negates the angle. Antares' default facing of 8 is
        // East, which is the facing the engine already uses for a refinery
        // unload.
        expect(convertAresDockUnloadFacingToDegrees(ARES_DEFAULT_DOCK_UNLOAD_FACING)).toBe(270);
        expect(convertAresDockUnloadFacingToDegrees(0)).toBe(0);
        expect(convertAresDockUnloadFacingToDegrees(4)).toBe(315);
        expect(convertAresDockUnloadFacingToDegrees(16)).toBe(180);
        expect(convertAresDockUnloadFacingToDegrees(24)).toBe(90);
    });
});
