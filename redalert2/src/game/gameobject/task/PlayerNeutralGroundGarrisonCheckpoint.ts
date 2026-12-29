import {TaskStatus} from "./system/TaskStatus";
import {GameModeType} from "@/game/ini/GameModeType";
import {samePlayerNeutralGarrisonWire} from "@/game/state/PlayerNeutralGarrisonWireEquality";
import {ZoneType} from "../unit/ZoneType";
import {BuildStatus} from "../BuildStatus";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {isOrdinaryGarrisonWeaponHost} from "../trait/GarrisonOccupyWeapon";
import {supportedExplicitInsidePath} from "./PlayerGroundTransportCheckpoint";
import type {TaskStateContext} from "./TaskStateRegistry";
import type {NeutralGarrisonAdmission,NeutralGarrisonBinding} from "./PlayerNeutralGarrisonOrderOrigin";

export const PLAYER_NEUTRAL_GARRISON_TASK="player-neutral-ground-enter-garrison";
export const PLAYER_NEUTRAL_GARRISON_INSIDE_TASK="player-neutral-ground-garrison-inside";
export interface PlayerNeutralGarrisonOrigin {
    readonly version:1;
    readonly actor:number;
    readonly host:number;
    readonly actorOwner:number;
    readonly neutralOwner:number;
    readonly capacity:3;
    readonly admissionTick:number;
    readonly creationTick:number;
    readonly startedTick:number;
}
const natural=(n:unknown):n is number=>Number.isSafeInteger(n)&&(n as number)>=0;
const same=samePlayerNeutralGarrisonWire;

/** Initial proven stock two-human normal session, not campaign, AI,
 * observer/custom roster, or mixed-profile admission. */
export function isPlayerNeutralGarrisonHuman(game:any,owner:any):boolean{
    const players=game?.playerList?.getAll?.(),human=game?.gameOpts?.humanPlayers,ai=game?.gameOpts?.aiPlayers;
    if(game?.campaignMode!==false||game.gameModeType!==GameModeType.Battle||game.rules?.multiEngineerPolicy!=="legacy"||game.rules?.npatchEdition!=="none"||
        game.rules?.phobosEdition!=="none"||!Array.isArray(players)||!Array.isArray(human)||!Array.isArray(ai)||
        ai.some(x=>x!=null)||game.botManager?.isPlayerNeutralGarrisonHumanOnly?.(game)!==true||
        owner?.isAi!==false||owner.isNeutral||owner.isObserver||owner.defeated!==false||owner.resigned||owner.dropped||
        !natural(owner.playerListIndex)||players[owner.playerListIndex]!==owner)return false;
    const occupied=human.filter(row=>row!=null),neutral=game.getCivilianPlayer?.();
    // Exactly the two active real human slots and default civilian house,
    // not a filtered subset hiding another observer/passive/AI identity.
    if(occupied.length!==2||players.length!==3||players[2]!==neutral||neutral?.name!=="@@NEUTRAL@@"||
        neutral.playerListIndex!==2||neutral.isNeutral!==true||neutral.isObserver||neutral.isAi!==false)return false;
    const names=new Set<string>();
    for(let i=0;i<occupied.length;i++){
        const h=occupied[i],p=players[i];
        if(typeof h?.name!=="string"||names.has(h.name)||p?.name!==h.name||p.playerListIndex!==i||
            p.isAi!==false||p.isNeutral||p.isObserver||p.defeated!==false||p.resigned||p.dropped)return false;
        names.add(h.name);
    }
    return (players[0]===owner||players[1]===owner)&&names.has(owner.name);
}

/** Ordinary empty exactly three-slot neutral host, separate from the old
 * same-owner codec; no current-task isolation check at admission/onStart. */
export function supportsPlayerNeutralGroundGarrison(game:any,actor:any,host:any):boolean{
    return supportsOrdinaryNeutralGarrisonGeometry(game,actor,host,true);
}
/** Same exact neutral geometry for separately proven roles. This helper
 * alone supplies no command, human or autonomous authority. */
