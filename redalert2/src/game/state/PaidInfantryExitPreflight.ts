import {PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK} from "@/game/gameobject/task/PaidInfantryAdjacentTailExitType";
import {PAID_INFANTRY_TAIL_EXIT_TASK} from "@/game/gameobject/task/PaidInfantryTailExitType";
import {PAID_INFANTRY_EXIT_TASK} from "@/game/gameobject/task/PaidInfantryExitType";
import {ObjectType} from "@/engine/type/ObjectType";
import {preflightPaidExitOccupancy} from "./PaidExitOccupancyPreflight";
import type {WorldObjectState,WorldStateSnapshot} from "./WorldStateSnapshot";
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function capture(task:any):any{
    return task?.capturePaidInfantryExitCheckpoint?.()??task?.capturePaidInfantryTailCheckpoint?.()??task?.capturePaidInfantryAdjacentTailCheckpoint?.();
}
function isPaidInfantryExitType(type:unknown):boolean{
    return type===PAID_INFANTRY_EXIT_TASK||type===PAID_INFANTRY_TAIL_EXIT_TASK||type===PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK;
}
function active(game:any):any[]{
    const members=[];
    for(const actor of game?.world?.getAllObjects?.()??[]){
        if(!actor.isInfantry?.())continue;
        const tasks=actor.unitOrderTrait?.getTasks?.()??[];
        if(tasks.some((t:any)=>t.isUnsupportedPostClearPaidExit?.()))
            throw Error("Unsupported unclassified-move-subclass: post-clear paid infantry exit");
        if(tasks.some((t:any)=>capture(t)))members.push(actor);
    }
    return members;
}
/** Factory/rally state is intentionally not generalized. At the action
 * replay catch-up boundary, the active concrete paid task embeds the
 * actual delivery member/rally/ticket identity and proves it before any
 * world state mutation. */
export function preflightPaidInfantryExit(parsed:WorldStateSnapshot,game:any,resolveObject:(id:number)=>any,
    liveRecord:(o:any)=>WorldObjectState,objectKey:(trait:any)=>string,strict:boolean):void{
    if(!strict)return;
    const records=[...parsed.objects,...parsed.limboObjects],byId=new Map(records.map(o=>[o.id,o]));
    const contains=(state:any)=>{
        const stack=Array.isArray(state?.tasks)?[...state.tasks]:[];
        while(stack.length){const t=stack.pop();if(isPaidInfantryExitType(t?.type))return true;
            if(Array.isArray(t?.children))stack.push(...t.children);}
        return false;
    };
    const candidates=new Set(records.filter(o=>o.traits.some(t=>contains(t.state))).map(o=>o.id));
    for(const actor of active(game))candidates.add(actor.id);
    const hosts=new Set<number>();
    for(const id of candidates){
        const actor=resolveObject(id),saved=byId.get(id),task=actor?.unitOrderTrait?.getCurrentTask?.(),desc=capture(task);
        if(!actor||!saved||!desc||parsed.tick!==game.currentTick||!isPaidInfantryExitType(desc.type)||desc.actor!==id)
            throw Error("Invalid paid infantry exit exact replay source "+id);
        const host=resolveObject(desc.host),savedHost=byId.get(desc.host),house=parsed.players.find(p=>p.index===actor.owner.playerListIndex);
        if(!host||!savedHost||hosts.has(host.id)||!parsed.objects.includes(saved)||!parsed.objects.includes(savedHost)||
            actor.owner!==host.owner||saved.ownerIndex!==savedHost.ownerIndex||
            !house||house.credits!==desc.credits||house.unitsBuilt?.[String(ObjectType.Infantry)]!==desc.built)
            throw Error("Invalid paid infantry exit owner, host or economic identity "+id);
        if(!same(house.buildLimitState,actor.owner.captureBuildLimitState?.()))
            throw Error("Invalid paid infantry exit owner build history "+id);
        hosts.add(host.id);
        if(!same(saved,liveRecord(actor))||!same(savedHost,liveRecord(host)))
            throw Error("Invalid paid infantry exit body, path, member or ticket "+id);
        const extra=desc.type===PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK?
            [desc.releaseReceipt.rally,desc.releaseReceipt.releasedFrom,desc.releaseReceipt.firstWaypoint]
                .map((p:any)=>game.map.tiles.getByMapCoords(p.rx,p.ry)):[];
        if(extra.some((tile:any)=>!tile))throw Error("Invalid paid infantry adjacent tail occupancy cell");
        preflightPaidExitOccupancy(parsed,game,actor,host,liveRecord,extra);
        for(const record of records){
            if(record===saved||record===savedHost)continue;
            const obj=resolveObject(record.id);
            const has=(key:string,trait:any,check:(s:any)=>boolean)=>record.traits.some(t=>(t.key===key||(trait&&t.key===objectKey(trait)))&&check(t.state));
            if(has("TransportTrait",obj?.transportTrait,t=>t?.heldUnitIds?.includes?.(id)||t?.loadQueueUnitIds?.includes?.(id))||
                has("GarrisonTrait",obj?.garrisonTrait,t=>t?.occupantObjectIds?.includes?.(id))||
                has("ares-carryall-hold",obj?.carryallTrait,t=>t?.cargoId===id))
                throw Error("Invalid paid infantry exit member also held by another container "+id);
        }
    }
}
/** Production is stored separately from the canonical world. This narrow
 * gate checks the *existing live* production state for actual active paid
 * exits, never reconstructing an in-flight factory or reissuing a ticket. */
