import {
    BuildingPlacementData,
    GameApi,
    GameMath,
    LandType,
    ObjectType,
    PlayerData,
    Rectangle,
    Size,
    TechnoRules,
    Tile,
    Vector2,
} from "../../../game-api";
import { GlobalThreat } from "../threat/threat";
import { AntiGroundStaticDefence, DualPurposeStaticDefence } from "./antiGroundStaticDefence";
import { ArtilleryUnit } from "./artilleryUnit";
import { BasicAirUnit } from "./basicAirUnit";
import { BasicBuilding } from "./basicBuilding";
import { BasicGroundUnit } from "./basicGroundUnit";
import { PowerPlant } from "./powerPlant";
import { ResourceCollectionBuilding } from "./resourceCollectionBuilding";
import { Harvester } from "./harvester";
import { uniqBy } from "../common/utils";
import { AntiAirStaticDefence } from "./antiAirStaticDefence";
import { computeAdjacentRect, getAdjacentTiles } from "../common/tileUtils";
import { canAiMakeWall, canAiWallCheat } from "../common/aresAiRules";

export interface AiBuildingRules {
    getPriority(
        game: GameApi,
        playerData: PlayerData,
        technoRules: TechnoRules,
        threatCache: GlobalThreat | null,
    ): number;

    getPlacementLocation(
        game: GameApi,
        playerData: PlayerData,
        technoRules: TechnoRules,
    ): { rx: number; ry: number } | undefined;

    getMaxCount(
        game: GameApi,
        playerData: PlayerData,
        technoRules: TechnoRules,
        threatCache: GlobalThreat | null,
    ): number | null;
}

export function numBuildingsOwnedOfType(game: GameApi, playerData: PlayerData, technoRules: TechnoRules): number {
    return game.getVisibleUnits(playerData.name, "self", (r) => r == technoRules).length;
}

export function numBuildingsOwnedOfName(game: GameApi, playerData: PlayerData, name: string): number {
    return game.getVisibleUnits(playerData.name, "self", (r) => r.name === name).length;
}

export function getAdjacencyTiles(
    game: GameApi,
    playerData: PlayerData,
    technoRules: TechnoRules,
    onWater: boolean,
    minimumSpace: number,
): Tile[] {
    const placementRules = game.getBuildingPlacementData(technoRules.name);
    const { width: newBuildingWidth, height: newBuildingHeight } = placementRules.foundation;
    const tiles = [];
    const buildings = game.getVisibleUnits(playerData.name, "self", (r: TechnoRules) => r.type === ObjectType.Building);
    const removedTiles = new Set<string>();
    for (let buildingId of buildings) {
        const building = game.getUnitData(buildingId);
        // Antares `AIBaseNormal`: the building may opt out of (or into) the
        // AI's normal base layout. A building that opts out is ignored when
        // the AI computes adjacency.
        if (!isAresBaseNormalBuilding(building?.rules)) {
            // This building is not considered for adjacency checks.
            continue;
        }
        const { foundation, tile } = building;
        const buildingBase = new Vector2(tile.rx, tile.ry);
        const buildingSize = {
            width: foundation?.width,
            height: foundation?.height,
        };
        const range = computeAdjacentRect(buildingBase, buildingSize, technoRules.adjacent, placementRules.foundation);
        const adjacentTiles = getAdjacentTiles(game, range, onWater);
        if (adjacentTiles.length === 0) {
            continue;
        }
        tiles.push(...adjacentTiles);

        // Prevent placing the new building on tiles that would cause it to overlap with this building.
        const modifiedBase = new Vector2(
            buildingBase.x - (newBuildingWidth - 1),
            buildingBase.y - (newBuildingHeight - 1),
        );
        const modifiedSize = {
            width: buildingSize.width + (newBuildingWidth - 1),
            height: buildingSize.height + (newBuildingHeight - 1),
        };
        const blockedRect = computeAdjacentRect(modifiedBase, modifiedSize, minimumSpace);
        const buildingTiles = adjacentTiles.filter((tile) => {
            return (
                tile.rx >= blockedRect.x &&
                tile.rx < blockedRect.x + blockedRect.width &&
                tile.ry >= blockedRect.y &&
                tile.ry < blockedRect.y + blockedRect.height
            );
        });
        buildingTiles.forEach((buildingTile) => removedTiles.add(buildingTile.id));
    }
    // Remove duplicate tiles.
    const withDuplicatesRemoved = uniqBy(tiles, (tile) => tile.id);
    // Remove tiles containing buildings and potentially area around them removed as well.
    return withDuplicatesRemoved.filter((tile) => !removedTiles.has(tile.id));
}

