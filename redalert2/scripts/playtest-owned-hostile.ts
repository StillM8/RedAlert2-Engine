// Separate actual installed-stock hostile acceptance. These are only
// ordinary recorded commands against the live player's actual shroud and
// genuinely visible AI targets. No force-fire, hidden target IDs, artificial
// reveal, spawned target, HP/fund mutation or injected simulation turns.
import type { Page } from "@playwright/test";
import { ActionType } from "../src/game/action/ActionType";
import { OrderType } from "../src/game/order/OrderType";
import { EventType } from "../src/game/event/EventType";
import { ZoneType } from "../src/game/gameobject/unit/ZoneType";
import { TerrainType } from "../src/engine/type/TerrainType";
import { SpeedType } from "../src/game/type/SpeedType";

export type HostileDomain="air"|"naval";
const isTimeout=(e:unknown)=>(e as Error)?.name==="TimeoutError";

/** Move the paid aircraft normally toward the already known lobby start.
 * The destination is a map waypoint, not a lookup of a hidden enemy actor. */
export async function approachHostileAir(page:Page,id:number,enemy:readonly number[]){
    const command=await page.evaluate(({id,enemy,move})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,actor=g.getObjectById(id),tile=g.map.tiles.getByMapCoords(enemy[0],enemy[1]);
        if(!actor?.isSpawned||actor.isDestroyed||actor.owner!==p||!actor.isAircraft()||!actor.airportBoundTrait||!tile||!g.map.isWithinBounds(tile))
            throw Error("Ordinary paid aircraft or lobby start tile unavailable");
        const shroud=g.mapShroudTrait.getPlayerShroud(p);
        if(!shroud||shroud.isShrouded(tile,0)&&!actor.rules.moveToShroud)throw Error("Ordinary aircraft cannot move to that lobby start under its actual rules");
        const c={id,from:[actor.tile.rx,actor.tile.ry],to:[tile.rx,tile.ry],tick:g.currentTick,records:d.gameScreen.replay.actionRecords.length};
        d.actionsApi.orderUnits([id],move,tile.rx,tile.ry);return c;
    },{id,enemy,move:OrderType.Move});
    const arrival=await page.waitForFunction(({id,command,air,action})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
        if(!g||!p||p.defeated)throw Error("Local player lost while approaching opponent by air");
        if(!g.getWorld().hasObjectId(id)||g.getObjectById(id).isDestroyed)return {status:"actor-lost",tick:g.currentTick};
        const actor=g.getObjectById(id),delta=Math.abs(actor.tile.rx-command.from[0])+Math.abs(actor.tile.ry-command.from[1]);
        const near=Math.abs(actor.tile.rx-command.to[0])+Math.abs(actor.tile.ry-command.to[1]);
        if(actor.zone===air&&delta>=3&&near<=7&&d.gameScreen.replay.actionRecords.slice(command.records).some((r:any)=>r.actionType===action))
            return {status:"arrived",tick:g.currentTick,position:[actor.tile.rx,actor.tile.ry],zone:actor.zone,health:actor.healthTrait.getHitPoints()};
        return false;
    },{id,command,air:ZoneType.Air,action:ActionType.OrderUnits},{timeout:60_000,polling:50}).catch(e=>{if(!isTimeout(e))throw e;return undefined;});
    const result={command,arrival:arrival?await arrival.jsonValue():{status:"approach-timeout"}};
    console.log("HOSTILE ordinary paid air approach",JSON.stringify(result));return result;
}

/** Select an ordinary pathfinder-reachable Water tile nearest the known
 * opponent start, not the previous monotonic greedy coastline steps. A
 * normal Move command must still be admitted and executed by the game. */
