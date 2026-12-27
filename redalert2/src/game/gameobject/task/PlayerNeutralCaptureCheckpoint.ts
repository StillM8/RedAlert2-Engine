import {TaskStatus} from "./system/TaskStatus";
import {ZoneType} from "../unit/ZoneType";
import {BuildStatus} from "../Building";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {getEngineerBuildingAction} from "@/extensions/ares/AresMultiEngineer";
import {supportedExplicitInsidePath} from "./PlayerGroundTransportCheckpoint";
import type {TaskStateContext} from "./TaskStateRegistry";

export const PLAYER_NEUTRAL_CAPTURE_TASK="player-neutral-capture";
export const PLAYER_NEUTRAL_CAPTURE_INSIDE_TASK="player-neutral-capture-inside";

export function supportsPlayerNeutralCapture(game:any,actor:any,host:any):boolean{
    const real=(o:any)=>Number.isSafeInteger(o?.id)&&o.id>=0&&o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&!o.limboData&&
        game?.world?.hasObjectId(o.id)&&game.world.getObjectById(o.id)===o&&o.owner?.getOwnedObjects?.(true)?.includes(o);
    const ground=(o:any)=>!!o.tile&&!o.onBridge&&game.map.tiles.getByMapCoords(o.tile.rx,o.tile.ry)===o.tile&&
        game.map.mapBounds.isWithinBounds(o.tile)&&!game.map.tileOccupation.getBridgeOnTile(o.tile)&&game.map.getTileZone(o.tile)===ZoneType.Ground;
    if(!real(actor)||!real(host)||actor===host||actor.owner===host.owner||actor.owner.isNeutral||actor.owner.isAi||actor.owner.isObserver||
        !host.owner.isNeutral||game.areFriendly(actor,host)||game.gameOpts?.multiEngineer!==false||
        !actor.isInfantry?.()||actor.zone!==ZoneType.Ground||actor.rules?.locomotor!==LocomotorType.Infantry||
        actor.rules?.movementZone!==MovementZone.Infantry||actor.rules?.engineer!==true||actor.moveTrait?.isDisabled?.()||
        actor.mindControllableTrait?.isActive?.()||actor.mindControllerTrait?.isActive?.()||
        actor.aresGarrisonOccupantTrait?.serializeState?.().buildingId!==undefined||
        !host.isBuilding?.()||host.buildStatus!==BuildStatus.Ready||host.warpedOutTrait?.isActive?.()||
        !host.unitOrderTrait?.isIdle?.()||host.autoRepairTrait?.isDisabled?.()===false||host.armedTrait||
        host.mindControllableTrait?.isActive?.()||host.factoryTrait||host.rules.grinding===true||host.rules.factoryOwnersPermanent||
        host.aresUpgradeTrait||host.aresSecretLabPlanTrait||host.superWeaponTraits?.length||host.oilDerrickTrait||
        host.aresAdvancedRubbleTrait||host.cabHutTrait||host.garrisonTrait||host.tunnelTrait||host.transportTrait||
        host.tankBunkerTrait||host.hospitalTrait||host.rules.aresUrbanCombat!==undefined||
        host.getFoundation().width!==1||host.getFoundation().height!==1||host.rules.capturable!==true||
        host.healthTrait?.health!==100||!ground(host)||!ground(actor)||
        getEngineerBuildingAction(game,host).kind!=="capture")return false;
    // Live neutral is not sufficient: retain the actual originally passive
    // country. Never infer it from the current house or allow plan capture.
    const origin=host.initialFactoryOwnerId;
    if(typeof origin!=="string"||!origin)return false;
    try{if(game.rules.getCountry(origin)?.isMultiplayerPassive!==true)return false;}catch{return false;}
    return !game.world.getAllObjects().some((o:any)=>o!==actor&&o.unitOrderTrait?.hasTaskOrOrderTarget?.(host));
}

export function supportedPlayerNeutralCaptureInside(child:any,actor:any,host:any):boolean{
    return supportedExplicitInsidePath(child,actor,host,PLAYER_NEUTRAL_CAPTURE_INSIDE_TASK,false);
}

export function validatePlayerNeutralCaptureParent(payload:any,context:TaskStateContext,actor:any,host:any):void{
    const order=context.checkpointOrders as any,last=payload?.lastOutsideTile;
    if(!supportsPlayerNeutralCapture(context.game,actor,host)||
        order?.version!==2||!Array.isArray(order.orders)||order.orders.length||
        !Array.isArray(order.tasks)||order.tasks.length!==1||order.tasks[0]!==payload||
        order.waypointPath!==null||order.currentWaypointIndex!==null||
        payload?.type!==PLAYER_NEUTRAL_CAPTURE_TASK||payload.version!==1||payload.actor!==actor.id||payload.host!==host.id||
        payload.status!==TaskStatus.Running||payload.cancellable!==true||payload.blocking!==true||
        payload.waitingForChildrenToFinish!==false||payload.preventOpportunityFire!==true||payload.preventLanding!==true||
        payload.isAttackMove!==false||(last!==null&&(!last||last.rx!==host.tile.rx||last.ry!==host.tile.ry||actor.tile!==host.tile))||
        !Array.isArray(payload.children)||payload.children.length!==1||
        !supportedPlayerNeutralCaptureInside(payload.children[0],actor,host))
        throw Error("Invalid player neutral capture checkpoint");
}