function getTileDistances(startPoint: Vector2, tiles: Tile[]) {
    return tiles
        .map((tile) => ({
            tile,
            distance: distance(tile.rx, tile.ry, startPoint.x, startPoint.y),
        }))
        .sort((a, b) => {
            return a.distance - b.distance;
        });
}

function distance(x1: number, y1: number, x2: number, y2: number) {
    var dx = x1 - x2;
    var dy = y1 - y2;
    let tmp = dx * dx + dy * dy;
    if (0 === tmp) {
        return 0;
    }
    return GameMath.sqrt(tmp);
}

export function getDefaultPlacementLocation(
    game: GameApi,
    playerData: PlayerData,
    idealPoint: Vector2,
    technoRules: TechnoRules,
    onWater: boolean = false,
    minSpace: number = 2,
): { rx: number; ry: number } | undefined {
    // Closest possible location near `startPoint`.
    const size: BuildingPlacementData = game.getBuildingPlacementData(technoRules.name) as any;
    if (!size) {
        return undefined;
    }
    const tiles = getAdjacencyTiles(game, playerData, technoRules, onWater, minSpace);

    // Score tiles: prefer close to ideal point but penalize crowding near many buildings.
    // This encourages a more spread-out base layout with room for unit movement.
    const buildings = game.getVisibleUnits(playerData.name, "self", (r: TechnoRules) => r.type === ObjectType.Building) as any;
    const buildingPositions: Vector2[] = [];
    for (const bid of buildings) {
        const bd = game.getGameObjectData(bid);
        if (bd?.tile) buildingPositions.push(new Vector2(bd.tile.rx, bd.tile.ry));
    }

    const scored = tiles.map((tile) => {
        const distToIdeal = distance(tile.rx, tile.ry, idealPoint.x, idealPoint.y);
        // Count nearby buildings within 3 tiles — more neighbors = higher crowding penalty
        let crowding = 0;
        for (const bp of buildingPositions) {
            const d = distance(tile.rx, tile.ry, bp.x, bp.y);
            if (d < 4) crowding += (4 - d);
        }
        // Combined score: distance matters most, but crowding adds a penalty
        const score = distToIdeal + crowding * 0.8;
        return { tile, score };
    }).sort((a, b) => a.score - b.score);

    // Antares `AIInnerBase`: a building the AI wants in its inner base is
    // placed close to the construction yard, while an ordinary building is
    // pushed outwards. The score is biased by the authored flag.
    const innerBase = isAresInnerBaseBuilding(technoRules);
    const ordered = innerBase
        ? scored.slice().sort((a, b) => a.score - b.score)
        : scored;

    for (const entry of ordered) {
        if (entry.tile && game.canPlaceBuilding(playerData.name, technoRules.name, entry.tile)) {
            return entry.tile;
        }
    }
    return undefined;
}

/**
 * Antares `AIBaseNormal`: the building takes part in the AI's normal base
 * layout.
 *
 * Antares defaults the flag to the type's own `BaseNormal` value, and an
 * authored value wins over it.
 */
export function isAresBaseNormalBuilding(technoRules: TechnoRules | undefined): boolean {
    const authored = (technoRules as any)?.aresBuilding?.aiBaseNormal;
    if (authored !== undefined) {
        return authored;
    }
    return !!technoRules?.baseNormal;
}

/**
 * Antares `AIInnerBase`: the building belongs to the AI's inner base.
 *
 * Antares defaults the flag to "this building is a cloak generator", which
 * is the classic inner-base building. An authored value wins.
 */
export function isAresInnerBaseBuilding(technoRules: TechnoRules): boolean {
    const authored = (technoRules as any)?.aresBuilding?.aiInnerBase;
    if (authored !== undefined) {
        return authored;
    }
    return !!technoRules?.cloakable && !technoRules?.wall;
}

// Priority 0 = don't build.
export type TechnoRulesWithPriority = { unit: TechnoRules; priority: number };

export const DEFAULT_BUILDING_PRIORITY = 0;

