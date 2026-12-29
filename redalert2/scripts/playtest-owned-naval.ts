// Opt-in acceptance against the player's own installed stock files. No
// original asset extraction/output, map modification, injected units, funds,
// health, shroud reveal, debug tick, synthetic combat or audio playback.
import type { Page } from "@playwright/test";
import { ObjectType } from "../src/engine/type/ObjectType";
import { TerrainType } from "../src/engine/type/TerrainType";
import { ArmorType } from "../src/game/type/ArmorType";
import { SpeedType } from "../src/game/type/SpeedType";
import { OrderType } from "../src/game/order/OrderType";
import { ActionType } from "../src/game/action/ActionType";
import { QueueStatus, QueueType } from "../src/game/player/production/ProductionQueue";
import { EventType } from "../src/game/event/EventType";
import { ZoneType } from "../src/game/gameobject/unit/ZoneType";
import { SlotOccupation } from "../src/gui/screen/mainMenu/lobby/component/viewmodel/lobby";
import { clickCameo } from "./playtest-mo-units";
import { approachHostileAir,approachHostileWater,recordVisibleHostileHit } from "./playtest-owned-hostile";
import { canyonFoundationPreview,scoutCanyonHomeFoundation } from "./playtest-owned-naval-targeted";

const wait={timeout:180_000,polling:100};
const maps={
    ra2:{name:"mp10s4.map",crc:"c6d785f1",bytes:146229,slots:4,humanStart:0,aiStart:2,home:[125,81],enemy:[44,87]},
    yr:{name:"xmp08t2.map",crc:"61bf7be6",bytes:72781,slots:2,humanStart:0,aiStart:1,home:[27,50],enemy:[82,87]},
} as const;
type StockProfile=keyof typeof maps;
const canyonHostile={name:"mp09t3.map",crc:"c7de0816",bytes:144627,sha:"9cf2da0c7c6a0f34c36ba03b500b8f4b55f0bd047d619d7449f12282611eb6e5",
    slots:3,humanStart:0,aiStart:2,home:[116,95],enemy:[96,62]} as const;
function selectedMap(profile:StockProfile,hostile:boolean){
    if(hostile&&profile!=="ra2")throw Error("The separate hostile coastal plan is pinned to actual stock RA2 Canyon Fodder");
    return hostile?canyonHostile:maps[profile];
}
const names={mcv:"AMCV",yard:"GACNST",power:"GAPOWR",refinery:"GAREFN",naval:"GAYARD",ship:"DEST",airfield:"AMRADR",air:"ORCA"};

export async function configureOwnedNavalLobby(page:Page,profile:StockProfile,hostile=false){
    const map=selectedMap(profile,hostile);
    await page.evaluate(()=>{
        const c=(window as any).__ra2debug.mainMenuController,s=c.getCurrentScreen();
        const b=c.mainMenu.sidebarButtonsRawConfigs.find((v:any)=>v.label===s.strings.get("GUI:ChooseMap"));
        if(!b||b.disabled)throw Error("Actual map chooser unavailable");
        b.onClick();
    });
    await page.waitForFunction(()=>{
        const s=(window as any).__ra2debug.mainMenuController.getCurrentScreen();
        return s?.constructor?.name==="MapSelScreen"&&s.form&&s.allMaps?.length;
    },undefined,wait);
    const catalog=await page.evaluate(({name,slots})=>{
        const s=(window as any).__ra2debug.mainMenuController.getCurrentScreen(),manifest=s.mapList.getByName(name);
        if(!manifest||manifest.maxSlots!==slots)throw Error("Exact selected owned map missing from runtime catalog: "+JSON.stringify({
            name,manifest,near:s.allMaps.filter((m:any)=>/mp08|little big lake/i.test(m.mapName+" "+m.mapTitle)),first:s.allMaps.slice(0,8),total:s.allMaps.length}));
        // Exact installed CRC/size and source are independently authenticated,
        // even if this catalog's discovery merge marks the stock map custom.
        // Record the actual flag rather than asserting a false official label.
        const mode=s.availableGameModes.find((m:any)=>m.mapFilter?.toLowerCase()==="standard"&&m.aiAllowed&&
            manifest.gameModes.some((v:any)=>v.id===m.id));
        if(!mode)throw Error("Standard AI-enabled mode unavailable for "+name);
        if(s.selectedGameMode.id!==mode.id)s.handleSelectGameMode(mode);
        const offered=s.computeAvailableMaps().find((m:any)=>m.mapName.toLowerCase()===name);
        if(!offered)throw Error("Owned map absent from actual map picker in Standard");
        s.handleSelectMap(offered.mapName,true);
        return {name:offered.mapName,title:offered.mapTitle,mode:mode.id,filter:mode.mapFilter,slots:manifest.maxSlots,catalogOfficial:manifest.official,
            ...(name==="mp10s4.map"?{installedStockLakeListed:!!s.mapList.getByName("mp08t2.map"),
                absentCuratedLakeListed:!!s.mapList.getByName("2_little_big_lake_le.map")}: {})};
    },{name:map.name,slots:map.slots});
    await page.waitForFunction(name=>{
        const d=(window as any).__ra2debug;
        return d.mainMenuController.getCurrentScreen()?.constructor?.name==="SkirmishScreen"&&d.skirmishLobby.gameOpts?.mapName.toLowerCase()===name;
    },map.name,wait);
    const setup=await page.evaluate(({occupied,closed,map})=>{
        const d=(window as any).__ra2debug,lobby=d.mainMenuController.getCurrentScreen(),props=()=>lobby.buildFormProps();
        const human=props().availablePlayerCountries.find((n:string)=>n.toLowerCase()==="americans"),
            ai=props().availablePlayerCountries.find((n:string)=>n.toLowerCase()==="russians");
        if(!human||!ai)throw Error("Expected stock Allied/Soviet countries");
        props().playerSlots.forEach((s:any,i:number)=>{if(s&&i>1)props().onSlotChange(closed,i);});
        props().onSlotChange(occupied,1,2); // Actual Easy AI lobby option.
        props().onCountrySelect(human,0);props().onCountrySelect(ai,1);
        props().onStartPosSelect(map.humanStart,0);props().onStartPosSelect(map.aiStart,1);
        props().onChangeCredits(10000);props().onChangeUnitCount(0);props().onChangeGameSpeed(5);
        props().onToggleShortGame(true);props().onToggleCratesAppear(false);props().onToggleSuperWeapons(false);
        const opts=lobby.pregameController.getGameOpts(),form=props();
        if(opts.mapName.toLowerCase()!==map.name||opts.mapDigest!==map.crc||opts.mapSizeBytes!==map.bytes||
            opts.humanPlayers.filter(Boolean).length!==1||opts.aiPlayers.filter(Boolean).length!==1||
            opts.humanPlayers[0].startPos!==map.humanStart||opts.aiPlayers[1]?.startPos!==map.aiStart||
            form.playerSlots[0].country!==human||form.playerSlots[1].country!==ai||
            opts.credits!==10000||opts.unitCount!==0||opts.gameSpeed!==5||opts.superWeapons||opts.cratesAppear)
            throw Error("Exact owned coastal lobby conditions did not stick: "+JSON.stringify(opts));
        return {map:opts.mapName,mapDigest:opts.mapDigest,mapSizeBytes:opts.mapSizeBytes,mode:opts.gameMode,human,ai,credits:opts.credits};
    },{occupied:SlotOccupation.Occupied,closed:SlotOccupation.Closed,map});
    console.log("NAVAL actual coastal catalog/lobby",JSON.stringify({catalog,setup}));
}

/** Pay through the actual visible sidebar, use only legal production
 * worker placement. For the coast, bias legal land foundations toward the
 * nearest actual water and place the naval foundation near the local base. */
