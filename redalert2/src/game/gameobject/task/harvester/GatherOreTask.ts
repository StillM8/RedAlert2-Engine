import {capturePaidHarvestReturnOrigin} from "./OrdinaryPaidOreUnloadCheckpoint";
import {captureOrdinaryPaidGatherIdentity,firstPaidGatherReturnBinding,mintPaidGatherCountdown,startInitialPaidGather,takeSecondPaidGatherSource,supportedOrdinaryGatherWait,validateOrdinaryGatherParent} from "./OrdinaryPaidOreGatherCheckpoint";
import {ORDINARY_PAID_ORE_GATHER_TASK,ORDINARY_PAID_ORE_GATHER_CHILD,takeInitialPaidGatherSource,bindPaidGatherChild,getPaidGatherChildBinding,
    type InitialPaidGatherSource,type PaidGatherCollectionBinding} from "./OrdinaryPaidOreGatherType";
import type {PaidHarvesterOrigin} from "./OrdinaryPaidOreUnloadType";
import {registerTaskStateFactory,type TaskStateContext} from "../TaskStateRegistry";
import {TaskStatus} from "../system/TaskStatus";
import {GameSpeed} from "@/game/GameSpeed";
import { Task } from "@/game/gameobject/task/system/Task";
import { RadialTileFinder } from "@/game/map/tileFinder/RadialTileFinder";
import { HarvesterTrait, HarvesterStatus, canAresHarvestWithoutRefinery } from "@/game/gameobject/trait/HarvesterTrait";
import { LandType } from "@/game/type/LandType";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { TiberiumTrait } from "@/game/gameobject/trait/TiberiumTrait";
import { TiberiumType } from "@/engine/type/TiberiumType";
import { WaitMinutesTask } from "@/game/gameobject/task/system/WaitMinutesTask";
import { ReturnOreTask } from "@/game/gameobject/task/harvester/ReturnOreTask";
import { RangeHelper } from "@/game/gameobject/unit/RangeHelper";
import { CallbackTask } from "@/game/gameobject/task/system/CallbackTask";
import { MoveResult } from "@/game/gameobject/trait/MoveTrait";
import { MovementZone } from "@/game/type/MovementZone";
const PRIORITY_MATRIX = [
    [8, 5, 6],
    [3, 0, 2],
    [7, 4, 1],
];
export class GatherOreTask extends Task {
    private game: any;
    private initialTarget: any;
    private explicitOrder: boolean;
    private forceMoveTried: boolean = false;
    private rangeHelper: RangeHelper;
    private scanNearRadius: number;
    private scanFarRadius: number;
    private target?: any;
    // Per concrete Gather invocation: prove every bail of this full load
    // was collected from the same actual ore overlay, starting empty.
    private paidOrdinaryBails=0;
    private paidOrdinaryOreId?:number;
    private paidOrdinaryInitialBails?:number;
    private paidOrdinaryInvalid=false;
    private initialPaidGatherSource?:InitialPaidGatherSource;
    private initialPaidGatherStartedTick?:number;
    private paidGatherCountdown?:PaidGatherCollectionBinding;
    public useChildTargetLines: boolean = true;
    public preventOpportunityFire: boolean = false;
    constructor(game: any, initialTarget?: any, explicitOrder: boolean = false) {
        super();
        this.game = game;
        this.initialTarget = initialTarget;
        this.explicitOrder = explicitOrder;
        this.rangeHelper = new RangeHelper(game.map.tileOccupation);
        this.scanNearRadius = game.rules.ai.tiberiumNearScan;
        this.scanFarRadius = game.rules.ai.tiberiumFarScan;
    }
    /** Only the original spawn-scheduled automatic Gather calls this.
     * Generic/repeated/explicit orders construct the same unmarked task. */
    static forInitialPaidSpawnGather(game:any,actor:any,paid:PaidHarvesterOrigin|undefined):GatherOreTask{
        const task=new GatherOreTask(game,undefined,false);
        task.initialPaidGatherSource=takeInitialPaidGatherSource(game,actor,paid);
        return task;
    }
    /** The caller gets this source only after the actual first unload payout.
     * Both automatic and explicit ordinary gathers still use the same task. */
    static forSecondPaidNaturalGather(game:any,source:InitialPaidGatherSource):GatherOreTask{
        const task=new GatherOreTask(game,undefined,false);
        task.initialPaidGatherSource=takeSecondPaidGatherSource(game,source);
        return task;
    }
    hasOrdinaryPaidGatherCountdownOrigin():boolean{return !!this.paidGatherCountdown;}
    captureOrdinaryPaidOreGatherCheckpoint():Record<string,unknown>|undefined{
        const actor=this.initialPaidGatherSource?.actor,child=this.children[0];
        if(this.constructor!==GatherOreTask||!actor?.unitOrderTrait?.isIsolatedTask?.(this)||this.status!==TaskStatus.Running||
            this.children.length!==1||child?.constructor!==WaitMinutesTask||!this.paidGatherCountdown)return;
        const identity=captureOrdinaryPaidGatherIdentity(this.game,actor,this.initialPaidGatherSource,this.initialPaidGatherStartedTick,
            this.paidGatherCountdown,child as WaitMinutesTask,this);
        if(!identity)return;
        const state={...super.getDeterministicState(),type:ORDINARY_PAID_ORE_GATHER_TASK,version:1,...identity,
            children:[{...(child as WaitMinutesTask).getDeterministicState(),type:ORDINARY_PAID_ORE_GATHER_CHILD,version:1,actor:actor.id,
                ore:this.paidGatherCountdown.receipt.oreId,collectionTick:this.paidGatherCountdown.receipt.collectionTick}]};
        return supportedOrdinaryGatherWait(state,this.game)?state:undefined;
    }
    getDeterministicState():Record<string,unknown>{
        return this.captureOrdinaryPaidOreGatherCheckpoint()??super.getDeterministicState();
    }
    static fromOrdinaryPaidGather(payload:any,context:TaskStateContext):GatherOreTask{
        const actor=context.gameObject,live=validateOrdinaryGatherParent(payload,context,actor);
        if(live.constructor!==GatherOreTask||!live.initialPaidGatherSource||!live.paidGatherCountdown||
            getPaidGatherChildBinding(live.children[0])!==live.paidGatherCountdown)
            throw Error("Invalid ordinary paid initial ore gathering live binding");
        // Rebuild only the detached continuation from the independently
        // replayed real source, never mint a receipt from incoming fields.
        const task=new GatherOreTask(context.game,undefined,false);
        task.initialPaidGatherSource=live.initialPaidGatherSource;
        task.initialPaidGatherStartedTick=live.initialPaidGatherStartedTick;
        task.paidGatherCountdown=live.paidGatherCountdown;
        task.target=live.target;task.forceMoveTried=live.forceMoveTried;
        task.paidOrdinaryBails=live.paidOrdinaryBails;
        task.paidOrdinaryOreId=live.paidOrdinaryOreId;
        task.paidOrdinaryInitialBails=live.paidOrdinaryInitialBails;
        task.paidOrdinaryInvalid=live.paidOrdinaryInvalid;
        return task;
    }
    onStart(unit: any): void {
        // Harvesters are vehicles OR Yuri's slaves (infantry).
        if (!unit.harvesterTrait) {
            throw new Error(`Unit ${unit.name} is not a harvester.`);
        }
        this.paidOrdinaryInvalid=!unit.harvesterTrait.isEmpty();
        this.initialPaidGatherStartedTick=startInitialPaidGather(this.game,unit,this.initialPaidGatherSource);
        unit.harvesterTrait.status = HarvesterStatus.MovingToOreSite;
        unit.harvesterTrait.lastGatherExplicit = this.explicitOrder;
    }
    onEnd(unit: any): void {
        if (unit.harvesterTrait.status !== HarvesterStatus.LookingForOreSite) {
            unit.harvesterTrait.status = HarvesterStatus.Idle;
        }
    }
    onTick(unit: any): boolean {
        // Once the ordinary blocking child expires, its old collection
        // authorization cannot be applied to another phase or child.
        const completedCountdown=this.paidGatherCountdown;
        this.paidGatherCountdown=undefined;
        if (this.isCancelling())
            return true;
        // A slave workforce is suspended by an EMP'd miner; the slave's own
        // EMP state remains independent.
        if (unit.slaveOwnerMiner?.empTrait?.isUnderEMP?.()) {
            return false;
        }
        const harvester = unit.harvesterTrait;
        if (harvester.status === HarvesterStatus.MovingToOreSite) {
            const previousTarget = this.target;
            this.target = this.findClosestReachableOreSite(unit, this.target ||
                (this.initialTarget?.landType !== LandType.Tiberium
                    ? (harvester.lastOreSite ?? unit.tile)
                    : this.initialTarget), true);
            harvester.lastOreSite = this.target;
            if (!this.target) {
                harvester.status = HarvesterStatus.LookingForOreSite;
                const refinery = this.getRefineryOnTile(unit.tile);
                if (refinery && unit.unitOrderTrait.getTasks().length === 1) {
                    const canFly = unit.rules.movementZone === MovementZone.Fly;
                    const finder = new RadialTileFinder(this.game.map.tiles, this.game.map.mapBounds, refinery.tile, refinery.getFoundation(), 1, 5, (tile: any) => canFly || (this.game.map.terrain.getPassableSpeed(tile, unit.rules.speedType, unit.isInfantry(), false) > 0 &&
                        Math.abs(tile.z - unit.tile.z) < 2 &&
                        !this.game.map.terrain.findObstacles({ tile, onBridge: undefined }, unit).length));
                    const waitTile = finder.getNextTile();
                    if (waitTile) {
                        unit.unitOrderTrait.addTasks(new MoveTask(this.game, waitTile, false), new CallbackTask(() => {
                            if (![MoveResult.Success, MoveResult.CloseEnough, MoveResult.Cancel]
                                .includes(unit.moveTrait.lastMoveResult)) {
                                this.children.push(new WaitMinutesTask(1 / 60));
                            }
                        }));
                    }
                }
                return true;
            }
            const closeEnough = this.game.rules.general.closeEnough;
            const wasCloseEnough = previousTarget &&
                this.rangeHelper.tileDistance(unit.tile, this.target) <= closeEnough;
            if (!(unit.tile === this.target ||
                (unit.tile.landType === LandType.Tiberium && wasCloseEnough))) {
                if (unit.tile !== this.target && wasCloseEnough &&
                    unit.tile.landType !== LandType.Tiberium) {
                    const nearbyOre = this.findClosestReachableOreSite(unit, unit.tile, false, true);
                    if (nearbyOre) {
                        this.target = nearbyOre;
                        harvester.lastOreSite = this.target;
                    }
                    else {
                        if (!this.forceMoveTried) {
                            this.forceMoveTried = true;
                            this.children.push(new MoveTask(this.game, this.target, false, {
                                closeEnoughTiles: 0,
                                strictCloseEnough: true
                            }));
                            return false;
                        }
                        this.forceMoveTried = false;
                        if (!harvester.isEmpty()) {
                            this.returnOreIfPossible(unit);
                            return true;
                        }
                        const alternativeTarget = this.findClosestReachableOreSite(unit, unit.tile, true, true);
                        if (!alternativeTarget) {
                            harvester.status = HarvesterStatus.LookingForOreSite;
                            return true;
                        }
                        this.target = alternativeTarget;
                        harvester.lastOreSite = this.target;
                    }
                }
                this.children.push(new MoveTask(this.game, this.target, false, {
                    closeEnoughTiles: closeEnough
                }), new CallbackTask(() => {
                    if (![MoveResult.Success, MoveResult.CloseEnough, MoveResult.Cancel]
                        .includes(unit.moveTrait.lastMoveResult)) {
                        this.children.push(new WaitMinutesTask(5 / 60));
                    }
                }));
                return false;
            }
            this.target = unit.tile;
            harvester.lastOreSite = this.target;
            harvester.status = HarvesterStatus.Harvesting;
            this.forceMoveTried = false;
        }
        if (harvester.status !== HarvesterStatus.Harvesting) {
            return false;
        }
        if (harvester.isFull()) {
            this.returnOreIfPossible(unit,true,completedCountdown);
            return true;
        }
        const tiberiumOverlay = this.game.map
            .getObjectsOnTile(unit.tile)
            .find((obj: any) => obj.isOverlay() && obj.isTiberium());
        if (!tiberiumOverlay) {
            const hasNearbyOre = this.findClosestReachableOreSite(unit, harvester.lastOreSite ?? unit.tile, false);
            if (hasNearbyOre || harvester.isEmpty()) {
                harvester.status = HarvesterStatus.MovingToOreSite;
                return this.onTick(unit);
            }
            else {
                this.returnOreIfPossible(unit);
                return true;
            }
        }
        const tiberiumTrait = tiberiumOverlay.traits.get(TiberiumTrait);
        const bailsBefore=tiberiumTrait.getBailCount(),collectedType = tiberiumTrait.collectBail();
        if(unit.harvesterTrait.getPaidOrdinaryOrigin?.()){
            if(!this.paidOrdinaryInvalid&&collectedType===TiberiumType.Ore&&harvester.gems===0&&
                harvester.ore===this.paidOrdinaryBails&&tiberiumTrait.getBailCount()===bailsBefore-1&&
                (this.paidOrdinaryOreId===undefined||this.paidOrdinaryOreId===tiberiumOverlay.id)&&
                (this.paidOrdinaryInitialBails===undefined||this.paidOrdinaryInitialBails-this.paidOrdinaryBails===bailsBefore)){
                this.paidOrdinaryOreId=tiberiumOverlay.id;this.paidOrdinaryInitialBails??=bailsBefore;this.paidOrdinaryBails++;
            }else this.paidOrdinaryInvalid=true;
        }
        if (!tiberiumTrait.getBailCount()) {
            this.game.unspawnObject(tiberiumOverlay);
        }
        if (collectedType !== undefined) {
            if (collectedType === TiberiumType.Ore) {
                harvester.ore++;
            }
            else if (collectedType === TiberiumType.Gems) {
                harvester.gems++;
            }
            else {
                throw new Error("Unsupported tiberium type " + collectedType);
            }
        }
        const hasRefinery = [...unit.owner.buildings].some((building: any) => building.rules.refinery);
        if (!hasRefinery && !this.explicitOrder && !canAresHarvestWithoutRefinery(unit)) {
            return true;
        }
        const child=new WaitMinutesTask(1 / 60);
        this.children.push(child);
        this.paidGatherCountdown=mintPaidGatherCountdown(this.game,unit,this.initialPaidGatherSource,this.initialPaidGatherStartedTick,
            this.target,tiberiumOverlay,bailsBefore,collectedType,{invalid:this.paidOrdinaryInvalid,oreId:this.paidOrdinaryOreId,
                initialBails:this.paidOrdinaryInitialBails,bails:this.paidOrdinaryBails},child);
        return false;
    }
    private findClosestReachableOreSite(unit: any, startTile: any, farScan: boolean, checkObstacles: boolean = false): any {
        const canFly = unit.rules.movementZone === MovementZone.Fly;
        const speedType = unit.rules.speedType;
        const isInfantry = unit.isInfantry();
        const islandMap = !canFly &&
            this.game.map.terrain.getPassableSpeed(unit.tile, speedType, isInfantry, unit.onBridge)
            ? this.game.map.terrain.getIslandIdMap(speedType, isInfantry)
            : undefined;
        const unitIslandId = islandMap?.get(unit.tile, unit.onBridge);
        const isValidTile = (tile: any): boolean => {
            return tile.landType === LandType.Tiberium &&
                islandMap?.get(tile, false) === unitIslandId &&
                (!checkObstacles || canFly ||
                    !this.game.map.terrain.findObstacles({ tile, onBridge: undefined }, unit).length);
        };
        if (isValidTile(startTile)) {
            return startTile;
        }
        let startRadius = 1;
        if (!farScan) {
            const nearbyFinder = new RadialTileFinder(this.game.map.tiles, this.game.map.mapBounds, startTile, { width: 1, height: 1 }, startRadius, startRadius, isValidTile);
            const nearbyTiles: any[] = [];
            let tile;
            while ((tile = nearbyFinder.getNextTile())) {
                nearbyTiles.push(tile);
            }
            if (nearbyTiles.length) {
                const tilesWithOre = nearbyTiles.map(tile => {
                    const ore = this.game.map
                        .getObjectsOnTile(tile)
                        .find((obj: any) => obj.isOverlay() && obj.isTiberium());
                    if (!ore) {
                        throw new Error(`Ore should exist on tile ${tile.rx},${tile.ry} b/c of landType`);
                    }
                    return { tile, ore };
                });
                tilesWithOre.sort((a, b) => {
                    const valueDiff = b.ore.value - a.ore.value;
                    const priorityA = PRIORITY_MATRIX[1 + a.tile.ry - startTile.ry][1 + a.tile.rx - startTile.rx];
                    const priorityB = PRIORITY_MATRIX[1 + b.tile.ry - startTile.ry][1 + b.tile.rx - startTile.rx];
                    return 1000 * valueDiff + (priorityB - priorityA);
                });
                return tilesWithOre[0].tile;
            }
            startRadius = 2;
        }
        const maxRadius = this.resolveScanRadius(unit, farScan);
        // Antares `Harvester.ScanCorrection` corrects the scan distance by an
        // authored amount of leptons. The correction is expressed in cells,
        // like the scan distances it corrects.
        const correction = this.resolveScanCorrection(unit);
        const correctedRadius = correction === 0
            ? maxRadius
            : Math.max(0, maxRadius + Math.trunc(correction));
        const finder = new RadialTileFinder(this.game.map.tiles, this.game.map.mapBounds, startTile, { width: 1, height: 1 }, startRadius, correctedRadius, isValidTile);
        return finder.getNextTile();
    }    /**
     * The scan radius for the harvesting unit.
     *
     * Ares' `Harvester.LongScan` and `Harvester.ShortScan` override the
     * global scan distances for one type; without them the global `[AI]`
     * distances apply, which is the behaviour vanilla ships.
     */
    private resolveScanRadius(unit: any, farScan: boolean): number {
        const override = farScan
            ? unit?.rules?.aresAntaresType?.harvester?.longScan
            : unit?.rules?.aresAntaresType?.harvester?.shortScan;
        if (typeof override === "number" && Number.isFinite(override)) {
            return override;
        }
        return farScan ? this.scanFarRadius : this.scanNearRadius;
    }
    /**
     * Antares `Harvester.ScanCorrection`.
     *
     * Ares corrects the ore scan distance of one harvester type by an
     * authored amount of leptons. The correction is applied to the resolved
     * scan radius, so it composes with the global and per-type scan
     * distances.
     */
    private resolveScanCorrection(unit: any): number {
        const correction = unit?.rules?.aresHarvesterExtension?.scanCorrection;
        if (typeof correction === "number" && Number.isFinite(correction)) {
            return correction;
        }
        return 0;
    }
    private getRefineryOnTile(tile: any): any {
        return this.game.map
            .getObjectsOnTile(tile)
            .find((obj: any) => obj.isBuilding() && obj.rules.refinery);
    }
    private returnOreIfPossible(unit: any,full=false,completedCountdown?:PaidGatherCollectionBinding): void {
        if (unit.unitOrderTrait.getTasks().length === 1) {
            const origin=full&&!this.explicitOrder&&!this.forceMoveTried&&this.target===unit.tile&&!this.paidOrdinaryInvalid&&
                this.paidOrdinaryBails===unit.harvesterTrait.ore&&this.paidOrdinaryOreId!==undefined&&this.paidOrdinaryInitialBails!==undefined
                ?capturePaidHarvestReturnOrigin(this.game,unit,this.target,this.paidOrdinaryOreId,this.paidOrdinaryInitialBails-this.paidOrdinaryBails):undefined;
            const first=unit.unitOrderTrait.isIsolatedTask(this)
                ?firstPaidGatherReturnBinding(this.game,unit,completedCountdown,origin):undefined;
            unit.unitOrderTrait.addTask(origin?ReturnOreTask.forOrdinaryPaidFullHarvest(this.game,unit,origin,first):new ReturnOreTask(this.game));
        }
    }
    getTargetLinesConfig(unit: any): any {
        return {
            pathNodes: this.initialTarget
                ? [{ tile: this.initialTarget, onBridge: undefined }]
                : []
        };
    }
}

registerTaskStateFactory(ORDINARY_PAID_ORE_GATHER_TASK,(payload,context)=>GatherOreTask.fromOrdinaryPaidGather(payload,context));
registerTaskStateFactory(ORDINARY_PAID_ORE_GATHER_CHILD,(payload,context)=>{
    const actor=context.gameObject,parent=(context.checkpointOrders as any)?.tasks?.[0],live=validateOrdinaryGatherParent(parent,context,actor);
    const binding=getPaidGatherChildBinding(live.children[0]);
    if(live.constructor!==GatherOreTask||parent.children[0]!==payload||!binding)
        throw Error("Invalid ordinary paid initial ore gathering countdown identity");
    // Midpoint of the constructor's integer floor interval makes the exact
    // residual robust to floating point roundoff without adding any tick.
    const child=new WaitMinutesTask((payload.ticks+0.5)/(GameSpeed.BASE_TICKS_PER_SECOND*60));
    if(child.getDeterministicState().ticks!==payload.ticks)throw Error("Invalid ordinary paid initial ore gathering countdown ticks");
    bindPaidGatherChild(child,binding);
    return child;
});
