import {ObjectType} from "@/engine/type/ObjectType";
import {getFoundationCells,type Foundation} from "@/game/art/Foundation";
import {BridgeOverlayTypes} from "@/game/map/BridgeOverlayTypes";
import {ORDINARY_PAID_DEPOT_REPAIR_KEY} from "@/game/gameobject/task/OrdinaryPaidDepotRepairType";
import type {WorldObjectState,WorldStateSnapshot} from "./WorldStateSnapshot";
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const hasMarker=(row:WorldObjectState)=>Object.prototype.hasOwnProperty.call(row.core,ORDINARY_PAID_DEPOT_REPAIR_KEY);
const alias=(key:unknown)=>key===ORDINARY_PAID_DEPOT_REPAIR_KEY||(typeof key==="string"&&/^UnitRepairTrait\d*$/.test(key));
function active(game:any):{host:any;state:any;actor:any}[]{
    const result=[];
    for(const obj of game?.world?.getAllObjects?.()??[]){
        if(obj.unitOrderTrait?.getTasks?.().some((t:any)=>t.isUnsupportedOrdinaryPaidDepotDockApproach?.()))
            throw Error("Unsupported unclassified-task: unqualified ordinary paid depot dock approach");
        const trait=obj.unitRepairTrait;if(!trait)continue;
        const state=trait.captureOrdinaryPaidDepotRepairCheckpoint?.(obj,game);
        if(!state){if(trait.hasMarkedOrdinaryPaidDepotDock?.(obj))throw Error("Unsupported unqualified ordinary paid depot repair phase");continue;}
        const actor=game.world.getObjectById(state.actor);
        result.push({host:obj,state,actor});
    }
    return result;
}
function preflightDepotOccupancy(parsed:WorldStateSnapshot,game:any,actor:any,host:any,liveRecord:(o:any)=>WorldObjectState):void{
    const cells=[actor.tile,host.tile,host.rallyTrait.getRallyPoint()],live=new Map<number,WorldObjectState>();
    for(const c of cells)for(const body of game.map.tileOccupation.getObjectsOnTile(c)){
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
        throw Error("Invalid ordinary paid depot repair berth/rally occupancy "+actor.id);
}
/** Only the canonical host core marker, and only the already independently
 * replayed concrete paid delivery, explicit dock and successful paid repair
 * pulse. Do not add UnitRepairTrait to the general-purpose trait codec. */
export function prepareOrdinaryPaidDepotRepairRestore(parsed:WorldStateSnapshot,game:any,resolveObject:(id:number)=>any,
    liveRecord:(o:any)=>WorldObjectState,objectKey:(trait:any)=>string,strict:boolean):()=>void {
    const records=[...parsed.objects,...parsed.limboObjects],byId=new Map(records.map(o=>[o.id,o])),
        candidates=new Set(records.filter(hasMarker).map(o=>o.id));
    if(parsed.traits.some(t=>alias(t.key))||parsed.players.some(p=>p.traits.some(t=>alias(t.key)))||
        records.some(r=>r.traits.some(t=>alias(t.key))||r.attachedTraits?.some(t=>alias(t.key))))
        throw Error("Invalid ordinary paid depot repair clock alias or misplaced trait");
    for(const {host} of active(game))candidates.add(host.id);
    const commits:{trait:any;state:any}[]=[],actors=new Set<number>();
    for(const id of candidates){
        const host=resolveObject(id),saved=byId.get(id),trait=host?.unitRepairTrait,desc=trait?.captureOrdinaryPaidDepotRepairCheckpoint?.(host,game);
        if(!strict||!host||!saved||!desc||!hasMarker(saved)||desc.host!==id||parsed.tick!==game.currentTick||!same(saved.core[ORDINARY_PAID_DEPOT_REPAIR_KEY],desc))
            throw Error("Invalid ordinary paid depot repair exact replay clock or omitted host "+id);
        const actor=resolveObject(desc.actor),factory=resolveObject(desc.factory),owner=actor?.owner,house=parsed.players.filter(p=>p.index===owner?.playerListIndex);
        if(!actor||!factory||!owner||actors.has(actor.id)||host.owner!==owner||factory.owner!==owner||desc.owner!==owner.playerListIndex||house.length!==1||
            house[0].credits!==desc.credits||house[0].unitsBuilt?.[String(ObjectType.Vehicle)]!==desc.built||!same(house[0].buildLimitState,owner.captureBuildLimitState?.()))
            throw Error("Invalid ordinary paid depot repair owner/economic/history identity "+id);
        actors.add(actor.id);
        for(const obj of [host,actor,factory]){
            const row=byId.get(obj.id);
            if(!row||!parsed.objects.includes(row)||!same(row,liveRecord(obj)))throw Error("Invalid ordinary paid depot repair body, lease or receipt "+obj.id);
        }
        preflightDepotOccupancy(parsed,game,actor,host,liveRecord);
        for(const row of records){
            if(row.id===id||row.id===actor.id)continue;
            const obj=resolveObject(row.id),has=(key:string,trait:any,check:(s:any)=>boolean)=>row.traits.some(t=>(t.key===key||(trait&&t.key===objectKey(trait)))&&check(t.state));
            if(has("DockTrait",obj?.dockTrait,t=>t?.docked?.includes?.(actor.id)||t?.reserved?.includes?.(actor.id))||
                has("TransportTrait",obj?.transportTrait,t=>t?.heldUnitIds?.includes?.(actor.id)||t?.loadQueueUnitIds?.includes?.(actor.id))||
                has("GarrisonTrait",obj?.garrisonTrait,t=>t?.occupantObjectIds?.includes?.(actor.id))||
                has("ares-carryall-hold",obj?.carryallTrait,t=>t?.cargoId===actor.id))
                throw Error("Invalid ordinary paid depot repair member claimed by another container "+actor.id);
        }
        // Everything above checked before mutation. The original canonical
        // DockTrait already restores its same real lease. Only rewrite the
        // existing clock after the normal body/lease restore completes.
        commits.push({trait,state:{status:desc.status,cooldownTicks:desc.cooldownTicks,lastRepairTickSuccessful:desc.lastRepairTickSuccessful}});
    }
    return ()=>{for(const {trait,state} of commits)trait.applyOrdinaryPaidDepotClock(state);};
}
export function preflightOrdinaryPaidDepotRepairProduction(game:any,snapshot:unknown,strict=true):void {
    if(!strict)return;
    const members=active(game);
    if(!members.length)return;
    const moves=(snapshot as any)?.moveStates,players=(snapshot as any)?.players;
    if(!Array.isArray(moves)||!Array.isArray(players))throw Error("Invalid ordinary paid depot repair extension snapshot");
    for(const {actor} of members){
        const rows=moves.filter((r:any)=>r?.objectId===actor.id),live=actor.moveTrait?.captureState?.();
        if(rows.length!==1||!live||!same(rows[0].state,live))throw Error("Invalid ordinary paid depot repair movement snapshot "+actor.id);
    }
    for(const owner of new Set(members.map(m=>m.actor.owner))){
        const rows=players.filter((r:any)=>r?.playerListIndex===owner.playerListIndex);
        if(rows.length!==1||!same(rows[0].productionState,owner.production?.captureState?.())||!same(rows[0].buildLimitState,owner.captureBuildLimitState?.()))
            throw Error("Invalid ordinary paid depot repair production or owner build history "+owner.playerListIndex);
    }
}
