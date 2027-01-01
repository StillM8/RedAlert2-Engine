import type {IniSection} from "@/data/IniSection";
import {ObjectType} from "@/engine/type/ObjectType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";

// Only literal own authored keys can prove the native inputs here. Unknown,
// inherited, empty or noncanonical authored fields are not native defaults.
const namePattern=/^[A-Za-z0-9_]+$/;
function ownText(section:IniSection|undefined,key:string):string|null|undefined{
    if(!section)return null;
    const keys=[...section.entries.keys()].filter(k=>k.toLowerCase()===key.toLowerCase());
    if(!keys.length)return !section.has(key)&&section.get(key)===undefined?null:undefined;
    if(keys.length!==1)return undefined;
    const value=section.entries.get(keys[0]);
    return typeof value==="string"?value.trim():undefined;
}
function ownList(section:IniSection|undefined,key:string):string[]|undefined{
    const value=ownText(section,key);
    if(value===null)return [];
    if(value===undefined)return undefined;
    const names=value.split(",").map(s=>s.trim());
    return names.length>0&&names.every(s=>namePattern.test(s))&&new Set(names).size===names.length?names:undefined;
}
function listed(ini:any,list:string,name:string):boolean{
    return namePattern.test(name)&&[...(ini?.getSection(list)?.entries??[])].filter(([k,v]:[string,unknown])=>
        /^(0|[1-9]\d*)$/.test(k)&&typeof v==="string"&&v.trim()===name).length===1;
}
function nativeParentCountry(ini:any,owner:any):string|undefined{
    const country=owner.country?.id;
    if(!country||!listed(ini,"Countries",country))return undefined;
    const section=ini.getSection(country);
    if(!section)return undefined;
    const parent=ownText(section,"ParentCountry");
    if(parent===undefined)return undefined;
    const id=parent===null?country:parent;
    return listed(ini,"Countries",id)&&ini.getSection(id)?id:undefined;
}
function nativeOwnable(ini:any,list:string,name:string,parent:string):boolean{
    if(!listed(ini,list,name))return false;
    return ownList(ini.getSection(name),"Owner")?.includes(parent)===true;
}
function positiveNativeThreshold(section:IniSection|undefined,key:string,fallback:number):boolean{
    const value=ownText(section,key);
    return value===null?fallback>0:typeof value==="string"&&/^[1-9]\d*$/.test(value)&&Number.isSafeInteger(Number(value))&&Number(value)<=0x7fffffff;
}
/** Native YR House::AI_Unit first handles resource gatherers/slave miners,
 * before counting ordinary missing members. Admit only when those branches
 * are provably inapplicable, not by assuming the project's missing economy AI
 * is native behavior. Known zero IQ also stays below native production IQ. */
export function isOrdinaryCampaignVehicleDemandPriorityInapplicable(context:any,owner:any):boolean{
    const ini=context.rules?.getIni?.();
    if(!ini||owner.mapHouse?.iq!==0||ownText(owner.mapHouse.section,"IQ")!=="0")return false;
    const iq=ini.getSection("IQ");
    if(!positiveNativeThreshold(iq,"Harvester",3)||!positiveNativeThreshold(iq,"Production",5)||
        !positiveNativeThreshold(iq,"MaxIQLevels",5))return false;
    const parent=nativeParentCountry(ini,owner);
    if(!parent)return false;
    const harvesters=ownList(ini.getSection("General"),"HarvesterUnit"),refineries=ownList(ini.getSection("AI"),"BuildRefinery");
    if(!harvesters||!refineries||!Array.isArray(context.rules.general?.harvesterUnit)||!Array.isArray(context.rules.ai?.buildRefinery)||
        JSON.stringify(harvesters)!==JSON.stringify(context.rules.general.harvesterUnit)||
        JSON.stringify(refineries)!==JSON.stringify(context.rules.ai.buildRefinery)||
        harvesters.some(n=>!listed(ini,"VehicleTypes",n)||!context.rules.hasObject(n,ObjectType.Vehicle))||
        refineries.some(n=>!listed(ini,"BuildingTypes",n)||!context.rules.hasObject(n,ObjectType.Building)))return false;
    // Low IQ blocks the first non-null harvester branch. Its presence also
    // excludes the else-if slave branch. If no such witness, only a genuinely
    // absent native refinery list (constructor empty) can prove that branch
    // cannot select a converted resource gathering vehicle.
    return (refineries.length===0&&ownText(ini.getSection("AI"),"BuildRefinery")===null)||
        harvesters.some(n=>nativeOwnable(ini,"VehicleTypes",n,parent));
}
export function isOrdinaryCampaignPaidVehicle(context:any,owner:any,rules:any):boolean{
    const ini=context.rules?.getIni?.(),parent=nativeParentCountry(ini,owner);
    return !!parent&&rules.type===ObjectType.Vehicle&&rules.locomotor===LocomotorType.Vehicle&&
        rules.movementZone===MovementZone.Normal&&rules.speedType===SpeedType.Track&&
        !rules.naval&&!rules.waterBound&&!rules.underwater&&!rules.consideredAircraft&&!rules.balloonHover&&!rules.harvester&&!rules.deployer&&!rules.deployFire&&
        !rules.organic&&!rules.nonVehicle&&!rules.carryall&&!rules.gunner&&!rules.openTopped&&
        !rules.spawned&&!rules.phobosNoManualMove&&!rules.unloadingClass&&
        nativeOwnable(ini,"VehicleTypes",rules.name,parent)&&
        isOrdinaryCampaignVehicleDemandPriorityInapplicable(context,owner);
}
