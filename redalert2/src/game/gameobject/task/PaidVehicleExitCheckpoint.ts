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
import {PAID_VEHICLE_EXIT_TASK} from "./PaidVehicleExitType";
import {PAID_VEHICLE_TAIL_EXIT_TASK} from "./PaidVehicleTailExitType";
export {PAID_VEHICLE_EXIT_TASK} from "./PaidVehicleExitType";

export function capturePaidVehicleExitIdentity(game:any,actor:any,host:any,price:number|undefined):Record<string,unknown>|undefined{
    const real=(o:any)=>Number.isSafeInteger(o?.id)&&o.id>=0&&o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&!o.limboData&&
        game?.world?.hasObjectId(o.id)&&game.world.getObjectById(o.id)===o&&o.owner?.getOwnedObjects?.(true)?.includes(o);
    const ground=(tile:any)=>!!tile&&game.map.tiles.getByMapCoords(tile.rx,tile.ry)===tile&&
        game.map.mapBounds.isWithinBounds(tile)&&!game.map.tileOccupation.getBridgeOnTile(tile)&&game.map.getTileZone(tile)===ZoneType.Ground;
    if(!real(actor)||!real(host)||actor===host||actor.owner!==host.owner||actor.owner.isNeutral||actor.owner.isAi||actor.owner.isObserver||
        price===undefined||!Number.isSafeInteger(price)||price<=0||actor.purchaseValue!==price||
        !actor.isVehicle?.()||actor.zone!==ZoneType.Ground||actor.onBridge||actor.rules?.locomotor!==LocomotorType.Vehicle||
        actor.rules?.movementZone!==MovementZone.Normal||actor.rules.speedType!==SpeedType.Track||actor.rules.consideredAircraft||
        actor.rules.naval||actor.rules.balloonHover||actor.transportTrait||actor.harvesterTrait||
        actor.moveTrait?.isDisabled?.()||actor.mindControllableTrait?.isActive?.()||actor.mindControllerTrait?.isActive?.()||
        !host.isBuilding?.()||host.buildStatus!==BuildStatus.Ready||host.warpedOutTrait?.isActive?.()||host.rules.deployTime||
        !host.unitOrderTrait?.isIdle?.()||host.healthTrait?.health!==100||actor.healthTrait?.health!==100||
        host.factoryTrait?.type!==FactoryType.UnitType||host.rules.cloning||host.getFoundation().width!==1||host.getFoundation().height!==1||
        actor.tile!==host.tile||!ground(host.tile))return undefined;
    const delivery=host.factoryTrait.capturePaidVehicleExitDelivery?.(host,actor,game),rally=host.rallyTrait?.getRallyPoint();
    const production=actor.owner.production,queue=production?.getQueueForFactory(FactoryType.UnitType);
    if(!delivery||!ground(rally)||rally===host.tile||Math.abs(rally.rx-host.tile.rx)+Math.abs(rally.ry-host.tile.ry)!==1||
        !queue||queue.currentSize!==0||queue.status!==QueueStatus.Idle||production.getPrimaryFactory(FactoryType.UnitType)!==host||
        production.usesAresFactoryRouting?.(actor.rules)||
        actor.owner.getOwnedObjects(true).some((o:any)=>o.factoryTrait?.isCloningVats)||
        !game.map.tileOccupation.getGroundObjectsOnTile(host.tile).every((o:any)=>o===host||o===actor)||
        game.map.tileOccupation.getGroundObjectsOnTile(rally).some((o:any)=>o!==actor))return undefined;
    const built=actor.owner.getUnitsBuilt(ObjectType.Vehicle),credits=actor.owner.credits;
    if(!Number.isSafeInteger(built)||built<=0||!Number.isSafeInteger(credits)||credits<0)return undefined;
    return {actor:actor.id,host:host.id,price,delivery,built,credits,queue:queue.captureState()};
}
export function supportedPaidVehicleExitPath(state:any,actor:any,host:any):boolean{
    return supportedPaidVehicleBoundDrivePath(state,actor,host,false);
}
/** The same ordinary straight single waypoint after the real footprint crossing.
 * Only the reservation changes; do not fabricate a new route or a stopped unit. */