export function preflightPaidInfantryExitProduction(game:any,snapshot:unknown,strict=true):void{
    if(!strict)return;
    const actors=active(game);
    if(!actors.length)return;
    // The extension envelope duplicates the canonical world's movement record.
    // Validate the replayed active member before either envelope is allowed
    // to mutate state. Never infer who needs this check from incoming rows.
    const moves=(snapshot as any)?.moveStates;
    if(!Array.isArray(moves))throw Error("Invalid paid infantry exit movement snapshot");
    for(const actor of actors){
        const rows=moves.filter((r:any)=>r?.objectId===actor.id),live=actor.moveTrait?.captureState?.();
        if(rows.length!==1||!live||!same(rows[0].state,live))
            throw Error("Invalid paid infantry exit movement snapshot "+actor.id);
    }
    const records=(snapshot as any)?.players;
    if(!Array.isArray(records))throw Error("Invalid paid infantry exit production snapshot");
    for(const owner of new Set(actors.map(o=>o.owner))){
        const entries=records.filter((r:any)=>r?.playerListIndex===owner.playerListIndex);
        if(entries.length!==1||!same(entries[0].productionState,owner.production?.captureState?.()))
            throw Error("Invalid paid infantry exit production snapshot "+owner.playerListIndex);
        if(!same(entries[0].buildLimitState,owner.captureBuildLimitState?.()))
            throw Error("Invalid paid infantry exit owner build history "+owner.playerListIndex);
    }
}

/** This new replay-derived capability needs both offered envelopes whenever
 * a checkpoint is actually offered. Ordinary record-only playback stays
 * natural. Check the exact production and movement envelope before either
 * world or extension state can mutate the independently replayed task. */
export function preflightAdjacentInfantryTailResume(game:any,worldState:unknown,extensionState:unknown):void{
    if(worldState===undefined&&extensionState===undefined)return;
    const current=(game?.world?.getAllObjects?.()??[]).some((actor:any)=>
        actor.isInfantry?.()&&actor.unitOrderTrait?.getCurrentTask?.()?.capturePaidInfantryAdjacentTailCheckpoint?.());
    const contains=(state:any):boolean=>{
        const stack=Array.isArray(state?.tasks)?[...state.tasks]:[];
        while(stack.length){const t=stack.pop();if(t?.type===PAID_INFANTRY_ADJACENT_TAIL_EXIT_TASK)return true;
            if(Array.isArray(t?.children))stack.push(...t.children);}
        return false;
    };
    const w=worldState as any;
    const records=[...(Array.isArray(w?.objects)?w.objects:[]),...(Array.isArray(w?.limboObjects)?w.limboObjects:[])];
    const offered=records.some((o:any)=>Array.isArray(o?.traits)&&o.traits.some((t:any)=>contains(t?.state)));
    if(!current&&!offered)return;
    if(!current||!offered||worldState===undefined||extensionState===undefined)
        throw Error("Invalid paid infantry adjacent tail exact replay checkpoint envelopes");
    preflightPaidInfantryExitProduction(game,extensionState);
}
