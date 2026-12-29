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
    pushedSelect?:object;
    pushedOrder?:object;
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
const scopes=new WeakMap<object,Scope>(),emitted=new WeakMap<object,EasyGarrisonEmission>(),
    pendingByRef=new WeakMap<object,EasyGarrisonEmission>(),seenPushedRefs=new WeakSet<object>();
let active:Scope|undefined;
function removePending(pair:EasyGarrisonEmission):void{
    if(emitted.get(pair.order)===pair)emitted.delete(pair.order);
    if(pendingByRef.get(pair.select)===pair)pendingByRef.delete(pair.select);
    if(pendingByRef.get(pair.order)===pair)pendingByRef.delete(pair.order);
}
function invalidateExisting(ref:object):void{
    const old=pendingByRef.get(ref);
    if(old)removePending(old);
}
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
            const pair=scope.pair;
            // Both exact actual refs must have been first-seen pushes in
            // this scope. Any repeat forever remains spent (weak identity),
            // even after a pending pair was invalidated or consumed.
            if(pendingByRef.has(pair.select)||pendingByRef.has(pair.order)){
                invalidateExisting(pair.select);invalidateExisting(pair.order);
            }else{
                emitted.set(pair.order,pair);
                pendingByRef.set(pair.select,pair);pendingByRef.set(pair.order,pair);
            }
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
/** Observe each exact Action reference immediately after the original push,
 * including a Select-only early return. No queue reads/writes or behavior.
 * An unrelated reuse can invalidate old optional authority but never mint. */
export function observeOrdinaryEasyGarrisonPushedRef(api:object,ref:object,role:"select"|"order"):void{
    if(!ref||typeof ref!=="object")return;
    const s=scopes.get(api);
    if(seenPushedRefs.has(ref)){
        invalidateExisting(ref);
        if(s)s.invalid=true;
        return;
    }
    seenPushedRefs.add(ref);
    if(!s)return;
    if(s.calls!==1||s.invalid){s.invalid=true;return;}
    if(role==="select"){
        if(s.pushedSelect||s.pushedOrder){s.invalid=true;return;}
        s.pushedSelect=ref;
    }else{
        if(!s.pushedSelect||s.pushedOrder||s.pushedSelect===ref){s.invalid=true;return;}
        s.pushedOrder=ref;
    }
}
/** Called only after the two original existing pushes actually returned. */
export function recordOrdinaryEasyGarrisonPair(api:object,game:any,select:any,order:any):void{
    const s=scopes.get(api);
    if(!s||s.invalid||s.calls!==1)return;
    try{
        if(s.pair||!select||!order||s.pushedSelect!==select||s.pushedOrder!==order||select===order||select.actionType!==ActionType.SelectUnits||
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
    if(pair)removePending(pair);
    return pair;
}