export async function approachHostileWater(page:Page,id:number,enemy:readonly number[]){
    const command=await page.evaluate(({id,enemy,float,water,move})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,actor=g.getObjectById(id),shroud=g.mapShroudTrait.getPlayerShroud(p);
        if(!actor?.isSpawned||actor.isDestroyed||actor.owner!==p||!actor.rules.naval||!shroud)throw Error("Paid ordinary ship unavailable");
        const dist=(t:any)=>Math.hypot(t.rx-enemy[0],t.ry-enemy[1]);
        const candidates=g.map.tiles.getAll().filter((t:any)=>g.map.isWithinBounds(t)&&t.terrainType===water&&dist(t)<=18&&
            Math.abs(actor.tile.rx-t.rx)+Math.abs(actor.tile.ry-t.ry)>=3&&g.map.terrain.getPassableSpeed(t,float,false,false)>0&&
            (actor.rules.moveToShroud||!shroud.isShrouded(t,0))).sort((a:any,b:any)=>dist(a)-dist(b)||a.rx-b.rx||a.ry-b.ry);
        // A bounded real path query; no forced passability, no best effort,
        // no ignored blockers or direct path injection into the unit.
        for(const t of candidates.slice(0,24)){
            const path=g.map.terrain.computePath(float,false,actor.tile,!!actor.onBridge,t,false,{bestEffort:false});
            if(!path.length)continue;
            const c={id,from:[actor.tile.rx,actor.tile.ry],to:[t.rx,t.ry],tick:g.currentTick,pathNodes:path.length,
                fromTerrain:actor.tile.terrainType,toTerrain:t.terrainType,records:d.gameScreen.replay.actionRecords.length};
            d.actionsApi.orderUnits([id],move,t.rx,t.ry);return c;
        }
        return {status:"no-ordinary-water-route",candidateCount:candidates.length};
    },{id,enemy,float:SpeedType.Float,water:TerrainType.Water,move:OrderType.Move});
    if(!("to" in command)){console.log("HOSTILE naval approach unavailable",JSON.stringify(command));return {command,arrival:{status:"no-route"}};}
    const arrival=await page.waitForFunction(({id,command,water,zone,action})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
        if(!g||!p||p.defeated)throw Error("Local player lost while approaching opponent by ship");
        if(!g.getWorld().hasObjectId(id)||g.getObjectById(id).isDestroyed)return {status:"actor-lost",tick:g.currentTick};
        const actor=g.getObjectById(id),near=Math.abs(actor.tile.rx-command.to[0])+Math.abs(actor.tile.ry-command.to[1]);
        const moved=Math.abs(actor.tile.rx-command.from[0])+Math.abs(actor.tile.ry-command.from[1]);
        if(moved>=3&&near<=2&&actor.zone===zone&&actor.tile.terrainType===water&&d.gameScreen.replay.actionRecords.slice(command.records).some((r:any)=>r.actionType===action))
            return {status:"arrived",tick:g.currentTick,position:[actor.tile.rx,actor.tile.ry],terrain:actor.tile.terrainType,zone:actor.zone,health:actor.healthTrait.getHitPoints()};
        return false;
    },{id,command,water:TerrainType.Water,zone:ZoneType.Water,action:ActionType.OrderUnits},{timeout:90_000,polling:100}).catch(e=>{if(!isTimeout(e))throw e;return undefined;});
    const result={command,arrival:arrival?await arrival.jsonValue():{status:"approach-timeout"}};
    console.log("HOSTILE ordinary paid vessel approach",JSON.stringify(result));return result;
}

/** Admit only the genuine visible enemy and actual stock ordinary AttackOrder
 * selector. Match original authored weapon/warhead/target armor with the
 * runtime and positive attributed impact. An absent target is not repaired
 * with a synthetic object or a friendly-force-fire substitution. */