export function supportsOrdinaryNeutralGarrisonGeometry(game:any,actor:any,host:any,requireHuman=false):boolean{
    const real=(o:any)=>natural(o?.id)&&o.isSpawned&&!o.isDestroyed&&!o.isDisposed&&!o.limboData&&
        game?.world?.hasObjectId(o.id)&&game.world.getObjectById(o.id)===o&&o.owner?.getOwnedObjects?.(true)?.includes(o);
    const tile=(o:any)=>!!o.tile&&!o.onBridge&&game.map.tiles.getByMapCoords(o.tile.rx,o.tile.ry)===o.tile&&
        game.map.mapBounds.isWithinBounds(o.tile)&&!game.map.tileOccupation.getBridgeOnTile(o.tile)&&game.map.getTileZone(o.tile)===ZoneType.Ground;
    const neutral=game?.getCivilianPlayer?.(),players=game?.playerList?.getAll?.();
    if(!real(actor)||!real(host)||actor===host||(requireHuman&&!isPlayerNeutralGarrisonHuman(game,actor.owner))||!neutral||
        neutral!==host.owner||neutral===actor.owner||neutral.isNeutral!==true||neutral.isAi!==false||neutral.isObserver||
        !natural(neutral.playerListIndex)||players?.[neutral.playerListIndex]!==neutral||
        !actor.isInfantry?.()||actor.zone!==ZoneType.Ground||actor.rules?.locomotor!==LocomotorType.Infantry||
        actor.rules?.movementZone!==MovementZone.Infantry||actor.rules?.occupier!==true||!actor.rules.occupyWeapon||actor.moveTrait?.isDisabled?.()||
        actor.mindControllableTrait?.isActive?.()||actor.mindControllerTrait?.isActive?.()||
        actor.aresGarrisonOccupantTrait?.serializeState?.()?.buildingId!==undefined||
        !isOrdinaryGarrisonWeaponHost(host)||host.buildStatus!==BuildStatus.Ready||host.warpedOutTrait?.isActive?.()||
        host.rules.aresUrbanCombat!==undefined||host.tunnelTrait||host.transportTrait||host.tankBunkerTrait||host.hospitalTrait||
        host.getFoundation().width!==1||host.getFoundation().height!==1||!host.rules.canBeOccupied||
        !tile(host)||!tile(actor)||!host.garrisonTrait.canAcceptOccupant(actor,game)||
        host.garrisonTrait.getOccupantCount()!==0||host.garrisonTrait.getAvailableOccupantSlots()!==3)return false;
    const roster=host.garrisonTrait.captureState();
    if(roster.temporaryOccupation||roster.occupantObjectIds.length||
        (roster.trueOwnerPlayerIndex!==undefined&&roster.trueOwnerPlayerIndex!==neutral.playerListIndex))return false;
    return !game.world.getAllObjects().some((o:any)=>o!==actor&&o.unitOrderTrait?.hasTaskOrOrderTarget?.(host));
}
export function preparePlayerNeutralGarrisonAdmission(game:any,player:any,actor:any,host:any):NeutralGarrisonAdmission|undefined{
    // Provenance is optional, never an additional ordinary gameplay gate.
    try{
        if(player!==actor?.owner||!natural(game.currentTick)||!supportsPlayerNeutralGroundGarrison(game,actor,host))return;
        return Object.freeze({actor,host,owner:actor.owner,neutralOwner:host.owner,capacity:3 as const,admissionTick:game.currentTick});
    }catch{return undefined;}
}
export function startPlayerNeutralGarrisonBinding(game:any,binding:NeutralGarrisonBinding|undefined,actor:any,host:any):number|undefined{
    try{
        if(!binding||binding.actor!==actor||binding.host!==host||binding.owner!==actor.owner||binding.neutralOwner!==host.owner||
            !natural(game.currentTick)||game.currentTick<binding.creationTick||!supportsPlayerNeutralGroundGarrison(game,actor,host))return;
        return game.currentTick;
    }catch{return undefined;}
}
export function capturePlayerNeutralGarrisonOrigin(game:any,binding:NeutralGarrisonBinding|undefined,startedTick:number|undefined,
    actor:any,host:any):PlayerNeutralGarrisonOrigin|undefined{
    try{
        if(!binding||binding.actor!==actor||binding.host!==host||binding.owner!==actor.owner||binding.neutralOwner!==host.owner||
            binding.capacity!==3||!natural(startedTick)||!natural(binding.admissionTick)||!natural(binding.creationTick)||
            binding.admissionTick>binding.creationTick||binding.creationTick>startedTick||startedTick>game.currentTick||
            !supportsPlayerNeutralGroundGarrison(game,actor,host))return;
        return {version:1,actor:actor.id,host:host.id,actorOwner:actor.owner.playerListIndex,
            neutralOwner:host.owner.playerListIndex,capacity:3,admissionTick:binding.admissionTick,
            creationTick:binding.creationTick,startedTick};
    }catch{return undefined;}
}
export function supportedPlayerNeutralGarrisonInside(child:any,actor:any,host:any):boolean{
    return supportedExplicitInsidePath(child,actor,host,PLAYER_NEUTRAL_GARRISON_INSIDE_TASK,false);
}
export function validatePlayerNeutralGarrisonParent(payload:any,context:TaskStateContext,actor:any,host:any):void{
    const order=context.checkpointOrders as any,last=payload?.lastOutsideTile,live=actor?.unitOrderTrait?.getCurrentTask?.();
    const actual=live?.capturePlayerNeutralGroundGarrisonCheckpoint?.();
    if(!supportsPlayerNeutralGroundGarrison(context.game,actor,host)||!actual||!same(payload,actual)||
        order?.version!==2||!Array.isArray(order.orders)||order.orders.length||
        !Array.isArray(order.tasks)||order.tasks.length!==1||order.tasks[0]!==payload||
        order.waypointPath!==null||order.currentWaypointIndex!==null||
        payload?.type!==PLAYER_NEUTRAL_GARRISON_TASK||payload.version!==1||payload.actor!==actor.id||payload.host!==host.id||
        payload.status!==TaskStatus.Running||payload.cancellable!==true||payload.blocking!==true||
        payload.waitingForChildrenToFinish!==false||payload.preventOpportunityFire!==true||payload.preventLanding!==true||
        payload.isAttackMove!==false||(last!==null&&(!last||last.rx!==host.tile.rx||last.ry!==host.tile.ry||actor.tile!==host.tile))||
        !Array.isArray(payload.children)||payload.children.length!==1||
        !supportedPlayerNeutralGarrisonInside(payload.children[0],actor,host))
        throw Error("Invalid player neutral ground garrison checkpoint");
}
