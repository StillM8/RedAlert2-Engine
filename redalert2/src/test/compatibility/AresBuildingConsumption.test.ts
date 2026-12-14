import { describe, expect, test } from "bun:test";
import { IniSection } from "@/data/IniSection";
import { ObjectType } from "@/engine/type/ObjectType";
import { ArmorRegistry } from "@/extensions/ares/AresArmor";
import { TechnoRules } from "@/game/rules/TechnoRules";
import { Terrain } from "@/game/map/Terrain";
import { CollisionHelper } from "@/game/gameobject/unit/CollisionHelper";
import { CollisionType } from "@/game/gameobject/unit/CollisionType";
import { Coords } from "@/game/Coords";
import { LandType } from "@/game/type/LandType";
import { resolveAresSpyCursor } from "@/extensions/ares/AresSpyCursor";
import { PointerType } from "@/engine/type/PointerType";
import { isAresBuildingSabotagable } from "@/game/gameobject/trait/AresSaboteurTrait";
import {
    isAresBaseNormalBuilding,
    isAresInnerBaseBuilding,
} from "@/game/ai/thirdpartbot/builtIn/bot/logic/building/buildingRules";
import {
    findAresTunnelNetwork,
    getAresTunnelType,
} from "@/game/gameobject/trait/AresTunnelTrait";
import { resolveAresGateState } from "@/game/gameobject/trait/AresGateTrait";

/**
 * Antares 3.0p1 BuildingType keys consumed by the runtime.
 *
 * Each case here pins a key to the behaviour it produces, so removing the
 * consumption breaks the test.
 */

function buildingRules(entries: Record<string, string>): TechnoRules {
    const section = new IniSection("AntaresBuilding");
    for (const [key, value] of Object.entries(entries)) {
        section.set(key, value);
    }
    return new TechnoRules(ObjectType.Building, section, 0, {}, new ArmorRegistry());
}

function makeTile(rx: number, ry: number) {
    return { rx, ry, z: 0, landType: LandType.Clear, terrainType: 0 };
}

function makeOccupation(objects: any[]) {
    return {
        getObjectsOnTile: (_tile: any) => objects,
        getGroundObjectsOnTile: (_tile: any) => objects,
        getTileByMapCoords: (_x: number, _y: number) => undefined,
        calculateTilesForGameObject: () => [],
        onChange: { subscribe: () => undefined, unsubscribe: () => undefined },
    } as any;
}

function makeTerrain(): Terrain {
    return new Terrain(
        {} as any,
        0,
        { onLocalResize: { subscribe: () => undefined, unsubscribe: () => undefined } } as any,
        makeOccupation([]),
        {} as any,
    );
}

describe("Antares IsPassable", () => {
    test("keeps a building blocking movement without the key", () => {
        const rules = buildingRules({});
        const terrain = makeTerrain();
        const blocking = {
            isBuilding: () => true,
            isTerrain: () => false,
            isAircraft: () => false,
            isInfantry: () => false,
            isVehicle: () => false,
            isSmudge: () => false,
            isOverlay: () => false,
            isDestroyed: false,
            rules,
            art: { foundation: { width: 1, height: 1 } },
            tile: makeTile(0, 0),
        };
        expect((terrain as any).isBlockerObject(blocking, makeTile(0, 0), false, undefined, false)).toBe(true);
    });

    test("stops a building from blocking movement when it is passable", () => {
        const rules = buildingRules({ "IsPassable": "yes" });
        const terrain = makeTerrain();
        const passable = {
            isBuilding: () => true,
            isTerrain: () => false,
            isAircraft: () => false,
            isInfantry: () => false,
            isVehicle: () => false,
            isSmudge: () => false,
            isOverlay: () => false,
            isDestroyed: false,
            rules,
            art: { foundation: { width: 1, height: 1 } },
            tile: makeTile(0, 0),
        };
        expect((terrain as any).isBlockerObject(passable, makeTile(0, 0), false, undefined, false)).toBe(false);
    });
});

describe("Antares SolidLevel", () => {
    function makeWorldPoint(rx: number, ry: number, elevation: number) {
        return {
            x: (rx + 0.5) * Coords.LEPTONS_PER_TILE,
            y: Coords.tileHeightToWorld(elevation),
            z: (ry + 0.5) * Coords.LEPTONS_PER_TILE,
        };
    }

    function makeSolidBuilding(solidLevel: number) {
        return {
            id: 1,
            name: "Solid",
            tile: makeTile(0, 1),
            art: { solidHeight: 2 },
            position: { worldPosition: { x: 0, y: 0, z: 0 } },
            isDestroyed: false,
            isDisposed: false,
            isBuilding: () => true,
            isOverlay: () => false,
            isTechno: () => true,
            getFoundation: () => ({ width: 1, height: 1 }),
            rules: buildingRules({ "SolidLevel": String(solidLevel) }),
        };
    }

    test("stops a shot at a building whose solid level is above the projectile's", () => {
        const building = makeSolidBuilding(2);
        const helper = new CollisionHelper(makeOccupation([building]));
        const result = helper.checkSolidBuildingCollisions(
            { worldPosition: makeWorldPoint(0, 1, 0.5), tile: makeTile(0, 1) },
            { worldPosition: makeWorldPoint(4, 1, 0.5), tile: makeTile(4, 1) },
            0,
        );
        expect(result).toEqual({ type: CollisionType.Wall, target: building });
    });

    test("lets a shot through a building whose solid level is at or below the projectile's", () => {
        const building = makeSolidBuilding(2);
        const helper = new CollisionHelper(makeOccupation([building]));
        const result = helper.checkSolidBuildingCollisions(
            { worldPosition: makeWorldPoint(0, 1, 0.5), tile: makeTile(0, 1) },
            { worldPosition: makeWorldPoint(4, 1, 0.5), tile: makeTile(4, 1) },
            2,
        );
        expect(result.type).toBe(CollisionType.None);
    });

    test("stops a shot at a building that does not author the key", () => {
        const building = {
            id: 1,
            name: "Plain",
            tile: makeTile(0, 1),
            art: { solidHeight: 2 },
            position: { worldPosition: { x: 0, y: 0, z: 0 } },
            isDestroyed: false,
            isDisposed: false,
            isBuilding: () => true,
            isOverlay: () => false,
            isTechno: () => true,
            getFoundation: () => ({ width: 1, height: 1 }),
            rules: buildingRules({}),
        };
        const helper = new CollisionHelper(makeOccupation([building]));
        const result = helper.checkSolidBuildingCollisions(
            { worldPosition: makeWorldPoint(0, 1, 0.5), tile: makeTile(0, 1) },
            { worldPosition: makeWorldPoint(4, 1, 0.5), tile: makeTile(4, 1) },
            0,
        );
        expect(result.type).toBe(CollisionType.Wall);
    });
});

