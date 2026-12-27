import type {IniSection} from "@/data/IniSection";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";

export interface GroundDockRepair {
    rate?:number;
    step?:number;
    percent?:number;
    useCost?:boolean;
}

export function readGroundDockRepair(ini:IniSection):GroundDockRepair|undefined {
    const finite=(key:string,valid:(n:number)=>boolean)=>{
        if(!ini.getString(key).trim())return;
        const n=ini.getNumber(key,NaN);
        return Number.isFinite(n)&&valid(n)?n:undefined;
    };
    const rate=finite("Units.RepairRate",n=>n>0&&n*900<=Number.MAX_SAFE_INTEGER);
    const step=finite("Units.RepairStep",n=>Number.isSafeInteger(n)&&n>0);
    const percent=finite("Units.RepairPercent",n=>n>=0);
    const cost=ini.getString("Units.UseRepairCost").trim().toLowerCase();
    const useCost=["yes","true","on","1"].includes(cost)?true:["no","false","off","0"].includes(cost)?false:undefined;
    if(rate===undefined&&step===undefined&&percent===undefined&&useCost===undefined)return;
    return {rate,step,percent,useCost};
}

/** Qualified path: ordinary ready repair docks with conventional ground
 * vehicles. Keep every existing stock/aircraft/hospital/other dock path. */
export function selectedGroundDockRepair(building:any,world:any,units:readonly any[]):GroundDockRepair|undefined {
    if(world?.rules?.phobosEdition!=="0.4.0.2")return;
    const rules=building.rules,override=rules.phobosGroundDockRepair;
    if(!override||!rules.unitRepair||rules.unitReload||rules.hospital||!units.length)return;
    if(!units.every(unit=>unit.isVehicle?.()&&unit.zone===ZoneType.Ground&&!unit.rules.organic))return;
    return override;
}

export function repairDockVehicle(unit:any,world:any,building:any,settings:GroundDockRepair):boolean {
    const defaults=world.rules.general.repair;
    const hp=unit.healthTrait.getHitPoints(),max=unit.healthTrait.getMaxHitPoints();
    const step=settings.step??Math.floor(defaults.repairStep);
    const amount=Math.min(step,max-hp);
    if(!Number.isSafeInteger(step)||step<=0||!Number.isFinite(amount)||amount<=0)return false;
    let fee=0;
    if(settings.useCost!==false){
        const percent=settings.percent??defaults.repairPercent;
        // Pinned Phobos uses the techno definition price and strength rather
        // than the paid/discounted ticket. Bill the whole authorized step;
        // even zero percent has a minimum 1 credit unless cost is disabled.
        const base=unit.rules.cost,strength=unit.rules.strength;
        if(!Number.isFinite(base)||base<0||!Number.isFinite(strength)||strength<=0||
            !Number.isFinite(percent)||percent<0)return false;
        const value=base/(strength/step)*percent;
        if(!Number.isFinite(value)||value>Number.MAX_SAFE_INTEGER)return false;
        fee=Math.max(1,Math.trunc(value));
        if(unit.owner.credits<fee)return false;
    }
    unit.owner.credits-=fee;
    unit.healthTrait.healBy(amount,building,world);
    return true;
}
