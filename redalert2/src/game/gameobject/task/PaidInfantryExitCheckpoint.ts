import {QueueStatus} from "@/game/player/production/ProductionQueue";
import {TaskStatus} from "./system/TaskStatus";
import {ZoneType} from "../unit/ZoneType";
import {BuildStatus} from "../Building";
import {FactoryType} from "@/game/rules/TechnoRules";
import {ObjectType} from "@/engine/type/ObjectType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import {MoveState,CollisionState} from "../trait/MoveTrait";
import type {TaskStateContext} from "./TaskStateRegistry";

import {PAID_INFANTRY_EXIT_TASK} from "./PaidInfantryExitType";
export {PAID_INFANTRY_EXIT_TASK} from "./PaidInfantryExitType";

export function capturePaidInfantryExitIdentity(game:any,actor:any,host:any,price:number|undefined):Record<string,unknown>|undefined{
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
        actor.tile!==host.tile||!ground(host.tile))return undefined;
    const delivery=host.factoryTrait.capturePaidInfantryExitDelivery?.(host,actor,game),rally=host.rallyTrait?.getRallyPoint();
    const production=actor.owner.production,queue=production?.getQueueForFactory(FactoryType.InfantryType);
    // The original fully-paid sole ticket has already left the queue. A
    // later queued ticket, clone vat, routed/custom/specialized factory or
    // any other ground object on the exit path stays outside this contract.
    if(!delivery||!ground(rally)||rally===host.tile||Math.abs(rally.rx-host.tile.rx)+Math.abs(rally.ry-host.tile.ry)!==1||
        !queue||queue.currentSize!==0||queue.status!==QueueStatus.Idle||production.getPrimaryFactory(FactoryType.InfantryType)!==host||
        production.usesAresFactoryRouting?.(actor.rules)||
        actor.owner.getOwnedObjects(true).some((o:any)=>o.factoryTrait?.isCloningVats)||
        !game.map.tileOccupation.getGroundObjectsOnTile(host.tile).every((o:any)=>o===host||o===actor)||
        game.map.tileOccupation.getGroundObjectsOnTile(rally).some((o:any)=>o!==actor))return undefined;
    const built=actor.owner.getUnitsBuilt(ObjectType.Infantry),credits=actor.owner.credits;
    if(!Number.isSafeInteger(built)||built<=0||!Number.isSafeInteger(credits)||credits<0)return undefined;
    return {actor:actor.id,host:host.id,price,delivery,built,credits,queue:queue.captureState()};
}

export function supportedPaidInfantryExitPath(state:any,actor:any,host:any):boolean{
    const opt=state?.options,move=actor.moveTrait.captureState(),rally=host.rallyTrait.getRallyPoint();
    const sameCell=(c:any)=>c?.rx===rally.rx&&c?.ry===rally.ry;
    if(state?.type!==PAID_INFANTRY_EXIT_TASK||state.version!==1||state.actor!==actor.id||state.host!==host.id||
        state.cancellable!==false||state.blocking!==true||state.waitingForChildrenToFinish!==false||
        state.preventOpportunityFire!==true||state.preventLanding!==true||state.isAttackMove!==false||
        state.toBridge!==false||!sameCell(state.targetTile)||!Array.isArray(state.children)||state.children.length||
        !opt||opt.closeEnoughTiles!==0||opt.allowOutOfBoundsTarget!==false||opt.forceMove!==false||opt.strictCloseEnough!==true||
        opt.forceWaitOnPathBlocked!==false||opt.targetOffset!==undefined||opt.maxExpandedPathNodes!==null||opt.stopOnBlockerId!==null||
        !Array.isArray(opt.ignoredBlockerIds)||opt.ignoredBlockerIds.length!==1||opt.ignoredBlockerIds[0]!==host.id||
        !Array.isArray(opt.pathFinderIgnoredBlockerIds)||opt.pathFinderIgnoredBlockerIds.length||
        !Array.isArray(state.blockedPathNodes)||state.blockedPathNodes.length||!Array.isArray(state.unreachableTargets)||state.unreachableTargets.length||
        [state.needsPathUpdate,state.targetChangeRequested,state.allObstaclesAreBlockers,state.pushTried,state.cancelProcessed,state.cancelRepositionPending].some(x=>x!==false)||
        state.inPlanningForTicks!==null||!Array.isArray(state.path)||!Array.isArray(state.pathOnBridge)||
        state.pathOnBridge.length!==state.path.length||state.pathOnBridge.some((o:any)=>o!==false)||
        move.disabled!==false||move.collisionState!==CollisionState.Resolved)return false;
    if(state.status===TaskStatus.NotStarted){
        return !state.plainMoveState&&!state.path.length&&state.targetOffset===null&&
            state.destinationLeptons?.x===0&&state.destinationLeptons?.y===0&&state.currentWaypointLeptons?.x===0&&state.currentWaypointLeptons?.y===0&&
            state.targetLinesConfig?.isRecalc===false&&state.targetLinesConfig.pathNodes?.length===0&&
            move.moveState===MoveState.Idle&&move.locomotorKind===null&&!move.currentWaypoint&&move.reservedPathNodes.length===0;
    }
    const plain=state.plainMoveState,binding=plain?.binding,safeLayer=(v:any)=>["unset","absent","null",false].includes(v);
    return state.status===TaskStatus.Running&&move.moveState===MoveState.Moving&&move.locomotorKind==="foot"&&
        state.path.length===1&&sameCell(state.path[0])&&plain?.version===1&&plain.actor===actor.id&&plain.useChildTargetLines===false&&
        binding?.hasPath===true&&binding.hasPreviewPlan===false&&binding.waypointIndex===0&&
        Array.isArray(binding.layers)&&binding.layers.length===1&&binding.layers.every(safeLayer)&&
        Array.isArray(binding.reservedIndices)&&binding.reservedIndices.every((v:any)=>v===0)&&
        Array.isArray(plain.lineLayers)&&plain.lineLayers.every(safeLayer)&&Array.isArray(plain.blockedLayers)&&!plain.blockedLayers.length&&
        Number.isFinite(state.targetOffset?.x)&&Number.isFinite(state.targetOffset?.y);
}

export function validatePaidInfantryExit(payload:any,context:TaskStateContext,actor:any,host:any):void{
    const order=context.checkpointOrders as any,identity=capturePaidInfantryExitIdentity(context.game,actor,host,payload?.price);
    const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
    if(!identity||!same(identity.delivery,payload?.delivery)||!same(identity.queue,payload?.queue)||
        identity.built!==payload?.built||identity.credits!==payload?.credits||
        order?.version!==2||!Array.isArray(order.orders)||order.orders.length||!Array.isArray(order.tasks)||order.tasks.length!==1||
        order.tasks[0]!==payload||order.waypointPath!==null||order.currentWaypointIndex!==null||
        !supportedPaidInfantryExitPath(payload,actor,host))throw Error("Invalid paid infantry factory exit checkpoint");
}
