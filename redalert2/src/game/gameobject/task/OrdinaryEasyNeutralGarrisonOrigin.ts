import type {EasyGarrisonEmission} from "./OrdinaryEasyGarrisonEmission";

export interface EasyNeutralGarrisonAdmission {
    readonly actor:any;
    readonly host:any;
    readonly owner:any;
    readonly neutralOwner:any;
    readonly capacity:3;
    readonly admissionTick:number;
    readonly manager:any;
    readonly bot:object;
    readonly lobbySlot:number;
    readonly pair:EasyGarrisonEmission;
}
export interface EasyNeutralGarrisonBinding extends EasyNeutralGarrisonAdmission {
    readonly creationTick:number;
}
/** Separate one-use accepted Order authority, never a serialized marker or
 * pending emitted Action. No adoption on a suppressed reissue. */
const admitted=new WeakMap<object,EasyNeutralGarrisonAdmission>();
export function hasEasyNeutralGarrisonOrderOrigin(order:object):boolean{return admitted.has(order);}
export function rememberEasyNeutralGarrisonOrder(game:any,order:any,origin:EasyNeutralGarrisonAdmission|undefined):void{
    if(!origin)return;
    try{
        if(order?.sourceObject!==origin.actor||order.target?.obj!==origin.host||game.currentTick!==origin.admissionTick||
            !origin.actor.unitOrderTrait?.hasActualNeutralGarrisonOrder?.(order,false)||admitted.has(order))return;
        admitted.set(order,origin);
    }catch{/* Optional checkpoint origin never changes original action. */}
}
export function takeEasyNeutralGarrisonOrder(game:any,order:any,actor:any,host:any,
    eligible:(game:any,binding:EasyNeutralGarrisonAdmission,actor:any,host:any)=>boolean):EasyNeutralGarrisonBinding|undefined{
    const origin=admitted.get(order);
    if(!origin)return;
    admitted.delete(order);
    try{
        if(origin.actor!==actor||origin.host!==host||order?.sourceObject!==actor||order.target?.obj!==host||
            !actor.unitOrderTrait?.hasActualNeutralGarrisonOrder?.(order,true)||!Number.isSafeInteger(game.currentTick)||
            game.currentTick<origin.admissionTick||!eligible(game,origin,actor,host))return;
        return Object.freeze({...origin,creationTick:game.currentTick});
    }catch{return undefined;}
}
