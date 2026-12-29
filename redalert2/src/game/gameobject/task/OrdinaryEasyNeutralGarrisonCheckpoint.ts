import {TaskStatus} from "./system/TaskStatus";
import {supportsOrdinaryNeutralGarrisonGeometry} from "./PlayerNeutralGroundGarrisonCheckpoint";
import {supportedExplicitInsidePath,supportedEasyNeutralRetainedInsidePath} from "./PlayerGroundTransportCheckpoint";
import {samePlayerNeutralGarrisonWire} from "@/game/state/PlayerNeutralGarrisonWireEquality";
import type {TaskStateContext} from "./TaskStateRegistry";
import type {EasyNeutralGarrisonAdmission,EasyNeutralGarrisonBinding} from "./OrdinaryEasyNeutralGarrisonOrigin";

export const EASY_NEUTRAL_GARRISON_TASK="ordinary-easy-neutral-ground-enter-garrison";
export const EASY_NEUTRAL_GARRISON_INSIDE_TASK="ordinary-easy-neutral-ground-garrison-inside";
export interface EasyNeutralGarrisonOrigin {
    readonly version:1;
    readonly actor:number;
    readonly host:number;
    readonly actorOwner:number;
    readonly neutralOwner:number;
    readonly capacity:3;
    readonly lobbySlot:number;
    readonly mission:string;
    readonly emittedTick:number;
    readonly admissionTick:number;
    readonly creationTick:number;
    readonly startedTick:number;
}
const natural=(n:unknown):n is number=>Number.isSafeInteger(n)&&(n as number)>=0;

/** Only original actual single-Easy emission plus current exact controller
 * and mission, no qualifying a generic replay/priority-fallback order. */
export function prepareEasyNeutralGarrisonAdmission(game:any,action:object,player:any,actor:any,host:any):EasyNeutralGarrisonAdmission|undefined{
    try{
        if(player!==actor?.owner||player?.isAi!==true||!natural(game.currentTick)||
            !supportsOrdinaryNeutralGarrisonGeometry(game,actor,host))return;
        const manager=game.botManager,source=manager?.takeOrdinaryEasyNeutralGarrisonSource?.(game,action,actor,host);
        if(!source)return;
        return Object.freeze({actor,host,owner:actor.owner,neutralOwner:host.owner,capacity:3 as const,
            admissionTick:game.currentTick,manager,bot:source.bot,lobbySlot:source.lobbySlot,pair:source.pair});
    }catch{return undefined;}
}
/** Real previous pair is retained in private order/task provenance. Later
 * legitimate same-mission repeated emissions may advance lastOrderAt, not
 * reset the original immutable admission/start of a suppressed reissue. */
