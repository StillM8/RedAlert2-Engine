/** No general repair or movement task registry. This leaf identifies only
 * the independently replayed, settled ordinary paid repair pulse clock. */
export const ORDINARY_PAID_DEPOT_REPAIR_KEY="ordinaryPaidDepotRepairClock";
export interface OrdinaryPaidDepotDelivery {
    readonly version:1;readonly actor:number;readonly owner:number;readonly factory:number;readonly price:number;readonly tick:number;
    readonly rally:{readonly rx:number;readonly ry:number};
}
export interface OrdinaryPaidDepotDock {
    readonly version:1;readonly actor:number;readonly host:number;readonly owner:number;readonly slot:0;readonly tick:number;
    readonly hp:number;readonly credits:number;readonly rally:{readonly rx:number;readonly ry:number};
}
export interface OrdinaryPaidDepotPulse {
    readonly version:1;readonly actor:number;readonly host:number;readonly tick:number;
    readonly beforeHp:number;readonly afterHp:number;readonly beforeCredits:number;readonly afterCredits:number;
    readonly fee:number;readonly amount:number;
}