describe("Antares ImmuneToSaboteurs", () => {
    test("makes a building sabotageable by its own rules", () => {
        expect(isAresBuildingSabotagable({
            canC4: true,
            canBeOccupied: false,
            techLevel: 1,
        })).toBe(true);
    });

    test("refuses a building that is immune", () => {
        expect(isAresBuildingSabotagable({
            canC4: true,
            canBeOccupied: false,
            techLevel: 1,
            aresBuilding: { immuneToSaboteurs: true },
        })).toBe(false);
    });

    test("refuses a civilian-occupiable building that has no explicit immunity", () => {
        // A civilian-occupiable building (TechLevel -1) is not sabotageable
        // by default, which Antares expresses as an implicit immunity.
        expect(isAresBuildingSabotagable({
            canC4: true,
            canBeOccupied: true,
            techLevel: -1,
        })).toBe(false);
    });

    test("allows an explicitly immune-immune building that would be sabotageable", () => {
        expect(isAresBuildingSabotagable({
            canC4: true,
            canBeOccupied: false,
            techLevel: 1,
            aresBuilding: { immuneToSaboteurs: false },
        })).toBe(true);
    });
});

describe("Antares Cursor.Spy", () => {
    test("maps a known cursor name onto a pointer", () => {
        expect(resolveAresSpyCursor("Enter")).toBe(PointerType.Occupy);
        expect(resolveAresSpyCursor("noenter")).toBe(PointerType.NoOccupy);
        expect(resolveAresSpyCursor("Sabotage")).toBe(PointerType.Occupy);
    });

    test("leaves an unknown cursor name without an override", () => {
        expect(resolveAresSpyCursor("NotACursor")).toBeUndefined();
        expect(resolveAresSpyCursor("")).toBeUndefined();
    });
});

describe("Antares AI base rules", () => {
    test("uses the building's own base-normal flag without the key", () => {
        const rules = buildingRules({});
        rules.baseNormal = true;
        expect(isAresBaseNormalBuilding(rules)).toBe(true);
        rules.baseNormal = false;
        expect(isAresBaseNormalBuilding(rules)).toBe(false);
    });

    test("lets an authored AIBaseNormal override the building's own flag", () => {
        const rules = buildingRules({ "AIBaseNormal": "no" });
        rules.baseNormal = true;
        expect(isAresBaseNormalBuilding(rules)).toBe(false);

        const authored = buildingRules({ "AIBaseNormal": "yes" });
        authored.baseNormal = false;
        expect(isAresBaseNormalBuilding(authored)).toBe(true);
    });

    test("lets an authored AIInnerBase override the default", () => {
        const rules = buildingRules({ "AIInnerBase": "yes" });
        expect(isAresInnerBaseBuilding(rules)).toBe(true);

        const notInner = buildingRules({ "AIInnerBase": "no" });
        notInner.cloakable = true;
        expect(isAresInnerBaseBuilding(notInner)).toBe(false);
    });
});

describe("Antares Tunnel", () => {
    function tunnelBuilding(name: string, tunnel: string, id: number) {
        return {
            id,
            name,
            isDestroyed: false,
            isSpawned: true,
            tile: makeTile(0, 0),
            owner: { buildings: new Set<any>() },
            rules: buildingRules({ "Tunnel": tunnel }),
        };
    }

    test("reads the tunnel type of a building", () => {
        const building = tunnelBuilding("TUNNEL", "AlliedModern", 1);
        expect(getAresTunnelType(building)).toBe("alliedmodern");
        expect(getAresTunnelType({ rules: buildingRules({}) })).toBeUndefined();
    });

    test("groups the tunnel buildings of one house by their tunnel type", () => {
        const first = tunnelBuilding("TUNNEL", "AlliedModern", 1);
        const second = tunnelBuilding("TUNNEL", "AlliedModern", 2);
        const other = tunnelBuilding("OTHER", "SovietModern", 3);
        first.owner.buildings.add(first);
        first.owner.buildings.add(second);
        first.owner.buildings.add(other);

        const network = findAresTunnelNetwork(first);
        expect(network.map(building => building.name)).toEqual(["TUNNEL"]);
        expect(network[0].id).toBe(2);
    });

    test("finds no network for a building that is not a tunnel", () => {
        const building = { ...tunnelBuilding("PLAIN", "", 1), rules: buildingRules({}) };
        expect(findAresTunnelNetwork(building)).toEqual([]);
    });
});

describe("Antares gate state", () => {
    test("opens the gate while a friendly unit stands on it", () => {
        expect(resolveAresGateState(1)).toBe(true);
    });

    test("closes the gate again once the unit has left", () => {
        expect(resolveAresGateState(0)).toBe(false);
    });
});