/**
 * The AI's wall segments.
 *
 * Antares gates wall building with two `[General]` keys:
 *
 * - `AICanMakeWall` — whether the AI may build walls at all.
 * - `CanWallCheat` — whether the AI may place those walls OUTSIDE its base.
 *
 * Without `AICanMakeWall` the AI never requests a wall, which is the
 * behaviour vanilla ships. Without `CanWallCheat` the walls are confined to
 * the AI's own base footprint; with it, the AI may line its perimeter with
 * walls on open ground as well.
 */
export class AiWallSegment implements AiBuildingRules {
    // A wall run is never more than a dozen segments: past that the wall
    // stops being a perimeter and starts eating the base's build space.
    static readonly MAX_WALL_SEGMENTS = 12;

    constructor(
        private readonly limit: number = AiWallSegment.MAX_WALL_SEGMENTS,
    ) {}

    getPlacementLocation(
        game: GameApi,
        playerData: PlayerData,
        technoRules: TechnoRules,
    ): { rx: number; ry: number } | undefined {
        if (!canAiMakeWall(game)) {
            return undefined;
        }
        // CanWallCheat lets the AI put walls on open ground. Without it the
        // walls stay inside the base, so the placement is anchored on the
        // AI's own start location instead of the enemy-facing perimeter.
        const anchor = canAiWallCheat(game)
            ? undefined
            : playerData.startLocation;
        return getDefaultPlacementLocation(
            game,
            playerData,
            anchor ?? playerData.startLocation,
            technoRules,
            false,
            2,
        );
    }

    getPriority(
        game: GameApi,
        playerData: PlayerData,
        technoRules: TechnoRules,
        threatCache: GlobalThreat | null,
    ): number {
        if (!canAiMakeWall(game)) {
            return 0;
        }
        const numOwned = game.getVisibleUnits(
            playerData.name,
            "self",
            (r) => r.name === technoRules.name,
        ).length;
        if (numOwned >= this.limit) {
            // Hard cap: stop requesting so the queue controller cancels at
            // Ready instead of re-queuing the same wall forever.
            return -1;
        }
        // Walls are cheap and only worth building once the base is worth
        // defending at all: a bot that has not lost a building yet does not
        // need a wall run.
        const hasDefenses = game.getVisibleUnits(
            playerData.name,
            "self",
            (r) => (r as any).isBaseDefense,
        ).length > 0;
        if (!hasDefenses) {
            return 0;
        }
        // Lower priority than the defences themselves: the wall is the
        // fallback, not the fortification.
        return 1;
    }

    getMaxCount(
        game: GameApi,
        playerData: PlayerData,
        technoRules: TechnoRules,
        threatCache: GlobalThreat | null,
    ): number | null {
        return this.limit;
    }
}

