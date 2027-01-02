import {getFoundationCells,type Foundation} from "@/game/art/Foundation";
import {BridgeOverlayTypes} from "@/game/map/BridgeOverlayTypes";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {ObjectType} from "@/engine/type/ObjectType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {ORDINARY_PAID_AIRCRAFT_ORIGIN_KEY} from "@/game/rules/YrOrdinaryPaidAircraftRepairPolicy";
import {YR_ORDINARY_AREA_ARMOR_POLICY} from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import type {WorldStateSnapshot} from "./WorldStateSnapshot";

const owns=(o:any,key:string)=>!!o&&Object.prototype.hasOwnProperty.call(o,key);
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
const records=(s:any):any[]=>[...(Array.isArray(s?.objects)?s.objects:[]),...(Array.isArray(s?.limboObjects)?s.limboObjects:[])];
const origin=(o:any)=>o?.traits?.find?.(DockableTrait)?.getOrdinaryPaidAircraftRepairOrigin?.();
const selected=(game:any)=>game?.rules?.yrOrdinaryAreaArmorPolicy===YR_ORDINARY_AREA_ARMOR_POLICY&&
    game.rules.multiEngineerPolicy==="legacy"&&game.rules.npatchEdition==="none"&&game.rules.phobosEdition==="none";
function invalid(id?:unknown):never{throw Error("Invalid or unqualified ordinary paid aircraft repair origin checkpoint"+(id===undefined?"":" "+id));}
function markerIds(game:any,state:unknown):Set<number>{
    const ids=new Set<number>(),incoming=records(state);
    for(const r of incoming){
        if(r?.traits?.some?.((x:any)=>x?.key===ORDINARY_PAID_AIRCRAFT_ORIGIN_KEY)||
            r?.attachedTraits?.some?.((x:any)=>x?.key===ORDINARY_PAID_AIRCRAFT_ORIGIN_KEY))invalid(r?.id);
        if(owns(r?.core,ORDINARY_PAID_AIRCRAFT_ORIGIN_KEY))ids.add(r.id);
    }
    for(const o of [...(game?.getWorld?.()?.getAllObjects?.()??[]),
        ...(game?.playerList?.getAll?.()??[]).flatMap((p:any)=>p.getOwnedObjects?.(true)??[])])
        if(origin(o))ids.add(o.id);
    return ids;
}
function isClaim(r:any,id:number):boolean{
    return r?.traits?.some?.((t:any)=>t.key==="DockTrait"&&(t.state?.docked?.includes?.(id)||t.state?.reserved?.includes?.(id)))===true;
}
/** Only an independently replayed live paid origin can authenticate the new
 * scalar. Never reconstruct/restore a receipt from a checkpoint row. Existing
 * ordinary flight task and descent rules remain in force. */
