import {ActionType} from "@/game/action/ActionType";
import {OrderType} from "@/game/order/OrderType";
import {AiDifficulty} from "@/game/gameopts/GameOpts";

/** A private synchronous scope around the original GarrisonMission order,
 * not a queue hook or generic bot API. Only the actual two pushed refs can
 * become a one-use emission receipt; no authority from matching bytes/logs. */
interface Scope {
    readonly api:object;
    readonly mission:object;
    readonly emittedTick:number;
    readonly actorId:number;
    readonly hostId:number;
    calls:number;
    invalid:boolean;
    pair?:EasyGarrisonEmission;
}
export interface EasyGarrisonEmission {
    readonly api:object;
    readonly mission:object;
    readonly emittedTick:number;
    readonly game:any;
    readonly actor:any;
    readonly host:any;
    readonly select:object;
    readonly order:object;
}
const scopes=new WeakMap<object,Scope>(),emitted=new WeakMap<object,EasyGarrisonEmission>();
let active:Scope|undefined;
const natural=(v:unknown):v is number=>Number.isSafeInteger(v)&&(v as number)>=0;
export function withOrdinaryEasyGarrisonEmission(api:object,mission:object,tick:number,units:readonly number[],hostId:number,invoke:()=>void):void{
    // Even nested/unsupported calls execute the original command once.
    // Only optional metadata is invalidated, no extra commands.
    if(active){active.invalid=true;invoke();return;}
    if(!api||typeof api!=="object"||!mission||typeof mission!=="object"||
        !natural(tick)||!Array.isArray(units)||units.length!==1||!natural(units[0])||!natural(hostId)){
        invoke();return;
    }
    const scope:Scope={api,mission,emittedTick:tick,actorId:units[0],hostId,calls:0,invalid:false};
    active=scope;scopes.set(api,scope);
    let completed=false;
    try{invoke();completed=true;}
    finally{
        active=undefined;scopes.delete(api);
        // A duplicate/nested/Select-only or failed call leaves no receipt.
        if(completed&&!scope.invalid&&scope.calls===1&&scope.pair){
            // The actual action factory normally returns a fresh object. If
            // a duplicate identity is ever offered, neither receipt wins.
            if(emitted.has(scope.pair.order))emitted.delete(scope.pair.order);
            else emitted.set(scope.pair.order,scope.pair);
        }
    }
}
/** Count every orderUnits entry within this actual API scope, even when its
 * original target resolution returns early after Select. */
export function beginOrdinaryEasyGarrisonPair(api:object,units:readonly number[],orderType:number,targetX:unknown,targetY:unknown,useBridge:unknown):void{
    if(active&&active.api!==api){active.invalid=true;return;}
    const s=scopes.get(api);if(!s)return;
    ++s.calls;
    if(s.calls!==1||!Array.isArray(units)||units.length!==1||units[0]!==s.actorId||
        orderType!==OrderType.Occupy||targetX!==s.hostId||targetY!==undefined||useBridge!==undefined)s.invalid=true;
}
/** Called only after the two original existing pushes actually returned. */
export function recordOrdinaryEasyGarrisonPair(api:object,game:any,select:any,order:any):void{
    const s=scopes.get(api);
    if(!s||s.invalid||s.calls!==1)return;
    try{
        if(s.pair||!select||!order||select===order||select.actionType!==ActionType.SelectUnits||
            order.actionType!==ActionType.OrderUnits||!Array.isArray(select.unitIds)||select.unitIds.length!==1||
            select.unitIds[0]!==s.actorId||order.orderType!==OrderType.Occupy||order.queue!==false||
            game?.currentTick!==s.emittedTick||!game.world?.hasObjectId(s.actorId)||!game.world?.hasObjectId(s.hostId)){
            s.invalid=true;return;
        }
        const actor=game.world.getObjectById(s.actorId),host=game.world.getObjectById(s.hostId);
        if(!actor||!host||actor===host||actor.owner?.isAi!==true||actor.owner.aiDifficulty!==AiDifficulty.Easy||
            select.player!==actor.owner||order.player!==actor.owner||
            order.target?.obj!==host){s.invalid=true;return;}
        s.pair=Object.freeze({api,mission:s.mission,emittedTick:s.emittedTick,game,actor,host,select,order});
    }catch{s.invalid=true;}
}
/** Take exactly the original emitted order action reference, never a replay
 * record/serialized operand. Further manager/mission checks are mandatory. */
export function takeOrdinaryEasyGarrisonEmission(order:object):EasyGarrisonEmission|undefined{
    const pair=emitted.get(order);
    if(pair)emitted.delete(order);
    return pair;
}
