import {ObjectType} from "@/engine/type/ObjectType";
import {getFoundationCells,type Foundation} from "@/game/art/Foundation";
import {BridgeOverlayTypes} from "@/game/map/BridgeOverlayTypes";
import type {WorldObjectState,WorldStateSnapshot} from "./WorldStateSnapshot";
const same=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
export function preflightPaidExitOccupancy(parsed:WorldStateSnapshot,game:any,actor:any,host:any,
    liveRecord:(o:any)=>WorldObjectState,extraCells:readonly any[]=[]):void {
    const cells=[...new Set([host.tile,host.rallyTrait.getRallyPoint(),...extraCells])],occupation=game.map.tileOccupation;
    // Scope: the already-qualified ordinary paid factory ground source and rally. Keep
    // unrelated objects outside these cells outside this authority check.
    // Only the distinct adjacent-tail codec offers its actual extra cells.
    const live=new Map<number,WorldObjectState>();
    for(const cell of cells)for(const body of occupation.getObjectsOnTile(cell)){
        if(game.world.hasObjectId(body.id)&&game.world.getObjectById(body.id)===body)live.set(body.id,liveRecord(body));
    }
    const claims=(row:WorldObjectState)=>{
        if(!row.spawned||!row.position||row.type===ObjectType.Projectile||row.type===ObjectType.Debris)return false;
        const {rx,ry}=row.position;
        if(cells.some(c=>c.rx===rx&&c.ry===ry))return true;
        // A different anchor may still occupy a checked tile through its
        // authored foundation. Read definitions only: creating an object
        // or reserving tiles during validation would itself mutate replay.
        let foundation:Foundation={width:1,height:1};
        if(row.type===ObjectType.Building)foundation=game.art.getObject(row.name,row.type).foundation;
        else if(row.type===ObjectType.Smudge){
            const r=game.rules.getObject(row.name,row.type);
            foundation={width:r.width,height:r.height};
        } else if(row.type===ObjectType.Overlay&&BridgeOverlayTypes.isBridge(row.core.overlayId as number)){
            foundation=BridgeOverlayTypes.isXBridge(row.core.overlayId as number)?{width:1,height:3}:{width:3,height:1};
        }
        return getFoundationCells(foundation).some(delta=>cells.some(c=>c.rx===rx+delta.x&&c.ry===ry+delta.y));
    };
    const incoming=parsed.objects.filter(r=>live.has(r.id)||claims(r));
    if(incoming.length!==live.size||incoming.some(r=>!live.has(r.id)||!same(r,live.get(r.id)))||
        new Set(incoming.map(r=>r.id)).size!==incoming.length||
        parsed.limboObjects.some(r=>live.has(r.id)||claims(r)))
        throw Error("Invalid paid "+(actor.isVehicle?.()?"vehicle":"infantry")+" exit occupancy checkpoint "+actor.id);
}
