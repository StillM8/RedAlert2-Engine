import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import {
    ARES_TYPE_EDITING_KEYS,
    getAresEffectiveCost,
    parseAresTypeEditingRules,
} from "@/extensions/ares/AresAntaresTypeRules";
import { resolveAresCursorPointerType, resolveAresCursorPointerTypeOr } from "@/extensions/ares/AresCursors";
import { PointerType } from "@/engine/type/PointerType";

function typeSection(values: Record<string, string>): IniSection {
    const section = new IniSection("TANK");
    for (const [key, value] of Object.entries(values)) {
        section.set(key, value);
    }
    return section;
}

describe("Ares per-TechnoType editing keys", () => {
    test("a type that authors none of the keys carries no payload", () => {
        // Vanilla types never author these keys, so the parser must not
        // produce an all-defaults payload.
        expect(parseAresTypeEditingRules(typeSection({}))).toBeUndefined();
        expect(parseAresTypeEditingRules(typeSection({ Cost: "500", Strength: "100" }))).toBeUndefined();
        expect(parseAresTypeEditingRules(undefined)).toBeUndefined();
    });

    test("every documented per-type key is read", () => {
        for (const key of ARES_TYPE_EDITING_KEYS) {
            const parsed = parseAresTypeEditingRules(typeSection({ [key]: "1" }));
            expect(parsed).toBeDefined();
        }
    });

    test("the cursor overrides are read case-insensitively", () => {
        const parsed = parseAresTypeEditingRules(typeSection({
            "Cursor.Move": "MoveN",
            "cursor.nomove": "NoMoveN",
            "CURSOR.DEPLOY": "Deploy",
            "Cursor.NoDeploy": "NoDeploy",
            "Cursor.Enter": "Enter",
            "Cursor.NoEnter": "NoEnter",
        }));
        expect(parsed!.cursor.move).toBe("MoveN");
        expect(parsed!.cursor.noMove).toBe("NoMoveN");
        expect(parsed!.cursor.deploy).toBe("Deploy");
        expect(parsed!.cursor.noDeploy).toBe("NoDeploy");
        expect(parsed!.cursor.enter).toBe("Enter");
        expect(parsed!.cursor.noEnter).toBe("NoEnter");
    });

    test("the build time overrides are read", () => {
        const parsed = parseAresTypeEditingRules(typeSection({
            "BuildTime.Speed": "1.5",
            "BuildTime.Cost": "2000",
            "BuildTime.LowPowerPenalty": "2",
            "BuildTime.MinLowPower": ".25",
            "BuildTime.MaxLowPower": ".75",
            "BuildTime.MultipleFactory": ".5",
        }));
        expect(parsed!.buildTime.speed).toBe(1.5);
        expect(parsed!.buildTime.cost).toBe(2000);
        expect(parsed!.buildTime.lowPowerPenalty).toBe(2);
        expect(parsed!.buildTime.minLowPower).toBe(0.25);
        expect(parsed!.buildTime.maxLowPower).toBe(0.75);
        expect(parsed!.buildTime.multipleFactory).toBe(0.5);
    });

    test("the type conversion targets are read", () => {
        const parsed = parseAresTypeEditingRules(typeSection({
            "Convert.Deploy": "SCOUT",
            "Convert.Water": "BOAT",
            "Convert.Land": "TANK",
            "Convert.Script": "TRUCK",
        }));
        expect(parsed!.convert.deploy).toBe("SCOUT");
        expect(parsed!.convert.water).toBe("BOAT");
        expect(parsed!.convert.land).toBe("TANK");
        expect(parsed!.convert.script).toBe("TRUCK");
    });

    test("the harvester tuning is read", () => {
        const parsed = parseAresTypeEditingRules(typeSection({
            "Harvester.LongScan": "20",
            "Harvester.ShortScan": "8",
            "Harvester.TooFarDistance": "12",
        }));
        expect(parsed!.harvester.longScan).toBe(20);
        expect(parsed!.harvester.shortScan).toBe(8);
        expect(parsed!.harvester.tooFarDistance).toBe(12);
    });

    test("the deploy direction is wrapped into the eight compass directions", () => {
        expect(parseAresTypeEditingRules(typeSection({ DeployDir: "0" }))!.deployDir).toBe(0);
        expect(parseAresTypeEditingRules(typeSection({ DeployDir: "7" }))!.deployDir).toBe(7);
        expect(parseAresTypeEditingRules(typeSection({ DeployDir: "8" }))!.deployDir).toBe(0);
        expect(parseAresTypeEditingRules(typeSection({ DeployDir: "-1" }))!.deployDir).toBe(7);
    });

    test("the decoy and the radius overrides are read", () => {
        const parsed = parseAresTypeEditingRules(typeSection({
            FakeOf: "TANK",
            RadialIndicatorRadius: "6",
            GapRadiusInCells: "9",
            SuperGapRadiusInCells: "12",
        }));
        expect(parsed!.fakeOf).toBe("TANK");
        expect(parsed!.radialIndicatorRadius).toBe(6);
        expect(parsed!.gapRadiusInCells).toBe(9);
        expect(parsed!.superGapRadiusInCells).toBe(12);
    });
});

describe("the Ares cursor names resolve to engine cursors", () => {
    test("a known name resolves to the cursor that draws it", () => {
        expect(resolveAresCursorPointerType("Move")).toBe(PointerType.Move);
        expect(resolveAresCursorPointerType("NoMove")).toBe(PointerType.NoMove);
        expect(resolveAresCursorPointerType("Deploy")).toBe(PointerType.Deploy);
        expect(resolveAresCursorPointerType("NoDeploy")).toBe(PointerType.NoDeploy);
        expect(resolveAresCursorPointerType("Enter")).toBe(PointerType.Occupy);
        expect(resolveAresCursorPointerType("NoEnter")).toBe(PointerType.NoOccupy);
    });

    test("the name lookup ignores case and surrounding whitespace", () => {
        expect(resolveAresCursorPointerType("  move ")).toBe(PointerType.Move);
        expect(resolveAresCursorPointerType("DEPLOY")).toBe(PointerType.Deploy);
    });

    test("an unknown name leaves the vanilla cursor in place", () => {
        expect(resolveAresCursorPointerType("CUR_3C")).toBeUndefined();
        expect(resolveAresCursorPointerType(undefined)).toBeUndefined();
        expect(resolveAresCursorPointerTypeOr("CUR_3C", PointerType.Move)).toBe(PointerType.Move);
    });
});

describe("the Ares decoy price", () => {
    test("a type without FakeOf keeps its own price", () => {
        expect(getAresEffectiveCost({ cost: 500 })).toBe(500);
    });

    test("a decoy takes the price of the type it fakes", () => {
        const rules = {
            cost: 100,
            aresAntaresType: { fakeOf: "TANK" },
        };
        expect(getAresEffectiveCost(rules, () => 900)).toBe(900);
    });

    test("a decoy whose fake type is unknown keeps its own price", () => {
        const rules = {
            cost: 100,
            aresAntaresType: { fakeOf: "MISSING" },
        };
        expect(getAresEffectiveCost(rules, () => undefined)).toBe(100);
    });
});
