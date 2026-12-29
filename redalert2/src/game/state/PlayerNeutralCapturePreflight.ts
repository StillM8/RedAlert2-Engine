import {PLAYER_NEUTRAL_CAPTURE_TASK,PLAYER_NEUTRAL_CAPTURE_INSIDE_TASK} from "@/game/gameobject/task/PlayerNeutralCaptureCheckpoint";
import type {WorldObjectState,WorldStateSnapshot} from "./WorldStateSnapshot";

/** This is deliberately exact action-replay catch-up, not arbitrary rewind
 * or a new general-purpose building entry/ownership codec. */
export function preflightPlayerNeutralCapture(
    parsed:WorldStateSnapshot,game:any,resolveObject:(id:number)=>any,
    liveRecord:(o:any)=>WorldObjectState,objectKey:(trait:any)=>string,strict:boolean
):void{
    if(!strict)return;
    const records=[...parsed.objects,...parsed.limboObjects],byId=new Map(records.map(o=>[o.id,o]));
    const contains=(state:any)=>{
        const stack=Array.isArray(state?.tasks)?[...state.tasks]:[];
        while(stack.length){
            const t=stack.pop();
            if(t?.type===PLAYER_NEUTRAL_CAPTURE_TASK||t?.type===PLAYER_NEUTRAL_CAPTURE_INSIDE_TASK)return true;
            if(Array.isArray(t?.children))stack.push(...t.children);
        }
        return false;
    };
    const candidates=new Set(records.filter(o=>o.traits.some(t=>contains(t.state))).map(o=>o.id));
    for(const actor of game?.world?.getAllObjects?.()??[]){
        if(actor.isInfantry?.()&&actor.unitOrderTrait?.getTasks?.().some((t:any)=>t.isUnsupportedPlayerNeutralGrinderCapture?.()))
            throw Error("Unsupported unclassified-task: player neutral grinder capture");
        if(actor.isInfantry?.()&&actor.unitOrderTrait?.getTasks?.().some((t:any)=>t.capturePlayerNeutralCaptureCheckpoint?.()))candidates.add(actor.id);
    }
    const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b),hosts=new Set<number>();
    for(const id of candidates){
        const actor=resolveObject(id),saved=byId.get(id),task=actor?.unitOrderTrait?.getCurrentTask?.();
        const descriptor=task?.capturePlayerNeutralCaptureCheckpoint?.();
        if(!actor||!saved||!descriptor||parsed.tick!==game.currentTick||descriptor.type!==PLAYER_NEUTRAL_CAPTURE_TASK||descriptor.actor!==id)
            throw Error("Invalid player neutral capture exact replay source "+id);
        const host=resolveObject(descriptor.host),savedHost=byId.get(descriptor.host);
        if(!host||!savedHost||hosts.has(host.id)||!parsed.objects.includes(saved)||!parsed.objects.includes(savedHost)||
            actor.owner===host.owner||saved.ownerIndex===savedHost.ownerIndex||!host.owner?.isNeutral)
            throw Error("Invalid player neutral capture actor or host "+id);
        hosts.add(host.id);
        // Capture consumes one engineer and awards one existing player
        // counter. Exact action replay must not invent a prior capture.
        const house=parsed.players.find(p=>p.index===actor.owner.playerListIndex);
        if(!house||house.buildingsCaptured!==(actor.owner.buildingsCaptured??0))
            throw Error("Invalid player neutral capture counter "+id);

        // Includes actual concrete order/move/last tile, full live membership
        // and canonical host state, all before any world mutation.
        if(!same(saved,liveRecord(actor))||!same(savedHost,liveRecord(host)))
            throw Error("Invalid player neutral capture body, path or membership "+id);
        for(const record of records){
            if(record===saved||record===savedHost)continue;
            const object=resolveObject(record.id);
            const has=(key:string,trait:any,check:(s:any)=>boolean)=>record.traits.some(t=>(t.key===key||(trait&&t.key===objectKey(trait)))&&check(t.state));
            if(has("TransportTrait",object?.transportTrait,t=>t?.heldUnitIds?.includes?.(id)||t?.loadQueueUnitIds?.includes?.(id))||
                has("GarrisonTrait",object?.garrisonTrait,t=>t?.occupantObjectIds?.includes?.(id))||
                has("ares-carryall-hold",object?.carryallTrait,t=>t?.cargoId===id)||
                has("UnitOrderTrait",object?.unitOrderTrait,t=>t?.orders?.some?.((o:any)=>o?.target?.objectId===host.id)))
                throw Error("Invalid player neutral capture competing actor or holder "+id);
        }
    }
}
