import {prepareFirstPaidUnload,finishFirstPaidUnload} from "./OrdinaryPaidOreGatherCheckpoint";
import type {PaidGatherCollectionBinding} from "./OrdinaryPaidOreGatherType";
import {hasYrOrdinaryLowPowerOrePurifier} from "@/game/rules/YrOrdinaryOrePurifierPolicy";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {captureOrdinaryPaidUnloadIdentity,ordinaryMiner,ordinaryPaidOreRefinery,supportedOrdinaryUnloadWait,validateOrdinaryUnloadParent} from "./OrdinaryPaidOreUnloadCheckpoint";
import {ORDINARY_PAID_ORE_UNLOAD_TASK,ORDINARY_PAID_ORE_UNLOAD_CHILD,type PaidHarvestReturnOrigin,type PaidOreDockReceipt} from "./OrdinaryPaidOreUnloadType";
import {registerTaskStateFactory,type TaskStateContext} from "../TaskStateRegistry";
import {TaskStatus} from "../system/TaskStatus";
import {GameSpeed} from "@/game/GameSpeed";
import { Task } from "@/game/gameobject/task/system/Task";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { RadialTileFinder } from "@/game/map/tileFinder/RadialTileFinder";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { TurnTask } from "@/game/gameobject/task/TurnTask";
import { WaitMinutesTask } from "@/game/gameobject/task/system/WaitMinutesTask";
import { TiberiumType } from "@/engine/type/TiberiumType";
import { HarvesterTrait, HarvesterStatus } from "@/game/gameobject/trait/HarvesterTrait";
import { TeleportMoveToRefineryTask } from "@/game/gameobject/task/harvester/TeleportMoveToRefineryTask";
import { GatherOreTask } from "@/game/gameobject/task/harvester/GatherOreTask";
import { CallbackTask } from "@/game/gameobject/task/system/CallbackTask";
import { MoveTrait, MoveResult, MoveState, CollisionState } from "@/game/gameobject/trait/MoveTrait";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { Vector2 } from "@/game/math/Vector2";
import { SpeedType } from "@/game/type/SpeedType";
import { MovementZone } from "@/game/type/MovementZone";
import { getNearestFoundationCell } from "@/game/art/Foundation";
export class ReturnOreTask extends Task {
    private game: any;
    private forceTarget: any;
    private resetLastOreSite: boolean;
    private explicitOrder: boolean;
    private rangeHelper: RangeHelper;
    private target?: any;
    private reservedDockNumber?: number;
    private paidHarvestActor?:any;
    private paidHarvestOrigin?:PaidHarvestReturnOrigin;
    private paidHarvestRouteValid=true;
    private paidHarvestRefineryId?:number;
    private paidOreDockReceipt?:PaidOreDockReceipt;
    private firstPaidGather?:PaidGatherCollectionBinding;
    constructor(game: any, forceTarget?: any, resetLastOreSite: boolean = false, explicitOrder: boolean = false) {
        super();
        this.game = game;
        this.forceTarget = forceTarget;
        this.resetLastOreSite = resetLastOreSite;
        this.explicitOrder = explicitOrder;
        this.useChildTargetLines = true;
        this.preventOpportunityFire = false;
        this.rangeHelper = new RangeHelper(game.map.tileOccupation);
    }
    static forOrdinaryPaidFullHarvest(game:any,actor:any,origin:PaidHarvestReturnOrigin,first?:PaidGatherCollectionBinding):ReturnOreTask{
        const task=new ReturnOreTask(game);
        task.paidHarvestActor=actor;
        task.paidHarvestOrigin=origin;
        task.firstPaidGather=first;
        return task;
    }
    captureOrdinaryPaidOreUnloadCheckpoint():Record<string,unknown>|undefined{
        const actor=this.paidHarvestActor,host=this.target;
        if(this.constructor!==ReturnOreTask||!actor?.unitOrderTrait?.isIsolatedTask?.(this)||
            !this.paidHarvestRouteValid||this.status!==TaskStatus.Running||this.forceTarget!==undefined||
            this.explicitOrder||this.resetLastOreSite||this.reservedDockNumber!==undefined||
            this.paidHarvestRefineryId!==host?.id||this.children.length!==1||(this.children[0] as any).constructor!==WaitMinutesTask)return;
        const identity=captureOrdinaryPaidUnloadIdentity(this.game,actor,host,this.paidHarvestOrigin,this.paidOreDockReceipt);
        if(!identity)return;
        const child={...this.children[0].getDeterministicState(),type:ORDINARY_PAID_ORE_UNLOAD_CHILD,version:1,actor:actor.id,host:host.id};
        const state={...super.getDeterministicState(),type:ORDINARY_PAID_ORE_UNLOAD_TASK,version:1,...identity,children:[child]};
        return supportedOrdinaryUnloadWait(state,this.game)?state:undefined;
    }
    isUnsupportedOrdinaryPaidOreUnload():boolean{
        return this.constructor===ReturnOreTask&&!!this.paidHarvestOrigin&&!!this.paidHarvestActor?.isSpawned&&!this.captureOrdinaryPaidOreUnloadCheckpoint();
    }
    getDeterministicState():Record<string,unknown>{
        return this.captureOrdinaryPaidOreUnloadCheckpoint()??super.getDeterministicState();
    }
    static fromOrdinaryPaidOreUnload(payload:any,context:TaskStateContext):ReturnOreTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host);
        validateOrdinaryUnloadParent(payload,context,actor,host);
        const live=actor.unitOrderTrait.getCurrentTask() as ReturnOreTask;
        const origin=live.paidHarvestOrigin as PaidHarvestReturnOrigin;
        // Preserve the independently replay-derived first-gather source, not
        // incoming snapshot data. Older/later ordinary return remains unmarked.
        const task=ReturnOreTask.forOrdinaryPaidFullHarvest(context.game,actor,origin,live.firstPaidGather);
        task.target=host;task.paidHarvestRefineryId=host.id;
        task.paidOreDockReceipt=live.paidOreDockReceipt;
        // Replay already takes and holds both real lease references. Rebuild
        // only the detached continuation; do not dock or credit here.
        return task;
    }
    onStart(unit: any): void {
        // Harvesters are vehicles OR Yuri's slaves (infantry).
        if (!unit.harvesterTrait) {
            throw new Error(`Unit ${unit.name} is not a harvester.`);
        }
        unit.harvesterTrait.status = HarvesterStatus.MovingToRefinery;
        if (this.resetLastOreSite) {
            unit.harvesterTrait.lastOreSite = undefined;
        }
    }
    onEnd(unit: any): void {
        if (this.target?.isSpawned) {
            this.target.dockTrait.undockUnit(unit);
            this.target.dockTrait.unreserveDockForUnit(unit);
        }
        if (unit.harvesterTrait.status !== HarvesterStatus.LookingForRefinery) {
            unit.harvesterTrait.status = HarvesterStatus.Idle;
        }
    }
    onTick(unit: any): boolean {
        if (this.isCancelling())
            return true;
        const harvesterTrait = unit.harvesterTrait;
        // Let an already unloading slave finish its delivery; otherwise the
        // EMP'd miner suspends the workforce until it recovers.
        if (unit.slaveOwnerMiner?.empTrait?.isUnderEMP?.() &&
            harvesterTrait.status !== HarvesterStatus.Unloading) {
            return false;
        }
        if (harvesterTrait.status === HarvesterStatus.LookingForRefinery)
            return true;
        if (harvesterTrait.status === HarvesterStatus.MovingToRefinery) {
            if (!this.target ||
                !this.isValidTargetRefinery(this.target, unit) ||
                unit.tile !== this.findRefineryDockingTile(this.target)) {
                // An explicitly ordered refinery can be sold or captured while
                // the approach child is moving. Never reselect that stale dock.
                if (this.forceTarget && !this.isValidTargetRefinery(this.forceTarget, unit)) {
                    this.forceTarget = undefined;
                    this.paidHarvestRouteValid = false;
                }
                const refinery = this.forceTarget ?? this.findClosestReachableRefinery(unit);
                if (this.target !== refinery) {
                    if (this.target?.dockTrait?.hasReservedDockForUnit(unit)) {
                        this.target.dockTrait.unreserveDockForUnit(unit);
                    }
                    this.reservedDockNumber = undefined;
                }
                this.target = refinery;
                if (!refinery) {
                    this.paidHarvestRouteValid=false;
                    harvesterTrait.status = HarvesterStatus.LookingForRefinery;
                    return true;
                }
                if(this.paidHarvestOrigin){
                    if(!ordinaryPaidOreRefinery(this.game,unit,refinery)||
                        (this.paidHarvestRefineryId!==undefined&&this.paidHarvestRefineryId!==refinery.id))this.paidHarvestRouteValid=false;
                    this.paidHarvestRefineryId=refinery.id;
                }
            }
            const firstAvailableDock = this.target.dockTrait.getFirstAvailableDockNumber();
            let dockNumber = firstAvailableDock;
            let needsReservation = false;
            if (dockNumber === undefined) {
                dockNumber = this.target.dockTrait.getFirstEmptyDockNumber();
                if (dockNumber !== undefined) {
                    needsReservation = !this.target.dockTrait.hasReservedDockForUnit(unit);
                }
            }
            const dockingTile = this.findRefineryDockingTile(this.target);
            const distance = this.rangeHelper.tileDistance(unit, dockingTile);
            const threshold = this.resolveTooFarDistance(unit);
            if (dockNumber === undefined ||
                needsReservation ||
                (distance > threshold && !this.explicitOrder)) {
                this.paidHarvestRouteValid=false;
                let queueingTile = this.findReachableQueueingTile(unit);
                if (!queueingTile)
                    return true;
                // A stationary authored staging point outside the reservation
                // radius otherwise loops forever even with a genuinely free dock.
                // Move normally to a legal nearer staging cell; the next tick
                // still applies the original distance and dock reservation rules.
                let recoveringQueuePoint = false;
                if (queueingTile === unit.tile && firstAvailableDock === 0 && !needsReservation &&
                    !this.explicitOrder && this.forceTarget === undefined &&
                    Number.isFinite(threshold) && threshold > 0 && distance > threshold) {
                    const nearer = this.findNearFreeRefineryQueuePoint(unit, dockingTile, threshold);
                    if (nearer) {
                        queueingTile = nearer;
                        recoveringQueuePoint = true;
                    }
                }
                if (unit.tile !== queueingTile) {
                    this.children.push(unit.rules.teleporter
                        ? new TeleportMoveToRefineryTask(this.game, dockingTile, queueingTile, () => this.chronoMinerCanTeleport(unit, dockingTile, this.target))
                        : recoveringQueuePoint
                            ? new MoveTask(this.game, queueingTile, false, { closeEnoughTiles: 0, strictCloseEnough: true })
                            : new MoveTask(this.game, queueingTile, false), new CallbackTask(() => {
                        if (unit.moveTrait.lastMoveResult === MoveResult.Fail) {
                            harvesterTrait.status = HarvesterStatus.LookingForRefinery;
                        }
                        else if (unit.moveTrait.lastMoveResult === MoveResult.CloseEnough) {
                            this.children.push(new WaitMinutesTask(5 / 60));
                        }
                        else if (unit.moveTrait.lastMoveResult === MoveResult.Success) {
                            this.children.push(new WaitMinutesTask(2 / 60));
                        }
                    }));
                }
                return false;
            }
            if (!this.target.dockTrait.hasReservedDockForUnit(unit)) {
                this.target.dockTrait.reserveDockAt(unit, dockNumber);
            }
            if (this.reservedDockNumber === undefined) {
                this.reservedDockNumber = this.target.dockTrait.getReservedDockForUnit(unit);
            }
            if (unit.tile !== dockingTile) {
                this.children.push(unit.rules.teleporter
                    ? new TeleportMoveToRefineryTask(this.game, dockingTile, undefined, () => this.chronoMinerCanTeleport(unit, dockingTile, this.target))
                    : new MoveTask(this.game, dockingTile, false, {
                        closeEnoughTiles: 0,
                        strictCloseEnough: true,
                    }), new CallbackTask(() => {
                    if(unit.moveTrait.lastMoveResult!==MoveResult.Success)this.paidHarvestRouteValid=false;
                    if (unit.moveTrait.lastMoveResult === MoveResult.Fail) {
                        harvesterTrait.status = HarvesterStatus.LookingForRefinery;
                    }
                }));
                return false;
            }
            harvesterTrait.status = HarvesterStatus.Docking;
        }
        if (!this.isValidTargetRefinery(this.target, unit)) {
            this.paidHarvestRouteValid=false;
            harvesterTrait.status = HarvesterStatus.MovingToRefinery;
            this.forceTarget = undefined;
            return this.onTick(unit);
        }
        if (harvesterTrait.status === HarvesterStatus.Docking) {
            // Antares `DockUnloadFacing` overrides the vanilla unload facing
            // (270, i.e. East) for this refinery. The unload facing is a
            // vehicle animation detail; infantry slaves have no turn rate and
            // would wait forever.
            const unloadFacing = this.target.dockTrait.getDockUnloadFacing();
            if (!unit.isInfantry() && unit.direction !== unloadFacing) {
                this.children.push(new TurnTask(unloadFacing));
                return false;
            }
            const slot=this.reservedDockNumber;
            this.target.dockTrait.dockUnitAt(unit, this.reservedDockNumber);
            if(this.paidHarvestOrigin&&this.paidHarvestRouteValid&&this.paidHarvestActor===unit&&slot===0&&
                this.paidHarvestRefineryId===this.target.id&&ordinaryPaidOreRefinery(this.game,unit,this.target)){
                this.paidOreDockReceipt=Object.freeze({version:1,actor:unit.id,refinery:this.target.id,slot:0,tick:this.game.currentTick});
            }
            this.reservedDockNumber = undefined;
            harvesterTrait.status = HarvesterStatus.PreparingToUnload;
        }
        if (harvesterTrait.status === HarvesterStatus.PreparingToUnload) {
            this.preventOpportunityFire = true;
            this.children.push(new WaitMinutesTask(2 / 60));
            harvesterTrait.status = HarvesterStatus.Unloading;
            return false;
        }
        if (harvesterTrait.status !== HarvesterStatus.Unloading)
            return false;
        const firstUnload=this.paidHarvestRouteValid&&this.paidHarvestActor===unit&&this.paidHarvestRefineryId===this.target?.id&&
            this.forceTarget===undefined&&!this.explicitOrder&&!this.resetLastOreSite&&
            this.reservedDockNumber===undefined&&unit.unitOrderTrait.isIsolatedTask(this)
            ?prepareFirstPaidUnload(this.game,unit,this.target,this.firstPaidGather,this.paidHarvestOrigin,this.paidOreDockReceipt):undefined;
        const oreAmount = harvesterTrait.ore;
        const gemAmount = harvesterTrait.gems;
        const oreValue = oreAmount * this.game.rules.getTiberium(TiberiumType.Ore).value +
            gemAmount * this.game.rules.getTiberium(TiberiumType.Gems).value;
        // Antares `Refinery.UseStorage=yes` sends the raw tiberium to the
        // house's storage, where a Silo converts it, instead of straight to
        // the bank. The purifier bonus always goes to the bank.
        const useStorage = (this.target.rules as any)?.aresAntaresType?.refinery?.useStorage === true;
        const cashBefore = this.target.owner.credits;
        if (useStorage) {
            this.target.owner.tiberiumStorage += oreAmount + gemAmount;
        }
        else {
            this.target.owner.credits += oreValue;
        }
        let purifierCount = [...this.target.owner.buildings].filter((building: any) => building.rules.orePurifier &&
            (!building.poweredTrait || !this.target.owner.powerTrait?.isLowPower())).length;
        if (purifierCount===0 && !useStorage && !this.forceTarget && !this.explicitOrder &&
            !this.resetLastOreSite && this.reservedDockNumber===undefined &&
            unit.unitOrderTrait.isIsolatedTask(this) && ordinaryMiner(this.game,unit) &&
            harvesterTrait.captureState().lastGatherExplicit===false) {
            const move=unit.moveTrait.captureState(),link=unit.traits.find(DockableTrait),
                dock=this.target.dockTrait.captureState();
            if (move.moveState===MoveState.Idle && move.collisionState===CollisionState.Resolved &&
                !move.disabled && !move.currentWaypoint && !move.reservedPathNodes.length &&
                move.locomotorKind===null && move.velocity.x===0 && move.velocity.y===0 && move.velocity.z===0 &&
                link?.dock===this.target && link.reservedDock===this.target &&
                dock.docked.length===1 && dock.docked[0]===unit.id &&
                dock.reserved.length===1 && dock.reserved[0]===unit.id &&
                hasYrOrdinaryLowPowerOrePurifier(this.game,unit,this.target,oreAmount,gemAmount,oreValue,purifierCount,cashBefore))
                purifierCount=1;
        }
        // Retail AIVirtualPurifiers=4,2,0: AI houses refine ore as if they
        // owned extra Ore Purifiers, scaled by difficulty (brutal +100%,
        // normal +50% at PurifierBonus=0.25). This is THE hidden economy
        // bonus that lets retail's brutal AI field endless armies without
        // literally printing money. Deterministic: derived from immutable
        // player state, identical on every lockstep client.
        if (this.target.owner.isAi) {
            const difficulty = (this.target.owner as any).aiDifficulty;
            purifierCount += difficulty === 0 ? 4 : difficulty === 4 ? 2 : 0; // AiDifficulty.Brutal=0, Normal=4
        }
        const purifierBonus = this.game.rules.general.purifierBonus;
        this.target.owner.credits += purifierCount * Math.floor(oreValue * purifierBonus);
        harvesterTrait.ore = 0;
        harvesterTrait.gems = 0;
        if (unit.unitOrderTrait.getTasks().length === 1) {
            const second=finishFirstPaidUnload(this.game,unit,firstUnload);
            unit.unitOrderTrait.addTask(second?GatherOreTask.forSecondPaidNaturalGather(this.game,second):new GatherOreTask(this.game));
        }
        return true;
    }
    private isValidTargetRefinery(refinery: any, unit: any): boolean {
        return !!refinery?.isSpawned && !refinery.isDestroyed && !refinery.isDisposed &&
            !!refinery.dockTrait && this.game.areFriendly(refinery, unit) &&
            !refinery.warpedOutTrait.isActive() &&
            (unit.harvesterTrait?.status === HarvesterStatus.Unloading ||
                !refinery.empTrait?.isUnderEMP?.());
    }
    private findClosestReachableRefinery(unit: any): any {
        const rangeHelper = this.rangeHelper;
        const isAirUnit = unit.zone === ZoneType.Air;
        const speedType = unit.rules.speedType;
        const isInfantry = unit.isInfantry();
        const islandIdMap = !isAirUnit &&
            this.game.map.terrain.getPassableSpeed(unit.tile, speedType, isInfantry, unit.onBridge)
            ? this.game.map.terrain.getIslandIdMap(speedType, isInfantry)
            : undefined;
        const refineries = [...unit.owner.buildings]
            .filter((building: any) => building.rules.refinery &&
            this.isValidTargetRefinery(building, unit) &&
            this.isReachableRefinery(building, unit, islandIdMap))
            .sort((a: any, b: any) => rangeHelper.distance2(unit, a) - rangeHelper.distance2(unit, b));
        const closestRefinery = refineries[0];
        const availableRefinery = refineries.find((refinery: any) => refinery.dockTrait.getAvailableDockCount() > 0);
        if (!availableRefinery ||
            (closestRefinery &&
                rangeHelper.tileDistance(unit, availableRefinery.centerTile) -
                    rangeHelper.tileDistance(unit, closestRefinery.centerTile) >
                    this.resolveTooFarDistance(unit))) {
            return closestRefinery;
        }
        return availableRefinery;
    }
    /**
     * The distance at which a refinery counts as too far to reserve.
     *
     * Ares' `Harvester.TooFarDistance` overrides it for one type; without
     * that key the global `[General]` distance applies, which is the
     * behaviour vanilla ships.
     */
    private resolveTooFarDistance(unit: any): number {
        const override = unit?.rules?.aresAntaresType?.harvester?.tooFarDistance;
        if (typeof override === "number" && Number.isFinite(override)) {
            return override;
        }
        // The Ares default is type-dependent: a Chrono harvester uses
        // ChronoHarvTooFarDistance, not the ordinary miner's threshold.
        // This is the reserve/selection distance only; keep the separate
        // existing teleport permission check in chronoMinerCanTeleport.
        return unit.rules.teleporter
            ? this.game.rules.general.chronoHarvTooFarDistance
            : this.game.rules.general.harvesterTooFarDistance;
    }
    private isReachableRefinery(refinery: any, unit: any, islandIdMap: any): boolean {
        const dockingTile = this.findRefineryDockingTile(refinery);
        return unit.rules.teleporter ||
            islandIdMap?.get(dockingTile, false) === islandIdMap?.get(unit.tile, unit.onBridge);
    }
    private findNearFreeRefineryQueuePoint(unit: any, dockingTile: any, threshold: number): any {
        const host = this.target, map = this.game.map, offset = host.art.queueingCell;
        const foundation = host.getFoundation();
        const flat = (tile: any) => !!tile && tile.z === 0 && tile.rampType === 0 && !tile.onBridgeLandType;
        if (!offset || map.tiles.getByMapCoords(host.tile.rx + offset.x, host.tile.ry + offset.y) !== unit.tile ||
            !unit.isVehicle() || unit.zone !== ZoneType.Ground || !unit.rules.harvester ||
            unit.rules.movementZone !== MovementZone.Normal || unit.rules.teleporter || unit.rules.naval ||
            unit.rules.slaved || unit.rules.enslaves || unit.rules.consideredAircraft || unit.onBridge ||
            !flat(unit.tile) || !flat(dockingTile) || host.owner !== unit.owner ||
            !host.rules.refinery || host.rules.enslaves || host.rules.unitRepair || host.rules.numberOfDocks !== 1 ||
            foundation.custom || foundation.outline?.length ||
            host.dockTrait.getFirstAvailableDockNumber() !== 0 || host.dockTrait.hasReservedDockForUnit(unit) ||
            host.dockTrait.isDocked(unit) || host.dockTrait.getDockTile(0) !== dockingTile) {
            return undefined;
        }
        const speedType = unit.rules.speedType;
        if (!(map.terrain.getPassableSpeed(unit.tile, speedType, false, false) > 0)) return undefined;
        const islands = map.terrain.getIslandIdMap(speedType, false);
        const currentIsland = islands?.get(unit.tile, false);
        if (!Number.isInteger(currentIsland) || currentIsland <= 0) return undefined;
        const distance = this.rangeHelper.tileDistance(unit, dockingTile);
        return new RadialTileFinder(map.tiles, map.mapBounds, host.tile, foundation, 1, 1, (tile: any) =>
            tile !== dockingTile && tile !== unit.tile && flat(tile) &&
            map.tileOccupation.getTileZone(tile) === ZoneType.Ground &&
            islands.get(tile, false) === currentIsland && this.isValidQueueingTile(tile, unit) &&
            this.rangeHelper.tileDistance(tile, dockingTile) <= threshold &&
            this.rangeHelper.tileDistance(tile, dockingTile) < distance &&
            map.terrain.getPassableSpeed(tile, speedType, false, false) > 0 &&
            map.tileOccupation.getObjectsOnTile(tile).length === 0).getNextTile();
    }
    private findReachableQueueingTile(unit: any): any {
        if (this.target.art.queueingCell) {
            const queueingPos = new Vector2(this.target.tile.rx, this.target.tile.ry)
                .add(this.target.art.queueingCell);
            const queueingTile = this.game.map.tiles.getByMapCoords(queueingPos.x, queueingPos.y);
            if (queueingTile && this.isValidQueueingTile(queueingTile, unit)) {
                return queueingTile;
            }
        }
        return new RadialTileFinder(this.game.map.tiles, this.game.map.mapBounds, this.target.tile, this.target.getFoundation(), 1, 1, (tile: any) => this.isValidQueueingTile(tile, unit)).getNextTile();
    }
    private isValidQueueingTile(tile: any, unit: any): boolean {
        const isAirUnit = unit.zone === ZoneType.Air;
        const speedType = unit.rules.speedType;
        const isInfantry = unit.isInfantry();
        const islandIdMap = !isAirUnit &&
            this.game.map.terrain.getPassableSpeed(unit.tile, speedType, isInfantry, unit.onBridge)
            ? this.game.map.terrain.getIslandIdMap(speedType, isInfantry)
            : undefined;
        return isAirUnit ||
            (islandIdMap?.get(tile, false) === islandIdMap?.get(unit.tile, unit.onBridge) &&
                Math.abs(tile.z - this.target.tile.z) < 2 &&
                !tile.onBridgeLandType);
    }
    private findRefineryDockingTile(refinery: any): any {
        // Antares `DockUnloadCell` names the foundation cell a unit unloads
        // into. When the refinery authors one, that cell wins over the
        // vanilla "right-most centre cell" heuristic.
        const authoredTile = refinery.dockTrait?.getDockUnloadTile?.();
        if (authoredTile) {
            return authoredTile;
        }
        const foundation = refinery.getFoundation();
        const dockingCell = getNearestFoundationCell(foundation, {
            x: foundation.width - 1,
            y: Math.floor(foundation.height / 2),
        });
        const dockingPos = {
            x: refinery.tile.rx + dockingCell.x,
            y: refinery.tile.ry + dockingCell.y,
        };
        const canonicalTile = this.game.map.tiles.getByMapCoords(dockingPos.x, dockingPos.y);
        // Classic refineries keep their docking pad passable, but Yuri's slave
        // miner occupies its whole foundation — slaves deliver by walking up
        // to the miner instead. Fall back to a deterministic passable tile
        // adjacent to the foundation when the canonical pad is blocked.
        if (refinery.rules.enslaves &&
            (!canonicalTile ||
                !this.game.map.terrain.getPassableSpeed(canonicalTile, SpeedType.Foot, true, false))) {
            const adjacentTile = new RadialTileFinder(this.game.map.tiles, this.game.map.mapBounds, refinery.tile, refinery.getFoundation(), 1, 1, (tile: any) => this.game.map.terrain.getPassableSpeed(tile, SpeedType.Foot, true, false) > 0).getNextTile();
            if (adjacentTile) {
                return adjacentTile;
            }
        }
        return canonicalTile;
    }
    private chronoMinerCanTeleport(unit: any, targetTile: any, refinery: any): boolean {
        const rangeHelper = this.rangeHelper;
        const distance = rangeHelper.tileDistance(unit, targetTile);
        return !(!this.forceTarget &&
            distance > this.game.rules.general.chronoHarvTooFarDistance) &&
            !(distance <= 1) &&
            !!this.isValidTargetRefinery(refinery, unit) &&
            !(refinery.dockTrait.getAvailableDockCount() === 0 &&
                !refinery.dockTrait.hasReservedDockForUnit(unit));
    }
}

registerTaskStateFactory(ORDINARY_PAID_ORE_UNLOAD_TASK,(payload,context)=>ReturnOreTask.fromOrdinaryPaidOreUnload(payload,context));
registerTaskStateFactory(ORDINARY_PAID_ORE_UNLOAD_CHILD,(payload,context)=>{
    const parent=(context.checkpointOrders as any)?.tasks?.[0],actor=context.gameObject,host=context.resolveObjectById?.(parent?.host);
    validateOrdinaryUnloadParent(parent,context,actor,host);
    if(parent.children[0]!==payload)throw Error("Invalid ordinary paid ore countdown identity");
    const child=new WaitMinutesTask(payload.ticks/GameSpeed.BASE_TICKS_PER_SECOND/60);
    if(child.getDeterministicState().ticks!==payload.ticks)throw Error("Invalid ordinary paid ore countdown ticks");
    return child;
});
