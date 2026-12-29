import {ObjectType} from "@/engine/type/ObjectType";
import {getFoundationCells,type Foundation} from "@/game/art/Foundation";
import {BridgeOverlayTypes} from "@/game/map/BridgeOverlayTypes";
import {ORDINARY_PAID_ORE_UNLOAD_TASK,ORDINARY_PAID_ORE_UNLOAD_CHILD} from "@/game/gameobject/task/harvester/OrdinaryPaidOreUnloadType";
import type {WorldObjectState,WorldStateSnapshot} from "./WorldStateSnapshot";

const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
function active(game:any):any[]{
    const members=[];
    for(const actor of game?.world?.getAllObjects?.()??[]){
        if(!actor.isVehicle?.()||!actor.harvesterTrait)continue;
        const tasks=actor.unitOrderTrait?.getTasks?.()??[];
        if(tasks.some((t:any)=>t.isUnsupportedOrdinaryPaidOreUnload?.()))
            throw Error("Unsupported unclassified-task: unqualified ordinary paid ore return phase");
        if(tasks.some((t:any)=>t?.captureOrdinaryPaidOreUnloadCheckpoint?.()))members.push(actor);
    }
    return members;
}
/** Only the existing source and berth occupy the two cells proved by the
 * concrete receipt. A different anchor/bridge can also claim either cell. */
function preflightOreOccupancy(parsed:WorldStateSnapshot,game:any,cells:any[],liveRecord:(o:any)=>WorldObjectState,id:number):void{
    const live=new Map<number,WorldObjectState>();
    for(const cell of cells)for(const body of game.map.tileOccupation.getObjectsOnTile(cell)){
        if(game.world.hasObjectId(body.id)&&game.world.getObjectById(body.id)===body)live.set(body.id,liveRecord(body));
    }
    const claims=(row:WorldObjectState)=>{
        if(!row.spawned||!row.position||row.type===ObjectType.Projectile||row.type===ObjectType.Debris)return false;
        const {rx,ry}=row.position;
        if(cells.some(c=>c.rx===rx&&c.ry===ry))return true;
        let foundation:Foundation={width:1,height:1};
        if(row.type===ObjectType.Building)foundation=game.art.getObject(row.name,row.type).foundation;
        else if(row.type===ObjectType.Smudge){const r=game.rules.getObject(row.name,row.type);foundation={width:r.width,height:r.height};}
        else if(row.type===ObjectType.Overlay&&BridgeOverlayTypes.isBridge(row.core.overlayId as number))
            foundation=BridgeOverlayTypes.isXBridge(row.core.overlayId as number)?{width:1,height:3}:{width:3,height:1};
        return getFoundationCells(foundation).some(d=>cells.some(c=>c.rx===rx+d.x&&c.ry===ry+d.y));
    };
    const incoming=parsed.objects.filter(r=>live.has(r.id)||claims(r));
    if(incoming.length!==live.size||incoming.some(r=>!live.has(r.id)||!same(r,live.get(r.id)))||
        new Set(incoming.map(r=>r.id)).size!==incoming.length||parsed.limboObjects.some(r=>live.has(r.id)||claims(r)))
        throw Error("Invalid ordinary paid ore unloading occupancy "+id);
}
/** Authenticated by the independent action replay. No arbitrary displaced
 * harvesting snapshot, cargo, economy, berth or production is reconstructed. */
