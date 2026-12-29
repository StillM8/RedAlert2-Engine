// Actual stock Canyon Fodder placement diagnosis and ordinary reconnaissance.
// These known map cells are preflight candidate foundations only. Read the
// actual construction preview and normal shroud; never toggle it, bypass
// adjacency/objects, place without payment, or spawn an actor.
import type { Page } from "@playwright/test";
import { ObjectType } from "../src/engine/type/ObjectType";
import { ActionType } from "../src/game/action/ActionType";
import { OrderType } from "../src/game/order/OrderType";
import { SpeedType } from "../src/game/type/SpeedType";
import { ZoneType } from "../src/game/gameobject/unit/ZoneType";

export const canyonHomeFoundations=[[118,105],[117,107],[118,106],[119,105],[117,108]] as const;

/** Exactly the real unaltered 16-cell ordinary construction preview. Hidden
 * occupants are not inspected or used to select attack targets. The engine
 * itself checks each actual candidate's adjacency, bounds, shroud and blockers. */
export async function canyonFoundationPreview(page:Page,planeId:number){
    const receipt=await page.evaluate(({candidates,planeId,building,float})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
        if(!g||!p||p.defeated)throw Error("No live local stock match for placement receipt");
        const name="GAYARD",worker=g.getConstructionWorker(p),rule=g.rules.getBuilding(name),art=g.art.getObject(name,building),f=art.foundation,
            shroud=g.mapShroudTrait.getPlayerShroud(p);
        if(!shroud||!rule.waterBound||f.width!==4||f.height!==4||f.custom)throw Error("Actual stock shipyard no longer has its ordinary 4x4 water foundation");
        const actor=g.getWorld().hasObjectId(planeId)?g.getObjectById(planeId):undefined;
        const describe=(point:readonly number[])=>{
            const t=g.map.tiles.getByMapCoords(point[0],point[1]);
            if(!t)return {point,legal:false,missingTile:true,cells:[],shroudedCount:16,floatCount:0,buildableCount:0};
            // No ignoreAdjacent, ignoreObjects, paid mode override or map edit.
            const preview=worker.getPlacementPreview(name,t,{normalizedTile:true});
            const cells=[] as any[];
            for(let dx=0;dx<4;dx++)for(let dy=0;dy<4;dy++){
                const rx=point[0]+dx,ry=point[1]+dy,q=g.map.tiles.getByMapCoords(rx,ry);
                if(!q){cells.push({point:[rx,ry],missing:true,shrouded:true,buildable:false,floatLandSpeed:0});continue;}
                const hidden=shroud.isShrouded(q),inBounds=g.map.isWithinBounds(q),
                    floatLandSpeed=g.rules.getLandRules(q.landType).getSpeedModifier(float);
                cells.push({point:[rx,ry],terrain:q.terrainType,landType:q.landType,z:q.z,inBounds,shrouded:hidden,floatLandSpeed,
                    // Do not expose hidden enemy occupants even as diagnostics.
                    visibleGroundObjects:hidden?undefined:g.map.getGroundObjectsOnTile(q).map((o:any)=>({id:o.id,name:o.name,smudge:o.isSmudge?.()===true})),
                    buildable:preview.some((v:any)=>v.rx===rx&&v.ry===ry&&v.buildable===true)});
            }
            const legal=worker.canPlaceAt(name,t,{normalizedTile:true});
            if(legal&&(cells.length!==16||!cells.every(c=>c.inBounds&&!c.shrouded&&c.floatLandSpeed>0&&c.buildable)))throw Error("Actual placement and its unaltered 16-cell preview disagree");
            return {point,legal,cells,shroudedCount:cells.filter(c=>c.shrouded).length,floatCount:cells.filter(c=>c.floatLandSpeed>0).length,
                buildableCount:cells.filter(c=>c.buildable).length};
        };
        const all=candidates.map(describe);
        // If the real scout happens to uncover another ordinary lawful home
        // water footprint, the same unaltered construction worker may select
        // it. Keep the five targeted metadata receipts, and describe all 16
        // actual cells of the independently lawful alternative as well.
        if(!all.some(x=>x.legal)){
            const yard=p.getOwnedObjects(true).find((o:any)=>o.isSpawned&&!o.isDestroyed&&o.isBuilding()&&o.rules.constructionYard);
            if(yard){
                const near=g.map.tiles.getAll().filter((t:any)=>g.map.isWithinBounds(t)&&Math.abs(t.rx-yard.tile.rx)+Math.abs(t.ry-yard.tile.ry)<=35&&
                    g.rules.getLandRules(t.landType).getSpeedModifier(float)>0).sort((a:any,b:any)=>
                    Math.abs(a.rx-candidates[0][0])+Math.abs(a.ry-candidates[0][1])-Math.abs(b.rx-candidates[0][0])-Math.abs(b.ry-candidates[0][1])||a.rx-b.rx||a.ry-b.ry);
                const alternate=near.find((t:any)=>worker.canPlaceAt(name,t,{normalizedTile:true}));
                if(alternate&&!all.some(x=>x.point[0]===alternate.rx&&x.point[1]===alternate.ry))all.push(describe([alternate.rx,alternate.ry]));
            }
        }
        return {tick:g.currentTick,adjacent:rule.adjacent,foundation:[f.width,f.height],candidates:all,legal:all.find(x=>x.legal)?.point,
            localSources:p.getOwnedObjects(true).filter((o:any)=>o.isBuilding()&&o.isSpawned&&!o.isDestroyed).map((o:any)=>({name:o.name,point:[o.tile.rx,o.tile.ry],
                foundation:[o.art.foundation.width,o.art.foundation.height],baseNormal:o.baseNormalOverride??o.rules.baseNormal,status:o.buildStatus})),
            aircraft:actor&&{id:actor.id,alive:actor.isSpawned&&!actor.isDestroyed,position:[actor.tile.rx,actor.tile.ry],zone:actor.zone,
                elevation:actor.tileElevation,terrainElevation:actor.tile.z,sight:actor.sight,moveToShroud:actor.rules.moveToShroud}};
    },{candidates:canyonHomeFoundations,planeId,building:ObjectType.Building,float:SpeedType.Float});
    console.log("NAVAL-TARGETED actual ordinary placement receipt",JSON.stringify(receipt));return receipt;
}