async function buildStructure(page:Page,name:string,yardId:number,coast:boolean,preferred?:readonly number[]){
    const offered=await page.waitForFunction(({name,type})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
        if(p.defeated)throw Error("Player lost before "+name);
        const r=g.rules.getObject(name,type);
        if(!p.production.isAvailableForProduction(r)||!d.gameScreen.playerUi.sidebarModel.tabs.flatMap((t:any)=>t.items).some((i:any)=>!i.disabled&&i.target?.rules?.name===name))return false;
        return {cost:r.cost,credits:p.credits,tick:g.currentTick,ids:p.getOwnedObjects(true).map((o:any)=>o.id),records:d.gameScreen.replay.actionRecords.length};
    },{name,type:ObjectType.Building},{timeout:25_000,polling:100}).catch(async error=>{
        const diagnostic=await page.evaluate(({name,type})=>{
            const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,r=g.rules.getObject(name,type);
            return {tick:g.currentTick,country:p.country?.id,credits:p.credits,available:p.production.isAvailableForProduction(r),
                allBuildable:d.gameScreen.playerUi.sidebarModel.tabs.flatMap((t:any)=>t.items).filter((i:any)=>!i.disabled).map((i:any)=>i.target?.rules?.name).filter(Boolean),
                owned:p.getOwnedObjects(true).map((o:any)=>o.name)};
        },{name,type:ObjectType.Building});
        throw Error("Structure not actually offered: "+JSON.stringify({name,diagnostic,error:String(error)}));
    });
    const before=await offered.jsonValue();
    for(let attempt=0;attempt<2;attempt++){
        await clickCameo(page,name);
        try {
            await page.waitForFunction(({name,before,type,action})=>{
                const d=(window as any).__ra2debug,g=d.game,q=d.localPlayer.production.getQueueForObject(g.rules.getObject(name,type));
                return q.getFirst()?.rules.name===name&&d.gameScreen.replay.actionRecords.slice(before.records).some((r:any)=>r.actionType===action);
            },{name,before,type:ObjectType.Building,action:ActionType.UpdateQueue},{timeout:15000,polling:100});
            break;
        }catch(error){
            const observed=await page.evaluate(({name,before,type,action})=>{
                const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,r=g.rules.getObject(name,type),q=p.production.getQueueForObject(r);
                return {tick:g.currentTick,queue:q.getFirst()?.rules?.name,recorded:d.gameScreen.replay.actionRecords.slice(before.records).some((x:any)=>x.actionType===action),available:p.production.isAvailableForProduction(r)};
            },{name,before,type:ObjectType.Building,action:ActionType.UpdateQueue});
            if(attempt||observed.recorded||observed.queue||!observed.available||observed.tick<=before.tick)throw Error("Ordinary structure click not admitted: "+JSON.stringify({name,observed,error:String(error)}));
            console.log("NAVAL retry first unrecorded visible structure click",JSON.stringify({name,observed}));
        }
    }
    const ticket=await page.waitForFunction(({name,before,type,ready,action})=>{
        const d=(window as any).__ra2debug,p=d.localPlayer,g=d.game,q=p.production.getQueueForObject(g.rules.getObject(name,type)),first=q.getFirst();
        if(q.status!==ready||first?.rules.name!==name)return false;
        if(first.progress!==1||first.creditsSpent!==first.creditsEach||first.creditsEach!==before.cost||first.creditsEach<=0||
            !d.gameScreen.replay.actionRecords.slice(before.records).some((r:any)=>r.actionType===action))throw Error("Missing actual paid completed ticket "+name);
        return {tick:g.currentTick,paid:first.creditsSpent,price:first.creditsEach,credits:p.credits,records:d.gameScreen.replay.actionRecords.length};
    },{name,before,type:ObjectType.Building,ready:QueueStatus.Ready,action:ActionType.UpdateQueue},wait);
    const payment=await ticket.jsonValue();
    console.log("NAVAL actual fully paid ready structure ticket",JSON.stringify({name,payment}));
    const placement=await page.evaluate(({name,yardId,coast,water,float,preferred})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,yard=g.getObjectById(yardId),worker=g.getConstructionWorker(p),rule=g.rules.getBuilding(name);
        const distance=(a:any,b:any)=>Math.abs(a.rx-b.rx)+Math.abs(a.ry-b.ry);
        const nearby=g.map.tiles.getAll().filter((t:any)=>distance(t,yard.tile)<=40);
        const waterTiles=nearby.filter((t:any)=>t.terrainType===water).sort((a:any,b:any)=>distance(a,yard.tile)-distance(b,yard.tile));
        if(!waterTiles.length)throw Error("No actual coastal water near the local yard");
        const shore=waterTiles[0];
        const candidates=nearby.filter((t:any)=>!rule.waterBound||g.rules.getLandRules(t.landType).getSpeedModifier(float)>0).sort((a:any,b:any)=>{
            const weight=(t:any)=>distance(t,yard.tile)+(coast&&!rule.waterBound?2*distance(t,shore):0);
            return (rule.waterBound?(Number(b.terrainType===water)-Number(a.terrainType===water)):0)||weight(a)-weight(b)||a.rx-b.rx||a.ry-b.ry;
        });
        const preferredTile=preferred?g.map.tiles.getByMapCoords(preferred[0],preferred[1]):undefined;
        const t=preferred?preferredTile&&worker.canPlaceAt(name,preferredTile,{normalizedTile:true})?preferredTile:undefined:
            candidates.find((t:any)=>worker.canPlaceAt(name,t,{normalizedTile:true}));
        if(!t)throw Error("No legal ordinary placement for "+name+" (nearest water "+JSON.stringify({cell:[shore.rx,shore.ry],distance:distance(shore,yard.tile),preferred})+")");
        d.actionsApi.placeBuilding(name,t.rx,t.ry);
        return {tile:[t.rx,t.ry],terrain:t.terrainType,shore:[shore.rx,shore.ry],distance:distance(t,yard.tile),waterBound:rule.waterBound,tick:g.currentTick};
    },{name,yardId,coast,water:TerrainType.Water,float:SpeedType.Float,preferred});
    const placed=await page.waitForFunction(({name,before,placement,payment,action,water,float})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
        const b=p.getOwnedObjects(true).find((o:any)=>o.name===name&&o.isSpawned&&!o.isDestroyed&&!before.ids.includes(o.id));
        if(!b)return false;
        if(!d.gameScreen.replay.actionRecords.slice(payment.records).some((r:any)=>r.actionType===action)||
            b.tile.rx!==placement.tile[0]||b.tile.ry!==placement.tile[1])throw Error("Placement was not the recorded legal location");
        const foundations=g.map.tileOccupation.calculateTilesForGameObject(b.tile,b);
        return {id:b.id,tick:g.currentTick,position:[b.tile.rx,b.tile.ry],terrain:b.tile.terrainType,
            waterCells:foundations.filter((t:any)=>t.terrainType===water).length,
            allWaterPassable:foundations.every((t:any)=>g.rules.getLandRules(t.landType).getSpeedModifier(float)>0),
            health:b.healthTrait.getHitPoints(),credits:p.credits};
    },{name,before,placement,payment,action:ActionType.PlaceBuilding,water:TerrainType.Water,float:SpeedType.Float},wait);
    const result={name,before,payment,placement,placed:await placed.jsonValue()};
    console.log("NAVAL actual paid structure",JSON.stringify(result));return result;
}

