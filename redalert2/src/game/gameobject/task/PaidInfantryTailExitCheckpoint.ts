import {QueueStatus} from "@/game/player/production/ProductionQueue";
import {TaskStatus} from "./system/TaskStatus";
import {ZoneType} from "../unit/ZoneType";
import {BuildStatus} from "../Building";
import {FactoryType} from "@/game/rules/TechnoRules";
import {ObjectType} from "@/engine/type/ObjectType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import type {TaskStateContext} from "./TaskStateRegistry";
import {PAID_INFANTRY_TAIL_EXIT_TASK} from "./PaidInfantryTailExitType";
import {PAID_INFANTRY_EXIT_TASK} from "./PaidInfantryExitType";
import {supportedPaidInfantryExitPath} from "./PaidInfantryExitCheckpoint";

export interface PaidInfantryTailReleaseReceipt{
    readonly version:1;
    readonly factory:number;
    readonly member:number;
    readonly price:number;
    /** The actual factory release tick, before its member pointer cleared. */
    readonly tick:number;
    readonly rally:{readonly rx:number;readonly ry:number};
}
export function capturePaidInfantryTailIdentity(game:any,actor:any,host:any,price:number|undefined,receipt:PaidInfantryTailReleaseReceipt|undefined):Record<string,unknown>|undefined{
    const real=(o:any)=>Number.isSafeInteger(o?.id)&&o.id>=0&&o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&!o.limboData&&
        game?.world?.hasObjectId(o.id)&&game.world.getObjectById(o.id)===o&&o.owner?.getOwnedObjects?.(true)?.includes(o);
    const ground=(tile:any)=>!!tile&&game.map.tiles.getByMapCoords(tile.rx,tile.ry)===tile&&
        game.map.mapBounds.isWithinBounds(tile)&&!game.map.tileOccupation.getBridgeOnTile(tile)&&game.map.getTileZone(tile)===ZoneType.Ground;
    if(!real(actor)||!real(host)||actor===host||actor.owner!==host.owner||actor.owner.isNeutral||actor.owner.isAi||actor.owner.isObserver||
        price===undefined||!Number.isSafeInteger(price)||price<=0||actor.purchaseValue!==price||
        !actor.isInfantry?.()||actor.zone!==ZoneType.Ground||actor.onBridge||actor.rules?.locomotor!==LocomotorType.Infantry||
        actor.rules?.movementZone!==MovementZone.Infantry||actor.rules.speedType!==SpeedType.Foot||actor.rules.consideredAircraft||
        actor.moveTrait?.isDisabled?.()||actor.mindControllableTrait?.isActive?.()||actor.mindControllerTrait?.isActive?.()||
        !host.isBuilding?.()||host.buildStatus!==BuildStatus.Ready||host.warpedOutTrait?.isActive?.()||host.rules.deployTime||
        !host.unitOrderTrait?.isIdle?.()||host.healthTrait?.health!==100||actor.healthTrait?.health!==100||
        host.factoryTrait?.type!==FactoryType.InfantryType||host.rules.cloning||host.getFoundation().width!==1||host.getFoundation().height!==1||
        actor.tile===host.tile||!ground(host.tile))return undefined;
    const rally=host.rallyTrait?.getRallyPoint(),production=actor.owner.production,queue=production?.getQueueForFactory(FactoryType.InfantryType);
    if(actor.tile!==rally||!ground(rally)||Math.abs(rally.rx-host.tile.rx)+Math.abs(rally.ry-host.tile.ry)!==1||
        !queue||queue.currentSize!==0||queue.status!==QueueStatus.Idle||production.getPrimaryFactory(FactoryType.InfantryType)!==host||
        production.usesAresFactoryRouting?.(actor.rules)||actor.owner.getOwnedObjects(true).some((o:any)=>o.factoryTrait?.isCloningVats))return undefined;
    const source=game.map.tileOccupation.getGroundObjectsOnTile(host.tile),target=game.map.tileOccupation.getGroundObjectsOnTile(rally);
    if(source.length!==1||source[0]!==host||target.length!==1||target[0]!==actor)return undefined;
    const phase=receipt===undefined?"held-outside":"released-idle";
    const delivery=receipt===undefined?host.factoryTrait.captureHeldPaidInfantryTail?.(host,actor,game):
        host.factoryTrait.captureReleasedPaidInfantryTail?.(host,actor,game);
    if(!delivery)return undefined;
    if(receipt!==undefined&&(receipt.version!==1||receipt.factory!==host.id||receipt.member!==actor.id||receipt.price!==price||
        !Number.isSafeInteger(receipt.tick)||receipt.tick<0||receipt.tick>=game.currentTick||
        receipt.rally?.rx!==rally.rx||receipt.rally?.ry!==rally.ry))return undefined;
    const built=actor.owner.getUnitsBuilt(ObjectType.Infantry),credits=actor.owner.credits;
    if(!Number.isSafeInteger(built)||built<=0||!Number.isSafeInteger(credits)||credits<0)return undefined;
    return {actor:actor.id,host:host.id,price,phase,delivery,releaseReceipt:receipt??null,built,credits,queue:queue.captureState()};
}
export function supportedPaidInfantryTailPath(state:any,actor:any,host:any):boolean{
    if(state?.type!==PAID_INFANTRY_TAIL_EXIT_TASK||state.version!==1||state.status!==TaskStatus.Running||
        !supportedPaidInfantryExitPath({...state,type:PAID_INFANTRY_EXIT_TASK},actor,host))return false;
    const move=actor.moveTrait.captureState(),binding=state.plainMoveState?.binding,rally=host.rallyTrait.getRallyPoint(),
        locomotion=move.locomotorState as any;
    // On these actual post-footprint frames the same waypoint remains
    // bound while its reservation is gone. This includes the last genuine
    // end-pause frame with zero velocity, not a completed/idle task.
    return actor.tile===rally&&move.reservedPathNodes.length===0&&move.pathIdentity?.waypointReservationIndex===-1&&
        binding?.waypointIndex===0&&binding.reservedIndices?.length===0&&
        move.currentWaypoint?.rx===rally.rx&&move.currentWaypoint?.ry===rally.ry&&
        locomotion&&Number.isFinite(locomotion.distanceToWaypoint?.x)&&Number.isFinite(locomotion.distanceToWaypoint?.y)&&
        [0,1].includes(locomotion.endPauseFrames);
}
export function validatePaidInfantryTail(payload:any,context:TaskStateContext,actor:any,host:any):void{
    const order=context.checkpointOrders as any,identity=capturePaidInfantryTailIdentity(context.game,actor,host,payload?.price,
        payload?.releaseReceipt===null?undefined:payload?.releaseReceipt);
    const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
    if(!identity||identity.phase!==payload?.phase||!same(identity.releaseReceipt,payload?.releaseReceipt)||
        !same(identity.delivery,payload?.delivery)||!same(identity.queue,payload?.queue)||
        identity.built!==payload?.built||identity.credits!==payload?.credits||
        order?.version!==2||!Array.isArray(order.orders)||order.orders.length||!Array.isArray(order.tasks)||order.tasks.length!==1||
        order.tasks[0]!==payload||order.waypointPath!==null||order.currentWaypointIndex!==null||
        !supportedPaidInfantryTailPath(payload,actor,host))throw Error("Invalid paid infantry tail checkpoint");
}