export function supportedPaidVehicleTailPath(state:any,actor:any,host:any):boolean{
    return supportedPaidVehicleBoundDrivePath(state,actor,host,true);
}
function supportedPaidVehicleBoundDrivePath(state:any,actor:any,host:any,postClear:boolean):boolean{
    const opt=state?.options,move=actor.moveTrait.captureState(),rally=host.rallyTrait.getRallyPoint();
    const sameCell=(c:any)=>c?.rx===rally.rx&&c?.ry===rally.ry;
    if(state?.type!==(postClear?PAID_VEHICLE_TAIL_EXIT_TASK:PAID_VEHICLE_EXIT_TASK)||state.version!==1||state.actor!==actor.id||state.host!==host.id||
        state.status!==TaskStatus.Running||state.rampWasEmpty!==true||state.rampBlockersPushed!==true||state.checkRampTiles!==null||
        state.cancellable!==false||state.blocking!==true||state.waitingForChildrenToFinish!==false||
        state.preventOpportunityFire!==true||state.preventLanding!==true||state.isAttackMove!==false||
        state.toBridge!==false||!sameCell(state.targetTile)||!Array.isArray(state.children)||state.children.length||
        !opt||opt.closeEnoughTiles!==0||opt.allowOutOfBoundsTarget!==false||opt.forceMove!==false||opt.strictCloseEnough!==true||
        opt.forceWaitOnPathBlocked!==true||opt.targetOffset!==undefined||opt.maxExpandedPathNodes!==null||opt.stopOnBlockerId!==null||
        !Array.isArray(opt.ignoredBlockerIds)||opt.ignoredBlockerIds.length!==1||opt.ignoredBlockerIds[0]!==host.id||
        !Array.isArray(opt.pathFinderIgnoredBlockerIds)||opt.pathFinderIgnoredBlockerIds.length||
        !Array.isArray(state.blockedPathNodes)||state.blockedPathNodes.length||!Array.isArray(state.unreachableTargets)||state.unreachableTargets.length||
        [state.needsPathUpdate,state.targetChangeRequested,state.allObstaclesAreBlockers,state.pushTried,state.cancelProcessed,state.cancelRepositionPending].some(x=>x!==false)||
        state.inPlanningForTicks!==null||!Array.isArray(state.path)||state.path.length!==1||!sameCell(state.path[0])||
        !Array.isArray(state.pathOnBridge)||state.pathOnBridge.length!==1||state.pathOnBridge[0]!==false||
        move.disabled!==false||move.collisionState!==CollisionState.Resolved||move.moveState!==MoveState.Moving||move.locomotorKind!=="drive")return false;
    const locomotion=move.locomotorState as any,plain=state.plainMoveState,binding=plain?.binding,safeLayer=(v:any)=>["unset","absent","null",false].includes(v);
    return locomotion?.moveOnCurve===false&&locomotion.hasMomentum===true&&locomotion.ignoreAcceleration===false&&
        locomotion.carryOverDistance===0&&locomotion.speedMultiplier===1&&locomotion.totalDistanceToTravel===256&&
        Number.isFinite(locomotion.distanceTravelled)&&locomotion.distanceTravelled>0&&locomotion.distanceTravelled<256&&
        Number.isFinite(locomotion.currentSpeed)&&locomotion.currentSpeed>0&&sameCell(move.currentWaypoint)&&
        (postClear?actor.tile===rally&&move.reservedPathNodes.length===0&&move.pathIdentity?.waypointReservationIndex===-1&&
            locomotion.currentWaypointType===4/* Drive Single */&&locomotion.distanceTravelled>=128:
            move.reservedPathNodes.length===1&&sameCell(move.reservedPathNodes[0]))&&
        plain?.version===1&&plain.actor===actor.id&&plain.useChildTargetLines===false&&
        binding?.hasPath===true&&binding.hasPreviewPlan===false&&binding.waypointIndex===0&&
        Array.isArray(binding.layers)&&binding.layers.length===1&&binding.layers.every(safeLayer)&&
        Array.isArray(binding.reservedIndices)&&(postClear?binding.reservedIndices.length===0:
            binding.reservedIndices.length===1&&binding.reservedIndices[0]===0)&&
        Array.isArray(plain.lineLayers)&&plain.lineLayers.every(safeLayer)&&Array.isArray(plain.blockedLayers)&&!plain.blockedLayers.length&&
        Number.isFinite(state.targetOffset?.x)&&Number.isFinite(state.targetOffset?.y);
}
export function validatePaidVehicleExit(payload:any,context:TaskStateContext,actor:any,host:any):void{
    const order=context.checkpointOrders as any,identity=capturePaidVehicleExitIdentity(context.game,actor,host,payload?.price);
    const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
    if(!identity||!same(identity.delivery,payload?.delivery)||!same(identity.queue,payload?.queue)||
        identity.built!==payload?.built||identity.credits!==payload?.credits||
        order?.version!==2||!Array.isArray(order.orders)||order.orders.length||!Array.isArray(order.tasks)||order.tasks.length!==1||
        order.tasks[0]!==payload||order.waypointPath!==null||order.currentWaypointIndex!==null||
        !supportedPaidVehicleExitPath(payload,actor,host))throw Error("Invalid paid vehicle factory exit checkpoint");
}
