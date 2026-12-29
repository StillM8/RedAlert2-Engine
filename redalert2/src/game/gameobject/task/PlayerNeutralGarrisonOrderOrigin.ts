/** Private one-use runtime authority for the actual explicitly admitted
 * ordinary neutral Garrison order, never restored from serialized OrderState.
 * The source-side direct validation and canonical neutral geometry live in
 * PlayerNeutralGroundGarrisonCheckpoint. No simulation behavior here. */
export interface NeutralGarrisonAdmission {
    readonly actor:any;
    readonly host:any;
    readonly owner:any;
    readonly neutralOwner:any;
    readonly capacity:3;
    readonly admissionTick:number;
}
export interface NeutralGarrisonBinding extends NeutralGarrisonAdmission {
    readonly creationTick:number;
}
const admitted=new WeakMap<object,NeutralGarrisonAdmission>();
export function hasNeutralGarrisonOrderOrigin(order:object):boolean{return admitted.has(order);}
export function rememberNeutralGarrisonOrder(game:any,order:any,origin:NeutralGarrisonAdmission|undefined):void{
    if(!origin)return;
    // Optional checkpoint bookkeeping must not affect ordinary orders.
    try{
        if(order?.sourceObject!==origin.actor||order.target?.obj!==origin.host||game.currentTick!==origin.admissionTick||
            !origin.actor.unitOrderTrait?.hasActualNeutralGarrisonOrder?.(order,false)||admitted.has(order))return;
        admitted.set(order,origin);
    }catch{/* Unsupported origin stays unclassified. */}
}
export function takeNeutralGarrisonOrder(game:any,order:any,actor:any,host:any):NeutralGarrisonBinding|undefined{
    const origin=admitted.get(order);
    if(!origin)return;
    admitted.delete(order);
    if(origin.actor!==actor||origin.host!==host||order?.sourceObject!==actor||order.target?.obj!==host||
        !actor.unitOrderTrait?.hasActualNeutralGarrisonOrder?.(order,true)||!Number.isSafeInteger(game.currentTick)||
        game.currentTick<origin.admissionTick)return;
    return Object.freeze({...origin,creationTick:game.currentTick});
}