async function trainUnit(page:Page,name:string,type:ObjectType,qtype:QueueType){
    const offered=await page.waitForFunction(({name,type})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
        if(p.defeated)throw Error("Player lost before "+name);
        const r=g.rules.getObject(name,type);
        if(!p.production.isAvailableForProduction(r)||!d.gameScreen.playerUi.sidebarModel.tabs.flatMap((t:any)=>t.items).some((i:any)=>!i.disabled&&i.target?.rules?.name===name))return false;
        return {tick:g.currentTick,cost:r.cost,strength:r.strength,armor:r.armor,credits:p.credits,built:p.getUnitsBuilt(type),ids:p.getOwnedObjects(true).map((o:any)=>o.id),records:d.gameScreen.replay.actionRecords.length};
    },{name,type},{timeout:25_000,polling:100}).catch(async error=>{
        const diagnostic=await page.evaluate(({name,type})=>{
            const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,r=g.rules.getObject(name,type);
            return {tick:g.currentTick,country:p.country?.id,credits:p.credits,available:p.production.isAvailableForProduction(r),
                allBuildable:d.gameScreen.playerUi.sidebarModel.tabs.flatMap((t:any)=>t.items).filter((i:any)=>!i.disabled).map((i:any)=>i.target?.rules?.name).filter(Boolean),
                owned:p.getOwnedObjects(true).map((o:any)=>o.name)};
        },{name,type});
        throw Error("Unit not actually offered: "+JSON.stringify({name,diagnostic,error:String(error)}));
    });
    const before=await offered.jsonValue();
    const observation=await page.evaluateHandle(({name,qtype,event})=>{
        const d=(window as any).__ra2debug,p=d.localPlayer,g=d.game,r={births:[] as any[],dispose:()=>{}};
        r.dispose=g.events.subscribe(event,(e:any)=>{
            if(e.target?.owner!==p||e.target.name!==name)return;
            const q=p.production.getQueue(qtype),first=q.getFirst();
            if(first?.rules.name!==name)return;
            r.births.push({id:e.target.id,tick:g.currentTick,paidDelivery:e.paid,price:first.creditsEach,paid:first.creditsSpent,progress:first.progress,terrain:e.target.tile.terrainType,
                position:[e.target.tile.rx,e.target.tile.ry],health:e.target.healthTrait.getHitPoints(),purchaseValue:e.target.purchaseValue});
        });
        return r;
    },{name,qtype,event:EventType.FactoryProduceUnit});
    try{
        for(let attempt=0;attempt<2;attempt++){
            await clickCameo(page,name);
            try {
                await page.waitForFunction(({name,qtype,before,observation,action})=>{
                    const d=(window as any).__ra2debug,p=d.localPlayer;
                    return (p.production.getQueue(qtype).getFirst()?.rules.name===name||observation.births.some((b:any)=>!before.ids.includes(b.id)))&&
                        d.gameScreen.replay.actionRecords.slice(before.records).some((r:any)=>r.actionType===action);
                },{name,qtype,before,observation,action:ActionType.UpdateQueue},{timeout:15000,polling:100});
                break;
            }catch(error){
                const observed=await page.evaluate(({name,before,type,qtype,action})=>{
                    const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,q=p.production.getQueue(qtype),r=g.rules.getObject(name,type);
                    return {tick:g.currentTick,queue:q.getFirst()?.rules?.name,recorded:d.gameScreen.replay.actionRecords.slice(before.records).some((x:any)=>x.actionType===action),available:p.production.isAvailableForProduction(r)};
                },{name,before,type,qtype,action:ActionType.UpdateQueue});
                if(attempt||observed.recorded||observed.queue||!observed.available||observed.tick<=before.tick)throw Error("Ordinary unit click not admitted: "+JSON.stringify({name,observed,error:String(error)}));
                console.log("NAVAL retry first unrecorded visible unit click",JSON.stringify({name,observed}));
            }
        }
        const live=await page.waitForFunction(({name,type,before,observation,action})=>{
            const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,birth=observation.births.find((b:any)=>!before.ids.includes(b.id));
            if(!birth)return false;const o=g.getObjectById(birth.id);
            if(!o?.isSpawned||o.isDestroyed||o.owner!==p||o.name!==name||!birth.paidDelivery||birth.progress!==1||
                birth.paid!==birth.price||birth.price!==before.cost||birth.paid<=0||birth.purchaseValue!==birth.paid||birth.health!==before.strength||o.rules.armor!==before.armor||p.getUnitsBuilt(type)<=before.built||
                !d.gameScreen.replay.actionRecords.slice(before.records).some((r:any)=>r.actionType===action))
                throw Error("Factory did not deliver a paid "+name+" through the real queue "+JSON.stringify(birth));
            return {...birth,credits:p.credits,health:o.healthTrait.getHitPoints(),armor:o.rules.armor,zone:o.zone};
        },{name,type,before,observation,action:ActionType.UpdateQueue},wait);
        const result={name,before,delivered:await live.jsonValue()};console.log("NAVAL actual paid unit",JSON.stringify(result));return result;
    }catch(error){
        const details=await page.evaluate(({name,qtype,type})=>{
            const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
            if(!g||!p)return {live:false,outcome:(window as any).__ra2OwnedNavalOutcome};
            const q=p.production.getQueue(qtype),rule=g.rules.getObject(name,type),factory=p.production.getPrimaryFactory(p.production.getFactoryTypeForQueueType(qtype));
            return {tick:g.currentTick,credits:p.credits,defeated:p.defeated,queue:q.captureState(),available:p.production.isAvailableForProduction(rule),
                factory:factory&&{id:factory.id,name:factory.name,point:[factory.tile.rx,factory.tile.ry],buildStatus:factory.buildStatus,
                    rally:factory.rallyTrait?.getRallyPoint()&&[factory.rallyTrait.getRallyPoint().rx,factory.rallyTrait.getRallyPoint().ry],
                    delivering:factory.factoryTrait?.deliveringUnit?.id,dockAvailable:factory.dockTrait?.getAvailableDockCount()}};
        },{name,qtype,type}).catch(()=>({live:false}));
        console.error("NAVAL failed paid delivery diagnostic",JSON.stringify({name,details,births:await observation.evaluate(r=>r.births).catch(()=>[])}));throw error;
    }finally{await observation.evaluate(r=>r.dispose()).catch(()=>{});await observation.dispose();}
}

/** A normal initial MCV move closer to the coast, only if the chosen
 * visible position has a legitimate deployable foundation. */
async function moveMcvTowardCoast(page:Page,mcvId:number){
    const command=await page.evaluate(({mcvId,water,move})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,mcv=g.getObjectById(mcvId),worker=g.getConstructionWorker(p);
        const distance=(a:any,b:any)=>Math.abs(a.rx-b.rx)+Math.abs(a.ry-b.ry);
        const nearby=g.map.tiles.getAll().filter((t:any)=>distance(t,mcv.tile)<=30);
        const shore=nearby.filter((t:any)=>t.terrainType===water).sort((a:any,b:any)=>distance(a,mcv.tile)-distance(b,mcv.tile))[0];
        if(!shore)throw Error("No water near actual spawn");
        const candidates=nearby.filter((t:any)=>distance(t,mcv.tile)>=2&&distance(t,mcv.tile)<=7&&distance(t,shore)<distance(mcv.tile,shore)&&
            g.map.terrain.getPassableSpeed(t,mcv.rules.speedType,false,false)>0&&g.map.terrain.areInSameMovementZone(mcv.tile,t,mcv.rules.speedType)&&
            worker.canPlaceAt(mcv.rules.deploysInto,t,{ignoreObjects:[mcv],ignoreAdjacent:true}));
        candidates.sort((a:any,b:any)=>distance(a,shore)-distance(b,shore)||distance(a,mcv.tile)-distance(b,mcv.tile));
        const tile=candidates[0];if(!tile)return undefined;
        const result={from:[mcv.tile.rx,mcv.tile.ry],to:[tile.rx,tile.ry],records:d.gameScreen.replay.actionRecords.length,tick:g.currentTick};
        d.actionsApi.orderUnits([mcvId],move,tile.rx,tile.ry);return result;
    },{mcvId,water:TerrainType.Water,move:OrderType.Move});
    if(!command)return;
    const reached=await page.waitForFunction(({mcvId,command,action})=>{
        const d=(window as any).__ra2debug,g=d.game,mcv=g.getObjectById(mcvId);
        if(!mcv||mcv.isDestroyed)throw Error("MCV lost before coastal deployment");
        return mcv.tile.rx===command.to[0]&&mcv.tile.ry===command.to[1]&&mcv.unitOrderTrait.isIdle()&&
            d.gameScreen.replay.actionRecords.slice(command.records).some((r:any)=>r.actionType===action)&&{tick:g.currentTick,position:[mcv.tile.rx,mcv.tile.ry]};
    },{mcvId,command,action:ActionType.OrderUnits},wait);
    console.log("NAVAL ordinary MCV move toward shore",JSON.stringify({command,arrived:await reached.jsonValue()}));
}
/** Independent real paid national airport and aircraft acceptance. Use only
 * stock movement and the aircraft's own normal sight to reveal a water
 * foundation if the local coast is still shrouded. The previously proven
 * infantry purchase is not a prerequisite for this separate combat domain. */
