import { ObjectType } from "@/engine/type/ObjectType";

/**
 * Phobos v0.4.0.2's single-total, owned-now group check. The qualified
 * subset has unique ordinary techno members, one positive total, positive
 * integer factors, no alternate deploy/upgrade form or queue/extra-limit
 * mode. Unsupported combinations leave existing availability intact.
 */
interface OwnedGroupState {
    total:number;
    memberTotal:number;
    itemFactor:number;
    members:Map<string,{type:ObjectType;factor:number}>;
}
const normalize=(name:string)=>name.trim().toLowerCase();

function readOwnedGroup(item:any,player:any,rules:any):OwnedGroupState|undefined {
    if(rules?.phobosEdition!=="0.4.0.2") return undefined;
    const ini=item?.ini;
    const types:string[] = ini?.getArray("BuildLimitGroup.Types") ?? [];
    if(!types.length||item.deploysInto||item.undeploysInto||item.powersUpBuilding) return undefined;
    const limits:number[] = ini.getNumberArray("BuildLimitGroup.Nums");
    if(limits.length!==1||!Number.isSafeInteger(limits[0])||limits[0]<=0||
       ini.getBool("BuildLimitGroup.ContentIfAnyMatch")||
       ini.getBool("BuildLimitGroup.NotBuildableIfQueueMatch")||
       ["Types","Nums","MaxCount","MaxNum"].some(suffix=>
           ini.getString("BuildLimitGroup.ExtraLimit."+suffix).trim())) return undefined;
    const registry = [rules.buildingRules,rules.infantryRules,rules.vehicleRules,rules.aircraftRules];
    const factor=(type:any)=>type.ini?.getNumber("BuildLimitGroup.Factor",1)??1;
    const itemFactor=factor(item);
    if(!Number.isSafeInteger(itemFactor)||itemFactor<=0) return undefined;
    const members=new Map<string,{type:ObjectType;factor:number}>();
    for(const typeName of types){
        const name=normalize(typeName);
        if(!name||members.has(name))return undefined;
        const matches=registry.flatMap(map=>[...map.values()].filter((v:any)=>normalize(v.name)===name));
        if(matches.length!==1)return undefined;
        const member=matches[0];
        const weight=factor(member);
        if(member.deploysInto||member.undeploysInto||member.powersUpBuilding||
            !Number.isSafeInteger(weight)||weight<=0)return undefined;
        members.set(name,{type:member.type,factor:weight});
    }
    let sum=0;
    for(const owned of player.getOwnedObjects(true)){
        const member=members.get(normalize(owned.name));
        if(member&&member.type===owned.type&&!owned.isDestroyed&&!owned.isDisposed)sum+=member.factor;
    }
    // Pinned HouseExt::BuildLimitGroupCheck compares sum against
    // limit + 1 - the candidate's own factor (not the members' weights).
    return {total:limits[0],memberTotal:sum,itemFactor,members};
}

export function phobosOwnedBuildLimitReached(item:any,player:any,rules:any):boolean {
    const group=readOwnedGroup(item,player,rules);
    return !!group&&group.memberTotal>=group.total+1-group.itemFactor;
}

/**
 * Single-record queue trim for the ordinary member candidate. Native
 * QueuedNum excludes an allocated factory object: here the paid head has
 * no world object yet, so it remains a reservation until delivery/placement.
 * When another different group member has a pending item, leave the
 * unqualified cross-queue cancellation ordering unchanged.
 */
export function phobosOwnedGroupQueueExcess(item:any,player:any,rules:any,queue:any):number {
    const group=readOwnedGroup(item,player,rules);
    if(!group||!group.members.has(normalize(item.name)))return 0;
    const records=queue.find(item);
    if(records.length!==1)return 0;
    const record=records[0];
    for(const otherQueue of player.production.getAllQueues()){
        for(const pending of otherQueue.getAll()){
            if(pending===record)continue;
            const member=group.members.get(normalize(pending.rules.name));
            if(member&&member.type===pending.rules.type)return 0;
        }
    }
    const reserved=record.quantity*group.itemFactor;
    const excess=group.memberTotal+reserved-group.total;
    return excess>0?Math.min(record.quantity,Math.ceil(excess/group.itemFactor)):0;
}