/** First use the actual purchased airport-bound aircraft to scout the known
 * near-home foundation, then adapt up to three more ordinary moves using the
 * live altitude and currently shrouded candidate cells. The player's own
 * sight and ordinary update must expose the whole lawful footprint. */
export async function scoutCanyonHomeFoundation(page:Page,planeId:number){
    let receipt=await canyonFoundationPreview(page,planeId);const routes:any[]=[];
    for(let sweep=0;sweep<4;sweep++){
        if(sweep>0&&receipt.legal)break;
        if(!receipt.aircraft?.alive)break;
        // First scout known candidate [118,105], including its far side. For
        // another sweep use only existing candidate shroud state, not hidden
        // entities. If all candidate cells are already visible but still
        // illegal, more scouting is not a placement bypass.
        const selected=sweep===0?receipt.candidates[0]:receipt.candidates.filter((c:any)=>c.shroudedCount>0&&c.floatCount===16).sort((a:any,b:any)=>a.shroudedCount-b.shroudedCount)[0];
        if(!selected)break;
        const missing=selected.cells.filter((c:any)=>c.shrouded===true);
        const center=missing.length?missing.reduce((sum:any,c:any)=>[sum[0]+c.point[0],sum[1]+c.point[1]],[0,0]).map((n:number)=>Math.round(n/missing.length)):
            [selected.point[0]+2,selected.point[1]+2];
        // Aircraft sight is naturally projected toward rx/ry minus half its
        // real elevation. Compensating the ordinary movement destination
        // surveys the ground footprint; no shroud API mutation occurs.
        const last=routes.at(-1)?.arrival;
        const observedElevation=last?.elevation!==undefined?last.elevation+last.terrainElevation:8;
        const offset=Math.ceil(Math.trunc(observedElevation)/2);
        const desired=sweep===0?[123,110]:[center[0]+offset,center[1]+offset];
        const command=await page.evaluate(({id,desired,visited,move})=>{
            const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,actor=g.getWorld().hasObjectId(id)?g.getObjectById(id):undefined,
                shroud=g.mapShroudTrait.getPlayerShroud(p);
            if(!actor?.isSpawned||actor.isDestroyed||actor.owner!==p||!actor.isAircraft()||!actor.airportBoundTrait||!shroud)return {status:"no-paid-scout"};
            const choices:number[][]=[[desired[0],desired[1]],[desired[0]+2,desired[1]],[desired[0],desired[1]+2],[desired[0]+2,desired[1]+2],
                [desired[0]-2,desired[1]],[desired[0],desired[1]-2]];
            const available=choices.map(a=>g.map.tiles.getByMapCoords(a[0],a[1])).filter((t:any)=>t&&g.map.isWithinBounds(t)&&
                Math.abs(actor.tile.rx-t.rx)+Math.abs(actor.tile.ry-t.ry)>=3&&!visited.some(v=>v[0]===t.rx&&v[1]===t.ry)&&
                (actor.rules.moveToShroud||!shroud.isShrouded(t,0)));
            const tile=available[0];if(!tile)return {status:"no-ordinary-approach-tile"};
            const c={id,from:[actor.tile.rx,actor.tile.ry],to:[tile.rx,tile.ry],tick:g.currentTick,records:d.gameScreen.replay.actionRecords.length};
            d.actionsApi.orderUnits([id],move,tile.rx,tile.ry);return c;
        },{id:planeId,desired,visited:routes.map(r=>r.command.to).filter(Boolean),move:OrderType.Move});
        if(!("to" in command)){console.log("NAVAL-TARGETED scout route unavailable",JSON.stringify(command));break;}
        const arrived=await page.waitForFunction(({command,air,action})=>{
            const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
            if(!g||!p||p.defeated)throw Error("Actual local player lost while scouting home foundation");
            if(!g.getWorld().hasObjectId(command.id)||g.getObjectById(command.id).isDestroyed)return {status:"actor-lost",tick:g.currentTick};
            const actor=g.getObjectById(command.id),shroud=g.mapShroudTrait.getPlayerShroud(p),near=Math.abs(actor.tile.rx-command.to[0])+Math.abs(actor.tile.ry-command.to[1]);
            if(actor.zone!==air||near>2||Math.abs(actor.tile.rx-command.from[0])+Math.abs(actor.tile.ry-command.from[1])<2||
                !d.gameScreen.replay.actionRecords.slice(command.records).some((r:any)=>r.actionType===action))return false;
            const projected=shroud.shroudCoordsToWorld(shroud.rxyzToSxy(actor.tile.rx,actor.tile.ry,actor.tile.z+actor.tileElevation));
            return {status:"arrived",tick:g.currentTick,position:[actor.tile.rx,actor.tile.ry],zone:actor.zone,elevation:actor.tileElevation,
                terrainElevation:actor.tile.z,projectedGroundSight:[projected.rx,projected.ry],sight:actor.sight,health:actor.healthTrait.getHitPoints()};
        },{command,air:ZoneType.Air,action:ActionType.OrderUnits},{timeout:40_000,polling:50}).catch(e=>{if((e as Error)?.name!=="TimeoutError")throw e;return undefined;});
        const arrival=arrived?await arrived.jsonValue():{status:"approach-timeout"};routes.push({selected:selected.point,desired,command,arrival});
        console.log("NAVAL-TARGETED ordinary paid scouting move",JSON.stringify(routes.at(-1)));
        if(arrival.status!=="arrived")break;
        // Let the game's own normal shroud updates settle; never step time.
        await page.waitForFunction(tick=>(window as any).__ra2debug?.game?.currentTick>=tick+15,arrival.tick,{timeout:8_000,polling:100});
        receipt=await canyonFoundationPreview(page,planeId);
    }
    const result={receipt,routes,flew:routes.some(r=>r.arrival.status==="arrived"),legal:receipt.legal};
    console.log("NAVAL-TARGETED bounded home scout result",JSON.stringify({routes,legal:receipt.legal}));return result;
}
