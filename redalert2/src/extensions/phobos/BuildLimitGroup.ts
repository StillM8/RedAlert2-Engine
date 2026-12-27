import { ObjectType } from "@/engine/type/ObjectType";

/**
 * Phobos v0.4.0.2's single-total, owned-now group check. The qualified
 * subset has unique ordinary techno members, one positive total, positive
 * integer factors, no alternate deploy/upgrade form or queue/extra-limit
 * mode. Unsupported combinations leave existing availability intact.
 */
export function phobosOwnedBuildLimitReached(item:any,player:any,rules:any):boolean {
    if(rules?.phobosEdition!=="0.4.0.2") return false;
    const ini=item?.ini;
    const types:string[] = ini?.getArray("BuildLimitGroup.Types") ?? [];
    if(!types.length||item.deploysInto||item.undeploysInto||item.powersUpBuilding) return false;
    const limits:number[] = ini.getNumberArray("BuildLimitGroup.Nums");
    if(limits.length!==1||!Number.isSafeInteger(limits[0])||limits[0]<=0||
       ini.getBool("BuildLimitGroup.ContentIfAnyMatch")||
       ini.getBool("BuildLimitGroup.NotBuildableIfQueueMatch")||
       ["Types","Nums","MaxCount","MaxNum"].some(suffix=>
           ini.getString("BuildLimitGroup.ExtraLimit."+suffix).trim())) return false;
    const normalize=(name:string)=>name.trim().toLowerCase();
    const registry = [rules.buildingRules,rules.infantryRules,rules.vehicleRules,rules.aircraftRules];
    const factor=(type:any)=>type.ini?.getNumber("BuildLimitGroup.Factor",1)??1;
    const itemFactor=factor(item);
    if(!Number.isSafeInteger(itemFactor)||itemFactor<=0) return false;
    const members=new Map<string,{type:ObjectType;factor:number}>();
    for(const typeName of types){
        const name=normalize(typeName);
        if(!name||members.has(name))return false;
        const matches=registry.flatMap(map=>[...map.values()].filter((v:any)=>normalize(v.name)===name));
        if(matches.length!==1)return false;
        const member=matches[0];
        const weight=factor(member);
        if(member.deploysInto||member.undeploysInto||member.powersUpBuilding||
            !Number.isSafeInteger(weight)||weight<=0)return false;
        members.set(name,{type:member.type,factor:weight});
    }
    let sum=0;
    for(const owned of player.getOwnedObjects(true)){
        const member=members.get(normalize(owned.name));
        if(member&&member.type===owned.type&&!owned.isDestroyed&&!owned.isDisposed)sum+=member.factor;
    }
    // Pinned HouseExt::BuildLimitGroupCheck compares sum against
    // limit + 1 - the candidate's own factor (not the members' weights).
    return sum>=limits[0]+1-itemFactor;
}
