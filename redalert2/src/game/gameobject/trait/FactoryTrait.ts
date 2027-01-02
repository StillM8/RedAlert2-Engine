import {recordOrdinaryPaidAircraftRepairOrigin} from "@/game/rules/YrOrdinaryPaidAircraftRepairPolicy";
import { FactoryStatus } from "./FactoryStatus";
export { FactoryStatus } from "./FactoryStatus";
import { ObjectType } from "@/engine/type/ObjectType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import { Building, BuildStatus } from "@/game/gameobject/Building";
import { NotifyTick } from "@/game/gameobject/trait/interface/NotifyTick";
import { ProductionQueue, QueueType, QueueStatus } from "@/game/player/production/ProductionQueue";
import { TechnoRules, FactoryType } from "@/game/rules/TechnoRules";
import { ExitFactoryTask } from "@/game/gameobject/task/move/ExitFactoryTask";
import { TerrainType } from "@/engine/type/TerrainType";
import { NotifySpawn } from "@/game/gameobject/trait/interface/NotifySpawn";
import { MoveTrait, MoveState } from "@/game/gameobject/trait/MoveTrait";
import { CardinalTileFinder } from "@/game/map/tileFinder/CardinalTileFinder";
import { DockTrait } from "@/game/gameobject/trait/DockTrait";
import { FactoryProduceUnitEvent } from "@/game/event/FactoryProduceUnitEvent";
import { Infantry } from "@/game/gameobject/Infantry";
import { TileOccupation, LayerType } from "@/game/map/TileOccupation";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { RadialTileFinder } from "@/game/map/tileFinder/RadialTileFinder";
import { NotifyWarpChange } from "@/game/gameobject/trait/interface/NotifyWarpChange";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { NotifyProduceUnit } from "@/game/trait/interface/NotifyProduceUnit";
import { Vector2 } from "@/game/math/Vector2";
import { NotifyOwnerChange } from "@/game/gameobject/trait/interface/NotifyOwnerChange";
import { NotifyDestroy } from "@/game/gameobject/trait/interface/NotifyDestroy";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { WaitMinutesTask } from "@/game/gameobject/task/system/WaitMinutesTask";
import { CallbackTask } from "@/game/gameobject/task/system/CallbackTask";
import { TaskGroup } from "@/game/gameobject/task/system/TaskGroup";
import { getFoundationBounds, getFoundationCells, getFoundationRallyCell, getNearestFoundationCell } from "@/game/art/Foundation";
import { isAresEmpOperational } from "@/extensions/ares/AresEMP";
import { produceAresClones } from "@/extensions/ares/AresCloning";
import { RallyTrait } from "./RallyTrait";
import { isBuildingUpgrade } from "./AresBuildingUpgradeTrait";

/** Names and exact ordinary factory/hull shapes are deliberately separate
 * from the actual production/ownership checks. No special spawn routes. */
export function isOrdinaryStockCoastalYardRules(rules: any): boolean {
    return !!rules && ["GAYARD", "NAYARD"].includes(rules.name) &&
        rules.type === ObjectType.Building && rules.factory === FactoryType.NavalUnitType && rules.naval && rules.waterBound &&
        !rules.underwater && !rules.constructionYard && !rules.refinery && !rules.wall && !rules.gate && !rules.laserFence &&
        !rules.deployTime && !rules.superWeapon && !rules.aresBuilding?.factoryExplicitOnly &&
        !rules.cloning && !rules.aresBuilding?.cloningFacility && !rules.aresBuilding?.isPassable && !isBuildingUpgrade(rules);
}

/** Preserve the live ordinary resolver's existing exact owner-wide
 * cloning exclusion; prospective V2 cannot quote a route it would reject. */
export function hasOrdinaryNavalCloningFacility(buildings: Iterable<any> | undefined): boolean {
    return [...(buildings ?? [])].some((building:any)=>building.rules?.aresBuilding?.cloningFacility || building.rules?.cloning);
}

function isOrdinaryFloatNavalHullShape(rules: any): boolean {
    return rules?.type === ObjectType.Vehicle && rules.naval &&
        rules.speedType === SpeedType.Float && rules.movementZone === MovementZone.Water &&
        !rules.consideredAircraft && !rules.organic && !rules.carryall && !rules.spawned && !rules.spawns && !rules.missileSpawn &&
        !rules.balloonHover && !rules.passengers && !rules.operatorAny && !rules.operator?.length &&
        !rules.deployer && !rules.deployFire && !rules.deploysInto && !rules.undeploysInto && !rules.ini?.getBool("IsSimpleDeployer", false) &&
        !rules.teleporter && !rules.slaved && !rules.harvester && !rules.poweredUnit && !rules.aresAntaresType?.convert &&
        !rules.aresCustomMissile && !rules.aresChronoPrison && !rules.aresAttachEffect && !rules.ares?.poweredBy?.providers?.length &&
        !rules.clonedAt?.length && !rules.clonedAs && !rules.builtAt?.length && !rules.factoryOwners?.length && !rules.factoryOwnersForbidden?.length &&
        !rules.prerequisiteOverride?.some((value: string) => value.trim() !== "" && value.trim().toLowerCase() !== "none");
}

/** The discretionary autonomous naval AI remains surface-only. */
export function isOrdinarySurfaceNavalHull(rules: any): boolean {
    return !rules?.underwater && rules?.locomotor === LocomotorType.Vehicle && isOrdinaryFloatNavalHullShape(rules);
}

/** Ordinary paid Float/Water hulls may use either Drive or Ship (both
 * create the same DriveLocomotor); the latter's submarine or surface state
 * has the same physical berth occupancy. Keep the autonomous AI predicate
 * Drive/surface-only, and every other paid-hull exclusion unchanged. */
function isOrdinaryPaidFloatNavalHull(rules: any): boolean {
    return (!rules?.underwater || rules.underwater === true) &&
        (rules?.locomotor === LocomotorType.Vehicle || rules?.locomotor === LocomotorType.Ship) &&
        isOrdinaryFloatNavalHullShape(rules);
}

