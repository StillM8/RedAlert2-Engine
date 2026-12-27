import {TaskStatus} from "./system/TaskStatus";
import {ZoneType} from "../unit/ZoneType";
import {BuildStatus} from "../Building";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {isOrdinaryGarrisonWeaponHost} from "../trait/GarrisonOccupyWeapon";
import {supportedExplicitInsidePath} from "./PlayerGroundTransportCheckpoint";
import type {TaskStateContext} from "./TaskStateRegistry";

export const PLAYER_GARRISON_TASK="player-ground-enter-garrison";
export const PLAYER_GARRISON_INSIDE_TASK="player-ground-garrison-inside";

export function supportsPlayerGroundGarrison(game:any,actor:any,host:any):boolean{
    const real=(o:any)=>Number.isSafeInteger(o?.id)&&o.id>=0&&o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&!o.limboData&&
        game?.world?.hasObjectId(o.id)&&game.world.getObjectById(o.id)===o&&o.owner?.getOwnedObjects?.(true)?.includes(o);
    const tile=(o:any)=>!!o.tile&&!o.onBridge&&game.map.tiles.getByMapCoords(o.tile.rx,o.tile.ry)===o.tile&&
        game.map.mapBounds.isWithinBounds(o.tile)&&!game.map.tileOccupation.getBridgeOnTile(o.tile)&&game.map.getTileZone(o.tile)===ZoneType.Ground;
    if(!real(actor)||!real(host)||actor===host||actor.owner!==host.owner||actor.owner.isNeutral||actor.owner.isAi||actor.owner.isObserver||
        !actor.isInfantry?.()||actor.zone!==ZoneType.Ground||actor.rules?.locomotor!==LocomotorType.Infantry||
        actor.rules?.movementZone!==MovementZone.Infantry||actor.rules?.occupier!==true||actor.moveTrait?.isDisabled?.()||
        actor.mindControllableTrait?.isActive?.()||actor.mindControllerTrait?.isActive?.()||
        actor.aresGarrisonOccupantTrait?.serializeState?.().buildingId!==undefined||
        !isOrdinaryGarrisonWeaponHost(host)||host.buildStatus!==BuildStatus.Ready||host.warpedOutTrait?.isActive?.()||
        host.rules.aresUrbanCombat!==undefined||host.tunnelTrait||host.transportTrait||host.tankBunkerTrait||host.hospitalTrait||
        host.getFoundation().width!==1||host.getFoundation().height!==1||!host.rules.canBeOccupied||
        !tile(host)||!tile(actor)||!host.garrisonTrait.canAcceptOccupant(actor,game))return false;
    const roster=host.garrisonTrait.captureState();
    if(roster.temporaryOccupation||roster.occupantObjectIds.length||(roster.trueOwnerPlayerIndex!==undefined&&roster.trueOwnerPlayerIndex!==host.owner.playerListIndex))return false;
    // Actual concurrent entries/pending commands can race to claim the sole
    // empty-host contract; no speculative second entry or custom queue.
    return !game.world.getAllObjects().some((o:any)=>o!==actor&&o.unitOrderTrait?.hasTaskOrOrderTarget?.(host));
}

export function supportedPlayerGarrisonInside(child:any,actor:any,host:any):boolean{
    return supportedExplicitInsidePath(child,actor,host,PLAYER_GARRISON_INSIDE_TASK,false);
}

export function validatePlayerGarrisonParent(payload:any,context:TaskStateContext,actor:any,host:any):void{
    const order=context.checkpointOrders as any,last=payload?.lastOutsideTile;
    if(!supportsPlayerGroundGarrison(context.game,actor,host)||
        order?.version!==2||!Array.isArray(order.orders)||order.orders.length||
        !Array.isArray(order.tasks)||order.tasks.length!==1||order.tasks[0]!==payload||
        order.waypointPath!==null||order.currentWaypointIndex!==null||
        payload?.type!==PLAYER_GARRISON_TASK||payload.version!==1||payload.actor!==actor.id||payload.host!==host.id||
        payload.status!==TaskStatus.Running||payload.cancellable!==true||payload.blocking!==true||
        payload.waitingForChildrenToFinish!==false||payload.preventOpportunityFire!==true||payload.preventLanding!==true||
        payload.isAttackMove!==false||(last!==null&&(!last||last.rx!==host.tile.rx||last.ry!==host.tile.ry||actor.tile!==host.tile))||
        !Array.isArray(payload.children)||payload.children.length!==1||
        !supportedPlayerGarrisonInside(payload.children[0],actor,host))
        throw Error("Invalid player ground garrison checkpoint");
}
