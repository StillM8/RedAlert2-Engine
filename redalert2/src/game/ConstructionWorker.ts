import { canClearPhobosTerrainForPaidPlacement } from "@/extensions/phobos/TerrainAccess";
import { grantAresPermanentFactoryPlans } from "@/extensions/ares/AresFactoryPlans";
import { isBuildingUpgrade, type AresBuildingUpgradeTrait } from "@/game/gameobject/trait/AresBuildingUpgradeTrait";
import { rectIntersect } from '@/util/geometry';
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { BuildStatus } from '@/game/gameobject/Building';
import { ObjectType } from '@/engine/type/ObjectType';
import { SpeedType } from '@/game/type/SpeedType';
import { PackBuildingTask } from '@/game/gameobject/task/morph/PackBuildingTask';
import { CallbackTask } from '@/game/gameobject/task/system/CallbackTask';
import { TaskGroup } from '@/game/gameobject/task/system/TaskGroup';
import { CompositeDisposable } from '@/util/disposable/CompositeDisposable';
import { EventType } from '@/game/event/EventType';
import { NotifyTick } from '@/game/gameobject/trait/interface/NotifyTick';
import { getFoundationCells, getFoundationBounds, type Foundation } from '@/game/art/Foundation';
import { isLaserFenceActive, isLaserFenceArt } from '@/extensions/ares/AresLaserFences';
interface PlacementOptions {
    normalizedTile?: boolean;
    ignoreObjects?: any[];
    ignoreAdjacent?: boolean;
    /** Selected ordinary paid placement only, never deploy or initial spawn. */
    paidPlacement?: boolean;
}
interface PlacementPreviewTile {
    rx: number;
    ry: number;
    buildable: boolean;
}
interface Rect {
    x: number;
    y: number;
    width: number;
    height: number;
}
interface AdjacentSource {
    rect: Rect;
    building: Building;
}
interface Tile {
    rx: number;
    ry: number;
    landType: any;
    rampType: number;
}
interface Building {
    isBuilding(): boolean;
    rules: any;
    art: any;
    tile: Tile;
    name: string;
    owner: any;
    unitOrderTrait: any;
    purchaseValue?: number;
    veteranTrait?: {ensureStartingVeterancy(level: number): void};
    buildStatus?: BuildStatus;
    baseNormalOverride?: boolean;
    aresUpgradeTrait?: AresBuildingUpgradeTrait;
    oilDerrickTrait?: { payUpgradeStartup(host:any, game:any, amount:number):void };
}
interface Player {
    country?: unknown;
    production?: unknown;
    canProduceVeteran?(rule:any): boolean;
    buildings: Building[];
    powerTrait?: {refreshEmpState(world:any):void};
}
interface Game {
    gameOpts: {
        buildOffAlly: boolean;
    };
    alliances: {
        getAllies(player: Player): Player[];
    };
    events: {
        subscribe(eventType: any, callback: Function): any;
    };
    createObject(type: ObjectType, name: string): Building;
    changeObjectOwner(object: Building, player: Player): void;
    spawnObject(object: Building, tile: Tile): void;
    unspawnObject(object: Building): void;
    /** Antares academy: grants the house's academy veterancy to a new object. */
    applyAresAcademyVeterancy(object: any, player: Player): void;
    sellTrait: {
        computePurchaseValue(rules: any, player: Player): number;
    };
    mapShroudTrait: {
        getPlayerShroud(player: Player): {
            isShrouded(tile: Tile): boolean;
        } | null;
    };
}

