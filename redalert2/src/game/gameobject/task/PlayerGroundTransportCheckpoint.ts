import {TaskStatus} from "./system/TaskStatus";
import {MoveState,CollisionState,MoveResult,type MoveTraitState} from "../trait/MoveTrait";
import {ZoneType} from "../unit/ZoneType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import type {TaskStateContext} from "./TaskStateRegistry";

export const PLAYER_BOARDING_TASK="player-ground-enter-transport";
export const PLAYER_BOARDING_INSIDE_TASK="player-ground-transport-inside";

/** Narrow first rider, empty stationary conventional ground vehicle, no
 * allied/multiqueue/gunner/bridge/air/hover or other specialized route. */
export function supportsPlayerGroundBoarding(game:any,actor:any,host:any):boolean {
    const ground=(o:any)=>!!o?.tile&&o.zone===ZoneType.Ground&&!o.onBridge&&
        game?.map?.tiles?.getByMapCoords(o.tile.rx,o.tile.ry)===o.tile&&
        game.map.mapBounds.isWithinBounds(o.tile)&&!game.map.tileOccupation.getBridgeOnTile(o.tile)&&
        game.map.getTileZone(o.tile)===ZoneType.Ground;
    const real=(o:any)=>Number.isSafeInteger(o?.id)&&o.id>=0&&o.isSpawned&&
        !o.isDestroyed&&!o.isDisposed&&!o.isCrashing&&!o.limboData&&o.owner?.getOwnedObjects?.(true)?.includes(o);
    if(!real(actor)||!real(host)||actor===host||actor.owner!==host.owner||actor.owner.isAi===true||actor.owner.isObserver===true||
        !actor.isInfantry?.()||actor.rules?.locomotor!==LocomotorType.Infantry||actor.rules?.movementZone!==MovementZone.Infantry||
        !host.isVehicle?.()||host.rules?.locomotor!==LocomotorType.Vehicle||host.rules?.movementZone!==MovementZone.Normal||
        host.rules.naval||host.rules.balloonHover||host.rules.gunner||host.rules.openTopped||
        !ground(actor)||!ground(host)||actor.moveTrait?.isDisabled?.()||host.moveTrait?.isDisabled?.()||
        actor.mindControllableTrait?.isActive?.()||actor.mindControllerTrait?.isActive?.()||
        actor.aresGarrisonOccupantTrait?.serializeState?.().buildingId!==undefined||
        host.warpedOutTrait?.isActive?.()||!host.unitOrderTrait?.isIdle?.()||
        !host.transportTrait?.allowsManualEntry?.()||!host.transportTrait?.unitFitsInside?.(actor))return false;
    const queue=host.transportTrait.captureState(),move=host.moveTrait.captureState();
    return queue.heldUnitIds.length===0&&queue.loadQueueUnitIds.length===1&&queue.loadQueueUnitIds[0]===actor.id&&
        queue.crashPassengersResolved===false&&move.moveState===MoveState.Idle&&move.collisionState===CollisionState.Resolved&&
        move.disabled===false&&!move.currentWaypoint&&move.reservedPathNodes.length===0&&
        (move.velocity as any)?.x===0&&(move.velocity as any)?.y===0&&(move.velocity as any)?.z===0;
}

export function supportedPlayerBoardingInside(child:any,actor:any,host:any):boolean{
    return supportedExplicitInsidePath(child,actor,host,PLAYER_BOARDING_INSIDE_TASK,true);
}

/** Shared shape only for explicitly whitelisted concrete inside parents,
 * not a registry or permission to classify arbitrary movement subclasses. */
export function supportedExplicitInsidePath(child:any,actor:any,host:any,type:string,blocking:boolean):boolean{
    return supportedExplicitInsidePathShape(child,actor,host,type,blocking,false);
}

/** Shape-only companion for the independently proven delayed Easy neutral
 * origin. Its sole caller must establish actual parent/admission/start.
 * No other inside type or Running path gets the cancellation alternative. */
export function supportedEasyNeutralRetainedInsidePath(child:any,actor:any,host:any):boolean{
    return child?.status===TaskStatus.NotStarted&&
        supportedExplicitInsidePathShape(child,actor,host,"ordinary-easy-neutral-ground-garrison-inside",false,true);
}

/** Exact residual ordinary foot cancellation handoff, not a new codec.
 * The existing MoveTrait wire and strict ground codec already retain these
 * vectors and private foot phase. Never reset or synthesize movement. */
function supportedEasyRetainedCancellation(move:MoveTraitState):boolean{
    const velocity=move.velocity as {x:number;y:number;z:number}|undefined;
    const foot=move.locomotorState as {currentMoveDirection?:unknown;distanceToWaypoint?:unknown;endPauseFrames?:number}|undefined;
    const vector=(v:unknown):boolean=>!!v&&typeof v==="object"&&!Array.isArray(v)&&
        Object.keys(v).length===2&&Number.isFinite((v as {x:number}).x)&&Number.isFinite((v as {y:number}).y);
    return move.moveState===MoveState.ReachedNextWaypoint&&move.locomotorKind==="foot"&&
        move.lastMoveResult===MoveResult.Cancel&&move.lastTargetOffset===undefined&&move.lastVelocity===undefined&&
        move.currentWaypoint===null&&Array.isArray(move.reservedPathNodes)&&move.reservedPathNodes.length===0&&
        move.pathIdentity?.waypointLayer===null&&move.pathIdentity.waypointReservationIndex===-1&&
        Array.isArray(move.pathIdentity.reservationLayers)&&move.pathIdentity.reservationLayers.length===0&&
        !!velocity&&Object.keys(velocity).length===3&&Number.isFinite(velocity.x)&&velocity.y===0&&Number.isFinite(velocity.z)&&
        (velocity.x!==0||velocity.z!==0)&&!!foot&&Object.keys(foot).length===3&&
        vector(foot.currentMoveDirection)&&vector(foot.distanceToWaypoint)&&(foot.endPauseFrames===0||foot.endPauseFrames===1);
}

