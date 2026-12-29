import type {IniSection} from "@/data/IniSection";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";

export interface GrinderEligibility {
    allowOwner:boolean;
    allow:string[];
    deny:string[];
}
export function readGrinderEligibility(ini:IniSection):GrinderEligibility|undefined {
    const names=(key:string)=>[...new Set<string>(ini.getArray(key).map(name=>name.trim().toUpperCase()).filter(Boolean))];
    const allowOwner=ini.getBool("Grinding.AllowOwner",true),allow=names("Grinding.AllowTypes"),deny=names("Grinding.DisallowTypes");
    if(allowOwner&&!allow.length&&!deny.length)return;
    return {allowOwner,allow,deny};
}
export function usesSelectedGrinderEligibility(building:any,world:any):GrinderEligibility|undefined {
    const rules=building?.rules;
    if(world?.rules?.phobosEdition!=="0.4.0.2"||!rules?.grinding||rules.cloning||rules.hospital)return;
    return rules.phobosGrinderEligibility;
}
export function isConventionalGroundGrinderUnit(unit:any):boolean {
    return !!((unit?.isInfantry?.()||unit?.isVehicle?.())&&unit.zone===ZoneType.Ground&&!unit.rules?.naval);
}
/** Bounded ordinary own-house land infantry/vehicle admission. Foreign
 * ownership and every other existing entry path keep their stock predicate. */
export function selectedOwnGrinderAllows(building:any,unit:any,world:any):boolean {
    const filter=usesSelectedGrinderEligibility(building,world);
    if(!filter||building.owner!==unit.owner)return true;
    if(!isConventionalGroundGrinderUnit(unit))return true;
    const name=String(unit.rules?.name??"").toUpperCase();
    return filter.allowOwner&&(!filter.allow.length||filter.allow.includes(name))&&!filter.deny.includes(name);
}
