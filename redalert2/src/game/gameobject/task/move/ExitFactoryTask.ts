import {PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK} from "../PaidInfantryAdjacentTailExitType";
import {captureAdjacentInfantryRelease,captureAdjacentInfantryTailIdentity,supportedAdjacentInfantryTailPath,validateAdjacentInfantryTail,type PaidInfantryAdjacentTailReleaseReceipt} from "../PaidInfantryAdjacentTailExitCheckpoint";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {PAID_VEHICLE_TAIL_EXIT_TASK} from "../PaidVehicleTailExitType";
import {capturePaidVehicleTailIdentity,validatePaidVehicleTail,type PaidVehicleTailReleaseReceipt} from "../PaidVehicleTailExitCheckpoint";
import {PAID_INFANTRY_TAIL_EXIT_TASK} from "../PaidInfantryTailExitType";
import {capturePaidInfantryTailIdentity,supportedPaidInfantryTailPath,validatePaidInfantryTail,type PaidInfantryTailReleaseReceipt} from "../PaidInfantryTailExitCheckpoint";
import {PAID_VEHICLE_EXIT_TASK} from "../PaidVehicleExitType";
import {capturePaidVehicleExitIdentity,supportedPaidVehicleExitPath,supportedPaidVehicleTailPath,validatePaidVehicleExit} from "../PaidVehicleExitCheckpoint";
import {PAID_INFANTRY_EXIT_TASK} from "../PaidInfantryExitType";
import {capturePaidInfantryExitIdentity,supportedPaidInfantryExitPath,validatePaidInfantryExit} from "../PaidInfantryExitCheckpoint";
import {registerTaskStateFactory,type TaskStateContext} from "../TaskStateRegistry";
import {TaskStatus} from "../system/TaskStatus";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { MoveState, MoveResult } from "@/game/gameobject/trait/MoveTrait";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { FactoryType } from "@/game/rules/TechnoRules";
import { ScatterTask } from "@/game/gameobject/task/ScatterTask";
import { AttackTask } from "@/game/gameobject/task/AttackTask";
import { AttackMoveTargetTask } from "@/game/gameobject/task/move/AttackMoveTargetTask";
import { AttackMoveTask } from "@/game/gameobject/task/move/AttackMoveTask";
export class ExitFactoryTask extends MoveTask {
    private factory: any;
    private rallyPoint: any;
    private rampBlockersPushed: boolean = false;
    private checkRampTiles?: any[];
    private paidVehicleRampWasEmpty=false;
    private paidVehicleTailRelease?:PaidVehicleTailReleaseReceipt;
    private paidInfantryTailRelease?:PaidInfantryTailReleaseReceipt;
    private paidInfantryAdjacentTailRelease?:PaidInfantryAdjacentTailReleaseReceipt;
    constructor(game: any, factory: any, targetTile: any, rallyPoint: any,private readonly paidActor?:any,private readonly paidPrice?:number,private readonly paidVehicle=false) {
        super(game, targetTile, false, {
            ignoredBlockers: [factory],
            closeEnoughTiles: 0,
            strictCloseEnough: true,
            forceWaitOnPathBlocked: factory.factoryTrait?.type !== FactoryType.InfantryType,
        });
        this.factory = factory;
        this.rallyPoint = rallyPoint;
        this.preventOpportunityFire = true;
        this.cancellable = false;
    }
    /** The campaign controller observes this concrete unmarked AI exit,
     * independently of the deliberately human-only paid snapshot codec. */
    matchesCampaignVehicleFirstExit(world:any,host:any,internal:any,node:any):boolean{
        return this.constructor===ExitFactoryTask&&this.game===world&&this.factory===host&&this.targetTile===internal&&
            this.rallyPoint===node&&!this.paidActor&&!this.paidVehicle&&!this.cancellable&&
            (this.status===TaskStatus.NotStarted||this.status===TaskStatus.Running)&&!this.rampBlockersPushed;
    }
    /** Observe the same normal task's actual internal or outside phase.
     * The ordinary task itself changes target/cancellability at the real
     * ramp clearance. This does not construct, retarget or restore a task. */
    campaignVehicleExitLeg(world:any,host:any,internal:any,rally:any):"internal"|"outer"|undefined{
        if(this.constructor!==ExitFactoryTask||this.game!==world||this.factory!==host||this.paidActor||this.paidVehicle||
            (this.status!==TaskStatus.NotStarted&&this.status!==TaskStatus.Running))return undefined;
        if(internal===rally)return this.targetTile===rally&&!this.rallyPoint&&!this.cancellable?"outer":undefined;
        if(this.rallyPoint?.tile!==rally||this.rallyPoint.onBridge)return undefined;
        if(this.targetTile===internal&&!this.cancellable)return "internal";
        if(this.targetTile===rally&&this.cancellable)return "outer";
        return undefined;
    }
    /** Mixed campaign pair only: observe the same actual ordinary unmarked
     * second-category exit after normal task completion. It does not obtain
     * player-paid snapshot provenance or construct/retry any movement. */
    matchesCampaignVehicleExitSettlement(world:any,host:any,internal:any,rally:any,actor:any,outerObserved:boolean):boolean{
        return this.constructor===ExitFactoryTask&&this.game===world&&this.factory===host&&
            host.factoryTrait?.type===FactoryType.UnitType&&!this.paidActor&&!this.paidVehicle&&
            this.status===TaskStatus.Finished&&outerObserved&&this.targetTile===rally&&
            (internal===rally?!this.rallyPoint&&!this.cancellable:this.rallyPoint?.tile===rally&&!this.rallyPoint.onBridge&&this.cancellable)&&
            !this.toBridge&&actor.isVehicle()&&actor.unitOrderTrait.isIdle()&&actor.zone===ZoneType.Ground&&!actor.onBridge&&
            actor.moveTrait.captureState().lastMoveResult===MoveResult.Success&&actor.tile===rally&&
            world.map.tiles.getByMapCoords(rally.rx,rally.ry)===rally&&world.map.isWithinBounds(rally)&&
            world.map.getTileZone(rally)===ZoneType.Ground&&!world.map.tileOccupation.getBridgeOnTile(rally)&&
            world.map.terrain.getPassableSpeed(rally,actor.rules.speedType,false,false)>0&&this.canStopAtTile(actor,rally,false);
    }
    /** Read-only identity of the actual marked paid AI infantry delivery.
     * For a second member, its actual first-delivery resolver chose the
     * captured point and same outside node. No retarget/retry is admitted. */
    private hasCampaignInfantryExitIdentity(world:any,host:any,point:any,node:any,actor:any):boolean{
        return this.constructor===ExitFactoryTask&&this.game===world&&this.factory===host&&
            host.factoryTrait?.type===FactoryType.InfantryType&&this.paidActor===actor&&
            this.paidPrice===actor.purchaseValue&&Number.isSafeInteger(this.paidPrice)&&this.paidPrice!>0&&!this.paidVehicle&&
            this.rallyPoint===node&&(!node||node.tile===point&&!node.onBridge)&&
            (!!node||!this.cancellable)&&!this.toBridge&&!this.checkRampTiles&&!this.rampBlockersPushed&&this.targetTile===point;
    }
    matchesCampaignInfantryFirstExit(world:any,host:any,point:any,node:any,actor:any):boolean{
        return this.hasCampaignInfantryExitIdentity(world,host,point,node,actor)&&!this.cancellable&&this.status===TaskStatus.NotStarted;
    }
    matchesCampaignInfantryExitProgress(world:any,host:any,point:any,node:any,actor:any):boolean{
        return this.hasCampaignInfantryExitIdentity(world,host,point,node,actor)&&
            (this.status===TaskStatus.NotStarted||this.status===TaskStatus.Running);
    }
    matchesCampaignInfantryExitSettlement(world:any,host:any,point:any,node:any,actor:any):boolean{
        const tile=actor.tile;
        return this.hasCampaignInfantryExitIdentity(world,host,point,node,actor)&&this.status===TaskStatus.Finished&&
            (!node||this.cancellable)&&actor.isInfantry()&&actor.unitOrderTrait.isIdle()&&actor.zone===ZoneType.Ground&&!actor.onBridge&&
            actor.moveTrait.captureState().lastMoveResult===MoveResult.Success&&
            tile===point&&world.map.tiles.getByMapCoords(tile.rx,tile.ry)===tile&&world.map.isWithinBounds(tile)&&
            world.map.getTileZone(tile)===ZoneType.Ground&&!world.map.tileOccupation.getBridgeOnTile(tile)&&
            world.map.terrain.getPassableSpeed(tile,actor.rules.speedType,true,false)>0&&this.canStopAtTile(actor,tile,false);
    }
    static forPaidInfantryDelivery(game:any,factory:any,targetTile:any,rallyPoint:any,actor:any,price:number):ExitFactoryTask{
        return new ExitFactoryTask(game,factory,targetTile,rallyPoint,actor,price);
    }
    static forPaidVehicleDelivery(game:any,factory:any,targetTile:any,rallyPoint:any,actor:any,price:number):ExitFactoryTask{
        return new ExitFactoryTask(game,factory,targetTile,rallyPoint,actor,price,true);
    }
    /** The authentic marked paid vehicle exit remains fail-closed when it
     * has not cleared its ramp check or is otherwise unqualified.
     * Unmarked retry/free/other tasks do not acquire this provenance. */
    isUnsupportedPaidVehicleExit():boolean{
        return this.constructor===ExitFactoryTask&&this.paidVehicle===true&&!!this.paidActor?.isVehicle?.()&&
            this.paidActor.isSpawned&&!this.capturePaidVehicleExitCheckpoint()&&!this.capturePaidVehicleTailCheckpoint();
    }
    capturePaidVehicleExitCheckpoint():Record<string,unknown>|undefined{
        const actor=this.paidActor,host=this.factory;
        if(this.constructor!==ExitFactoryTask||!this.paidVehicle||this.paidVehicleTailRelease!==undefined||!actor?.unitOrderTrait?.isIsolatedTask?.(this)||
            this.status!==TaskStatus.Running||this.rallyPoint!==undefined||this.checkRampTiles!==undefined||
            this.rampBlockersPushed!==true||this.paidVehicleRampWasEmpty!==true)return undefined;
        const identity=capturePaidVehicleExitIdentity(this.game,actor,host,this.paidPrice);
        if(!identity)return undefined;
        const path=this.captureBoundOrdinaryPath(super.getDeterministicState(),actor);
        if(path.plainMoveState===undefined)return undefined;
        const state={...path,type:PAID_VEHICLE_EXIT_TASK,version:1,...identity,
            rampWasEmpty:true,rampBlockersPushed:true,checkRampTiles:null};
        return supportedPaidVehicleExitPath(state,actor,host)?state:undefined;
    }
    static fromPaidVehicleExit(payload:any,context:TaskStateContext):ExitFactoryTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host);
        if(!host||context.resolveObjectById?.(payload?.actor)!==actor)throw Error("Invalid paid vehicle exit actor or host");
        validatePaidVehicleExit(payload,context,actor,host);
        const target=context.resolveTile?.(payload.targetTile.rx,payload.targetTile.ry);
        const task=ExitFactoryTask.forPaidVehicleDelivery(context.game,host,target,undefined,actor,payload.price);
        // The actual empty first ramp pass already completed in the action
        // replay. Do not re-run its scatter or construct a new route.
        task.paidVehicleRampWasEmpty=true;task.rampBlockersPushed=true;
        const movement={...payload,type:"move"};
        task.restoreDeterministicState(movement,context);
        task.restorePlainCheckpoint(movement,context);
        return task;
    }
    capturePaidVehicleTailCheckpoint():Record<string,unknown>|undefined{
        const actor=this.paidActor,host=this.factory;
        if(!this.paidVehicle||this.constructor!==ExitFactoryTask||!actor?.unitOrderTrait?.isIsolatedTask?.(this)||
            this.status!==TaskStatus.Running||this.rallyPoint!==undefined||this.checkRampTiles!==undefined||this.rampBlockersPushed!==true||this.paidVehicleRampWasEmpty!==true)return undefined;
        const identity=capturePaidVehicleTailIdentity(this.game,actor,host,this.paidPrice,this.paidVehicleTailRelease);
        if(!identity)return undefined;
        const path=this.captureBoundOrdinaryPath(super.getDeterministicState(),actor);
        if(path.plainMoveState===undefined)return undefined;
        const state={...path,type:PAID_VEHICLE_TAIL_EXIT_TASK,version:1,...identity,
            rampWasEmpty:true,rampBlockersPushed:true,checkRampTiles:null};
        return supportedPaidVehicleTailPath(state,actor,host)?state:undefined;
    }
    /** Called only at the real FactoryTrait release, *before* its member
     * and deliveryRally clear. Remember provenance in this concrete task. */
    recordPaidVehicleTailRelease(factory:any,actor:any,world:any):void{
        if(this.paidVehicleTailRelease||world!==this.game||factory!==this.factory||actor!==this.paidActor)return;
        const held=this.capturePaidVehicleTailCheckpoint() as any;
        if(held?.phase!=="held-outside"||held.delivery?.member!==actor.id)return;
        this.paidVehicleTailRelease=Object.freeze({version:1,factory:factory.id,member:actor.id,
            price:this.paidPrice!,tick:world.currentTick,rally:Object.freeze({...held.delivery.rally})});
        actor.traits?.find?.(DockableTrait)?.recordOrdinaryPaidDepotDelivery?.(actor,this.paidVehicleTailRelease);
    }
    /** The recorded release belongs to the existing real replay task, not
     * to an independently supplied descriptor. This avoids depending on
     * path aliases which MoveTrait may already have restored. */
    matchesPaidVehicleTailReceipt(actor:any,host:any,price:number,receipt:unknown):boolean{
        return this.constructor===ExitFactoryTask&&this.paidVehicle&&this.paidVehicleRampWasEmpty===true&&this.rampBlockersPushed===true&&this.checkRampTiles===undefined&&this.paidActor===actor&&this.factory===host&&this.paidPrice===price&&
            JSON.stringify(this.paidVehicleTailRelease??null)===JSON.stringify(receipt);
    }
    static fromPaidVehicleTail(payload:any,context:TaskStateContext):ExitFactoryTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host);
        if(!host||context.resolveObjectById?.(payload?.actor)!==actor||
            !actor.unitOrderTrait?.getCurrentTask?.()?.matchesPaidVehicleTailReceipt?.(actor,host,payload.price,payload.releaseReceipt))
            throw Error("Invalid paid vehicle tail actor, host or live receipt");
        validatePaidVehicleTail(payload,context,actor,host);
        const target=context.resolveTile?.(payload.targetTile.rx,payload.targetTile.ry);
        const task=ExitFactoryTask.forPaidVehicleDelivery(context.game,host,target,undefined,actor,payload.price);
        task.paidVehicleRampWasEmpty=true;task.rampBlockersPushed=true;
        if(payload.releaseReceipt)task.paidVehicleTailRelease=Object.freeze({...payload.releaseReceipt,rally:Object.freeze({...payload.releaseReceipt.rally})});
        // Restore only the actor's remaining bound movement. The existing
        // real factory remains Delivering or Idle; no member is reattached.
        const movement={...payload,type:"move"};
        task.restoreDeterministicState(movement,context);
        task.restorePlainCheckpoint(movement,context);
        return task;
    }
    /** The real concrete paid foot tail may be held outside or already
     * released. Any other actual post-clear state still fails closed. */
    isUnsupportedPostClearPaidExit():boolean {
        const actor=this.paidActor,host=this.factory;
        return !!actor?.isInfantry?.()&&actor.isSpawned&&!!host?.factoryTrait&&
            !host.factoryTrait.unitIsInsideFactory(actor,host,this.game)&&!this.capturePaidInfantryTailCheckpoint()&&
            !this.capturePaidInfantryAdjacentTailCheckpoint();
    }
    capturePaidInfantryTailCheckpoint():Record<string,unknown>|undefined{
        const actor=this.paidActor,host=this.factory;
        if(this.paidVehicle||this.constructor!==ExitFactoryTask||!actor?.unitOrderTrait?.isIsolatedTask?.(this)||
            this.status!==TaskStatus.Running||this.rallyPoint!==undefined||this.checkRampTiles!==undefined||this.rampBlockersPushed)return undefined;
        const identity=capturePaidInfantryTailIdentity(this.game,actor,host,this.paidPrice,this.paidInfantryTailRelease);
        if(!identity)return undefined;
        const path=this.captureBoundOrdinaryPath(super.getDeterministicState(),actor);
        if(path.plainMoveState===undefined)return undefined;
        const state={...path,type:PAID_INFANTRY_TAIL_EXIT_TASK,version:1,...identity};
        return supportedPaidInfantryTailPath(state,actor,host)?state:undefined;
    }
    /** Called only at the real FactoryTrait release, *before* its member
     * and deliveryRally clear. Remember provenance in this concrete task. */
    recordPaidInfantryTailRelease(factory:any,actor:any,world:any):void{
        if(this.paidInfantryTailRelease||this.paidInfantryAdjacentTailRelease||world!==this.game||factory!==this.factory||actor!==this.paidActor)return;
        const held=this.capturePaidInfantryTailCheckpoint() as any;
        if(held?.phase==="held-outside"&&held.delivery?.member===actor.id){
            this.paidInfantryTailRelease=Object.freeze({version:1,factory:factory.id,member:actor.id,
                price:this.paidPrice!,tick:world.currentTick,rally:Object.freeze({...held.delivery.rally})});
            return;
        }
        // Separate adjacent proof, only at the same real holder release.
        // Never infer a receipt later from the actor's current destination.
        if(!this.hasAdjacentPaidOrigin(actor,factory,world)||this.cancellable||
            !Array.isArray(this.options?.ignoredBlockers)||this.options!.ignoredBlockers.length!==1||
            this.options!.ignoredBlockers[0]!==factory||this.options!.pathFinderIgnoredBlockers!==undefined||
            Object.prototype.hasOwnProperty.call(this.options,"pathFinderIgnoredBlockers"))return;
        const path=this.captureBoundOrdinaryPath(super.getDeterministicState(),actor);
        this.paidInfantryAdjacentTailRelease=captureAdjacentInfantryRelease(
            world,actor,factory,this.paidPrice,this.targetTile,this.rallyPoint,path);
    }
    /** Original adjacent node never aliases the separately restored move
     * nodes. Keep the exact original replay-derived object, not a copy. */
    private hasAdjacentPaidOrigin(actor:any,host:any,world:any):boolean{
        const n=this.rallyPoint;
        return this.constructor===ExitFactoryTask&&this.game===world&&this.factory===host&&
            this.paidActor===actor&&this.paidPrice===actor?.purchaseValue&&!this.paidVehicle&&
            host.factoryTrait?.type===FactoryType.InfantryType&&
            actor?.unitOrderTrait?.isIsolatedTask?.(this)&&this.status===TaskStatus.Running&&
            this.checkRampTiles===undefined&&!this.rampBlockersPushed&&!this.toBridge&&
            !!n&&n.tile===this.targetTile&&Object.keys(n).sort().join(",")==="onBridge,tile"&&
            Object.prototype.hasOwnProperty.call(n,"onBridge")&&n.onBridge===undefined&&
            this.isIndependentCheckpointNode(n,actor);
    }
    capturePaidInfantryAdjacentTailCheckpoint():Record<string,unknown>|undefined{
        const actor=this.paidActor,host=this.factory,receipt=this.paidInfantryAdjacentTailRelease;
        if(!receipt||!this.hasAdjacentPaidOrigin(actor,host,this.game)||!this.cancellable||
            !this.options||this.options.ignoredBlockers!==undefined||
            !Object.prototype.hasOwnProperty.call(this.options,"ignoredBlockers")||
            this.options.pathFinderIgnoredBlockers!==undefined||
            Object.prototype.hasOwnProperty.call(this.options,"pathFinderIgnoredBlockers"))return undefined;
        const identity=captureAdjacentInfantryTailIdentity(this.game,actor,host,this.paidPrice,this.targetTile,receipt);
        if(!identity)return undefined;
        const path=this.captureBoundOrdinaryPath(super.getDeterministicState(),actor);
        const state={...path,type:PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK,version:1,...identity,
            ignoredBlockersAbsent:true,pathFinderIgnoredBlockersAbsent:true};
        return supportedAdjacentInfantryTailPath(state,actor,host,this.game)?state:undefined;
    }
    static fromPaidInfantryAdjacentTail(payload:any,context:TaskStateContext):ExitFactoryTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host);
        const live=actor?.unitOrderTrait?.getCurrentTask?.();
        if(!host||context.resolveObjectById?.(payload?.actor)!==actor||
            !(live instanceof ExitFactoryTask)||live.constructor!==ExitFactoryTask||
            !live.hasAdjacentPaidOrigin(actor,host,context.game)||!live.paidInfantryAdjacentTailRelease||
            live.paidPrice!==payload.price||
            JSON.stringify(live.paidInfantryAdjacentTailRelease)!==JSON.stringify(payload.releaseReceipt)||
            !live.cancellable||!live.options||live.options.ignoredBlockers!==undefined||
            !Object.prototype.hasOwnProperty.call(live.options,"ignoredBlockers")||
            Object.prototype.hasOwnProperty.call(live.options,"pathFinderIgnoredBlockers"))
            throw Error("Invalid paid infantry adjacent tail live receipt or original node");
        validateAdjacentInfantryTail(payload,context,actor,host);
        const target=context.resolveTile?.(payload.targetTile.rx,payload.targetTile.ry);
        if(target!==live.rallyPoint.tile)throw Error("Invalid paid infantry adjacent tail original target");
        const task=ExitFactoryTask.forPaidInfantryDelivery(context.game,host,target,live.rallyPoint,actor,payload.price);
        task.paidInfantryAdjacentTailRelease=live.paidInfantryAdjacentTailRelease;
        const movement={...payload,type:"move"};
        task.restoreDeterministicState(movement,context);
        // A generic empty array is truthy and would re-run the exit's
        // special retarget branch. Preserve exactly this observed phase.
        task.options!.ignoredBlockers=undefined;
        delete task.options!.pathFinderIgnoredBlockers;
        task.restorePlainCheckpoint(movement,context);
        return task;
    }
    /** The recorded release belongs to the existing real replay task, not
     * to an independently supplied descriptor. This avoids depending on
     * path aliases which MoveTrait may already have restored. */
    matchesPaidInfantryTailReceipt(actor:any,host:any,price:number,receipt:unknown):boolean{
        return this.constructor===ExitFactoryTask&&!this.paidVehicle&&this.paidActor===actor&&this.factory===host&&this.paidPrice===price&&
            JSON.stringify(this.paidInfantryTailRelease??null)===JSON.stringify(receipt);
    }
    static fromPaidInfantryTail(payload:any,context:TaskStateContext):ExitFactoryTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host);
        if(!host||context.resolveObjectById?.(payload?.actor)!==actor||
            !actor.unitOrderTrait?.getCurrentTask?.()?.matchesPaidInfantryTailReceipt?.(actor,host,payload.price,payload.releaseReceipt))
            throw Error("Invalid paid infantry tail actor, host or live receipt");
        validatePaidInfantryTail(payload,context,actor,host);
        const target=context.resolveTile?.(payload.targetTile.rx,payload.targetTile.ry);
        const task=ExitFactoryTask.forPaidInfantryDelivery(context.game,host,target,undefined,actor,payload.price);
        if(payload.releaseReceipt)task.paidInfantryTailRelease=Object.freeze({...payload.releaseReceipt,rally:Object.freeze({...payload.releaseReceipt.rally})});
        // Restore only the actor's remaining bound movement. The existing
        // real factory remains Delivering or Idle; no member is reattached.
        const movement={...payload,type:"move"};
        task.restoreDeterministicState(movement,context);
        task.restorePlainCheckpoint(movement,context);
        return task;
    }
    /** Only the genuine pre-clear paid foot delivery, not a free clone,
     * arbitrary subclass, custom rally, vehicle ramp or retry. */
    capturePaidInfantryExitCheckpoint():Record<string,unknown>|undefined{
        const actor=this.paidActor,host=this.factory;
        if(this.paidVehicle||this.paidInfantryTailRelease!==undefined||this.constructor!==ExitFactoryTask||!actor?.unitOrderTrait?.isIsolatedTask?.(this)||
            this.rallyPoint!==undefined||this.checkRampTiles!==undefined||this.rampBlockersPushed||
            (this.status!==TaskStatus.NotStarted&&this.status!==TaskStatus.Running))return undefined;
        const identity=capturePaidInfantryExitIdentity(this.game,actor,host,this.paidPrice);
        if(!identity)return undefined;
        const base=super.getDeterministicState();
        const path=this.status===TaskStatus.NotStarted?base:this.captureBoundOrdinaryPath(base,actor);
        if(this.status===TaskStatus.Running&&path.plainMoveState===undefined)return undefined;
        const state={...path,type:PAID_INFANTRY_EXIT_TASK,version:1,...identity};
        return supportedPaidInfantryExitPath(state,actor,host)?state:undefined;
    }
    getDeterministicState():Record<string,unknown>{return this.capturePaidInfantryExitCheckpoint()??this.capturePaidInfantryTailCheckpoint()??this.capturePaidInfantryAdjacentTailCheckpoint()??this.capturePaidVehicleExitCheckpoint()??this.capturePaidVehicleTailCheckpoint()??super.getDeterministicState();}
    static fromPaidInfantryExit(payload:any,context:TaskStateContext):ExitFactoryTask{
        const actor=context.gameObject,host=context.resolveObjectById?.(payload?.host);
        if(!host||context.resolveObjectById?.(payload?.actor)!==actor)throw Error("Invalid paid infantry exit actor or host");
        validatePaidInfantryExit(payload,context,actor,host);
        const target=context.resolveTile?.(payload.targetTile.rx,payload.targetTile.ry);
        const task=ExitFactoryTask.forPaidInfantryDelivery(context.game,host,target,undefined,actor,payload.price);
        if(payload.status===TaskStatus.Running){
            const movement={...payload,type:"move"};
            task.restoreDeterministicState(movement,context);
            task.restorePlainCheckpoint(movement,context);
        }
        return task;
    }
    onStart(unit: any): void {
        super.onStart(unit);
        if (this.factory.factoryTrait?.type === FactoryType.UnitType) {
            this.checkRampTiles = this.game.map.tileOccupation
                .calculateTilesForGameObject(this.factory.tile, this.factory)
                .filter(tile => this.game.map.terrain.getPassableSpeed(tile, unit.rules.speedType, unit.isInfantry(), false) > 0);
        }
    }
    canStopAtTile(unit: any, tile: any, onBridge: any): boolean {
        return !this.game.map.tileOccupation.isTileOccupiedBy(tile, this.factory) &&
            super.canStopAtTile(unit, tile, onBridge);
    }
    onTick(unit: any): boolean {
        if (this.checkRampTiles) {
            for (const tile of this.checkRampTiles) {
                for (const obj of this.game.map.tileOccupation.getGroundObjectsOnTile(tile)) {
                    // The exiting unit itself spawns ON the ramp (factory
                    // center) — counting it as a ramp blocker deadlocks the
                    // exit forever: the unit waits for itself to move, the
                    // factory stays Delivering and the whole vehicle queue
                    // freezes at "Ready".
                    if (obj === unit) {
                        continue;
                    }
                    if (obj.isUnit()) {
                        if (this.rampBlockersPushed)
                            return false;
                        const scatterTask = new ScatterTask(this.game, undefined, {
                            excludedTiles: this.checkRampTiles,
                        });
                        scatterTask.setCancellable(false);
                        const currentTask = obj.unitOrderTrait.getCurrentTask();
                        if (currentTask) {
                            if (currentTask.constructor === MoveTask ||
                                currentTask.constructor === AttackTask ||
                                currentTask.constructor === AttackMoveTask ||
                                currentTask.constructor === AttackMoveTargetTask) {
                                const duplicateTask = currentTask.duplicate();
                                currentTask.cancel();
                                obj.unitOrderTrait.addTaskNext(duplicateTask);
                                obj.unitOrderTrait.addTaskNext(scatterTask);
                            }
                        }
                        else {
                            obj.unitOrderTrait.addTask(scatterTask);
                        }
                    }
                }
            }
            if (!this.rampBlockersPushed) {
                // Provenance from the actual first ramp observation, not an
                // inference made later after blockers may already have been
                // scattered. Narrow one-cell fixture has no checked ramp tiles.
                if(this.paidVehicle&&this.checkRampTiles.length===0&&
                    capturePaidVehicleExitIdentity(this.game,this.paidActor,this.factory,this.paidPrice))
                    this.paidVehicleRampWasEmpty=true;
                this.rampBlockersPushed = true;
                return false;
            }
            this.checkRampTiles = undefined;
        }
        if (unit.moveTrait.moveState === MoveState.ReachedNextWaypoint &&
            this.options?.ignoredBlockers &&
            !this.game.map.terrain.isBlockerObject(this.factory, unit.tile, false, unit.rules.speedType, unit.isInfantry())) {
            this.options.ignoredBlockers = undefined;
            this.preventOpportunityFire = false;
            if (this.rallyPoint) {
                this.updateTarget(this.rallyPoint.tile, !!this.rallyPoint.onBridge);
                this.cancellable = true;
                this.options.closeEnoughTiles = this.game.rules.general.closeEnough;
                this.options.strictCloseEnough = false;
                this.options.forceWaitOnPathBlocked = false;
            }
        }
        return super.onTick(unit);
    }
}

registerTaskStateFactory(PAID_INFANTRY_EXIT_TASK,ExitFactoryTask.fromPaidInfantryExit);

registerTaskStateFactory(PAID_VEHICLE_EXIT_TASK,ExitFactoryTask.fromPaidVehicleExit);

registerTaskStateFactory(PAID_INFANTRY_TAIL_EXIT_TASK,ExitFactoryTask.fromPaidInfantryTail);

registerTaskStateFactory(PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK,ExitFactoryTask.fromPaidInfantryAdjacentTail);

registerTaskStateFactory(PAID_VEHICLE_TAIL_EXIT_TASK,ExitFactoryTask.fromPaidVehicleTail);