export function matchesEasyNeutralGarrisonAdmission(game:any,binding:EasyNeutralGarrisonAdmission,actor:any,host:any):boolean{
    if(!binding||binding.actor!==actor||binding.host!==host||binding.owner!==actor?.owner||
        binding.neutralOwner!==host?.owner||binding.manager!==game.botManager||binding.capacity!==3||
        binding.pair.game!==game||binding.pair.actor!==actor||binding.pair.host!==host||
        !natural(binding.admissionTick)||binding.pair.emittedTick+1!==binding.admissionTick||
        !supportsOrdinaryNeutralGarrisonGeometry(game,actor,host))return false;
    const source=binding.manager.getOrdinaryEasyNeutralGarrisonMission?.(game,actor,host);
    const last=source?.mission?.getOrdinaryGarrisonLastOrderTick?.();
    return !!source&&source.bot===binding.bot&&source.bot.actionsApi===binding.pair.api&&
        source.lobbySlot===binding.lobbySlot&&source.mission===binding.pair.mission&&
        natural(last)&&last>=binding.pair.emittedTick&&last<=game.currentTick;
}
export function startEasyNeutralGarrisonBinding(game:any,binding:EasyNeutralGarrisonBinding|undefined,actor:any,host:any):number|undefined{
    try{
        if(!binding||!natural(game.currentTick)||game.currentTick<binding.creationTick||
            !matchesEasyNeutralGarrisonAdmission(game,binding,actor,host))return;
        return game.currentTick;
    }catch{return undefined;}
}
export function captureEasyNeutralGarrisonOrigin(game:any,binding:EasyNeutralGarrisonBinding|undefined,startedTick:number|undefined,
    actor:any,host:any):EasyNeutralGarrisonOrigin|undefined{
    try{
        if(!binding||!natural(startedTick)||!natural(binding.creationTick)||
            binding.admissionTick>binding.creationTick||binding.creationTick>startedTick||startedTick>game.currentTick||
            !matchesEasyNeutralGarrisonAdmission(game,binding,actor,host)||
            binding.manager.isOrdinaryEasyNeutralGarrisonQueueEmpty?.()!==true)return;
        const mission=(binding.pair.mission as any).getUniqueName?.();
        if(typeof mission!=="string"||!mission)return;
        return {version:1,actor:actor.id,host:host.id,actorOwner:actor.owner.playerListIndex,neutralOwner:host.owner.playerListIndex,
            capacity:3,lobbySlot:binding.lobbySlot,mission,emittedTick:binding.pair.emittedTick,admissionTick:binding.admissionTick,
            creationTick:binding.creationTick,startedTick};
    }catch{return undefined;}
}
export function supportedEasyNeutralGarrisonInside(child:any,actor:any,host:any,game:any,origin:EasyNeutralGarrisonOrigin|undefined):boolean{
    if(supportedExplicitInsidePath(child,actor,host,EASY_NEUTRAL_GARRISON_INSIDE_TASK,false))return true;
    // This alternate is permitted only after the real isolated parent has
    // captured its actual origin (or a strict factory has recaptured that
    // same live parent). A delayed start followed immediately by a fresh
    // inside child can retain the cancelled movement's exact foot state.
    return !!origin&&origin.version===1&&origin.actor===actor.id&&origin.host===host.id&&
        origin.actorOwner===actor.owner.playerListIndex&&origin.neutralOwner===host.owner.playerListIndex&&origin.capacity===3&&
        natural(origin.emittedTick)&&natural(origin.admissionTick)&&natural(origin.creationTick)&&natural(origin.startedTick)&&
        natural(game?.currentTick)&&origin.emittedTick+1===origin.admissionTick&&origin.admissionTick<=origin.creationTick&&
        origin.creationTick<origin.startedTick&&game.currentTick===origin.startedTick+1&&
        supportedEasyNeutralRetainedInsidePath(child,actor,host);
}
export function validateEasyNeutralGarrisonParent(payload:any,context:TaskStateContext,actor:any,host:any):void{
    const order=context.checkpointOrders as any,last=payload?.lastOutsideTile,live=actor?.unitOrderTrait?.getCurrentTask?.();
    const actual=live?.captureEasyNeutralGroundGarrisonCheckpoint?.();
    if(!supportsOrdinaryNeutralGarrisonGeometry(context.game,actor,host)||!actual||!samePlayerNeutralGarrisonWire(payload,actual)||
        order?.version!==2||!Array.isArray(order.orders)||order.orders.length||
        !Array.isArray(order.tasks)||order.tasks.length!==1||order.tasks[0]!==payload||
        order.waypointPath!==null||order.currentWaypointIndex!==null||
        payload?.type!==EASY_NEUTRAL_GARRISON_TASK||payload.version!==1||payload.actor!==actor.id||payload.host!==host.id||
        payload.status!==TaskStatus.Running||payload.cancellable!==true||payload.blocking!==true||
        payload.waitingForChildrenToFinish!==false||payload.preventOpportunityFire!==true||payload.preventLanding!==true||
        payload.isAttackMove!==false||(last!==null&&(!last||last.rx!==host.tile.rx||last.ry!==host.tile.ry||actor.tile!==host.tile))||
        !Array.isArray(payload.children)||payload.children.length!==1||
        !supportedEasyNeutralGarrisonInside(payload.children[0],actor,host,context.game,actual.origin))
        throw Error("Invalid ordinary Easy neutral ground garrison checkpoint");
}