/** Runtime building base-space override used by Ares UnitDelivery. */
export function getEffectiveBaseNormal(building: { baseNormalOverride?: boolean; rules: { baseNormal: boolean } }): boolean {
    return building.baseNormalOverride ?? building.rules.baseNormal;
}
interface GameMap {
    tiles: {
        getByMapCoords(x: number, y: number): Tile | null;
    };
    tileOccupation: {
        onChange: {
            subscribe(callback: Function): void;
            unsubscribe(callback: Function): void;
        };
        calculateTilesForGameObject(tile: Tile, object: Building): Tile[];
    };
    isWithinBounds(tile: Tile): boolean;
    getObjectsOnTile(tile: Tile): any[];
    getGroundObjectsOnTile(tile: Tile): any[];
}
interface Rules {
    readonly phobosEdition?: string;
    getBuilding(name: string): any;
    getLandRules(landType: any): {
        isBuildable(): boolean;
        getSpeedModifier(speedType: SpeedType): number;
    };
}
interface Art {
    getObject(name: string, type: ObjectType): {
        foundation: {
            width: number;
            height: number;
        };
        foundationCenter: {
            x: number;
            y: number;
        };
    };
}
export class ConstructionWorker {
    private player: Player;
    private rules: Rules;
    private art: Art;
    private map: GameMap;
    private game: Game;
    private adjacencyMaps: Map<number, AdjacentSource[]>;
    private disposables: CompositeDisposable;
    constructor(player: Player, rules: Rules, art: Art, map: GameMap, game: Game) {
        this.player = player;
        this.rules = rules;
        this.art = art;
        this.map = map;
        this.game = game;
        this.adjacencyMaps = new Map();
        this.disposables = new CompositeDisposable();
        const onTileOccupationChange = ({ object }: {
            object: any;
        }) => {
            if (object.isBuilding()) {
                this.adjacencyMaps.clear();
            }
        };
        this.map.tileOccupation.onChange.subscribe(onTileOccupationChange);
        this.disposables.add(() => this.map.tileOccupation.onChange.unsubscribe(onTileOccupationChange));
        this.disposables.add(this.game.events.subscribe(EventType.AllianceChange, () => this.adjacencyMaps.clear()), this.game.events.subscribe(EventType.ObjectOwnerChange, (event: any) => {
            if (event.target.isBuilding()) {
                this.adjacencyMaps.clear();
            }
        }), this.game.events.subscribe(EventType.ObjectDestroy, (event: any) => {
            if (event.target.isBuilding() &&
                event.target.rules.leaveRubble) {
                this.adjacencyMaps.clear();
            }
        }));
    }
    private getAdjacentRect(tile: Tile, foundation: Foundation, adjacentRange: number): Rect {
        const bounds = getFoundationBounds(foundation, true);
        return {
            x: tile.rx + bounds.x - adjacentRange,
            y: tile.ry + bounds.y - adjacentRange,
            width: bounds.width + 2 * adjacentRange,
            height: bounds.height + 2 * adjacentRange,
        };
    }
    private getAdjacencyMap(adjacentRange: number): AdjacentSource[] {
        const sources: AdjacentSource[] = [];
        const buildings = [
            ...this.player.buildings,
            ...(this.game.gameOpts.buildOffAlly
                ? this.game.alliances
                    .getAllies(this.player)
                    .map((ally) => [...ally.buildings].filter((building) => building.rules.eligibileForAllyBuilding))
                    .flat()
                : []),
        ];
        for (const building of buildings) {
            if (!building.tile || !getEffectiveBaseNormal(building)) continue;
            // Keep source identity beside the rectangle. Other buildings with the
            // same Adjacent value may have entirely different placement rules.
            sources.push({ rect: this.getAdjacentRect(building.tile, building.art.foundation, adjacentRange), building });
        }
        return sources;
    }
    private meetsAdjacency(rect: Rect, rules: { adjacent: number; adjacentAllowed?: string[]; adjacentDisallowed?: string[] }): boolean {
        let adjacencyMap = this.adjacencyMaps.get(rules.adjacent);
        if (!adjacencyMap) {
            adjacencyMap = this.getAdjacencyMap(rules.adjacent);
            this.adjacencyMaps.set(rules.adjacent, adjacencyMap);
        }
        for (const { rect: sourceRect, building } of adjacencyMap) {
            if (!rectIntersect(rect, sourceRect) || !getEffectiveBaseNormal(building)) continue;
            // Buildup completion changes status, not tile occupation. Consult live
            // simulation state so neither a stale preview nor a cached order can bypass it.
            if (building.rules.noBuildAreaOnBuildup && building.buildStatus === BuildStatus.BuildUp) continue;
            const name = building.name.toLowerCase();
            if (rules.adjacentDisallowed?.includes(name)) continue;
            if (rules.adjacentAllowed?.length && !rules.adjacentAllowed.includes(name)) continue;
            return true;
        }
        return false;
    }
    private getUpgradeHost(buildingRules: any, tile: Tile): Building | undefined {
        return this.map.getGroundObjectsOnTile(tile).find((building: any) =>
            building.isBuilding?.() && building.owner === this.player &&
            building.aresUpgradeTrait?.canInstall(buildingRules));
    }
    installUpgrade(buildingName: string, tile: Tile, paidPrice: number): Building | undefined {
        const rules = this.rules.getBuilding(buildingName);
        const host = this.getUpgradeHost(rules,tile);
        if (!host?.aresUpgradeTrait?.install(rules,paidPrice)) return undefined;
        grantAresPermanentFactoryPlans(host,this.player);
        host.aresUpgradeTrait.grantSuperWeapons(this.game);
        host.oilDerrickTrait?.payUpgradeStartup(host,this.game,rules.produceCashStartup);
        this.player.powerTrait?.refreshEmpState(this.game);
        return host;
    }
    getPlacementPreview(buildingName: string, targetTile: Tile, options: PlacementOptions = {}): PlacementPreviewTile[] {
        const { normalizedTile = false, ignoreObjects, ignoreAdjacent = false, paidPlacement = false } = options;
        const buildingRules = this.rules.getBuilding(buildingName);
        if (isBuildingUpgrade(buildingRules)) {
            return [{rx:targetTile.rx,ry:targetTile.ry,buildable:!!this.getUpgradeHost(buildingRules,targetTile)}];
        }
        if (buildingRules.laserFence) return [];
        const buildingArt = this.art.getObject(buildingName, ObjectType.Building);
        const previewTiles: PlacementPreviewTile[] = [];
        const foundation = buildingArt.foundation;
        const placementTile = normalizedTile
            ? targetTile
            : this.normalizePlacementTileCoords(buildingArt, targetTile);
        let canPlace = true;
        const foundationBounds = getFoundationBounds(foundation, true);
        const buildingRect = {
            x: placementTile.rx + foundationBounds.x,
            y: placementTile.ry + foundationBounds.y,
            width: foundationBounds.width,
            height: foundationBounds.height,
        };
        if (!buildingRules.constructionYard &&
            !ignoreAdjacent &&
            !this.meetsAdjacency(buildingRect, buildingRules)) {
            canPlace = false;
        }
        for (const cell of getFoundationCells(foundation)) {
            const tileCoords = { x: placementTile.rx + cell.x, y: placementTile.ry + cell.y };
            const tile = this.map.tiles.getByMapCoords(tileCoords.x, tileCoords.y);
            if (tile) {
                previewTiles.push({
                    rx: tileCoords.x,
                    ry: tileCoords.y,
                    buildable: canPlace && this.isTileBuildable(tile, buildingRules, ignoreObjects, paidPlacement),
                });
            }
        }
        if (buildingRules.wall && previewTiles[0]?.buildable) {
            const connectingTiles = this.getWallConnectingTiles(placementTile, buildingRules);
            connectingTiles.forEach((tile) => {
                previewTiles.push({ rx: tile.rx, ry: tile.ry, buildable: true });
            });
        }
        return previewTiles;
    }
    canPlaceAt(buildingName: string, targetTile: Tile, options: PlacementOptions = {}): boolean {
        const { normalizedTile = false, ignoreObjects, ignoreAdjacent = false, paidPlacement = false } = options;
        const buildingRules = this.rules.getBuilding(buildingName);
        if (isBuildingUpgrade(buildingRules)) return !!this.getUpgradeHost(buildingRules,targetTile);
        if (buildingRules.laserFence) return false;
        const buildingArt = this.art.getObject(buildingName, ObjectType.Building);
        const foundation = buildingArt.foundation;
        const placementTile = normalizedTile
            ? targetTile
            : this.normalizePlacementTileCoords(buildingArt, targetTile);
        const foundationBounds = getFoundationBounds(foundation, true);
        const buildingRect = {
            x: placementTile.rx + foundationBounds.x,
            y: placementTile.ry + foundationBounds.y,
            width: foundationBounds.width,
            height: foundationBounds.height,
        };
        if (!buildingRules.constructionYard &&
            !ignoreAdjacent &&
            !this.meetsAdjacency(buildingRect, buildingRules)) {
            return false;
        }
        for (const cell of getFoundationCells(foundation)) {
            const tileCoords = { x: placementTile.rx + cell.x, y: placementTile.ry + cell.y };
            const tile = this.map.tiles.getByMapCoords(tileCoords.x, tileCoords.y);
            if (!tile || !this.isTileBuildable(tile, buildingRules, ignoreObjects, paidPlacement)) {
                return false;
            }
        }
        return true;
    }
    placeAt(buildingName: string, targetTile: Tile, isNormalized: boolean = false, paidPlacement: boolean = false): Building[] {
        const placedBuildings: Building[] = [];
        const buildingRules = this.rules.getBuilding(buildingName);
        if (buildingRules.laserFence || isBuildingUpgrade(buildingRules)) return placedBuildings;
        const placementTile = isNormalized
            ? targetTile
            : this.normalizePlacementTile(buildingName, targetTile);
        // No scenery can disappear on partial or stale placement. This
        // checked route is explicitly requested only by the paid action.
        if (paidPlacement && this.rules.phobosEdition === "0.4.0.2" &&
            !this.canPlaceAt(buildingName, placementTile, { normalizedTile: true, paidPlacement })) return placedBuildings;
        if (buildingRules.wall) {
            const wallPlacements: [
                Tile,
                any
            ][] = [[placementTile, buildingRules]];
            const connectingTiles = this.getWallConnectingTiles(placementTile, buildingRules);
            connectingTiles.forEach((tile) => {
                if (tile !== placementTile) {
                    wallPlacements.push([tile, buildingRules]);
                }
            });
            for (const [tile, rules] of wallPlacements) {
                placedBuildings.push(this.executePlacement(tile, rules));
            }
        }
        else {
            const building = this.executePlacement(placementTile, buildingRules);
            placedBuildings.push(building);
            const occupiedTiles = this.map.tileOccupation.calculateTilesForGameObject(placementTile, building);
            const consumedTerrain = new Set<any>();
            for (const tile of occupiedTiles) {
                if (paidPlacement) {
                    for (const obj of this.map.getGroundObjectsOnTile(tile)) {
                        if (canClearPhobosTerrainForPaidPlacement(buildingRules, obj)) consumedTerrain.add(obj);
                    }
                }
                const smudge = this.map
                    .getObjectsOnTile(tile)
                    .find((obj) => obj.isSmudge());
                if (smudge) {
                    this.game.unspawnObject(smudge);
                }
            }
            // Native placement removes eligible TerrainClass without a
            // combat kill. Preserve other objects, ownership, and scoring.
            for (const terrain of consumedTerrain) {
                this.game.unspawnObject(terrain);
                terrain.dispose();
            }
        }
        return placedBuildings;
    }
    private normalizePlacementTileCoords(buildingArt: any, targetTile: Tile): Tile {
        const foundationCenter = buildingArt.foundationCenter;
        return {
            rx: targetTile.rx - foundationCenter.x,
            ry: targetTile.ry - foundationCenter.y,
        } as Tile;
    }
    private normalizePlacementTile(buildingName: string, targetTile: Tile): Tile {
        if (isBuildingUpgrade(this.rules.getBuilding(buildingName))) return targetTile;
        const buildingArt = this.art.getObject(buildingName, ObjectType.Building);
        const normalizedCoords = this.normalizePlacementTileCoords(buildingArt, targetTile);
        const tile = this.map.tiles.getByMapCoords(normalizedCoords.rx, normalizedCoords.ry);
        if (!tile) {
            throw new Error(`Can't build outside map (${normalizedCoords.rx}, ${normalizedCoords.ry})`);
        }
        return tile;
    }
    unplace(building: Building, callback: () => void): void {
        building.unitOrderTrait.cancelAllTasks();
        building.unitOrderTrait.addTasks(new TaskGroup(new PackBuildingTask(this.game), new CallbackTask(() => {
            this.game.unspawnObject(building);
            callback();
        })).setCancellable(false));
        building.unitOrderTrait[NotifyTick.onTick](building, this.game);
    }
    private executePlacement(tile: Tile, buildingRules: any): Building {
        const building = this.game.createObject(ObjectType.Building, buildingRules.name);
        this.game.changeObjectOwner(building, this.player);
        building.purchaseValue = this.game.sellTrait.computePurchaseValue(buildingRules, this.player);
        // A country or a completed factory-veterancy infiltration sets the
        // starting floor for buildings just as it does for paid ground units.
        // Check the product’s actual construction/armory queue, not its host.
        if (buildingRules.trainable && building.veteranTrait &&
                this.player.production && this.player.country && this.player.canProduceVeteran?.(buildingRules)) {
            building.veteranTrait.ensureStartingVeterancy(VeteranLevel.Veteran);
        }
        // Antares academy: a building created by a house that owns an academy
        // starts at the veteran rank the academy grants for buildings.
        this.game.applyAresAcademyVeterancy(building, this.player);
        this.game.spawnObject(building, tile);
        return building;
    }
    private getWallConnectingTiles(placementTile: Tile, buildingRules: any): Tile[] {
        const guardRange = buildingRules.guardRange + 1;
        const connectingTiles: Tile[] = [];
        const directions = [
            [0, 1],
            [0, -1],
            [1, 0],
            [-1, 0],
        ];
        for (const direction of directions) {
            const tilesInDirection: Tile[] = [];
            for (let distance = 0; distance < guardRange; ++distance) {
                const coords = {
                    x: placementTile.rx + direction[0] * distance,
                    y: placementTile.ry + direction[1] * distance,
                };
                const tile = this.map.tiles.getByMapCoords(coords.x, coords.y);
                if (!tile)
                    break;
                const existingWall = this.map
                    .getObjectsOnTile(tile)
                    .find((obj) => obj.isBuilding() &&
                    obj.name === buildingRules.name &&
                    obj.owner === this.player);
                if (existingWall) {
                    connectingTiles.push(...tilesInDirection);
                    break;
                }
                if (!this.isTileBuildable(tile, buildingRules))
                    break;
                tilesInDirection.push(tile);
            }
        }
        return connectingTiles;
    }
    private isTileBuildable(tile: Tile, buildingRules: any, ignoreObjects?: any[], paidPlacement: boolean = false): boolean {
        if (!this.map.isWithinBounds(tile)) {
            return false;
        }
        const playerShroud = this.game.mapShroudTrait.getPlayerShroud(this.player);
        if (playerShroud?.isShrouded(tile)) {
            return false;
        }
        const groundObjects = this.map.getGroundObjectsOnTile(tile);
        const hasBlockingObject = groundObjects.some((obj) => {
            if (ignoreObjects?.includes(obj))
                return false;
            if (obj.isBuilding() && obj.rules.invisibleInGame)
                return false;
            if (isLaserFenceArt(obj) && isLaserFenceActive(obj))
                return true;
            if (obj.isSmudge())
                return false;
            if (paidPlacement && canClearPhobosTerrainForPaidPlacement(buildingRules, obj))
                return false;
            return true;
        });
        if (hasBlockingObject) {
            return false;
        }
        if (buildingRules.waterBound) {
            const landRules = this.rules.getLandRules(tile.landType);
            return landRules.getSpeedModifier(SpeedType.Float) > 0;
        }
        else {
            const landRules = this.rules.getLandRules(tile.landType);
            return tile.rampType === 0 && landRules.isBuildable();
        }
    }
    dispose(): void {
        this.disposables.dispose();
    }
}
