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
export function takeNeutralGarrisonOrder(game:any,order:any,actor:any,host:any,
    eligible:(game:any,actor:any,host:any)=>boolean):NeutralGarrisonBinding|undefined{
    const origin=admitted.get(order);
    if(!origin)return;
    admitted.delete(order);
    // The order may have waited under a previous movement task. Recheck
    // actual original neutral and human owner/eligibility at consumption.
    // A target that has become same-owner keeps the old ordinary route.
    try{
        if(origin.actor!==actor||origin.host!==host||origin.owner!==actor.owner||origin.neutralOwner!==host.owner||
            order?.sourceObject!==actor||order.target?.obj!==host||
            !actor.unitOrderTrait?.hasActualNeutralGarrisonOrder?.(order,true)||!Number.isSafeInteger(game.currentTick)||
            game.currentTick<origin.admissionTick||!eligible(game,actor,host))return;
        return Object.freeze({...origin,creationTick:game.currentTick});
    }catch{return undefined;}
}