function navalDefaultRallyPoint(tile: any, centerTile: any, foundation: any, map: any): any {
    const finder = new CardinalTileFinder(map.tiles, map.mapBounds, centerTile, 5, 5, (candidate: any) => candidate.terrainType === TerrainType.Water &&
        !map.getObjectsOnTile(candidate).find((obj: any) => obj.isBuilding() || (obj.isOverlay() && obj.isBridge())));
    finder.diagonal = false;
    const bounds = getFoundationBounds(foundation, true);
    return finder.getNextTile() ?? map.tiles.getByMapCoords(tile.rx + bounds.x + bounds.width, tile.ry + bounds.y + bounds.height);
}
function navalInternalRallyPoint(centerTile: any, foundation: any, rallyPoint: any, map: any): any {
    const direction = new Vector2(rallyPoint.rx, rallyPoint.ry).sub(new Vector2(centerTile.rx, centerTile.ry));
    return map.tiles.getByMapCoords(centerTile.rx + Math.sign(direction.x) * (Math.floor(foundation.width / 2) + 1),
        centerTile.ry + Math.sign(direction.y) * (Math.floor(foundation.height / 2) + 1));
}

/** Conservative preconstruction query, using the same default/internal
 * geometry and actual ordinary Float spawn search as a real ready yard.
 * No object ID, owner, movement reservation or world object is allocated.
 * Require the *first* presently legal resolver result outside the future
 * footprint. Installing a blocking footprint cannot invalidate that
 * exterior result; if the empty footprint itself would win, decline rather
 * than simulate a hypothetical object or guess a fallback. */