export async function recordVisibleHostileHit(page:Page,id:number,domain:HostileDomain){
    const candidate=await page.evaluate(async({id,domain,ground,water})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,actor=g.getWorld().hasObjectId(id)?g.getObjectById(id):undefined;
        if(!actor?.isSpawned||actor.isDestroyed||actor.owner!==p)return null;
        const shroud=g.mapShroudTrait.getPlayerShroud(p);if(!shroud)throw Error("No actual player shroud for hostile admission");
        const orderPath="/src/game/order/AttackOrder.ts",enginePath="/src/engine/Engine.ts";
        const {AttackOrder}=await import(orderPath),{Engine}=await import(enginePath),ini=Engine.getRequiredIni("rules.ini");
        const expected=domain==="air"?"Maverick":"155mm",expectedWarhead=domain==="air"?"ORCAAP":"ARTYHE";
        const visibleCount=(o:any)=>g.map.tileOccupation.calculateTilesForGameObject(o.tile,o).filter((t:any)=>t&&!shroud.isShrouded(t,o.tileElevation??0)).length;
        const eligible=(o:any)=>o?.owner?.isAi===true&&o.owner.isCombatant?.()&&o.owner!==p&&!g.alliances.areAllied(o.owner,p)&&o.isTechno()&&
            o.isSpawned&&!o.isDestroyed&&o.healthTrait.getHitPoints()>0&&!o.cloakableTrait?.isCloaked()&&!o.submergibleTrait?.isSubmerged()&&
            !o.disguiseTrait?.hasTerrainDisguise()&&visibleCount(o)>0&&
            (domain==="air"?(o.isBuilding()&&!o.rules.waterBound&&!o.rules.naval||o.zone===ground&&!o.rules.naval):o.isBuilding()||o.zone===ground||o.zone===water);
        const candidates=g.getWorld().getAllObjects().filter(eligible).sort((a:any,b:any)=>
            Math.hypot(a.tile.rx-actor.tile.rx,a.tile.ry-actor.tile.ry)-Math.hypot(b.tile.rx-actor.tile.rx,b.tile.ry-actor.tile.ry)||a.id-b.id);
        for(const target of candidates){
            const tgt=g.createTarget(target,target.tile),order=new AttackOrder(g,{forceAttack:false,noIvanBomb:true}).set(actor,tgt);
            if(!order.isValid()||!order.isAllowed())continue;
            const weapon=actor.attackTrait?.selectWeaponVersus(actor,tgt,g,false);
            if(weapon?.rules?.name!==expected||weapon.rules.spawner||weapon.rules.damage<=0)continue;
            const wh=weapon.warhead?.rules,rawWeapon=ini.getSection(expected),rawWarhead=ini.getSection(expectedWarhead),rawTarget=ini.getSection(target.name),rawActor=ini.getSection(actor.name);
            const armor=target.rules.armor,armorName=g.rules.armorRegistry.get(armor)?.name;
            const authoredArmor=rawTarget?.getString("Armor"),authoredVerses=rawWarhead?.getArray("Verses")[armor],versus=wh?.verses?.get(armor);
            if(!rawWeapon||!rawActor||!rawWarhead||!rawTarget||rawActor.getString("Primary")!==expected||rawWeapon.getString("Warhead")!==expectedWarhead||
                wh?.name!==expectedWarhead||weapon.rules.damage!==rawWeapon.getNumber("Damage")||weapon.rules.range!==rawWeapon.getNumber("Range")||
                g.rules.armorRegistry.resolve(authoredArmor)!==armor||target.rules.strength!==rawTarget.getNumber("Strength")||
                !authoredVerses||!authoredVerses.endsWith("%")||Number(authoredVerses.slice(0,-1))/100!==versus||!(versus>0))
                throw Error("Visible ordinary target/weapon stock provenance differs: "+JSON.stringify({actor:actor.name,target:target.name,expected,armor,authoredArmor,authoredVerses,versus}));
            return {actorId:id,actor:actor.name,actorArmor:actor.rules.armor,targetId:target.id,target:target.name,targetOwner:target.owner.country?.id??target.owner.name,
                targetPlayerIndex:target.owner.playerListIndex,targetAi:true,armor,armorName,position:[target.tile.rx,target.tile.ry],targetZone:target.zone,
                targetWaterBound:!!target.rules.waterBound,targetBuilding:target.isBuilding(),visibleCells:visibleCount(target),weapon:expected,warhead:expectedWarhead,
                authoredDamage:weapon.rules.damage,authoredRange:weapon.rules.range,authoredVersus:versus,health:target.healthTrait.getHitPoints(),maxHP:target.healthTrait.getMaxHitPoints()};
        }
        return null;
    },{id,domain,ground:ZoneType.Ground,water:ZoneType.Water});
    if(!candidate){const result={status:"no-visible-eligible-hostile",domain,id};console.log("HOSTILE no attack issued",JSON.stringify(result));return result;}
    const observation=await page.evaluateHandle(async({c,fire,damage,attack,stop,zone})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,shroud=g.mapShroudTrait.getPlayerShroud(p);
        const actor=g.getWorld().hasObjectId(c.actorId)?g.getObjectById(c.actorId):undefined,target=g.getWorld().hasObjectId(c.targetId)?g.getObjectById(c.targetId):undefined;
        const rejected=()=>({admitted:false,start:null,fires:[] as any[],hits:[] as any[],dispose:()=>{}});
        if(!actor?.isSpawned||actor.isDestroyed||actor.owner!==p||!target?.isSpawned||target.isDestroyed||!target.owner.isAi||g.alliances.areAllied(target.owner,p)||
            !shroud||target.cloakableTrait?.isCloaked()||target.submergibleTrait?.isSubmerged()||target.disguiseTrait?.hasTerrainDisguise()||
            !g.map.tileOccupation.calculateTilesForGameObject(target.tile,target).some((t:any)=>!shroud.isShrouded(t,target.tileElevation??0)))return rejected();
        const orderPath="/src/game/order/AttackOrder.ts",{AttackOrder}=await import(orderPath),order=new AttackOrder(g,{forceAttack:false,noIvanBomb:true}).set(actor,g.createTarget(target,target.tile));
        if(!order.isValid()||!order.isAllowed())return rejected();
        const r={admitted:true,start:{tick:g.currentTick,hp:target.healthTrait.getHitPoints(),actorHp:actor.healthTrait.getHitPoints(),records:d.gameScreen.replay.actionRecords.length},
            fires:[] as any[],hits:[] as any[],dispose:()=>{}};
        const subs=[g.events.subscribe(fire,(e:any)=>{
            if(e.gameObject===actor&&e.weapon?.rules?.name===c.weapon)r.fires.push({tick:g.currentTick,actorId:actor.id,weapon:e.weapon.rules.name,zone:actor.zone});
        }),g.events.subscribe(damage,(e:any)=>{
            if(e.target!==target||e.damageHitPoints<=0||e.attacker?.obj!==actor||e.attacker?.player!==p||e.attacker?.weapon?.rules?.name!==c.weapon||target.rules.armor!==c.armor||
                target.owner.playerListIndex!==c.targetPlayerIndex||!r.fires.some(f=>f.tick<=g.currentTick&&f.zone===zone))return;
            const beforeHP=Math.round(e.prevHealth*c.maxHP/100),afterHP=target.healthTrait.getHitPoints();
            if(beforeHP<=afterHP)return;
            r.hits.push({tick:g.currentTick,sourceId:actor.id,targetId:target.id,weapon:c.weapon,armor:c.armor,warhead:c.warhead,versus:c.authoredVersus,
                beforeHP,afterHP,eventDamage:e.damageHitPoints,actualHpLost:beforeHP-afterHP,sourceZoneAtImpact:actor.zone});
            if(r.hits.length===1)d.actionsApi.orderUnits([actor.id],stop);
        })];r.dispose=()=>subs.forEach(s=>s());
        d.actionsApi.orderUnits([actor.id],attack,target.id);return r;
    },{c:candidate,fire:EventType.WeaponFire,damage:EventType.InflictDamage,attack:OrderType.Attack,stop:OrderType.Stop,zone:domain==="air"?ZoneType.Air:ZoneType.Water});
    try{
        const outcome=await page.waitForFunction(({observation,candidate,action})=>{
            const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
            if(!g||!p||p.defeated)throw Error("Actual local player lost during ordinary hostile attack");
            if(!observation.admitted)return {status:"target-no-longer-eligible"};
            if(observation.hits.length){const hit=observation.hits[0];
                if(hit.actualHpLost!==Math.min(hit.beforeHP,hit.eventDamage)||!d.gameScreen.replay.actionRecords.slice(observation.start.records).some((r:any)=>r.actionType===action))
                    throw Error("Attributed hostile HP loss or recorded ordinary command mismatch");
                return {status:"hit",hit};
            }
            if(!g.getWorld().hasObjectId(candidate.actorId)||g.getObjectById(candidate.actorId).isDestroyed)return {status:"actor-lost"};
            return false;
        },{observation,candidate,action:ActionType.OrderUnits},{timeout:40_000,polling:100}).catch(e=>{if(!isTimeout(e))throw e;return undefined;});
        const state=await observation.evaluate(r=>({admitted:r.admitted,start:r.start,fires:r.fires,hits:r.hits}));
        const result={domain,candidate,state,...(outcome?await outcome.jsonValue():{status:"no-attributed-hit-before-timeout"})};
        if(result.status!=="hit"&&state.admitted)await page.evaluate(({id,stop})=>{
            const d=(window as any).__ra2debug,g=d?.game;if(g?.getWorld().hasObjectId(id)&&!g.getObjectById(id).isDestroyed)d.actionsApi.orderUnits([id],stop);
        },{id,stop:OrderType.Stop});
        console.log("HOSTILE actual ordinary damage result",JSON.stringify(result));return result;
    }finally{await observation.evaluate(r=>r.dispose()).catch(()=>{});await observation.dispose();}
}