async function qualifyAirAndScoutCoast(page:Page,yardId:number,allowSeparateHostileAir=false){
    const available=()=>page.evaluate(({yardId,name})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,yard=g.getObjectById(yardId),worker=g.getConstructionWorker(p);
        return g.map.tiles.getAll().some((t:any)=>Math.abs(t.rx-yard.tile.rx)+Math.abs(t.ry-yard.tile.ry)<=35&&worker.canPlaceAt(name,t,{normalizedTile:true}));
    },{yardId,name:names.naval});
    // Stock America has AMRADR, not the otherwise equivalent GAAIRC. Own the
    // exact national factory and pay the actual ORCA delivery before naval.
    const field=await buildStructure(page,names.airfield,yardId,true);
    const air=await trainUnit(page,names.air,ObjectType.Aircraft,QueueType.Aircrafts);
    const airId=air.delivered.id,fieldId=field.placed.id;
    await page.waitForFunction(({airId,fieldId,ground})=>{
        const g=(window as any).__ra2debug.game,o=g.getObjectById(airId),b=g.getObjectById(fieldId);
        return o?.isSpawned&&!o.isDestroyed&&o.zone===ground&&b?.dockTrait?.isDocked(o);
    },{airId,fieldId,ground:ZoneType.Ground},wait);
    const airRoutes:any[]=[];
    for(let attempt=0;attempt<3&&!await available();attempt++){
        const command=await page.evaluate(({airId,yardId,water,move,visited})=>{
            const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,o=g.getObjectById(airId),yard=g.getObjectById(yardId),shroud=g.mapShroudTrait.getPlayerShroud(p);
            if(!o||o.isDestroyed)throw Error("Paid coastal scout aircraft lost");
            const distance=(a:any,b:any)=>Math.abs(a.rx-b.rx)+Math.abs(a.ry-b.ry);
            const nearby=g.map.tiles.getAll().filter((t:any)=>g.map.isWithinBounds(t)&&distance(t,yard.tile)<=20);
            const waterCells=nearby.filter((t:any)=>t.terrainType===water);
            const distanceToWater=(t:any)=>Math.min(...waterCells.map((w:any)=>distance(t,w)));
            const candidates=nearby.filter((t:any)=>distance(t,o.tile)>=4&&distance(t,o.tile)<=24&&
                (o.rules.moveToShroud||!shroud?.isShrouded(t,0))&&!visited.some((v:any)=>Math.abs(t.rx-v.to[0])+Math.abs(t.ry-v.to[1])<4));
            candidates.sort((a:any,b:any)=>distanceToWater(a)-distanceToWater(b)||distance(a,yard.tile)-distance(b,yard.tile)||distance(a,o.tile)-distance(b,o.tile));
            const t=candidates[0];if(!t)return null;
            const command={from:[o.tile.rx,o.tile.ry],to:[t.rx,t.ry],tick:g.currentTick,records:d.gameScreen.replay.actionRecords.length};
            d.actionsApi.orderUnits([airId],move,t.rx,t.ry);return command;
        },{airId,yardId,water:TerrainType.Water,move:OrderType.Move,visited:airRoutes.map(r=>r.command)});
        if(!command)break;
        const reached=await page.waitForFunction(({airId,command,airZone,action})=>{
            const d=(window as any).__ra2debug,g=d.game,o=g.getObjectById(airId);
            if(!o||o.isDestroyed)throw Error("Paid coastal scout aircraft lost while flying");
            const near=Math.abs(o.tile.rx-command.to[0])+Math.abs(o.tile.ry-command.to[1]);
            return o.zone===airZone&&near<=2&&Math.abs(o.tile.rx-command.from[0])+Math.abs(o.tile.ry-command.from[1])>=2&&
                d.gameScreen.replay.actionRecords.slice(command.records).some((r:any)=>r.actionType===action)&&{tick:g.currentTick,position:[o.tile.rx,o.tile.ry],zone:o.zone};
        },{airId,command,airZone:ZoneType.Air,action:ActionType.OrderUnits},{timeout:65_000,polling:50});
        airRoutes.push({command,reached:await reached.jsonValue()});
        console.log("NAVAL ordinary paid airborne coastal scouting",JSON.stringify(airRoutes.at(-1)));
    }
    const sortie=await flyAndReturn(page,airId,fieldId,!!airRoutes.length);
    const navalFoundationAvailable=await available();
    const result={field,air,sortie:{...sortie,coastalScouting:airRoutes},navalFoundationAvailable};
    console.log("NAVAL principal owned-content air acceptance",JSON.stringify(result));
    if(!navalFoundationAvailable&&!allowSeparateHostileAir)throw Error("No legal actual naval foundation after genuine paid airborne scouting: "+JSON.stringify({airRoutes}));
    return result;
}
async function moveWater(page:Page,shipId:number,profile:StockProfile,homeward=false){
    const cmd=await page.evaluate(({shipId,water,speed,move,aim})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,o=g.getObjectById(shipId);
        if(!o?.isSpawned||o.isDestroyed||o.owner!==p)throw Error("Paid naval unit lost");
        const dist=(t:any,point:number[])=>Math.abs(t.rx-point[0])+Math.abs(t.ry-point[1]);
        const initial=[o.tile.rx,o.tile.ry],shroud=g.mapShroudTrait.getPlayerShroud(p);
        const candidates=g.map.tiles.getAll().filter((t:any)=>t.terrainType===water&&dist(t,initial)>=3&&dist(t,initial)<=12&&
            g.map.terrain.getPassableSpeed(t,speed,false,false)>0&&g.map.terrain.areInSameMovementZone(o.tile,t,speed)&&
            (o.rules.moveToShroud||!shroud?.isShrouded(t,0))&&dist(t,aim)<dist(o.tile,aim));
        candidates.sort((a:any,b:any)=>dist(a,aim)-dist(b,aim)||Number(!!shroud?.isShrouded(a,0))-Number(!!shroud?.isShrouded(b,0))||a.rx-b.rx||a.ry-b.ry);
        const target=candidates[0];
        if(!target)return null;
        const baseline={tick:g.currentTick,initial,initialTerrain:o.tile.terrainType,health:o.healthTrait.getHitPoints(),target:[target.rx,target.ry],
            targetTerrain:target.terrainType,records:d.gameScreen.replay.actionRecords.length};
        d.actionsApi.orderUnits([shipId],move,target.rx,target.ry);return baseline;
    },{shipId,water:TerrainType.Water,speed:SpeedType.Float,move:OrderType.Move,aim:homeward?maps[profile].home:maps[profile].enemy});
    if(!cmd)return undefined;
    const arrived=await page.waitForFunction(({shipId,cmd,water,action})=>{
        const d=(window as any).__ra2debug,g=d.game;
        if(!g.getWorld().hasObjectId(shipId))throw Error("Paid vessel was lost while sailing");
        const o=g.getObjectById(shipId);if(o.isDestroyed)throw Error("Paid vessel destroyed while sailing");
        if(o.tile.rx!==cmd.target[0]||o.tile.ry!==cmd.target[1]||!d.gameScreen.replay.actionRecords.slice(cmd.records).some((r:any)=>r.actionType===action))return false;
        if(o.tile.terrainType!==water)throw Error("Ordinary ship move did not reach water");
        return {tick:g.currentTick,position:[o.tile.rx,o.tile.ry],terrain:o.tile.terrainType,health:o.healthTrait.getHitPoints(),zone:o.zone};
    },{shipId,cmd,water:TerrainType.Water,action:ActionType.OrderUnits},{timeout:65_000,polling:100});
    const result={order:cmd,arrived:await arrived.jsonValue()};console.log("NAVAL actual paid vessel movement",JSON.stringify(result));return result;
}

