import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { parseAresTypeEditingRules } from "@/extensions/ares/AresAntaresTypeRules";
import { DeployerTrait } from "@/game/gameobject/trait/DeployerTrait";
import { PointerType } from "@/engine/type/PointerType";

/**
 * A rules object carrying the parsed Antares payload for one type.
 */
function typeRules(values: Record<string, string>): any {
    const section = new IniSection("TANK");
    for (const [key, value] of Object.entries(values)) {
        section.set(key, value);
    }
    return { name: "TANK", aresAntaresType: parseAresTypeEditingRules(section) };
}

/**
 * A minimal unit that can deploy.
 */
function deployableUnit(rules: any): any {
    const unit: any = {
        name: "TANK",
        rules,
        spinVelocity: 0,
        isInfantry: () => false,
        stance: 0,
        ammo: 1,
        art: { fireUp: 0 },
        isFiring: false,
        onBridge: false,
        tile: { landType: 0 },
        direction: 0,
        spinVelocity: 0,
        primaryWeapon: undefined,
        secondaryWeapon: undefined,
        armedTrait: undefined,
        traits: { find: () => undefined, add: () => undefined, getAll: () => [] },
    };
    unit.deployerTrait = new DeployerTrait(unit);
    return unit;
}

describe("the Ares deploy direction", () => {
    test("a type without DeployDir keeps the facing it had", () => {
        const unit = deployableUnit({ aresAntaresType: undefined });
        unit.direction = 123;
        unit.deployerTrait.setDeployed(true);
        expect(unit.direction).toBe(123);
    });

    test("DeployDir turns the unit to the authored compass direction", () => {
        // 0 is north, 3 is east, 7 is north-west; the engine stores degrees.
        const north = deployableUnit(typeRules({ DeployDir: "0" }));
        north.direction = 200;
        north.deployerTrait.setDeployed(true);
        expect(north.direction).toBe(0);

        const east = deployableUnit(typeRules({ DeployDir: "3" }));
        east.direction = 200;
        east.deployerTrait.setDeployed(true);
        expect(east.direction).toBe(135);

        const northWest = deployableUnit(typeRules({ DeployDir: "7" }));
        northWest.direction = 200;
        northWest.deployerTrait.setDeployed(true);
        expect(northWest.direction).toBe(315);
    });

    test("the deploy direction is applied on the deploy, not on the undeploy", () => {
        const unit = deployableUnit(typeRules({ DeployDir: "2" }));
        unit.direction = 200;
        unit.deployerTrait.setDeployed(true);
        expect(unit.direction).toBe(90);
        unit.direction = 45;
        unit.deployerTrait.setDeployed(false);
        expect(unit.direction).toBe(45);
    });
});

describe("the Ares cursor overrides", () => {
    test("a type without cursor keys uses the vanilla move cursors", () => {
        const rules = { aresAntaresType: undefined };
        expect(rules.aresAntaresType?.cursor?.move).toBeUndefined();
        // The order falls back to the vanilla pointer types when the type
        // carries no cursor payload.
        const { resolveAresCursorPointerTypeOr } = require("@/extensions/ares/AresCursors");
        expect(resolveAresCursorPointerTypeOr(rules.aresAntaresType?.cursor?.move, PointerType.Move))
            .toBe(PointerType.Move);
    });

    test("a type with cursor keys names its own cursors", () => {
        const rules = typeRules({ "Cursor.Move": "MoveN", "Cursor.NoMove": "NoMoveN" });
        expect(rules.aresAntaresType.cursor.move).toBe("MoveN");
        expect(rules.aresAntaresType.cursor.noMove).toBe("NoMoveN");
    });
});