export function preflightOrdinaryPaidOreUnload(parsed:WorldStateSnapshot,game:any,resolveObject:(id:number)=>any,
    liveRecord:(o:any)=>WorldObjectState,objectKey:(trait:any)=>string,strict:boolean):void{
    if(!strict)return;
    const records=[...parsed.objects,...parsed.limboObjects],byId=new Map(records.map(o=>[o.id,o]));
    const contains=(state:any)=>{
        const stack=Array.isArray(state?.tasks)?[...state.tasks]:[];
        while(stack.length){const t=stack.pop();if([ORDINARY_PAID_ORE_UNLOAD_TASK,ORDINARY_PAID_ORE_UNLOAD_CHILD].includes(t?.type))return true;
            if(Array.isArray(t?.children))stack.push(...t.children);}
        return false;
    };
    const candidates=new Set(records.filter(o=>o.traits.some(t=>contains(t.state))).map(o=>o.id));
    for(const actor of active(game))candidates.add(actor.id);
    const hosts=new Set<number>();
    for(const id of candidates){
        const actor=resolveObject(id),saved=byId.get(id),desc=actor?.unitOrderTrait?.getCurrentTask?.()?.captureOrdinaryPaidOreUnloadCheckpoint?.();
        if(!actor||!saved||!desc||desc.actor!==id||parsed.tick!==game.currentTick||desc.type!==ORDINARY_PAID_ORE_UNLOAD_TASK)
            throw Error("Invalid ordinary paid ore unloading replay source "+id);
        const host=resolveObject(desc.host),factory=resolveObject(desc.factory),ore=resolveObject(desc.ore),owner=actor.owner;
        const house=parsed.players.filter(p=>p.index===owner.playerListIndex);
        if(!host||!factory||!ore||hosts.has(host.id)||host.owner!==owner||factory.owner!==owner||
            house.length!==1||house[0].credits!==desc.credits||house[0].unitsBuilt?.[String(ObjectType.Vehicle)]!==desc.built||
            !same(house[0].buildLimitState,owner.captureBuildLimitState?.()))
            throw Error("Invalid ordinary paid ore unloading owner, economic or build identity "+id);
        hosts.add(host.id);
        for(const obj of [actor,host,factory,ore]){
            const row=byId.get(obj.id);
            if(!row||!parsed.objects.includes(row)||!same(row,liveRecord(obj)))
                throw Error("Invalid ordinary paid ore unloading body, receipt, cargo or lease "+obj.id);
        }
        preflightOreOccupancy(parsed,game,[actor.tile,ore.tile],liveRecord,id);
        for(const record of records){
            if(record.id===id||record.id===host.id)continue;
            const obj=resolveObject(record.id);
            const has=(key:string,trait:any,check:(s:any)=>boolean)=>record.traits.some(t=>(t.key===key||(trait&&t.key===objectKey(trait)))&&check(t.state));
            if(has("DockTrait",obj?.dockTrait,t=>t?.docked?.includes?.(id)||t?.reserved?.includes?.(id))||
                has("TransportTrait",obj?.transportTrait,t=>t?.heldUnitIds?.includes?.(id)||t?.loadQueueUnitIds?.includes?.(id))||
                has("GarrisonTrait",obj?.garrisonTrait,t=>t?.occupantObjectIds?.includes?.(id))||
                has("ares-carryall-hold",obj?.carryallTrait,t=>t?.cargoId===id))
                throw Error("Invalid ordinary paid ore unloading member also held by another container "+id);
        }
    }
}
/** The extension movement and paid ledger duplicate authority elsewhere.
 * Validate against the live replay before either checkpoint mutator runs. */
export function preflightOrdinaryPaidOreUnloadProduction(game:any,snapshot:unknown,strict=true):void{
    if(!strict)return;
    const actors=active(game);
    if(!actors.length)return;
    const moves=(snapshot as any)?.moveStates,records=(snapshot as any)?.players;
    if(!Array.isArray(moves)||!Array.isArray(records))throw Error("Invalid ordinary paid ore unloading extension snapshot");
    for(const actor of actors){
        const rows=moves.filter((r:any)=>r?.objectId===actor.id),live=actor.moveTrait?.captureState?.();
        if(rows.length!==1||!live||!same(rows[0].state,live))throw Error("Invalid ordinary paid ore unloading movement snapshot "+actor.id);
    }
    for(const owner of new Set(actors.map(o=>o.owner))){
        const entries=records.filter((r:any)=>r?.playerListIndex===owner.playerListIndex);
        if(entries.length!==1||!same(entries[0].productionState,owner.production?.captureState?.())||
            !same(entries[0].buildLimitState,owner.captureBuildLimitState?.()))
            throw Error("Invalid ordinary paid ore unloading production or owner build history "+owner.playerListIndex);
    }
}