async function visibleAttack(page:Page,actorId:number,forceOwnTarget?:number){
    // Target only an actually visible hostile combatant and the actual stock
    // AttackOrder selector. Forced owned target is explicitly marked as such
    // and only used for a separate ordinary friendly-fire repair fallback.
    const candidate=await page.evaluate(async({actorId,forceOwnTarget})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,actor=g.getObjectById(actorId);
        if(!actor?.isSpawned||actor.isDestroyed||actor.owner!==p)throw Error("Attack actor lost");
        const attackPath="/src/game/order/AttackOrder.ts";const {AttackOrder}=await import(attackPath);
        const shroud=g.mapShroudTrait.getPlayerShroud(p),dist=(a:any,b:any)=>Math.abs(a.rx-b.rx)+Math.abs(a.ry-b.ry);
        const candidates=(forceOwnTarget?[g.getObjectById(forceOwnTarget)]:g.getWorld().getAllObjects().filter((o:any)=>
            o.owner&&o.owner!==p&&o.owner.isCombatant?.()&&!g.alliances.areAllied(o.owner,p)&&o.isTechno()&&
            g.map.tileOccupation.calculateTilesForGameObject(o.tile,o).some((t:any)=>!shroud?.isShrouded(t,o.tileElevation))))
            .filter((o:any)=>o?.isSpawned&&!o.isDestroyed&&o.healthTrait?.getHitPoints()>0&&o.id!==actorId);
        candidates.sort((a:any,b:any)=>dist(a.tile,actor.tile)-dist(b.tile,actor.tile)||a.id-b.id);
        for(const o of candidates){
            const order=new AttackOrder(g,{forceAttack:!!forceOwnTarget,noIvanBomb:true}).set(actor,g.createTarget(o,o.tile));
            if(!order.isValid()||!order.isAllowed())continue;
            const weapon=actor.attackTrait.selectWeaponVersus(actor,g.createTarget(o,o.tile),g,!!forceOwnTarget);
            if(!weapon?.rules||weapon.rules.damage<=0||weapon.rules.spawner)continue;
            return {id:o.id,name:o.name,owner:o.owner.country?.id??o.owner.name,health:o.healthTrait.getHitPoints(),armor:o.rules.armor,
                position:[o.tile.rx,o.tile.ry],actor:actor.name,actorId,weapon:weapon.rules.name,forceOwn:!!forceOwnTarget};
        }
        return null;
    },{actorId,forceOwnTarget});
    if(!candidate)return undefined;
    const observation=await page.evaluateHandle(({candidate,fire,damage,stop,attack,force})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,actor=g.getObjectById(candidate.actorId),target=g.getObjectById(candidate.id);
        const r={start:{tick:g.currentTick,hp:target.healthTrait.getHitPoints(),actorHp:actor.healthTrait.getHitPoints(),records:d.gameScreen.replay.actionRecords.length},fires:[] as any[],hits:[] as any[],dispose:()=>{}};
        const subs=[
            g.events.subscribe(fire,(e:any)=>{if(e.gameObject===actor)r.fires.push({tick:g.currentTick,weapon:e.weapon.rules.name,zone:actor.zone});}),
            g.events.subscribe(damage,(e:any)=>{
                if(e.target!==target||e.damageHitPoints<=0)return;
                const a=e.attacker?.obj??e.attacker?.object??e.attacker,weapon=e.attacker?.weapon?.rules?.name;
                if(a!==actor||!r.fires.some(f=>f.tick<=g.currentTick&&(!weapon||f.weapon===weapon)))return;
                r.hits.push({tick:g.currentTick,hp:target.healthTrait.getHitPoints(),damage:e.damageHitPoints,source:actor.id,weapon:weapon??r.fires.at(-1)?.weapon,zone:actor.zone});
                if(r.hits.length===1)d.actionsApi.orderUnits([actor.id],stop);
            }),
        ];r.dispose=()=>subs.forEach(s=>s());
        d.actionsApi.orderUnits([actor.id],candidate.forceOwn?force:attack,target.id);return r;
    },{candidate,fire:EventType.WeaponFire,damage:EventType.InflictDamage,stop:OrderType.Stop,attack:OrderType.Attack,force:OrderType.ForceAttack});
    try{
        const hit=await page.waitForFunction(({candidate,observation,action})=>{
            const d=(window as any).__ra2debug,g=d.game;
            if(!g.getWorld().hasObjectId(candidate.actorId)||g.getObjectById(candidate.actorId).isDestroyed)
                throw Error("Actual attack actor lost before damage proof");
            if(!observation.hits.length)return false;
            const first=observation.hits[0];if(first.damage<=0||first.hp>=observation.start.hp||
                !d.gameScreen.replay.actionRecords.slice(observation.start.records).some((v:any)=>v.actionType===action))throw Error("Damage missing ordinary action/health provenance");
            return first;
        },{candidate,observation,action:ActionType.OrderUnits},{timeout:40_000,polling:100}).catch(error=>{
            if((error as Error).name==="TimeoutError")return undefined;throw error;
        });
        const record=await observation.evaluate(r=>({start:r.start,fires:r.fires,hits:r.hits}));
        if(!hit){
            await page.evaluate(({id,stop})=>(window as any).__ra2debug.actionsApi.orderUnits([id],stop),{id:actorId,stop:OrderType.Stop});
            console.log("NAVAL no qualified hit on attempted legitimate target",JSON.stringify({candidate,record}));
            return undefined;
        }
        const result={candidate,record,hit:await hit.jsonValue()};console.log("NAVAL actual ordinary attributed damage",JSON.stringify(result));return result;
    }finally{await observation.evaluate(r=>r.dispose()).catch(()=>{});await observation.dispose();}
}

async function repairShip(page:Page,shipId:number,yardId:number){
    const observation=await page.evaluateHandle(async({shipId,yardId,repairStart,repairFinish,health,dock})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,ship=g.getObjectById(shipId),yard=g.getObjectById(yardId);
        if(!ship?.isSpawned||ship.isDestroyed||ship.owner!==p||!yard?.dockTrait||ship.healthTrait.getHitPoints()>=ship.healthTrait.getMaxHitPoints())throw Error("No actual damaged ship for repair");
        const dockPath="/src/game/order/DockOrder.ts";const {DockOrder}=await import(dockPath);
        const order=new DockOrder(g).set(ship,g.createTarget(yard,yard.tile));
        if(!order.isValid()||!order.isAllowed())throw Error("Stock damaged naval repair order is not valid");
        const r={start:{hp:ship.healthTrait.getHitPoints(),maxHp:ship.healthTrait.getMaxHitPoints(),credits:p.credits,tick:g.currentTick,records:d.gameScreen.replay.actionRecords.length},
            repair:[] as any[],health:[] as any[],dispose:()=>{}};
        const match=(e:any)=>e.target===ship||e.gameObject===ship||e.unit===ship;
        const subs=[
            g.events.subscribe(repairStart,(e:any)=>{if(match(e))r.repair.push({kind:"start",tick:g.currentTick,hp:ship.healthTrait.getHitPoints(),credits:p.credits});}),
            g.events.subscribe(repairFinish,(e:any)=>{if(match(e))r.repair.push({kind:"finish",tick:g.currentTick,hp:ship.healthTrait.getHitPoints(),credits:p.credits});}),
            g.events.subscribe(health,(e:any)=>{if(e.target===ship)r.health.push({tick:g.currentTick,hp:ship.healthTrait.getHitPoints(),credits:p.credits,prev:e.prevHealth,current:e.currentHealth});}),
        ];r.dispose=()=>subs.forEach(s=>s());d.actionsApi.orderUnits([shipId],dock,yardId);return r;
    },{shipId,yardId,repairStart:EventType.UnitRepairStart,repairFinish:EventType.UnitRepairFinish,health:EventType.HealthChange,dock:OrderType.Dock});
    try{
        const repaired=await page.waitForFunction(({observation,shipId,action})=>{
            const d=(window as any).__ra2debug,g=d.game,ship=g.getObjectById(shipId),start=observation.repair.find((rec:any)=>rec.kind==="start");
            if(!ship||ship.isDestroyed)throw Error("Actual damaged vessel lost before repair");
            if(!start)return false;
            const healed=observation.health.filter((r:any)=>r.tick>=start.tick&&r.current>r.prev);
            const paid=healed.some((r:any,i:number)=>r.credits<(i?healed[i-1].credits:start.credits));
            if(!paid||ship.healthTrait.getHitPoints()<=start.hp||!d.gameScreen.replay.actionRecords.slice(observation.start.records).some((r:any)=>r.actionType===action))return false;
            return {tick:g.currentTick,hp:ship.healthTrait.getHitPoints(),credits:d.localPlayer.credits,paid,healed};
        },{observation,shipId,action:ActionType.OrderUnits},{timeout:160_000,polling:100});
        const result={initial:await observation.evaluate(r=>r.start),repaired:await repaired.jsonValue(),events:await observation.evaluate(r=>r.repair)};
        console.log("NAVAL actual paid dock repair",JSON.stringify(result));return result;
    }finally{await observation.evaluate(r=>r.dispose()).catch(()=>{});await observation.dispose();}
}

