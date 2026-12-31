import type {PaidHarvesterOrigin,PaidHarvestReturnOrigin,PaidOreDockReceipt} from "./OrdinaryPaidOreUnloadType";

/** Only the initial ordinary paid spawn's real stationary gather wait. */
export const ORDINARY_PAID_ORE_GATHER_TASK="ordinary-paid-ore-gather-wait";
export const ORDINARY_PAID_ORE_GATHER_CHILD="ordinary-paid-ore-gather-countdown";
export interface InitialPaidGatherSource {
    readonly game:any;readonly actor:any;readonly paid:PaidHarvesterOrigin;readonly spawnTick:number;
    readonly prior?:{readonly ore:any;readonly tile:any;readonly receipt:PaidGatherPriorUnload};
}
/** Only a completed real first-cycle full unload, not an incoming receipt. */
export interface PaidGatherPriorUnload {
    readonly version:1;readonly firstCollection:PaidGatherCollectionReceipt;readonly returned:PaidHarvestReturnOrigin;
    readonly dock:PaidOreDockReceipt;readonly payoutTick:number;readonly beforeCredits:number;readonly afterCredits:number;
    readonly payout:number;
}
export interface PaidGatherCollectionReceipt {
    readonly version:1;readonly paid:PaidHarvesterOrigin;readonly actor:number;readonly owner:number;readonly factory:number;
    readonly oreId:number;readonly cell:{readonly rx:number;readonly ry:number};
    readonly initialBails:number;readonly previousBails:number;readonly currentBails:number;
    readonly cargo:number;readonly paidBails:number;readonly spawnTick:number;readonly startedTick:number;readonly collectionTick:number;
    readonly priorUnload?:PaidGatherPriorUnload;
}
export interface PaidGatherCollectionBinding {
    readonly source:InitialPaidGatherSource;readonly ore:any;readonly tile:any;readonly receipt:PaidGatherCollectionReceipt;
}
const initial=new WeakSet<object>();
const initialSources=new WeakSet<object>();
const children=new WeakMap<object,PaidGatherCollectionBinding>();
/** Only called from the original spawn-scheduled Gather creation, after the
 * existing real same-turn paid factory origin was recorded. Factory delivery
 * and the production queue may still be busy: do NOT demand idle here. */
export function takeInitialPaidGatherSource(game:any,actor:any,paid:PaidHarvesterOrigin|undefined):InitialPaidGatherSource|undefined{
    try{
        if(!paid||typeof paid!=="object"||initial.has(paid)||!Object.isFrozen(paid)||paid.version!==1||
            actor?.harvesterTrait?.getPaidOrdinaryOrigin?.()!==paid||paid.actor!==actor.id||
            paid.owner!==actor.owner?.playerListIndex||!Number.isSafeInteger(paid.tick)||paid.tick<0||
            paid.tick!==game.currentTick||!Number.isSafeInteger(paid.price)||paid.price<=0||
            actor.purchaseValue!==paid.price||!actor.isSpawned||!game.world.hasObjectId(actor.id)||
            game.world.getObjectById(actor.id)!==actor)return undefined;
        initial.add(paid);
        const source=Object.freeze({game,actor,paid,spawnTick:game.currentTick});
        initialSources.add(source);
        return source;
    }catch{return undefined;}
}
/** Actual first-spawn source identity cannot be reconstructed from its wire shape. */
export function isInitialPaidGatherSource(source:InitialPaidGatherSource):boolean{
    return initialSources.has(source);
}
export function bindPaidGatherChild(child:object,binding:PaidGatherCollectionBinding):void{
    children.set(child,binding);
}
export function getPaidGatherChildBinding(child:object):PaidGatherCollectionBinding|undefined{return children.get(child);}