function supportedExplicitInsidePathShape(child:any,actor:any,host:any,type:string,blocking:boolean,retainedEasyCancellation:boolean):boolean{
    const opt=child?.options,move=actor.moveTrait.captureState();
    const safeLayer=(v:any)=>["unset","absent","null",false].includes(v);
    if(!child||child.type!==type||child.version!==1||
        child.actor!==actor.id||child.host!==host.id||child.toBridge!==false||
        child.targetTile?.rx!==host.tile.rx||child.targetTile?.ry!==host.tile.ry||
        child.cancellable!==true||child.blocking!==blocking||child.waitingForChildrenToFinish!==false||
        child.preventOpportunityFire!==false||child.preventLanding!==true||child.isAttackMove!==false||
        !Array.isArray(child.children)||child.children.length||!opt||opt.closeEnoughTiles!==0||
        opt.allowOutOfBoundsTarget!==false||opt.forceMove!==false||opt.strictCloseEnough!==false||
        opt.forceWaitOnPathBlocked!==false||opt.targetOffset!==undefined||
        opt.maxExpandedPathNodes!==null||opt.stopOnBlockerId!==null||
        !Array.isArray(opt.ignoredBlockerIds)||opt.ignoredBlockerIds.length!==1||opt.ignoredBlockerIds[0]!==host.id||
        !Array.isArray(opt.pathFinderIgnoredBlockerIds)||opt.pathFinderIgnoredBlockerIds.length||
        !Array.isArray(child.blockedPathNodes)||child.blockedPathNodes.length||
        !Array.isArray(child.unreachableTargets)||child.unreachableTargets.length||
        [child.needsPathUpdate,child.targetChangeRequested,child.allObstaclesAreBlockers,child.pushTried,
            child.cancelProcessed,child.cancelRepositionPending].some(x=>x!==false)||
        child.inPlanningForTicks!==null||!Array.isArray(child.path)||!Array.isArray(child.pathOnBridge)||
        child.pathOnBridge.some((x:any)=>x!==false)||child.pathOnBridge.length!==child.path.length||
        move.disabled!==false||move.collisionState!==CollisionState.Resolved)return false;
    if(child.status===TaskStatus.NotStarted){
        // All first children share the original empty-path shape. The old
        // idle/absent-locomotor requirement remains the default everywhere.
        return !child.plainMoveState&&!child.path.length&&child.targetOffset===null&&
            child.destinationLeptons?.x===0&&child.destinationLeptons?.y===0&&
            child.currentWaypointLeptons?.x===0&&child.currentWaypointLeptons?.y===0&&
            child.targetLinesConfig?.isRecalc===false&&child.targetLinesConfig.pathNodes?.length===0&&
            (retainedEasyCancellation?supportedEasyRetainedCancellation(move):
                move.moveState===MoveState.Idle&&move.locomotorKind===null&&!move.currentWaypoint&&move.reservedPathNodes.length===0);
    }
    const plain=child.plainMoveState,binding=plain?.binding,offset=child.targetOffset;
    return child.status===TaskStatus.Running&&move.moveState===MoveState.Moving&&move.locomotorKind==="foot"&&
        plain?.version===1&&plain.actor===actor.id&&plain.useChildTargetLines===false&&binding?.hasPath===true&&
        binding.hasPreviewPlan===false&&Array.isArray(binding.layers)&&binding.layers.length===child.path.length&&
        binding.layers.every(safeLayer)&&child.path.length>0&&
        child.path[0].rx===host.tile.rx&&child.path[0].ry===host.tile.ry&&
        Number.isSafeInteger(binding.waypointIndex)&&binding.waypointIndex>=0&&
        Array.isArray(binding.reservedIndices)&&binding.reservedIndices.every((i:any)=>Number.isSafeInteger(i)&&i>=0)&&
        Array.isArray(plain.lineLayers)&&plain.lineLayers.every(safeLayer)&&
        Array.isArray(plain.blockedLayers)&&plain.blockedLayers.length===0&&!!offset&&
        Number.isFinite(offset.x)&&Number.isFinite(offset.y);
}

/** A nested inside task may only be reconstructed beneath the same captured
 * isolated player boarding parent, not as an independently supplied move. */
export function validatePlayerBoardingParent(payload:any,context:TaskStateContext,actor:any,host:any):void{
    const order=context.checkpointOrders as any;
    if(!supportsPlayerGroundBoarding(context.game,actor,host)||
        order?.version!==2||!Array.isArray(order.orders)||order.orders.length||
        !Array.isArray(order.tasks)||order.tasks.length!==1||order.tasks[0]!==payload||
        order.waypointPath!==null||order.currentWaypointIndex!==null||
        payload?.type!==PLAYER_BOARDING_TASK||payload.version!==1||payload.actor!==actor.id||
        payload.host!==host.id||payload.status!==TaskStatus.Running||payload.cancellable!==true||
        payload.blocking!==true||payload.waitingForChildrenToFinish!==false||
        payload.preventOpportunityFire!==true||payload.preventLanding!==true||payload.isAttackMove!==false||
        payload.initialTargetTile?.rx!==host.tile.rx||payload.initialTargetTile?.ry!==host.tile.ry||
        !Array.isArray(payload.children)||payload.children.length!==1||
        !supportedPlayerBoardingInside(payload.children[0],actor,host))
        throw Error("Invalid player ground boarding checkpoint");
}