async function flyAndReturn(page:Page,airId:number,fieldId:number,alreadyFlew:boolean){
    let takeoff:any;
    if(!alreadyFlew){
        const move=await page.evaluate(({airId,move})=>{
            const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,o=g.getObjectById(airId),shroud=g.mapShroudTrait.getPlayerShroud(p);
            const distance=(t:any)=>Math.abs(t.rx-o.tile.rx)+Math.abs(t.ry-o.tile.ry);
            const target=g.map.tiles.getAll().filter((t:any)=>g.map.isWithinBounds(t)&&distance(t)>=6&&distance(t)<=10&&(o.rules.moveToShroud||!shroud?.isShrouded(t,0)))
                .sort((a:any,b:any)=>distance(b)-distance(a)||a.rx-b.rx||a.ry-b.ry)[0];
            if(!target)throw Error("No visible ordinary aircraft move destination");
            const cmd={records:d.gameScreen.replay.actionRecords.length,from:[o.tile.rx,o.tile.ry],to:[target.rx,target.ry],tick:g.currentTick};
            d.actionsApi.orderUnits([airId],move,target.rx,target.ry);return cmd;
        },{airId,move:OrderType.Move});
        const airborne=await page.waitForFunction(({airId,move,air,action})=>{
            const d=(window as any).__ra2debug,g=d.game,o=g.getObjectById(airId);
            if(!o||o.isDestroyed)throw Error("Airport aircraft lost during ordinary sortie");
            if(o.zone!==air||Math.abs(o.tile.rx-move.from[0])+Math.abs(o.tile.ry-move.from[1])<3||
                !d.gameScreen.replay.actionRecords.slice(move.records).some((r:any)=>r.actionType===action))return false;
            return {zone:o.zone,position:[o.tile.rx,o.tile.ry],tick:g.currentTick};
        },{airId,move,air:ZoneType.Air,action:ActionType.OrderUnits},{timeout:55_000,polling:100});
        takeoff={move,airborne:await airborne.jsonValue()};
    }
    const dockCommand=await page.evaluate(async({airId,fieldId,dock,ground})=>{
        const d=(window as any).__ra2debug,g=d.game,o=g.getObjectById(airId),b=g.getObjectById(fieldId);
        if(!o||o.isDestroyed||!b||b.isDestroyed)throw Error("Aircraft or paid airport lost before return");
        if(o.zone===ground&&b.dockTrait.isDocked(o))return {alreadyReturned:true};
        const path="/src/game/order/DockOrder.ts",{DockOrder}=await import(path),order=new DockOrder(g).set(o,g.createTarget(b,b.tile));
        if(order.isValid()&&order.isAllowed())d.actionsApi.orderUnits([airId],dock,fieldId);
        return {dockOrder:order.isValid()&&order.isAllowed(),tick:g.currentTick};
    },{airId,fieldId,dock:OrderType.Dock,ground:ZoneType.Ground});
    const returned=await page.waitForFunction(({airId,fieldId,ground})=>{
        const d=(window as any).__ra2debug,g=d.game,o=g.getObjectById(airId),b=g.getObjectById(fieldId);
        if(!o||o.isDestroyed||!b||b.isDestroyed)throw Error("Aircraft or paid airport lost");
        return o.zone===ground&&b.dockTrait.isDocked(o)&&{tick:g.currentTick,position:[o.tile.rx,o.tile.ry],zone:o.zone,hp:o.healthTrait.getHitPoints(),airport:b.id};
    },{airId,fieldId,ground:ZoneType.Ground},{timeout:90_000,polling:100});
    const result={takeoff,dockCommand,returned:await returned.jsonValue()};
    console.log("NAVAL actual paid airport sortie and return",JSON.stringify(result));
    return result;
}

/** Separate hostile mode never reaches the prior controlled friendly-fire
 * fallback. Both ordinary paid domains may progress even if one has no
 * actual visible opponent or no attributable positive hit. */
async function qualifyHostileAfterAir(page:Page,pageErrors:string[],yard:number,coastalAir:Awaited<ReturnType<typeof qualifyAirAndScoutCoast>>,start:any,provenance:any){
    const airId=coastalAir.air.delivered.id,fieldId=coastalAir.field.placed.id;
    const airApproach=await approachHostileAir(page,airId,canyonHostile.enemy);
    const airHit=await recordVisibleHostileHit(page,airId,"air");
    const survivingAircraft=await page.evaluate(({id,fieldId})=>{
        const g=(window as any).__ra2debug.game,actor=g.getWorld().hasObjectId(id)?g.getObjectById(id):undefined,
            field=g.getWorld().hasObjectId(fieldId)?g.getObjectById(fieldId):undefined;
        return {airAlive:!!actor?.isSpawned&&!actor.isDestroyed,fieldAlive:!!field?.isSpawned&&!field.isDestroyed};
    },{id:airId,fieldId});
    let airReturn:any;
    if(survivingAircraft.airAlive&&survivingAircraft.fieldAlive){
        try{airReturn=await flyAndReturn(page,airId,fieldId,true);}
        catch(error){
            const status=await page.evaluate(({id,fieldId})=>{
                const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
                if(!g||!p||p.defeated)return {localAlive:false};
                const o=g.getWorld().hasObjectId(id)?g.getObjectById(id):undefined,b=g.getWorld().hasObjectId(fieldId)?g.getObjectById(fieldId):undefined;
                return {localAlive:true,tick:g.currentTick,airAlive:!!o?.isSpawned&&!o.isDestroyed,airportAlive:!!b?.isSpawned&&!b.isDestroyed};
            },{id:airId,fieldId});
            if(!status.localAlive)throw error;
            airReturn={status:"hostile-sortie-return-not-qualified",observed:status,error:String(error)};
            console.log("HOSTILE bounded aircraft return not qualified; independent naval attempt continues",JSON.stringify(airReturn));
        }
    }
    const airResult={paid:coastalAir,approach:airApproach,impact:airHit,returned:airReturn,survivingAircraft};
    console.log("HOSTILE independent actual aircraft result",JSON.stringify(airResult));
    // The normal air approach may reveal additional water; use the actual
    // legal construction worker again. Only pay for a genuinely placeable
    // yard. The earlier home-coast air/airport proof is already independent.
    const canBuild=await page.evaluate(({yard,name})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,y=g.getWorld().hasObjectId(yard)?g.getObjectById(yard):undefined;
        if(!y?.isSpawned||y.isDestroyed||p.defeated)return false;const worker=g.getConstructionWorker(p);
        return g.map.tiles.getAll().some((t:any)=>Math.abs(t.rx-y.tile.rx)+Math.abs(t.ry-y.tile.ry)<=35&&worker.canPlaceAt(name,t,{normalizedTile:true}));
    },{yard,name:names.naval});
    let navalResult:any={status:"no-legally-visible-water-foundation"};
    if(canBuild){
        const naval=await buildStructure(page,names.naval,yard,true);
        if(!naval.placement.waterBound||naval.placed.waterCells<=0||!naval.placed.allWaterPassable)throw Error("Actual paid shipyard did not occupy real water foundation");
        const ship=await trainUnit(page,names.ship,ObjectType.Vehicle,QueueType.Ships);
        if(![TerrainType.Water,TerrainType.Shore].includes(ship.delivered.terrain)||ship.delivered.zone!==ZoneType.Water||ship.delivered.armor!==ArmorType.Heavy)
            throw Error("Actual paid stock Destroyer did not emerge with ordinary surface-water heavy armor");
        await page.waitForFunction(({id,yardId})=>{
            const g=(window as any).__ra2debug.game,o=g.getObjectById(id),b=g.getObjectById(yardId);
            return o?.isSpawned&&!o.isDestroyed&&b?.factoryTrait?.unitHasClearedFactory(o,b,g);
        },{id:ship.delivered.id,yardId:naval.placed.id},{timeout:30_000,polling:100});
        const approach=await approachHostileWater(page,ship.delivered.id,canyonHostile.enemy);
        const impact=await recordVisibleHostileHit(page,ship.delivered.id,"naval");
        navalResult={status:impact.status,paidYard:naval,paidShip:ship,approach,impact};
    }
    console.log("HOSTILE independent actual naval result",JSON.stringify(navalResult));
    const result={start,provenance,air:airResult,naval:navalResult,pageErrors:pageErrors.length};
    if(pageErrors.length)throw Error("Uncaught page errors in owned hostile match: "+pageErrors.join("; "));
    if(airHit.status!=="hit"&&navalResult.status!=="hit")throw Error("No actual visible ordinary hostile air or naval impact qualified in bounded approach; independent paid evidence retained");
    console.log("PASS actual owned stock hostile "+[airHit.status==="hit"?"air-to-ground":"",navalResult.status==="hit"?"naval-source":""].filter(Boolean).join(" + "),JSON.stringify(result));
    return result;
}