export function preflightOrdinaryPaidAircraftRepairWorld(game:any,state:unknown,
    liveSnapshot:()=>WorldStateSnapshot,strict:boolean):{actors:Set<number>;owners:Set<number>;objects:Set<number>} {
    const ids=markerIds(game,state),owners=new Set<number>(),objects=new Set<number>();
    if((state as any)?.traits?.some?.((t:any)=>t?.key===ORDINARY_PAID_AIRCRAFT_ORIGIN_KEY)||
        (state as any)?.players?.some?.((p:any)=>p?.traits?.some?.((t:any)=>t?.key===ORDINARY_PAID_AIRCRAFT_ORIGIN_KEY)))invalid();
    if(!ids.size)return {actors:ids,owners,objects};
    if(!strict||!selected(game)||(state as any)?.tick!==game.currentTick)invalid();
    const saved=records(state),liveSnapshotValue=liveSnapshot(),live=records(liveSnapshotValue),world=game.getWorld();
    const exactRow=(id:number,required:boolean)=>{
        const got=saved.filter(o=>o.id===id),actual=live.filter(o=>o.id===id);
        if((required&&actual.length!==1)||actual.length>1||got.length!==actual.length||
            (got.length===1&&!same(got[0],actual[0])))invalid(id);
        if(actual[0]?.spawned===true)objects.add(id);
        if(actual[0]?.ownerIndex!==null&&actual[0]?.ownerIndex!==undefined)owners.add(actual[0].ownerIndex);
        return actual[0];
    };
    for(const id of ids){
        if(!Number.isSafeInteger(id)||id<0||!world?.hasObjectId(id))invalid(id);
        const actor=world.getObjectById(id),proof=origin(actor),link=actor?.traits?.find?.(DockableTrait);
        if(!proof||proof.actor!==id||proof.owner!==actor.owner?.playerListIndex||
            proof.typeIndex!==actor.rules?.index||proof.price!==actor.purchaseValue||!actor.isAircraft?.()||
            !actor.isSpawned||actor.isDestroyed||actor.isDisposed||actor.limboData)invalid(id);
        const row=exactRow(id,true);
        if(row.spawned!==true||row.type!==ObjectType.Aircraft||!same(row.core?.[ORDINARY_PAID_AIRCRAFT_ORIGIN_KEY],proof))invalid(id);
        // Don't create a new flight/order codec. The genuine stationary
        // airport descent marker can still pass its pre-existing validator.
        if(actor.unitOrderTrait?.getTasks?.().length!==0||
            actor.zone!==ZoneType.Ground&&!owns(row.core,"airportLandingDescent"))invalid(id);
        if(actor.zone===ZoneType.Ground&&actor.moveTrait?.isIdle?.()!==true)invalid(id);
        // Original factory may genuinely have disappeared or transferred.
        // Retain the immutable historical proof (inert away from original
        // same-owner pad), but never accept a fabricated replacement row.
        exactRow(proof.factory,false);
        const hosts=[link?.dock,link?.reservedDock].filter(Boolean);
        for(const host of hosts)exactRow(host.id,true);
        const claimIds=new Set([...live,...saved].filter(r=>isClaim(r,id)).map(r=>r.id));
        for(const claim of claimIds)exactRow(claim,true);
        // A different saved occupant at the actual aircraft/linked berth
        // would also change repair admission even though the linked IDs
        // agree. Exact authoritative occupancy at those cells, including
        // building/bridge footprints; no invented clearance of blockers.
        const cells=[actor.tile,...hosts.flatMap((h:any)=>[h.tile,...h.dockTrait.getAllDockTiles()])].filter(Boolean);
        const claims=(r:any)=>{
            if(!r.spawned||!r.position||r.type===ObjectType.Projectile||r.type===ObjectType.Debris)return false;
            const {rx,ry}=r.position;
            if(cells.some(t=>t.rx===rx&&t.ry===ry))return true;
            let f:Foundation={width:1,height:1};
            if(r.type===ObjectType.Building)f=game.art.getObject(r.name,r.type).foundation;
            else if(r.type===ObjectType.Smudge){const rules=game.rules.getObject(r.name,r.type);f={width:rules.width,height:rules.height};}
            else if(r.type===ObjectType.Overlay&&BridgeOverlayTypes.isBridge(r.core.overlayId))
                f=BridgeOverlayTypes.isXBridge(r.core.overlayId)?{width:1,height:3}:{width:3,height:1};
            return getFoundationCells(f).some(d=>cells.some(t=>t.rx===rx+d.x&&t.ry===ry+d.y));
        };
        const occupancy=new Set([...live,...saved].filter(claims).map(r=>r.id));
        for(const o of occupancy)exactRow(o,true);
    }
    const sPlayers=(state as any)?.players;
    if(!Array.isArray(sPlayers))invalid();
    for(const id of owners){
        const got=sPlayers.filter((p:any)=>p.index===id),actual=liveSnapshotValue.players.filter(p=>p.index===id);
        if(got.length!==1||actual.length!==1||!same(got[0],actual[0]))invalid(id);
    }
    return {actors:ids,owners,objects};
}
/** The exact same action history must independently supply the actor,
 * fixture owner/host and duplicate movement/production envelopes before
 * either restorer. Pure tapes (no envelopes) remain unchanged. */
export function preflightOrdinaryPaidAircraftRepairResume(game:any,worldState:unknown,extensionState:unknown,
    liveSnapshot:()=>WorldStateSnapshot,validateExtension:(s:unknown)=>unknown):void {
    if(worldState===undefined&&extensionState===undefined)return;
    const {actors,owners}=preflightOrdinaryPaidAircraftRepairWorld(game,worldState,liveSnapshot,true);
    if(!actors.size)return;
    validateExtension(extensionState);
    checkExtension(game,extensionState,actors,owners,true);
}
/** Direct extension-only restore still has no authority to change the
 * movement or paid production state of an independently live receipt. */
export function preflightOrdinaryPaidAircraftRepairExtension(game:any,extensionState:unknown,strict:boolean):void{
    const actors=markerIds(game,undefined);if(!actors.size)return;
    const owners=new Set<number>();
    for(const id of actors){
        const actor=game.getWorld().getObjectById(id),proof=origin(actor),link=actor?.traits?.find?.(DockableTrait);
        if(!proof||actor.owner?.playerListIndex!==proof.owner)invalid(id);
        owners.add(proof.owner);
        for(const h of [link?.dock,link?.reservedDock])if(h)owners.add(h.owner?.playerListIndex);
    }
    checkExtension(game,extensionState,actors,owners,strict);
}
function checkExtension(game:any,extensionState:unknown,actors:Set<number>,owners:Set<number>,strict:boolean):void{
    if(!strict||!selected(game))invalid();
    const moves=(extensionState as any)?.moveStates,players=(extensionState as any)?.players;
    if(!Array.isArray(moves)||!Array.isArray(players))invalid();
    for(const id of actors){
        const actor=game.getWorld().getObjectById(id),rows=moves.filter((r:any)=>r?.objectId===id);
        if(rows.length!==1||!same(Object.keys(rows[0]).sort(),["objectId","state"])||!same(rows[0].state,actor.moveTrait?.captureState?.()))invalid(id);
    }
    for(const id of owners){
        const p=game.playerList.getAll()[id],rows=players.filter((r:any)=>r?.playerListIndex===id);
        if(rows.length!==1||!same(rows[0].productionState,p?.production?.captureState?.())||
            !same(rows[0].buildLimitState,p?.captureBuildLimitState?.()))invalid(id);
    }
}
