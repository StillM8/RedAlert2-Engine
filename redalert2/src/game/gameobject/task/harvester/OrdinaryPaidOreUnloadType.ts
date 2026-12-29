/** Dependency-free identifiers and replay receipts for the bounded ordinary
 * paid harvester's actual full-ore return and docked unloading wait. */
export const ORDINARY_PAID_ORE_UNLOAD_TASK="ordinary-paid-ore-unload-wait";
export const ORDINARY_PAID_ORE_UNLOAD_CHILD="ordinary-paid-ore-unload-countdown";
export interface PaidHarvesterOrigin{
    readonly version:1;readonly actor:number;readonly owner:number;readonly factory:number;readonly price:number;readonly tick:number;
}
export interface PaidHarvestReturnOrigin{
    readonly version:1;readonly paid:PaidHarvesterOrigin;readonly oreId:number;readonly cell:{readonly rx:number;readonly ry:number};
    readonly bails:number;readonly cargo:number;readonly tick:number;
}
export interface PaidOreDockReceipt{
    readonly version:1;readonly actor:number;readonly refinery:number;readonly slot:0;readonly tick:number;
}