/** Complementary actual naval-only proof on the same stock Canyon Fodder
 * start. The earlier air-to-ground hostile run remains independently passed.
 * Specific home-foundation reconnaissance happens BEFORE any enemy approach. */
async function qualifyTargetedCanyonNavalOnly(page:Page,pageErrors:string[],yard:number,start:any,provenance:any){
    const field=await buildStructure(page,names.airfield,yard,true),air=await trainUnit(page,names.air,ObjectType.Aircraft,QueueType.Aircrafts),
        planeId=air.delivered.id,fieldId=field.placed.id;
    await page.waitForFunction(({id,fieldId,ground})=>{
        const g=(window as any).__ra2debug.game,o=g.getObjectById(id),b=g.getObjectById(fieldId);
        return o?.isSpawned&&!o.isDestroyed&&o.zone===ground&&b?.dockTrait?.isDocked(o);
    },{id:planeId,fieldId,ground:ZoneType.Ground},wait);
    const targeted=await scoutCanyonHomeFoundation(page,planeId);
    const surviving=await page.evaluate(({id,fieldId})=>{
        const g=(window as any).__ra2debug.game,o=g.getWorld().hasObjectId(id)?g.getObjectById(id):undefined,b=g.getWorld().hasObjectId(fieldId)?g.getObjectById(fieldId):undefined;
        return !!o?.isSpawned&&!o.isDestroyed&&!!b?.isSpawned&&!b.isDestroyed;
    },{id:planeId,fieldId});
    const homeReturn=surviving?await flyAndReturn(page,planeId,fieldId,targeted.flew):undefined;
    const preview=await canyonFoundationPreview(page,planeId);
    console.log("NAVAL-TARGETED independent actual paid home aircraft result",JSON.stringify({field,air,scoutRoutes:targeted.routes,homeReturn,legalFoundation:preview.legal}));
    if(!targeted.flew||!preview.legal)throw Error("No genuine targeted paid scout and legally visible actual Canyon 4x4 naval foundation; no yard purchase or enemy attack");
    const naval=await buildStructure(page,names.naval,yard,true,preview.legal);
    if(!naval.placement.waterBound||naval.placed.waterCells<=0||!naval.placed.allWaterPassable)throw Error("Actual ordinary paid targeted shipyard does not have its complete Float-passable water foundation");
    const ship=await trainUnit(page,names.ship,ObjectType.Vehicle,QueueType.Ships);
    if(![TerrainType.Water,TerrainType.Shore].includes(ship.delivered.terrain)||ship.delivered.zone!==ZoneType.Water||ship.delivered.armor!==ArmorType.Heavy)
        throw Error("Actual targeted paid Destroyer did not emerge with ordinary surface Water/heavy armor");
    await page.waitForFunction(({id,yardId})=>{
        const g=(window as any).__ra2debug.game,o=g.getObjectById(id),b=g.getObjectById(yardId);
        return o?.isSpawned&&!o.isDestroyed&&b?.factoryTrait?.unitHasClearedFactory(o,b,g);
    },{id:ship.delivered.id,yardId:naval.placed.id},{timeout:30_000,polling:100});
    // The legal home foundation and paid ship are already proven. An
    // ordinary aircraft reconnaissance flight toward the known enemy lobby
    // start may naturally expose naval targets. Do not issue an air attack.
    let enemyRecon:any={status:"aircraft-not-available"},enemyReturn:any;
    if(surviving){
        const alive=await page.evaluate(id=>{const g=(window as any).__ra2debug.game;return g.getWorld().hasObjectId(id)&&!g.getObjectById(id).isDestroyed;},planeId);
        if(alive){
            enemyRecon=await approachHostileAir(page,planeId,canyonHostile.enemy);
            const canReturn=await page.evaluate(({id,fieldId})=>{
                const g=(window as any).__ra2debug.game;return g.getWorld().hasObjectId(id)&&!g.getObjectById(id).isDestroyed&&g.getWorld().hasObjectId(fieldId)&&!g.getObjectById(fieldId).isDestroyed;
            },{id:planeId,fieldId});
            if(canReturn)try{enemyReturn=await flyAndReturn(page,planeId,fieldId,true);}
            catch(error){
                const localAlive=await page.evaluate(()=>{const d=(window as any).__ra2debug;return !!d?.game&&!!d?.localPlayer&&!d.localPlayer.defeated;});
                if(!localAlive)throw error;enemyReturn={status:"reconnaissance-return-not-qualified",error:String(error)};
            }
        }
    }
    // Direct real pathfinder-assisted normal vessel Move. No injected path,
    // no force attack or friendly controlled-repair substitute in this mode.
    const approach=await approachHostileWater(page,ship.delivered.id,canyonHostile.enemy);
    const impact=await recordVisibleHostileHit(page,ship.delivered.id,"naval");
    const result={start,provenance,field,air,homeScout:targeted.routes,homeReturn,legalFoundation:preview.legal,naval,ship,enemyRecon,enemyReturn,approach,impact,pageErrors:pageErrors.length};
    console.log("NAVAL-TARGETED actual independent naval-source result",JSON.stringify(result));
    if(pageErrors.length)throw Error("Uncaught page errors in targeted owned naval match: "+pageErrors.join("; "));
    if(impact.status!=="hit")throw Error("No actual visible ordinary hostile naval impact qualified after targeted home scout; independent paid/movement evidence retained");
    console.log("PASS actual owned stock hostile naval-source after targeted home foundation scout",JSON.stringify(result));return result;
}