export function findOrdinaryCoastalYardExteriorBerth(anchor: any, art: any, map: any): any {
    const foundation = art?.foundation;
    if (!foundation || foundation.custom || !Number.isSafeInteger(foundation.width) || !Number.isSafeInteger(foundation.height) ||
        foundation.width < 1 || foundation.height < 1 || foundation.width > 8 || foundation.height > 8) return undefined;
    const center = art.foundationCenter; // same center as Game.doSpawnObject
    if (!center || !Number.isSafeInteger(center.x) || !Number.isSafeInteger(center.y)) return undefined;
    const centerTile = map.tiles.getByMapCoords(anchor.rx + center.x, anchor.ry + center.y);
    if (!centerTile || !map.mapBounds.isWithinBounds(centerTile)) return undefined;
    const footprint = new Set(getFoundationCells(foundation).map(cell => (anchor.rx + cell.x) + "," + (anchor.ry + cell.y)));
    const exterior = (tile:any) => !!tile && map.mapBounds.isWithinBounds(tile) && !footprint.has(tile.rx + "," + tile.ry) &&
        tile.terrainType === TerrainType.Water && !map.tileOccupation.getBridgeOnTile(tile);
    const rally = navalDefaultRallyPoint(anchor, centerTile, foundation, map);
    // For a naval yard the real RallyTrait accepts this exterior initial
    // candidate immediately; no alternate radius-20 rally/fallback guessed.
    if (!exterior(rally) || map.getObjectsOnTile(rally).some((o:any)=>o.isBuilding() || (o.isOverlay() && o.isBridge()))) return undefined;
    const internal = navalInternalRallyPoint(centerTile, foundation, rally, map);
    if (!internal) return undefined;
    const berth = new RallyTrait().findOrdinaryNavalSpawnTile(internal, map, anchor.z);
    return exterior(berth) ? berth : undefined;
}
export class FactoryTrait {
    public type: FactoryType;
    public isCloningVats: boolean;
    public status: FactoryStatus;
    public deliveringUnit?: any;
    public buildingProductionTicks?: number;
    private deliveryRally?: { rallyPoint: any; rallyNode: any };
    private exitRetryTicks: number = 0;
    constructor(type: FactoryType, isCloningVats: boolean = false) {
        this.type = type;
        this.isCloningVats = isCloningVats;
        this.status = FactoryStatus.Idle;
    }
    [NotifySpawn.onSpawn](building: any, world: any): void {
        this.resetRallyPoint(building, world);
    }
    resetRallyPoint(building: any, world: any): void {
        if (![FactoryType.BuildingType, FactoryType.AircraftType].includes(this.type)) {
            const rallyPoint = this.computeDefaultRallyPoint(building, this.type, world.map);
            building.rallyTrait?.changeRallyPoint(rallyPoint, building, world);
        }
    }
    [NotifyWarpChange.onChange](building: any, oldValue: any, world: any): void {
        if (building.owner.production) {
            let queueTypes: QueueType[] = [];
            if (this.type === FactoryType.BuildingType) {
                queueTypes = [QueueType.Structures, QueueType.Armory];
            }
            else {
                queueTypes = [building.owner.production.getQueueTypeForFactory(this.type)];
            }
            for (const queueType of queueTypes) {
                building.owner.production.getQueue(queueType).notifyUpdated();
            }
        }
    }
    [NotifyOwnerChange.onChange](building: any, oldOwner: any, world: any): void {
        if (this.status === FactoryStatus.Delivering &&
            building.rules.deployTime &&
            this.deliveringUnit &&
            !this.deliveringUnit.isDestroyed &&
            this.unitIsInsideFactory(this.deliveringUnit, building, world)) {
            world.changeObjectOwner(this.deliveringUnit, building.owner);
        }
    }
    [NotifyDestroy.onDestroy](building: any, world: any, attacker: any, weapon: any): void {
        if (this.status === FactoryStatus.Delivering &&
            building.rules.deployTime &&
            this.deliveringUnit &&
            !this.deliveringUnit.isDestroyed &&
            this.unitIsInsideFactory(this.deliveringUnit, building, world)) {
            world.destroyObject(this.deliveringUnit, attacker, weapon);
        }
    }
    [NotifyTick.onTick](building: any, world: any): void {
        if (this.status === FactoryStatus.Delivering) {
            if (!this.deliveringUnit || this.deliveringUnit.isDestroyed) {
                this.buildingProductionTicks = this.buildingProductionTicks ?? 1;
                if (this.buildingProductionTicks-- > 0) {
                    return;
                }
                this.buildingProductionTicks = undefined;
            }
            else if (!this.unitHasClearedFactory(this.deliveringUnit, building, world)) {
                // Self-heal: if the exit task died (blocked exit, failed path)
                // the unit would sit inside forever, wedging this factory in
                // Delivering and freezing the whole vehicle queue at "Ready".
                // Re-issue the exit move periodically until it rolls clear.
                const unit = this.deliveringUnit;
                if (!unit.unitOrderTrait.getCurrentTask() &&
                    !unit.unitOrderTrait.hasTasks?.() &&
                    this.unitIsInsideFactory(unit, building, world)) {
                    if (this.exitRetryTicks-- <= 0) {
                        this.exitRetryTicks = 90;
                        const rally = this.deliveryRally && this.recoverBlockedInfantryRetry(building, unit, world, this.deliveryRally);
                        if (rally) {
                            this.deliveryRally = rally;
                            unit.harvesterTrait?.clearPaidOrdinaryOrigin?.();
                            unit.unitOrderTrait.addTask(new ExitFactoryTask(world, building, rally.rallyPoint, rally.rallyNode));
                        }
                    }
                }
                return;
            }
            // A real cleared member is releasing this factory now. Only
            // its qualified paid infantry or tracked vehicle tail may record a task-local
            // receipt; do not create/retry a unit or change ordinary release.
            if(this.deliveringUnit&&!this.deliveringUnit.isDestroyed){
                const task=this.deliveringUnit.unitOrderTrait?.getCurrentTask?.();
                if(this.type===FactoryType.UnitType)task?.recordPaidVehicleTailRelease?.(building,this.deliveringUnit,world);
                else if(this.type===FactoryType.InfantryType)task?.recordPaidInfantryTailRelease?.(building,this.deliveringUnit,world);
            }
            this.status = FactoryStatus.Idle;
            this.deliveringUnit = undefined;
            this.deliveryRally = undefined;
            return;
        }
        if (!this.isCloningVats && building.owner.production && isAresEmpOperational(building)) {
            const production = building.owner.production;
            const primaryFactory = production.getPrimaryFactory(this.type);
            const queue = this.type !== FactoryType.BuildingType ? production.getQueueForFactory(this.type) : undefined;
            // A real ownership change may fill the selected aggregate group
            // before a Ready (fully paid but unmaterialized) ticket delivers.
            // Validate that queue at the transition, never the existing
            // Delivering member or its independent exit provenance.
            if (queue?.status === QueueStatus.Ready) production.recheckPhobosBuildLimitGroups?.(queue);
            const item = queue?.status === QueueStatus.Ready ? queue.getFirst() : undefined;
            const routed = item && production.usesAresFactoryRouting?.(item.rules);
            // NPatch Extended #169 B49: an ordinary war-factory ticket
            // must not be delivered from a factory still under construction.
            // Keep the player's actual primary selection intact; while
            // that primary builds, use the existing deterministic ready,
            // idle permitted facility resolver or leave the paid ticket Ready.
            // Authored Ares routes already enforce their own readiness.
            const npatchReadyFactory = world.rules?.npatchEdition === "extended-169" &&
                this.type === FactoryType.UnitType && !routed;
            const unfinishedPrimary = npatchReadyFactory && item &&
                primaryFactory?.buildStatus === BuildStatus.BuildUp;
            const canDeliver = (routed || unfinishedPrimary) ? production.getAresRoutedFactory(item.rules) === building :
                (primaryFactory?.warpedOutTrait.isActive() ||
                    primaryFactory === building ||
                    (primaryFactory?.factoryTrait?.deliveringUnit &&
                        primaryFactory.factoryTrait.type === FactoryType.UnitType));
            if (canDeliver && (!npatchReadyFactory || building.buildStatus === BuildStatus.Ready) &&
                this.type !== FactoryType.BuildingType) {
                if (queue && queue.status === QueueStatus.Ready) {
                    if (this.type === FactoryType.AircraftType) {
                        let produced = this.produceAircraftAt(building, item, world);
                        if (!produced) {
                            const otherAirports = [...building.owner.buildings].filter((b: any) => b.factoryTrait?.type === FactoryType.AircraftType && b.helipadTrait);
                            for (const airport of otherAirports) {
                                if (produced)
                                    break;
                                produced = this.produceAircraftAt(airport, item, world);
                            }
                        }
                        if (!produced)
                            return;
                    }
                    else {
                        let ordinaryNavalSpawn;
                        if (this.isOrdinaryFloatNavalPlacement(building, item.rules, production, isOrdinaryPaidFloatNavalHull)) {
                            const rally = building.rallyTrait?.getRallyPoint();
                            const internal = rally && this.computeInternalRallyPoint(building, this.type, rally, world.map);
                            if (!internal) return;
                            ordinaryNavalSpawn = building.rallyTrait.findOrdinaryNavalSpawnTile(internal, world.map, building.tile.z);
                            // A failed legal-cell search must not allocate an
                            // ID, register ownership, consume or refund the
                            // fully paid ticket, or advance its history. Try
                            // the very same factory route again next tick.
                            if (!ordinaryNavalSpawn) return;
                        }
                        this.produceGroundUnitAt(building, item, world, ordinaryNavalSpawn);
                    }
                    building.owner.addUnitsBuilt(item.rules, 1);
                    item.creditsSpent = 0;
                    item.progress = 0;
                    queue.shift(item.rules, 1);
                    if (queue.currentSize) {
                        queue.status = QueueStatus.Active;
                    }
                    // A failed clone must never leave the already delivered
                    // paid original queued to be delivered a second time.
                    if (this.type !== FactoryType.AircraftType) produceAresClones(building, item.rules, world);
                }
            }
        }
    }
    /** Retry only the existing paid ordinary foot member after its exit task
     * has ended inside the completed factory. Other categories, live tasks,
     * transient unit blockers and unblocked old targets retain the original
     * route. A late legal building can block a cached internal rally even if
     * the player has since changed the factory's visible rally point. */
    private recoverBlockedInfantryRetry(building: any, unit: any, world: any, rally: { rallyPoint: any; rallyNode: any }): { rallyPoint: any; rallyNode: any } {
        const map = world.map, old = rally.rallyPoint, trait = building.rallyTrait;
        if (this.type !== FactoryType.InfantryType || this.isCloningVats || building.buildStatus !== BuildStatus.Ready ||
            building.rules?.factory !== FactoryType.InfantryType || building.rules?.deployTime || building.rules?.aresBuilding?.factoryExplicitOnly ||
            building.getFoundation().custom || unit.owner !== building.owner || !unit.isSpawned || !unit.isInfantry() ||
            unit.zone !== ZoneType.Ground || unit.onBridge || unit.rules.consideredAircraft ||
            unit.rules.locomotor !== LocomotorType.Infantry || unit.rules.speedType !== SpeedType.Foot ||
            unit.rules.movementZone !== MovementZone.Infantry || !Number.isSafeInteger(unit.purchaseValue) || unit.purchaseValue <= 0 ||
            !old || !trait?.findOrdinaryInfantryRetryTile) return rally;
        // Do not redirect for a temporarily occupied infantry subcell. The
        // existing wait/retry remains appropriate until the static route is
        // actually unusable.
        if (map.terrain.getPassableSpeed(old, SpeedType.Foot, true, false) > 0 &&
            !map.terrain.findObstacles({ tile: old, onBridge: undefined }, unit).some((obstacle: any) => obstacle.static)) return rally;
        const isOutsideEdge = (tile: any): boolean => !!tile && !map.tileOccupation.isTileOccupiedBy(tile, building) &&
            [[1,0],[-1,0],[0,1],[0,-1]].some(([dx,dy]) => {
                const neighbor = map.tiles.getByMapCoords(tile.rx + dx, tile.ry + dy);
                return neighbor && map.tileOccupation.isTileOccupiedBy(neighbor, building);
            });
        const usable = (tile: any): boolean => isOutsideEdge(tile) &&
            trait.findOrdinaryInfantryRetryTile(unit, tile, map, building.tile.z, 0) === tile;
        const desired = trait.getRallyPoint();
        const normal = trait.findOrdinaryInfantryRetryTile(unit, old, map, building.tile.z);
        // An exact adjacent player rally takes priority; otherwise use the
        // existing radial resolver if it selects an outside edge. Searching
        // only the perimeter then gives a deterministic other exit without
        // teleporting or treating a diagonal corner as an open doorway.
        const tile = usable(desired) ? desired : usable(normal) ? normal : new RadialTileFinder(
            map.tiles, map.mapBounds, building.tile, building.getFoundation(), 1, 1, usable).getNextTile();
        if (!tile) return rally; // all adjacent exits blocked: retain the existing wait/retry
        const node = desired !== tile ? trait.findRallyNodeForUnit(unit, map) : undefined;
        return { rallyPoint: tile, rallyNode: node?.tile !== tile ? node : undefined };
    }
    /** Exact live provenance of the ordinary first paid infantry exit.
     * Not a general factory/rally serializer or a delivery repair method. */
    capturePaidInfantryExitDelivery(building:any,unit:any,world:any):Record<string,unknown>|undefined{
        const rally=this.deliveryRally,point=rally?.rallyPoint;
        if(this.type!==FactoryType.InfantryType||this.isCloningVats||this.status!==FactoryStatus.Delivering||
            this.deliveringUnit!==unit||this.buildingProductionTicks!==undefined||this.exitRetryTicks!==90||
            !this.unitIsInsideFactory(unit,building,world)||!point||rally.rallyNode!==undefined||
            building.rallyTrait?.getRallyPoint()!==point||this.computeDefaultRallyPoint(building,this.type,world.map)!==point||
            world.map.tiles.getByMapCoords(point.rx,point.ry)!==point)return undefined;
        return {factory:building.id,member:unit.id,status:this.status,retryTicks:this.exitRetryTicks,
            rally:{rx:point.rx,ry:point.ry},rallyNode:null};
    }
    /** Second paid infantry in the bounded same-kind campaign team.
     * The genuine first-delivery resolver already chose this adjacent
     * internal point and same outside node because the first member
     * occupies the visible default rally. Never choose or alter a cell. */
    captureCampaignSecondPaidInfantryExitDelivery(building:any,unit:any,world:any,first:any,defaultPoint:any):{point:any;node:any}|undefined{
        const delivery=this.deliveryRally,point=delivery?.rallyPoint,node=delivery?.rallyNode,map=world.map;
        if(this.type!==FactoryType.InfantryType||this.isCloningVats||this.status!==FactoryStatus.Delivering||
            this.deliveringUnit!==unit||this.buildingProductionTicks!==undefined||this.exitRetryTicks!==90||
            !this.unitIsInsideFactory(unit,building,world)||!defaultPoint||!point||point===defaultPoint||node?.tile!==point||node.onBridge||
            building.rallyTrait?.getRallyPoint()!==defaultPoint||this.computeDefaultRallyPoint(building,this.type,map)!==defaultPoint||
            map.tiles.getByMapCoords(defaultPoint.rx,defaultPoint.ry)!==defaultPoint||
            map.tiles.getByMapCoords(point.rx,point.ry)!==point||!map.isWithinBounds(point)||map.getTileZone(point)!==ZoneType.Ground||
            map.tileOccupation.getBridgeOnTile(point)||map.tileOccupation.isTileOccupiedBy(point,building)||
            Math.max(Math.abs(defaultPoint.rx-point.rx),Math.abs(defaultPoint.ry-point.ry))!==1||
            !first?.isSpawned||first.isDestroyed||first.isDisposed||first.limboData||first.owner!==unit.owner||
            first.rules!==unit.rules||first.tile!==defaultPoint||!first.unitOrderTrait?.isIdle?.()||
            !map.terrain.getPassableSpeed(point,unit.rules.speedType,true,false))return undefined;
        const occupants=map.tileOccupation.getGroundObjectsOnTile(defaultPoint);
        if(occupants.length!==1||occupants[0]!==first||map.tileOccupation.getGroundObjectsOnTile(point).length)return undefined;
        // The resolver used this unit's genuine original subcell. Only
        // the one actual already recruited member may be the obstacle.
        const blockers=map.terrain.findObstacles({tile:defaultPoint,onBridge:undefined},unit);
        if(blockers.length!==1||blockers[0].obj!==first)return undefined;
        return {point,node};
    }
    /** Read-only ordinary campaign AI vehicle delivery geometry. Unlike the
     * single-leg player snapshot codec, this recognizes only the separately
     * qualified rectangular stock-like internal + default outside rally route.
     * Never move/scatter a blocker or reissue a factory exit from this query. */
    getCampaignVehicleExitGeometry(building:any,world:any,actor?:any):{spawn:any;internal:any;rally:any}|undefined{
        const map=world.map,foundation=building.getFoundation(),rally=building.rallyTrait?.getRallyPoint();
        if(this.type!==FactoryType.UnitType||this.isCloningVats||!building.rules.weaponsFactory||building.rules.naval||
            building.rules.waterBound||building.rules.underwater||foundation.custom||foundation.cells?.length||foundation.outline?.length||
            !["1x1","3x2","3x3","3x4"].includes(`${foundation.width}x${foundation.height}`)||
            !rally||rally!==this.computeDefaultRallyPoint(building,this.type,map))return undefined;
        const ground=(t:any)=>!!t&&map.tiles.getByMapCoords(t.rx,t.ry)===t&&map.mapBounds.isWithinBounds(t)&&
            !map.tileOccupation.getBridgeOnTile(t)&&map.getTileZone(t)===ZoneType.Ground;
        const spawnCoords=this.computeExitCoords(building,this.type),spawn=map.tiles.getByMapCoords(spawnCoords.rx,spawnCoords.ry),
            internal=this.computeInternalRallyPoint(building,this.type,rally,map);
        const footprint=map.tileOccupation.calculateTilesForGameObject(building.tile,building);
        if(!ground(spawn)||!ground(internal)||!ground(rally)||!footprint.includes(spawn)||footprint.includes(rally)||
            (internal!==rally&&!footprint.includes(internal))||footprint.length!==foundation.width*foundation.height||
            footprint.some((t:any)=>!ground(t)||map.tileOccupation.getGroundObjectsOnTile(t).some((o:any)=>o!==building&&o!==actor))||
            map.tileOccupation.getGroundObjectsOnTile(rally).some((o:any)=>o!==actor)||
            map.terrain.getPassableSpeed(rally,SpeedType.Track,false,false)<=0)return undefined;
        return {spawn,internal,rally};
    }
    captureCampaignPaidVehicleExitDelivery(building:any,unit:any,world:any):{internal:any;rally:any;task:any}|undefined{
        const geometry=this.getCampaignVehicleExitGeometry(building,world,unit),delivery=this.deliveryRally;
        if(!geometry||this.status!==FactoryStatus.Delivering||this.deliveringUnit!==unit||this.buildingProductionTicks!==undefined||
            this.exitRetryTicks!==90||!unit.isVehicle?.()||unit.owner!==building.owner||!unit.owner.isAi||
            unit.zone!==ZoneType.Ground||unit.onBridge||unit.tile!==geometry.spawn||!this.unitIsInsideFactory(unit,building,world)||
            !delivery||delivery.rallyPoint!==geometry.internal||!world.world?.hasObjectId(unit.id)||world.world.getObjectById(unit.id)!==unit||
            !world.world.hasObjectId(building.id)||world.world.getObjectById(building.id)!==building||
            !unit.owner.getOwnedObjects(true).includes(unit)||!unit.owner.getOwnedObjects(true).includes(building))return undefined;
        const node=delivery.rallyNode;
        if(geometry.internal===geometry.rally?node!==undefined:!node||node.tile!==geometry.rally||!!node.onBridge)return undefined;
        const tasks=unit.unitOrderTrait?.getTasks?.()??[],task=tasks[0];
        if(tasks.length!==1||!task?.matchesCampaignVehicleFirstExit?.(world,building,geometry.internal,node))return undefined;
        return {internal:geometry.internal,rally:geometry.rally,task};
    }
    /** Only the exact live ordinary paid vehicle member before footprint
     * clearance; never used to create/retry a delivery or change its rally. */
    capturePaidVehicleExitDelivery(building:any,unit:any,world:any):Record<string,unknown>|undefined{
        const rally=this.deliveryRally,point=rally?.rallyPoint;
        if(this.type!==FactoryType.UnitType||this.isCloningVats||this.status!==FactoryStatus.Delivering||
            this.deliveringUnit!==unit||this.buildingProductionTicks!==undefined||this.exitRetryTicks!==90||
            !this.unitIsInsideFactory(unit,building,world)||!point||rally.rallyNode!==undefined||
            building.rallyTrait?.getRallyPoint()!==point||this.computeDefaultRallyPoint(building,this.type,world.map)!==point||
            world.map.tiles.getByMapCoords(point.rx,point.ry)!==point)return undefined;
        return {factory:building.id,member:unit.id,status:this.status,retryTicks:this.exitRetryTicks,
            rally:{rx:point.rx,ry:point.ry},rallyNode:null};
    }
    /** Read-only exact state of the one ordinary paid foot member after
     * crossing the footprint, before the factory's real release tick. */
    captureHeldPaidInfantryTail(building:any,unit:any,world:any):Record<string,unknown>|undefined{
        const rally=this.deliveryRally,point=rally?.rallyPoint;
        if(this.type!==FactoryType.InfantryType||this.isCloningVats||this.status!==FactoryStatus.Delivering||
            this.deliveringUnit!==unit||this.buildingProductionTicks!==undefined||this.exitRetryTicks!==90||
            this.unitIsInsideFactory(unit,building,world)||!this.unitHasClearedFactory(unit,building,world)||
            !point||unit.tile!==point||rally.rallyNode!==undefined||
            building.rallyTrait?.getRallyPoint()!==point||this.computeDefaultRallyPoint(building,this.type,world.map)!==point||
            world.map.tiles.getByMapCoords(point.rx,point.ry)!==point)return undefined;
        const cell={rx:point.rx,ry:point.ry};
        return {factory:building.id,member:unit.id,status:this.status,retryTicks:this.exitRetryTicks,
            rally:cell,rallyNode:null,deliveryRally:{point:cell,node:null}};
    }
    /** Exact original adjacent resolver node of the real cleared held member.
     * Called from the marked task's release callback before holder clearing. */
    captureClearedPaidInfantryAdjacentRelease(building:any,unit:any,world:any,point:any,node:any):boolean {
        const rally=this.deliveryRally,def=building.rallyTrait?.getRallyPoint();
        return this.type===FactoryType.InfantryType&&!this.isCloningVats&&this.status===FactoryStatus.Delivering&&
            this.deliveringUnit===unit&&this.buildingProductionTicks===undefined&&this.exitRetryTicks===90&&
            !this.unitIsInsideFactory(unit,building,world)&&this.unitHasClearedFactory(unit,building,world)&&
            !!def&&!!point&&point!==def&&rally?.rallyPoint===point&&rally.rallyNode===node&&
            !!node&&node.tile===point&&Object.keys(node).sort().join(",")==="onBridge,tile"&&
            Object.prototype.hasOwnProperty.call(node,"onBridge")&&node.onBridge===undefined&&
            this.computeDefaultRallyPoint(building,this.type,world.map)===def;
    }
    /** Observe already-cleared Idle state. Adjacent target is only the
     * existing unit's actual tile, never a factory reassignment. */
    captureReleasedPaidInfantryAdjacentTail(building:any,unit:any,world:any,point:any):Record<string,unknown>|undefined {
        const def=building.rallyTrait?.getRallyPoint();
        if(this.type!==FactoryType.InfantryType||this.isCloningVats||this.status!==FactoryStatus.Idle||
            this.deliveringUnit!==undefined||this.deliveryRally!==undefined||this.buildingProductionTicks!==undefined||
            this.exitRetryTicks!==90||this.unitIsInsideFactory(unit,building,world)||
            !this.unitHasClearedFactory(unit,building,world)||!def||point===def||unit.tile!==point||
            this.computeDefaultRallyPoint(building,this.type,world.map)!==def)return undefined;
        return {factory:building.id,member:null,status:this.status,retryTicks:this.exitRetryTicks,
            defaultRally:{rx:def.rx,ry:def.ry},rally:{rx:point.rx,ry:point.ry},rallyNode:null,deliveryRally:null};
    }
    /** Real Idle state only; never reattach the former delivering unit or
     * synthesize a factory release from this query. Task receipt is separate. */
    captureReleasedPaidInfantryTail(building:any,unit:any,world:any):Record<string,unknown>|undefined{
        const point=building.rallyTrait?.getRallyPoint();
        if(this.type!==FactoryType.InfantryType||this.isCloningVats||this.status!==FactoryStatus.Idle||
            this.deliveringUnit!==undefined||this.deliveryRally!==undefined||this.buildingProductionTicks!==undefined||this.exitRetryTicks!==90||
            this.unitIsInsideFactory(unit,building,world)||!this.unitHasClearedFactory(unit,building,world)||
            !point||unit.tile!==point||this.computeDefaultRallyPoint(building,this.type,world.map)!==point||
            world.map.tiles.getByMapCoords(point.rx,point.ry)!==point)return undefined;
        return {factory:building.id,member:null,status:this.status,retryTicks:this.exitRetryTicks,
            rally:{rx:point.rx,ry:point.ry},rallyNode:null,deliveryRally:null};
    }
    /** Read-only exact state of the one ordinary paid tracked vehicle member after
     * crossing the footprint, before the factory's real release tick. */
    captureHeldPaidVehicleTail(building:any,unit:any,world:any):Record<string,unknown>|undefined{
        const rally=this.deliveryRally,point=rally?.rallyPoint;
        if(this.type!==FactoryType.UnitType||this.isCloningVats||this.status!==FactoryStatus.Delivering||
            this.deliveringUnit!==unit||this.buildingProductionTicks!==undefined||this.exitRetryTicks!==90||
            this.unitIsInsideFactory(unit,building,world)||!this.unitHasClearedFactory(unit,building,world)||
            !point||unit.tile!==point||rally.rallyNode!==undefined||
            building.rallyTrait?.getRallyPoint()!==point||this.computeDefaultRallyPoint(building,this.type,world.map)!==point||
            world.map.tiles.getByMapCoords(point.rx,point.ry)!==point)return undefined;
        const cell={rx:point.rx,ry:point.ry};
        return {factory:building.id,member:unit.id,status:this.status,retryTicks:this.exitRetryTicks,
            rally:cell,rallyNode:null,deliveryRally:{point:cell,node:null}};
    }
    /** Real Idle state only; never reattach the former delivering unit or
     * synthesize a factory release from this query. Task receipt is separate. */
    captureReleasedPaidVehicleTail(building:any,unit:any,world:any):Record<string,unknown>|undefined{
        const point=building.rallyTrait?.getRallyPoint();
        if(this.type!==FactoryType.UnitType||this.isCloningVats||this.status!==FactoryStatus.Idle||
            this.deliveringUnit!==undefined||this.deliveryRally!==undefined||this.buildingProductionTicks!==undefined||this.exitRetryTicks!==90||
            this.unitIsInsideFactory(unit,building,world)||!this.unitHasClearedFactory(unit,building,world)||
            !point||unit.tile!==point||this.computeDefaultRallyPoint(building,this.type,world.map)!==point||
            world.map.tiles.getByMapCoords(point.rx,point.ry)!==point)return undefined;
        return {factory:building.id,member:null,status:this.status,retryTicks:this.exitRetryTicks,
            rally:{rx:point.rx,ry:point.ry},rallyNode:null,deliveryRally:null};
    }
    unitIsInsideFactory(unit: any, building: any, world: any): boolean {
        return world.map.tileOccupation.isTileOccupiedBy(unit.tile, building) &&
            unit.zone !== ZoneType.Air;
    }
    unitHasClearedFactory(unit: any, building: any, world: any): boolean {
        return !world.map.tileOccupation.isTileOccupiedBy(unit.tile, building) ||
            (unit.rules.consideredAircraft && unit.position.tileElevation >= building.art.height);
    }
    /** The actual winning ordinary surface Float/Water provider only.
     * Ares routing can activate merely because an unrelated owned
     * explicit-only factory exists; that does not make this eligible
     * ordinary provider or hull special. Keep the existing winning-source
     * resolver and all actual special provider/type/plan exclusions. */
    private isOrdinaryFloatNavalPlacement(building: any, rules: any, production: any, qualifiesHull: (rules: any) => boolean): boolean {
        return this.type === FactoryType.NavalUnitType && !this.isCloningVats &&
            // Existing routing can select an ordinary yard while it is building.
            // Keep legal early deliveries, but never allocate on an illegal fallback.
            (building.buildStatus === BuildStatus.Ready || building.buildStatus === BuildStatus.BuildUp) &&
            building.rules?.factory === FactoryType.NavalUnitType &&
            building.rules?.naval && building.rules?.waterBound && !building.rules?.underwater &&
            !building.rules?.deployTime && !building.rules?.aresBuilding?.factoryExplicitOnly && !building.getFoundation().custom &&
            qualifiesHull(rules) &&
            !production.hasReverseEngineeredPlan?.(rules) && !production.hasSecretLabPlan?.(rules) &&
            !hasOrdinaryNavalCloningFacility(building.owner.buildings);
    }
    /** Read-only admission for a discretionary bot ship order. The normal
     * paid delivery resolver remains authoritative when production completes. */
    hasReadyOrdinaryNavalLaunch(building: any, rules: any, production: any, map: any): boolean {
        if (building.buildStatus !== BuildStatus.Ready || this.status !== FactoryStatus.Idle ||
            building.warpedOutTrait?.isActive() || building.poweredTrait?.isPoweredOn() === false ||
            !isAresEmpOperational(building) || !this.isOrdinaryFloatNavalPlacement(building, rules, production, isOrdinarySurfaceNavalHull)) return false;
        const rally = building.rallyTrait?.getRallyPoint();
        const internal = rally && this.computeInternalRallyPoint(building, this.type, rally, map);
        return !!internal && !!building.rallyTrait.findOrdinaryNavalSpawnTile(internal, map, building.tile.z);
    }
    produceGroundUnitAt(building: any, item: any, world: any, ordinaryNavalSpawn?: any): void {
        const unit = world.createUnitForPlayer(item.rules, building.owner);
        if (item.creditsEach !== undefined) unit.purchaseValue = item.creditsEach;
        if (item.rules.trainable && building.owner.canProduceVeteran(unit.rules)) {
            unit.veteranTrait?.ensureStartingVeterancy(VeteranLevel.Veteran);
        }
        if (unit.isInfantry()) {
            unit.position.subCell = Infantry.SUB_CELLS[0];
        }
        let rallyPoint = ordinaryNavalSpawn ?? this.computeInternalRallyPoint(building, this.type, building.rallyTrait.getRallyPoint(), world.map);
        if (this.type !== FactoryType.UnitType && !ordinaryNavalSpawn) {
            rallyPoint = building.rallyTrait.findRallyPointforUnit(unit, rallyPoint, world.map, false, building.tile.z);
        }
        let spawnTile: any;
        if (this.type === FactoryType.NavalUnitType) {
            spawnTile = rallyPoint;
        }
        else {
            const exitCoords = this.computeExitCoords(building, this.type);
            spawnTile = world.map.tiles.getByMapCoords(Math.floor(exitCoords.rx), Math.floor(exitCoords.ry));
        }
        if (unit.rules.consideredAircraft) {
            rallyPoint = spawnTile;
        }
        let rallyNode: any;
        if (building.rallyTrait.getRallyPoint() !== rallyPoint) {
            rallyNode = building.rallyTrait.findRallyNodeForUnit(unit, world.map);
        }
        if (unit.isInfantry()) {
            const occupiedSubCells = world.map.tileOccupation
                .getObjectsOnTileByLayer(rallyNode?.tile ?? rallyPoint, unit.rules.consideredAircraft ? LayerType.Air : LayerType.Ground)
                .filter((obj: any) => obj.isInfantry() && obj.moveTrait.moveState !== MoveState.Moving)
                .map((obj: any) => obj.position.subCell);
            unit.position.subCell = Infantry.SUB_CELLS.find(sc => !occupiedSubCells.includes(sc)) ?? Infantry.SUB_CELLS[0];
        }
        const createMoveTask = () => {
            if (unit.rules.consideredAircraft) {
                const target = rallyNode ?? { tile: rallyPoint, onBridge: undefined };
                unit.unitOrderTrait.addTaskNext(new MoveTask(world, target.tile, !!target.onBridge, {
                    closeEnoughTiles: world.rules.general.closeEnough
                }));
            }
            else {
                // Only an actual sole Ready, fully paid ordinary infantry
                // or ground vehicle ticket mints first-delivery provenance.
                // Retried exits, timed deploy and routed/other classes use
                // the original unmarked constructor.
                const infantry=this.type===FactoryType.InfantryType&&unit.isInfantry();
                const vehicle=this.type===FactoryType.UnitType&&unit.isVehicle()&&!unit.rules.naval&&!unit.rules.consideredAircraft&&
                    !unit.rules.balloonHover&&!unit.transportTrait&&!unit.harvesterTrait&&unit.rules.locomotor===LocomotorType.Vehicle&&
                    unit.rules.movementZone===MovementZone.Normal&&unit.rules.speedType===SpeedType.Track&&
                    !unit.owner.isAi&&!unit.owner.isNeutral&&!unit.owner.isObserver;
                const miner=this.type===FactoryType.UnitType&&unit.isVehicle()&&unit.harvesterTrait&&unit.rules.harvester===true&&
                    !unit.rules.teleporter&&!unit.rules.slaved&&!unit.rules.enslaves&&!unit.rules.naval&&!unit.rules.consideredAircraft&&
                    !unit.rules.balloonHover&&!unit.transportTrait&&unit.rules.locomotor===LocomotorType.Vehicle&&
                    unit.rules.movementZone===MovementZone.Normal&&unit.rules.speedType===SpeedType.Track&&
                    !unit.owner.isAi&&!unit.owner.isNeutral&&!unit.owner.isObserver;
                const production=building.owner.production,queue=(infantry||vehicle||miner)?production?.getQueueForFactory(this.type):undefined;
                const paid=(infantry||vehicle||miner)&&!this.isCloningVats&&!building.rules.deployTime&&
                    queue?.status===QueueStatus.Ready&&queue.currentSize===1&&queue.getFirst()===item&&
                    item.quantity===1&&item.progress===1&&Number.isSafeInteger(item.creditsEach)&&item.creditsEach>0&&
                    item.creditsSpent===item.creditsEach&&unit.purchaseValue===item.creditsEach&&
                    production.getPrimaryFactory(this.type)===building&&!production.usesAresFactoryRouting?.(item.rules);
                if(paid&&miner&&rallyNode===undefined&&building.rallyTrait.getRallyPoint()===rallyPoint&&
                    this.computeDefaultRallyPoint(building,this.type,world.map)===rallyPoint)unit.harvesterTrait.recordPaidOrdinaryOrigin?.({version:1,actor:unit.id,owner:unit.owner.playerListIndex,
                    factory:building.id,price:item.creditsEach,tick:world.currentTick});
                unit.unitOrderTrait.addTaskNext(paid&&!miner
                    ?(infantry?ExitFactoryTask.forPaidInfantryDelivery(world,building,rallyPoint,rallyNode,unit,item.creditsEach)
                        :ExitFactoryTask.forPaidVehicleDelivery(world,building,rallyPoint,rallyNode,unit,item.creditsEach))
                    :new ExitFactoryTask(world,building,rallyPoint,rallyNode));
            }
        };
        unit.direction = 270;
        world.spawnObject(unit, spawnTile);
        world.traits.filter(NotifyProduceUnit).forEach((trait: any) => {
            trait[NotifyProduceUnit.onProduce](unit, world);
        });
        world.events.dispatch(new FactoryProduceUnitEvent(unit, true));
        if (building.rules.deployTime) {
            unit.unitOrderTrait.addTask(new TaskGroup(new WaitMinutesTask(building.rules.deployTime), new CallbackTask(() => {
                if (building.isSpawned && building.buildStatus !== BuildStatus.BuildDown) {
                    createMoveTask();
                }
            })).setCancellable(false));
        }
        else {
            createMoveTask();
        }
        this.status = FactoryStatus.Delivering;
        this.deliveringUnit = unit;
        this.deliveryRally = { rallyPoint, rallyNode };
        this.exitRetryTicks = 90;
    }
    produceAircraftAt(building: any, item: any, world: any): boolean {
        const dockTrait = building.traits.find(DockTrait);
        if (!dockTrait)
            return false;
        const dockNumber = dockTrait.getFirstAvailableDockNumber();
        if (dockNumber === undefined)
            return false;
        const unit = world.createUnitForPlayer(item.rules, building.owner);
        if (item.creditsEach !== undefined) unit.purchaseValue = item.creditsEach;
        if (item.rules.trainable && building.owner.canProduceVeteran(unit.rules)) {
            unit.veteranTrait?.ensureStartingVeterancy(VeteranLevel.Veteran);
        }
        const dockOffset = dockTrait.getDockOffset(dockNumber);
        unit.position.moveToLeptons(building.position.getMapPosition());
        unit.position.moveByLeptons3(dockOffset);
        world.spawnObject(unit, unit.position.tile);
        dockTrait.dockUnitAt(unit, dockNumber);
        if (unit.isAircraft() && unit.airportBoundTrait) {
            unit.airportBoundTrait.preferredAirport = building;
        }
        recordOrdinaryPaidAircraftRepairOrigin(world,unit,building,item,dockNumber);
        world.traits.filter(NotifyProduceUnit).forEach((trait: any) => {
            trait[NotifyProduceUnit.onProduce](unit, world);
        });
        world.events.dispatch(new FactoryProduceUnitEvent(unit, true));
        return true;
    }
    computeExitCoords(building: any, factoryType: FactoryType): {
        rx: number;
        ry: number;
    } {
        if (factoryType === FactoryType.InfantryType) {
            return this.computeBarracksDefaultExitCoords(building);
        }
        if (factoryType === FactoryType.UnitType) {
            return this.computeWarFactoryExitCoords(building);
        }
        throw new Error("Unsupported factory type " + FactoryType[factoryType]);
    }
    computeInternalRallyPoint(building: any, factoryType: FactoryType, rallyPoint: any, map: any): any {
        let coords: {
            rx: number;
            ry: number;
        };
        let tile: any;
        if (factoryType === FactoryType.NavalUnitType) {
            tile = this.computeNavalInternalRallyPoint(building, rallyPoint, map);
        }
        else {
            if (factoryType === FactoryType.InfantryType) {
                coords = this.computeBarracksInternalRallyCoords(building);
            }
            else if (factoryType === FactoryType.UnitType) {
                coords = this.computeWarFactoryInternalRallyCoords(building);
            }
            else {
                throw new Error("Unsupported factory type " + FactoryType[factoryType]);
            }
            tile = map.tiles.getByMapCoords(coords.rx, coords.ry);
        }
        return tile ?? this.findTileAdjacentToBuilding(building, map);
    }
    computeDefaultRallyPoint(building: any, factoryType: FactoryType, map: any): any {
        let coords: {
            rx: number;
            ry: number;
        };
        let tile: any;
        if (factoryType === FactoryType.NavalUnitType) {
            tile = this.computeNavalDefaultRallyPoint(building, map);
        }
        else {
            if (factoryType === FactoryType.InfantryType) {
                coords = this.computeBarracksInternalRallyCoords(building);
            }
            else if (factoryType === FactoryType.UnitType) {
                coords = this.computeWarFactoryDefaultRallyCoords(building);
            }
            else {
                throw new Error("Unsupported factory type " + FactoryType[factoryType]);
            }
            tile = map.tiles.getByMapCoords(coords.rx, coords.ry);
        }
        return tile ?? this.findTileAdjacentToBuilding(building, map);
    }
    findTileAdjacentToBuilding(building: any, map: any): any {
        return new RadialTileFinder(map.tiles, map.mapBounds, building.tile, building.getFoundation(), 1, 1, () => true).getNextTile();
    }
    computeBarracksDefaultExitCoords(building: any): {
        rx: number;
        ry: number;
    } {
        const foundation = building.getFoundation();
        let x: number, y: number;
        if (foundation.width <= 2 || foundation.height <= 2) {
            x = foundation.width - 1;
            y = foundation.height - 1;
            if (building.rules.gdiBarracks && foundation.width > 2) {
                x = Math.floor(foundation.width / 2);
            }
        }
        else {
            x = 0;
            y = foundation.height - 1;
        }
        const cell = getNearestFoundationCell(foundation, { x, y });
        return { rx: building.tile.rx + cell.x, ry: building.tile.ry + cell.y };
    }
    computeBarracksInternalRallyCoords(building: any): {
        rx: number;
        ry: number;
    } {
        const foundation = building.getFoundation();
        if (foundation.cells?.length || foundation.outline?.length) {
            const rallyCell = getFoundationRallyCell(foundation);
            return {
                rx: building.tile.rx + rallyCell.x,
                ry: building.tile.ry + rallyCell.y,
            };
        }
        let { rx, ry } = this.computeBarracksDefaultExitCoords(building);
        if (foundation.width <= 2 || foundation.height <= 2 || building.rules.gdiBarracks) {
            ry += 1;
        }
        else if (building.rules.nodBarracks) {
            rx += foundation.width <= 2 ? 1 : 0;
            ry += foundation.height <= 2 ? 1 : 0;
        }
        return { rx, ry };
    }
    computeWarFactoryExitCoords(building: any): {
        rx: number;
        ry: number;
    } {
        const foundation = building.getFoundation();
        const cell = getNearestFoundationCell(foundation, {
            x: Math.floor(foundation.width / 2),
            y: Math.floor(foundation.height / 2),
        });
        return {
            rx: building.tile.rx + cell.x,
            ry: building.tile.ry + cell.y,
        };
    }
    computeWarFactoryInternalRallyCoords(building: any): {
        rx: number;
        ry: number;
    } {
        const foundation = building.getFoundation();
        const cell = getNearestFoundationCell(foundation, {
            x: foundation.width - 1,
            y: Math.floor(foundation.height / 2),
        });
        const rx = building.tile.rx + cell.x;
        const ry = building.tile.ry + cell.y;
        const spawn = this.computeWarFactoryExitCoords(building);
        // A zero-length ramp leg completes before moving off the footprint
        // (e.g. a 1x1 factory). Aim the ordinary pathfinding exit task at the
        // existing outside foundation rally cell; never spawn/teleport outside.
        if (rx === spawn.rx && ry === spawn.ry) {
            return this.computeWarFactoryDefaultRallyCoords(building);
        }
        return { rx, ry };
    }
    computeWarFactoryDefaultRallyCoords(building: any): {
        rx: number;
        ry: number;
    } {
        const foundation = building.getFoundation();
        const rallyCell = getFoundationRallyCell(foundation);
        return {
            rx: building.tile.rx + rallyCell.x,
            ry: building.tile.ry + rallyCell.y,
        };
    }
    computeNavalDefaultRallyPoint(building: any, map: any): any {
        return navalDefaultRallyPoint(building.tile, building.centerTile, building.getFoundation(), map);
    }
    computeNavalInternalRallyPoint(building: any, rallyPoint: any, map: any): any {
        return navalInternalRallyPoint(building.centerTile, building.getFoundation(), rallyPoint, map);
    }
}
