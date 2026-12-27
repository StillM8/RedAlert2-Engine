import {PLAYER_BOARDING_TASK,PLAYER_BOARDING_INSIDE_TASK} from "@/game/gameobject/task/PlayerGroundTransportCheckpoint";
import type {WorldObjectState,WorldStateSnapshot} from "./WorldStateSnapshot";

/** The only supported boarding checkpoint is exact action-replay catch-up
 * with the live explicit first rider and stationary ordinary host already
 * established. Comparing canonical data before mutation prevents a forged
 * task or queue from creating/dropping cargo or moving an unrelated object. */
export function preflightPlayerGroundBoarding(
    parsed:WorldStateSnapshot,game:any,resolveObject:(id:number)=>any,
    liveRecord:(o:any)=>WorldObjectState,objectKey:(trait:any)=>string,strict:boolean
):void{
    if(!strict)return;
    const records=[...parsed.objects,...parsed.limboObjects],byId=new Map(records.map(o=>[o.id,o]));
    const candidates=new Set<number>();
    const contains=(state:any)=>{
        const stack=Array.isArray(state?.tasks)?[...state.tasks]:[];
        while(stack.length){
            const t=stack.pop();
            if(t?.type===PLAYER_BOARDING_TASK||t?.type===PLAYER_BOARDING_INSIDE_TASK)return true;
            if(Array.isArray(t?.children))stack.push(...t.children);
        }
        return false;
    };
    for(const record of records)if(record.traits.some(t=>contains(t.state)))candidates.add(record.id);
    for(const actor of game?.world?.getAllObjects?.()??[]){
        if(actor.isInfantry?.()&&actor.unitOrderTrait?.getTasks?.().some((t:any)=>t.capturePlayerGroundBoardingCheckpoint?.()))
            candidates.add(actor.id);
    }
    // JSON equality follows the actual canonical capture/replay encoding,
    // including omission of undefined fields; this is deliberately not an
    // arbitrary later path/ownership rollback codec.
    const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
    const entry=(record:WorldObjectState,trait:any)=>{
        if(!trait)return undefined;
        const list=record.traits.filter(t=>t.key===objectKey(trait));
        if(list.length!==1)throw Error("Invalid player ground boarding trait identity "+record.id);
        return list[0].state;
    };
    const sameBody=(saved:WorldObjectState,live:WorldObjectState)=>saved.id===live.id&&saved.type===live.type&&saved.name===live.name&&
        saved.ownerIndex===live.ownerIndex&&saved.spawned&&live.spawned&&same(saved.limbo,live.limbo)&&
        same(saved.position,live.position)&&same(saved.core,live.core);
    for(const id of candidates){
        const actor=resolveObject(id),saved=byId.get(id),task=actor?.unitOrderTrait?.getCurrentTask?.();
        const descriptor=task?.capturePlayerGroundBoardingCheckpoint?.();
        if(!actor||!saved||!descriptor||parsed.tick!==game.currentTick||
            descriptor.type!==PLAYER_BOARDING_TASK||descriptor.actor!==id)
            throw Error("Invalid player ground boarding exact replay source "+id);
        const host=resolveObject(descriptor.host),savedHost=byId.get(descriptor.host);
        if(!host||!savedHost||!parsed.objects.includes(saved)||!parsed.objects.includes(savedHost)||actor.owner!==host.owner||saved.ownerIndex!==savedHost.ownerIndex)
            throw Error("Invalid player ground boarding host or owner "+id);
        const liveActor=liveRecord(actor),liveHost=liveRecord(host);
        if(!sameBody(saved,liveActor)||!sameBody(savedHost,liveHost)||
            !actor.unitOrderTrait||!actor.moveTrait||!host.unitOrderTrait||!host.moveTrait||!host.transportTrait||
            !same(entry(saved,actor.unitOrderTrait),entry(liveActor,actor.unitOrderTrait))||
            !same(entry(saved,actor.moveTrait),entry(liveActor,actor.moveTrait))||
            !same(entry(savedHost,host.unitOrderTrait),entry(liveHost,host.unitOrderTrait))||
            !same(entry(savedHost,host.moveTrait),entry(liveHost,host.moveTrait))||
            !same(entry(savedHost,host.transportTrait),entry(liveHost,host.transportTrait)))
            throw Error("Invalid player ground boarding actor, path, or load queue "+id);
        // The one explicitly known queue is not containment yet. No second
        // ordinary container may also list the still-spawned rider.
        for(const record of records){
            const object=resolveObject(record.id);
            if(object===host)continue;
            // Constructor keys in a bundled renderer can differ from source
            // names. Use the actual registered key for existing holders and
            // the format's canonical keys for spawned-on-restore records.
            const has=(key:string,trait:any,check:(s:any)=>boolean)=>record.traits.some(t=>
                (t.key===key||(trait&&t.key===objectKey(trait)))&&check(t.state));
            if(has("TransportTrait",object?.transportTrait,t=>t?.heldUnitIds?.includes?.(id)||t?.loadQueueUnitIds?.includes?.(id))||
                has("GarrisonTrait",object?.garrisonTrait,t=>t?.occupantObjectIds?.includes?.(id))||
                has("ares-carryall-hold",object?.carryallTrait,t=>t?.cargoId===id))
                throw Error("Invalid player ground boarding rider has another holder "+id);
        }
    }
}