export async function playOwnedNaval(page:Page,pageErrors:string[],profile:StockProfile,hostile=false,hostileNavalOnly=false){
    const initial=await page.waitForFunction(({names,vehicle,aircraft,building,heavy,water,float})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
        if(!g||!p||g.currentTick<6||!d?.helpers)return false;
        if(p.isAi||g.campaignMode||p.country.id.toLowerCase()!=="americans")throw Error("Wrong stock local player");
        const mcv=p.getOwnedObjects().find((o:any)=>o.isSpawned&&!o.isDestroyed&&o.rules.deploysInto?.toUpperCase()===names.yard);
        if(!mcv)throw Error("Stock Allied MCV missing");
        const ship=g.rules.getObject(names.ship,vehicle),air=g.rules.getObject(names.air,aircraft),yard=g.rules.getObject(names.naval,building);
        if(!ship.naval||ship.speedType!==float||ship.armor!==heavy||ship.cost<=0||ship.strength<=0||!yard.naval||!yard.waterBound||
            !air.airportBound||p.production.isAvailableForProduction(ship)||p.production.isAvailableForProduction(air))
            throw Error("Actual locked stock naval/air prerequisites or armor do not agree");
        return {tick:g.currentTick,mcv:mcv.id,map:g.gameOpts.mapName,credits:p.credits,ship:{cost:ship.cost,hp:ship.strength,armor:ship.armor,prerequisite:ship.prerequisite},
            air:{cost:air.cost,hp:air.strength,armor:air.armor,prerequisite:air.prerequisite},waterCells:g.map.tiles.getAll().filter((t:any)=>t.terrainType===water).length};
    },{names,vehicle:ObjectType.Vehicle,aircraft:ObjectType.Aircraft,building:ObjectType.Building,heavy:ArmorType.Heavy,water:TerrainType.Water,float:SpeedType.Float},wait);
    const start=await initial.jsonValue();
    await page.evaluate(event=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
        const receipt={start:g.currentTick,defeats:[] as any[],ends:[] as any[]};
        (window as any).__ra2OwnedNavalOutcome=receipt;
        g.events.subscribe(event,(e:any)=>receipt.defeats.push({tick:g.currentTick,slot:e.target?.playerListIndex,
            local:e.target===p,defeated:e.target?.defeated}));
        g.onEnd.subscribe(()=>receipt.ends.push({tick:g.currentTick,localDefeated:p.defeated,
            remaining:g.getCombatants().map((v:any)=>({slot:v.playerListIndex,isAi:v.isAi,defeated:v.defeated})),
            credits:p.credits,records:d.gameScreen?.replay?.actionRecords?.length}));
    },EventType.PlayerDefeated);
    const provenance=await page.evaluate(async({profile,map,names,vehicle,aircraft,building,noneArmor})=>{
        const d=(window as any).__ra2debug,g=d.game,enginePath="/src/engine/Engine.ts",evidencePath="/src/test/helpers/OwnedMapEvidence.ts";
        const {Engine}=await import(enginePath),{verifyOwnedMapEvidence}=await import(evidencePath);
        const fileName=profile==="yr"?"rulesmd.ini":"rules.ini",ini=Engine.getRequiredIni(fileName),source=Engine.vfs.explain(fileName).winner;
        const receipt=await verifyOwnedMapEvidence(g.gameOpts.mapName,g.gameOpts.mapDigest,g.gameOpts.mapSizeBytes,
            d.gameScreen.debugMapFile,(filename:string)=>Engine.vfs.openFileWithRfs(filename));
        if(Engine.getActiveProfile().id!==profile||g.gameOpts.mapName.toLowerCase()!==map.name||receipt.crc!==map.crc||receipt.bytes!==map.bytes||("sha" in map&&receipt.digest!==map.sha)||!source)
            throw Error("Runtime owned map/profile identity mismatch");
        const airport=ini.getSection(names.airfield),otherAirport=ini.getSection("GAAIRC");
        if(!airport.getString("RequiredHouses").toLowerCase().split(",").includes("americans")||
            !otherAirport.getString("ForbiddenHouses").toLowerCase().split(",").includes("americans"))
            throw Error("Exact owned stock American national airport choice disagrees with runtime fixture");
        const actual=[{id:names.ship,type:vehicle},{id:names.air,type:aircraft},{id:names.naval,type:building},{id:names.airfield,type:building}].map(({id,type})=>{
            const authored=ini.getSection(id),rule=g.rules.getObject(id,type);
            if(!authored||rule.cost!==authored.getNumber("Cost")||rule.strength!==authored.getNumber("Strength")||
                rule.armor!==g.rules.armorRegistry.resolve(authored.getString("Armor"),noneArmor))
                throw Error("Actual loaded unit or structure differs from the installed rules table "+id);
            return {id,cost:rule.cost,hp:rule.strength,armor:rule.armor,prerequisite:rule.prerequisite};
        });
        return {profile,exactMap:receipt,ruleSource:source.archive,provenance:source.provenance,actual};
    },{profile,map:selectedMap(profile,hostile),names,vehicle:ObjectType.Vehicle,aircraft:ObjectType.Aircraft,building:ObjectType.Building,noneArmor:ArmorType.None});
    console.log("NAVAL actual owned content identity",JSON.stringify({start,provenance}));
    await moveMcvTowardCoast(page,start.mcv);
    await page.evaluate(({id,order})=>(window as any).__ra2debug.actionsApi.orderUnits([id],order),{id:start.mcv,order:OrderType.DeploySelected});
    const deployed=await page.waitForFunction(({name,action})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,y=p.getOwnedObjects().find((o:any)=>o.name===name&&o.isSpawned&&!o.isDestroyed);
        if(!y||!d.gameScreen.replay.actionRecords.some((r:any)=>r.actionType===action))return false;
        return {id:y.id,tick:g.currentTick,position:[y.tile.rx,y.tile.ry]};
    },{name:names.yard,action:ActionType.OrderUnits},wait);
    const yard=(await deployed.jsonValue()).id;
    await buildStructure(page,names.power,yard,true);
    await buildStructure(page,names.refinery,yard,true);
    if(hostileNavalOnly){if(!hostile||profile!=="ra2")throw Error("Targeted hostile naval-only requires the exact Canyon Fodder stock gate");
        return qualifyTargetedCanyonNavalOnly(page,pageErrors,yard,start,provenance);}
    const coastalAir=await qualifyAirAndScoutCoast(page,yard,hostile);
    if(hostile)return qualifyHostileAfterAir(page,pageErrors,yard,coastalAir,start,provenance);
    const naval=await buildStructure(page,names.naval,yard,true);
    if(!naval.placement.waterBound||naval.placed.waterCells<=0||!naval.placed.allWaterPassable)throw Error("Actual paid naval yard is not a water foundation");
    const ship=await trainUnit(page,names.ship,ObjectType.Vehicle,QueueType.Ships);
    if(![TerrainType.Water,TerrainType.Shore].includes(ship.delivered.terrain)||ship.delivered.zone!==ZoneType.Water||ship.delivered.armor!==ArmorType.Heavy)
        throw Error("Paid stock Destroyer did not emerge with real water, surface zone and heavy armor");
    const shipId=ship.delivered.id,yardId=naval.placed.id;
    // Let the real factory exit finish before selecting a water move.
    await page.waitForFunction(({id,yardId})=>{
        const d=(window as any).__ra2debug,g=d.game,o=g.getObjectById(id),yard=g.getObjectById(yardId);
        return o?.isSpawned&&!o.isDestroyed&&yard?.factoryTrait?.unitHasClearedFactory(o,yard,g);
    },{id:shipId,yardId},wait);
    const moves:any[]=[];const first=await moveWater(page,shipId,profile);
    if(!first)throw Error("No reachable actual water move from paid vessel");
    moves.push(first);
    let enemyHit:any;
    for(let i=0;i<8&&!enemyHit;i++){
        enemyHit=await visibleAttack(page,shipId);
        if(enemyHit)break;
        const next=await moveWater(page,shipId,profile);
        if(!next)break;
        moves.push(next);
    }
    let repair:any;
    const shipHealth=()=>page.evaluate(id=>{
        const g=(window as any).__ra2debug.game,o=g.getWorld().hasObjectId(id)?g.getObjectById(id):undefined;return {hp:o?.healthTrait?.getHitPoints(),max:o?.healthTrait?.getMaxHitPoints(),alive:!!o&&!o.isDestroyed};
    },shipId);
    const afterCombat=await shipHealth();
    if(afterCombat.alive&&afterCombat.hp<afterCombat.max)repair=await repairShip(page,shipId,yardId);
    // A genuine enemy hit is preferable. If the bot has no reachable visible
    // target, a second ordinary paid ship allows controlled, explicit
    // Ctrl-force-fire damage, followed by the real paid shipyard repair.
    if(!enemyHit&&!repair){
        for(let i=0;i<8;i++){const home=await moveWater(page,shipId,profile,true);if(!home)break;moves.push(home);}
        const second=await trainUnit(page,names.ship,ObjectType.Vehicle,QueueType.Ships);
        await page.waitForFunction(({id,yardId})=>{
            const g=(window as any).__ra2debug.game,o=g.getObjectById(id),yard=g.getObjectById(yardId);
            return o?.isSpawned&&!o.isDestroyed&&yard?.factoryTrait?.unitHasClearedFactory(o,yard,g);
        },{id:second.delivered.id,yardId},wait);
        const controlled=await visibleAttack(page,second.delivered.id,shipId);
        if(!controlled)throw Error("Neither actual enemy attack nor controlled ordinary ship damage could qualify");
        repair=await repairShip(page,shipId,yardId);
    }
    console.log("NAVAL principal owned-content naval acceptance",JSON.stringify({moves,enemyHit:!!enemyHit,paidRepair:!!repair}));
    // Actual stock aircraft factory and paid airport delivery are additional
    // representative evidence; no artificial aircraft or movement mode.
    const field=coastalAir.field,air=coastalAir.air;
    await page.waitForFunction(({id,fieldId})=>{
        const g=(window as any).__ra2debug.game,o=g.getObjectById(id),b=g.getObjectById(fieldId);
        return o?.isSpawned&&!o.isDestroyed&&b?.dockTrait?.isDocked(o);
    },{id:air.delivered.id,fieldId:field.placed.id},wait);
    const strike=await visibleAttack(page,air.delivered.id);
    if(strike&&!strike.record.fires.some((f:any)=>f.zone===ZoneType.Air&&f.tick<=strike.hit.tick&&f.weapon===strike.hit.weapon))throw Error("No actual airborne firing event for the aircraft damage");
    const sortie=strike?await flyAndReturn(page,air.delivered.id,field.placed.id,true):
        coastalAir.sortie;
    const result={start,provenance,naval,ship,moves,enemyHit,repair,field,air,strike,sortie,pageErrors:pageErrors.length};
    if(pageErrors.length)throw Error("Uncaught page errors in owned naval match: "+pageErrors.join("; "));
    if(!enemyHit&&!repair)throw Error("No actual naval combat or paid ship repair");
    console.log("PASS actual owned coastal stock shipyard, paid vessel movement, "+(enemyHit?"hostile damage":"paid dock repair")+", paid airport aircraft and actual sortie/return"+(strike?" and airborne attack":""),JSON.stringify(result));
    return result;
}