export const BUILDING_NAME_TO_RULES = new Map<string, AiBuildingRules>([
    // Allied
    ["GAPOWR", new PowerPlant()],
    ["GAREFN", new ResourceCollectionBuilding(10, 3)], // Refinery
    ["GAWEAP", new BasicBuilding(15, 2)], // War Factory
    ["GAPILE", new BasicBuilding(12, 1)], // Barracks
    ["CMIN", new Harvester(15, 4, 2)], // Chrono Miner
    ["GADEPT", new BasicBuilding(1, 1, 10000)], // Repair Depot
    ["GAAIRC", new BasicBuilding(10, 1, 500)], // Airforce Command
    ["AMRADR", new BasicBuilding(10, 1, 500)], // Airforce Command (USA)

    ["GATECH", new BasicBuilding(20, 1, 4000)], // Allied Battle Lab
    ["GAYARD", new BasicBuilding(0, 0, 0)], // Naval Yard, disabled
    ["GAWEAT", new BasicBuilding(6, 1, 5000)], // Weather Controller
    ["GACSPH", new BasicBuilding(5, 1, 5000)], // Chronosphere

    // baseAmount must equal the intended count: the no-threat priority ramp is
    // basePriority * (1 - numOwned / baseAmount), so baseAmount 1 hard-stopped
    // every defense at ONE copy and made DEFENSE_CAP_BY_DIFFICULTY unreachable.
    ["GAPILL", new AntiGroundStaticDefence(2, 6, 7.5, 6)], // Pillbox
    ["ATESLA", new AntiGroundStaticDefence(2, 4, 10, 4)], // Prism Cannon
    ["GTGCAN", new AntiGroundStaticDefence(2, 4, 10, 4)], // Grand Cannon (France)
    ["NASAM", new AntiAirStaticDefence(1, 4, 7.5)], // Patriot Missile
    ["GAWALL", new AiWallSegment()], // Walls (Antares AICanMakeWall)
    ["GAROBO", new BasicBuilding(4, 2, 1500)], // Robot Control Center (powers ROBO; keep a spare)
    ["GASPYSAT", new BasicBuilding(4, 1, 2500)], // Spy Satellite (map reveal)
    ["GAOREP", new BasicBuilding(8, 1, 4000)], // Ore Purifier
    ["GAGAP", new BasicBuilding(2, 1, 4000)], // Gap Generator

    ["E1", new BasicGroundUnit(2, 2, 0.2, 0)], // GI
    ["ENGINEER", new BasicGroundUnit(1, 0, 0)], // Engineer
    ["MTNK", new BasicGroundUnit(10, 3, 2, 0)], // Grizzly Tank
    ["MGTK", new BasicGroundUnit(10, 1, 2.5, 0)], // Mirage Tank
    ["FV", new BasicGroundUnit(5, 2, 0.5, 1)], // IFV
    ["JUMPJET", new BasicAirUnit(10, 1, 1, 1)], // Rocketeer
    ["ORCA", new BasicAirUnit(7, 1, 2, 0)], // Harrier
    ["BEAG", new BasicAirUnit(7, 1, 2, 0)], // Black Eagle (Korea's Harrier — ORCA is forbidden to them)
    ["SREF", new ArtilleryUnit(10, 5, 3, 3)], // Prism Tank
    ["GGI", new BasicGroundUnit(6, 2, 0.6, 1.5)], // Guardian GI (deploy AA/AT)
    ["SNIPE", new BasicGroundUnit(3, 1, 0.8, 0)], // Sniper (Britain)
    ["TNKD", new BasicGroundUnit(7, 2, 2.5, 0)], // Tank Destroyer (Germany)
    ["ROBO", new BasicGroundUnit(6, 2, 1.5, 0)], // Robot Tank (mind-control immune)
    ["BFRT", new BasicGroundUnit(5, 1, 4, 0)], // Battle Fortress
    ["GHOST", new BasicGroundUnit(2, 1, 1, 0)], // Navy SEAL
    ["TANY", new BasicGroundUnit(2, 1, 1.5, 0)], // Tanya
    ["ADOG", new BasicGroundUnit(1, 1, 0, 0)], // Allied Attack Dog
    ["CLEG", new BasicGroundUnit(0, 0)], // Chrono Legionnaire (Disabled - we don't handle the warped out phase properly and it tends to bug both bots out)
    ["SHAD", new BasicGroundUnit(0, 0)], // Nighthawk (Disabled)

    // Soviet
    ["NAPOWR", new PowerPlant()],
    ["NAREFN", new ResourceCollectionBuilding(10, 3)], // Refinery
    ["NAWEAP", new BasicBuilding(15, 2)], // War Factory
    ["NAHAND", new BasicBuilding(12, 1)], // Barracks
    ["HARV", new Harvester(15, 4, 2)], // War Miner
    ["NADEPT", new BasicBuilding(1, 1, 10000)], // Repair Depot
    ["NARADR", new BasicBuilding(10, 1, 500)], // Radar
    ["NANRCT", new PowerPlant()], // Nuclear Reactor
    ["NAYARD", new BasicBuilding(0, 0, 0)], // Naval Yard, disabled

    ["NATECH", new BasicBuilding(20, 1, 4000)], // Soviet Battle Lab
    ["NAMISL", new BasicBuilding(6, 1, 5000)], // Nuclear Missile Silo
    ["NAIRON", new BasicBuilding(5, 1, 5000)], // Iron Curtain

    ["NALASR", new AntiGroundStaticDefence(2, 6, 7.5, 6)], // Sentry Gun
    ["NAFLAK", new AntiAirStaticDefence(1, 4, 7.5)], // Flak Cannon
    ["NAWALL", new AiWallSegment()], // Walls (Antares AICanMakeWall)
    ["TESLA", new AntiGroundStaticDefence(2, 4, 10, 4)], // Tesla Coil

    ["E2", new BasicGroundUnit(2, 2, 0.2, 0)], // Conscript
    ["SENGINEER", new BasicGroundUnit(1, 0, 0)], // Soviet Engineer
    ["FLAKT", new BasicGroundUnit(2, 2, 0.1, 0.3)], // Flak Trooper
    ["YURI", new BasicGroundUnit(1, 1, 1, 0)], // Yuri
    ["DOG", new BasicGroundUnit(1, 1, 0, 0)], // Soviet Attack Dog
    ["HTNK", new BasicGroundUnit(10, 3, 3, 0)], // Rhino Tank
    ["APOC", new BasicGroundUnit(6, 1, 5, 0)], // Apocalypse Tank
    ["HTK", new BasicGroundUnit(5, 2, 0.33, 1.5)], // Flak Track
    ["ZEP", new BasicAirUnit(5, 1, 5, 1)], // Kirov
    ["V3", new ArtilleryUnit(9, 10, 0, 3)], // V3 Rocket Launcher
    ["SHK", new BasicGroundUnit(4, 2, 1, 0)], // Tesla Trooper
    ["DRON", new BasicGroundUnit(4, 2, 1, 0)], // Terror Drone (parasite)
    ["SCHP", new BasicGroundUnit(6, 2, 2, 0)], // Siege Chopper
    ["DESO", new BasicGroundUnit(6, 2, 2, 0)], // Desolator (Iraq)
    ["TTNK", new BasicGroundUnit(7, 2, 2.5, 0)], // Tesla Tank (Russia)
    ["BORIS", new BasicGroundUnit(3, 1, 2.5, 0)], // Boris (airstrikes)
    ["TERROR", new BasicGroundUnit(3, 2, 1, 0)], // Terrorist (Cuba)
    ["IVAN", new BasicGroundUnit(2, 1, 1, 0)], // Crazy Ivan
    ["DTRUCK", new BasicGroundUnit(3, 1, 3, 0)], // Demolition Truck (Libya)

    // Yuri
    ["YAPOWR", new PowerPlant()], // Bio Reactor
    // Slave Miner building: refinery + 5 self-managing slave harvesters in
    // one. The harvesters-per-refinery ratio logic never fits it (always
    // 5:1), so plain count-based priority instead.
    ["YAREFN", new BasicBuilding(30, 3)],
    ["YAWEAP", new BasicBuilding(15, 2)], // War Factory
    ["YABRCK", new BasicBuilding(12, 1)], // Barracks
    ["YAGRND", new BasicBuilding(1, 1, 10000)], // Grinder
    ["YADEPT", new BasicBuilding(1, 1, 10000)], // Repair Depot

    ["NAPSIS", new BasicBuilding(10, 1, 500)], // Psychic Sensor (Yuri radar)
    ["YATECH", new BasicBuilding(20, 1, 4000)], // Yuri Battle Lab
    ["NACLON", new BasicBuilding(8, 1, 2500)], // Cloning Vats
    ["YAPPET", new BasicBuilding(6, 1, 5000)], // Psychic Dominator
    ["YAGNTC", new BasicBuilding(4, 1, 4000)], // Genetic Mutator

    ["YAGGUN", new DualPurposeStaticDefence(2, 6, 10, 6, 7.5)], // Gattling Cannon (AA + AG — Yuri's only AA structure)
    ["YAPSYT", new AntiGroundStaticDefence(2, 5, 10, 5)], // Psychic Tower

    ["INIT", new BasicGroundUnit(2, 2, 0.2, 0)], // Initiate
    ["YENGINEER", new BasicGroundUnit(1, 0, 0)], // Yuri Engineer
    ["BRUTE", new BasicGroundUnit(3, 1, 1, 0)], // Brute
    ["LTNK", new BasicGroundUnit(10, 3, 2, 0)], // Lasher Tank
    ["YTNK", new BasicGroundUnit(6, 2, 0.5, 1.5)], // Gattling Tank (AA capable)
    ["MIND", new BasicGroundUnit(4, 1, 2, 0)], // Master Mind
    ["DISK", new BasicAirUnit(5, 1, 3, 1)], // Floating Disc
    ["TELE", new BasicGroundUnit(3, 1, 2, 0)], // Magnetron (suspends vehicles)
    ["VIRUS", new BasicGroundUnit(4, 2, 1, 0)], // Virus (long-range sniper)
    ["YURIPR", new BasicGroundUnit(3, 1, 2, 0)], // Yuri Prime
    ["CAOS", new BasicGroundUnit(3, 1, 1.5, 0)], // Chaos Drone (BerserkTrait implemented + verified)
]);
