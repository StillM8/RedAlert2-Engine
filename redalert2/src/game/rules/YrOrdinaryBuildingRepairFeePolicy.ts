import {ObjectType} from "@/engine/type/ObjectType";
import type {MultiEngineerPolicy} from "./MultiEngineerPolicy";
import {isMountedStockYrLegacyProfile,type YrAreaArmorProfile} from "./YrOrdinaryAreaArmorPolicy";

export const YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY="yr-ordinary-building-repair-whole-fee-v1" as const;
export type YrOrdinaryBuildingRepairFeePolicy="legacy"|typeof YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY;
export function resolveYrOrdinaryBuildingRepairFeePolicy(profile:YrAreaArmorProfile|undefined,
    policy:MultiEngineerPolicy,npatch:string,phobos:string):YrOrdinaryBuildingRepairFeePolicy {
    return isMountedStockYrLegacyProfile(profile,policy,npatch,phobos)?YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY:"legacy";
}
const positiveInt=(n:number)=>Number.isSafeInteger(n)&&n>0&&n<=0x7fffffff;
// Scope: source-matched native Raw_Cost/Repair_Cost/Repair_Step for
// conventional paid human buildings. Explicitly hold discounted prices,
// special pads/free units, upgrades, and unsupported floating boundaries.
export function quoteYrOrdinaryBuildingRepairFee(building:any,game:any,step:number,percent:number):number|undefined{
    if(game.rules.yrOrdinaryBuildingRepairFeePolicy!==YR_ORDINARY_BUILDING_REPAIR_FEE_POLICY||
        !building.isBuilding()||building.owner.isAi||building.owner.isNeutral||building.owner.isObserver||
        !building.isSpawned||building.isDisposed||building.isDestroyed||
        building.aresUpgradeTrait||building.helipadTrait||building.dockTrait||
        building.rules?.freeUnit||building.rules?.helipad||building.rules?.refinery||
        game.rules.general.repair.repairStopOnInsufficientFunds!==true)return undefined;
    const name=building.name,raw=building.rules?.cost,max=building.healthTrait.maxHitPoints,hp=building.healthTrait.getHitPoints();
    if(!positiveInt(raw)||raw!==building.purchaseValue||!positiveInt(max)||max!==building.rules.strength||
        !positiveInt(step)||step>max||!positiveInt(hp)||hp>=max||
        !Number.isSafeInteger(building.owner.credits)||building.owner.credits<0||
        !Number.isFinite(percent)||percent<=0||percent>1)return undefined;
    // Native BuildingTypeClass::Raw_Cost can reduce aircraft-pad cost;
    // refuse actual authored pad associations even if Helipad is absent.
    for(const aircraft of game.rules.general.padAircraft??[]){
        if(!game.rules.hasObject(aircraft,ObjectType.Aircraft))return undefined;
        const docking=game.rules.getObject(aircraft,ObjectType.Aircraft).dock;
        if(!Array.isArray(docking)||docking.includes(name))return undefined;
    }
    const denominator=Math.floor(max/step),base=Math.floor(raw/denominator);
    const ordinary=Math.floor(base*percent),nativeFloat=Math.floor(Math.fround(Math.fround(base)*Math.fround(percent)));
    if(ordinary!==nativeFloat||!Number.isSafeInteger(ordinary)||ordinary>0x7fffffff)return undefined;
    return Math.max(1,ordinary);
}
