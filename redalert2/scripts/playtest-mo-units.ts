// Opt-in, real owned MO 3.3.6 skirmish. No game state edits, artificial
// actors, credits, shroud reveals, native DLLs or synthetic combat outcomes.
import type { Page } from "@playwright/test";
import { join } from "node:path";
import { clickLogicalViewportPoint } from "./playtest-pointer";
import { verifyNamedOwnedViewport } from "./playtest-owned-camera";
import { verifyActualMentalOmegaBioReactor } from "./playtest-mo-bioreactor";
import { ObjectType } from "../src/engine/type/ObjectType";
import { OrderType } from "../src/game/order/OrderType";
import { ActionType } from "../src/game/action/ActionType";
import { UpdateType } from "../src/game/action/UpdateQueueAction";
import { QueueStatus, QueueType } from "../src/game/player/production/ProductionQueue";
import { EventType } from "../src/game/event/EventType";
import { SlotOccupation } from "../src/gui/screen/mainMenu/lobby/component/viewmodel/lobby";
import { ZoneType } from "../src/game/gameobject/unit/ZoneType";

const wait = {timeout: 180_000, polling: 100};
// Both scenarios are exact named MO-only authored entries. Neither permits
// substituting a convenient stock unit or changing authored prerequisites.
const scenarios = {
    "foehn-knightframe":{country:"guild2",mcv:"FMCV",yard:"FACNST",power:"FATRAP",barracks:"FABARR",unit:"KNIGHT",cost:450,hp:270,primary:"KnightGun",garrison:"UCKnightGun",bioReactor:false},
    "epsilon-archer-reactor":{country:"psicorps",mcv:"PCV",yard:"YACNST",power:"YAPOWR",barracks:"YABRCK",unit:"HARP",cost:200,hp:150,primary:"Longbow",garrison:"UCLongbow",bioReactor:true},
} as const;
const requestedScenario=process.env.PLAYTEST_MO_SCENARIO??"foehn-knightframe";
if(!Object.hasOwn(scenarios,requestedScenario))throw Error("Unknown exact MO unit qualification scenario");
export const mentalOmegaUnitsScenario=scenarios[requestedScenario as keyof typeof scenarios];
const spec=mentalOmegaUnitsScenario,unitName=spec.unit;

export async function configureMentalOmegaUnitsLobby(page: Page) {
    const requestedMap=process.env.PLAYTEST_MO_MAP?.trim();
    if(requestedMap) {
        if(!/^(?:mapsmo\/(?![.])(?:[a-z0-9_ ()-]+\/)*)?[a-z0-9_ ()-]+\.(map|mpr|yrm)$/i.test(requestedMap))
            throw Error("PLAYTEST_MO_MAP must be an installed map filename or relative MapsMO map key");
        await page.evaluate(()=>{
            const c=(window as any).__ra2debug.mainMenuController,s=c.getCurrentScreen();
            const b=c.mainMenu.sidebarButtonsRawConfigs.find((v:any)=>v.label===s.strings.get("GUI:ChooseMap"));
            if(!b||b.disabled)throw Error("Choose Map unavailable in the actual lobby");
            b.onClick();
        });
        await page.waitForFunction(()=>{
            const s=(window as any).__ra2debug.mainMenuController.getCurrentScreen();
            return s?.constructor?.name==="MapSelScreen" && s.form && s.allMaps?.length;
        },undefined,wait);
        await page.evaluate(name=>{
            const s=(window as any).__ra2debug.mainMenuController.getCurrentScreen();
            const map=s.computeAvailableMaps().find((m:any)=>m.mapName.toLowerCase()===name.toLowerCase()&&m.maxSlots>=2);
            if(!map)throw Error("Map is absent from the installed current-mode map catalog: "+name);
            s.handleSelectMap(map.mapName,true); // normal map list callback
        },requestedMap);
        await page.waitForFunction(name=>{
            const d=(window as any).__ra2debug;
            return d.mainMenuController.getCurrentScreen()?.constructor?.name==="SkirmishScreen" &&
                d.skirmishLobby.gameOpts?.mapName.toLowerCase()===name.toLowerCase();
        },requestedMap,wait);
    }
    const setup = await page.evaluate(({occupied, closed, country}) => {
        const d = (window as any).__ra2debug, lobby = d.mainMenuController.getCurrentScreen();
        const props = () => lobby.buildFormProps();
        const human = props().availablePlayerCountries.find((v: string) => v.toLowerCase() === country);
        const ai = props().availablePlayerCountries.find((v: string) => v.toLowerCase() === "pacific");
        if (!human || !ai) throw Error("Named MO human/Pacific Front countries not available: " + props().availablePlayerCountries.join());
        props().playerSlots.forEach((_v: unknown, index: number) => {
            if (_v && index > 1) props().onSlotChange(closed, index);
        });
        props().onSlotChange(occupied, 1, 2); // Easy, ordinary lobby callback
        props().onCountrySelect(human, 0); props().onCountrySelect(ai, 1);
        props().onStartPosSelect(0, 0); props().onStartPosSelect(1, 1);
        props().onChangeCredits(10000); props().onChangeUnitCount(0); props().onChangeGameSpeed(5);
        props().onToggleShortGame(true); props().onToggleCratesAppear(false); props().onToggleSuperWeapons(true);
        const opts = lobby.pregameController.getGameOpts(), form = props();
        if (opts.unitCount !== 0 || opts.credits !== 10000 || opts.gameSpeed !== 5 ||
            opts.aiPlayers.filter(Boolean).length !== 1 || opts.humanPlayers.filter(Boolean).length !== 1 ||
            form.playerSlots[0].country !== human || form.playerSlots[1].country !== ai ||
            opts.humanPlayers[0].startPos !== 0 || opts.aiPlayers[1]?.startPos !== 1) {
            throw Error("Could not configure the exact MO skirmish through the normal lobby");
        }
        return { map: opts.mapName, mode: opts.gameMode, human, ai, start: [0,1], credits:opts.credits };
    }, {occupied:SlotOccupation.Occupied, closed:SlotOccupation.Closed,country:spec.country});
    console.log("MO unit skirmish lobby:", JSON.stringify(setup));
    return setup;
}

export async function clickCameo(page: Page, name: string) {
    const point = await page.evaluate(name => (window as any).__ra2debug.helpers.getSidebarTechnoClickPointByName(name), name);
    return clickLogicalViewportPoint(page, point);
}

/** Capture the real game's producer and sidebar state, not a synthetic
 * unlock or injected queue. Keep the diagnostics local and bounded to authored
 * game identifiers, never installation paths or private launch metadata. */
async function ownedProductionSnapshot(page: Page, name: string, objectType: ObjectType) {
    return page.evaluate(({name,objectType,building})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
        const screen=d?.mainMenuController?.getCurrentScreen?.()?.constructor?.name;
        if(!g||!p)return {live:false,screen,result:document.querySelector(".game-result")?.textContent??null};
        const prod=p.production,model=d.gameScreen?.playerUi?.sidebarModel,r=g.rules.getObject(name,objectType);
        const q=prod.getQueueForObject(r),ft=prod.getFactoryTypeForQueueType(q.type);
        const result=(f:()=>any)=>{try{return f();}catch(e){return {error:String(e).slice(0,200)};}};
        const pack=(o:any)=>({id:o.id,name:o.name,spawned:o.isSpawned,destroyed:o.isDestroyed,disposed:o.isDisposed,
            buildStatus:o.buildStatus,hp:o.healthTrait?.getHitPoints(),point:o.tile?[o.tile.rx,o.tile.ry]:null,
            factory:o.factoryTrait&&{type:o.factoryTrait.type,status:o.factoryTrait.status},warp:o.warpedOutTrait?.isActive?.()});
        return {live:true,screen,tick:g.currentTick,status:g.status,defeated:p.defeated,credits:p.credits,country:p.country.id,
            power:{generated:model?.powerGenerated,drained:model?.powerDrained,low:p.powerTrait?.isLowPower?.()},
            rule:{name:r.name,index:r.index,type:r.type,owner:r.owner,requiredHouses:r.requiredHouses,forbiddenHouses:r.forbiddenHouses,
                prerequisites:r.prerequisite,prerequisiteLists:r.prerequisiteLists,negative:r.negativePrerequisite,builtAt:r.builtAt,
                factoryOwners:r.factoryOwners,tech:r.techLevel,maxTech:prod.maxTechLevel,buildLimit:Number.isFinite(r.buildLimit)?r.buildLimit:null,
                buildCat:r.buildCat,queueType:q.type,factoryType:ft},
            eligibility:{listed:result(()=>prod.allAvailableObjects?.some((v:any)=>v===r)),available:result(()=>prod.isAvailableForProduction(r)),
                house:result(()=>r.isAvailableTo(p.country)),prerequisites:result(()=>prod.meetsPrerequisites(r)),
                factory:result(()=>prod.hasFactoryFor(r)),stolenTech:result(()=>prod.meetsStolenTech(r)),
                buildLimitReached:result(()=>prod.hasReachedBuildLimit(r)),productionEnabled:prod.productionEnabled},
            queue:{type:q.type,status:q.status,size:q.currentSize,max:q.maxSize,items:q.getAll().map((v:any)=>({name:v.rules.name,
                quantity:v.quantity,progress:v.progress,paid:v.creditsSpent,cost:v.creditsEach}))},
            owned:p.getOwnedObjects(true).filter((o:any)=>o.isBuilding?.()).map(pack),
            availableBuildings:result(()=>prod.getAvailableObjects().filter((v:any)=>v.type===building).map((v:any)=>v.name)),
            sidebar:model?.tabs.flatMap((tab:any)=>tab.items.filter((v:any)=>v.target?.rules?.type===building||v.target?.rules?.name===name)
                .map((v:any)=>({tab:tab.id,name:v.target.rules.name,disabled:v.disabled,status:v.status,quantity:v.quantity,cameo:v.cameo,cameoPcx:v.cameoPcx}))),
            actions:d.gameScreen?.replay?.actionRecords?.slice(-8).map((v:any)=>({tick:v.tick,player:v.playerId,type:v.actionType,
                data:v.data instanceof Uint8Array?Array.from(v.data).slice(0,12):undefined}))};
    },{name,objectType,building:ObjectType.Building});
}

export async function buildOwnedStructure(page: Page, name: string, yardId: number) {
    const show=async(phase:string)=>console.log("Owned structure live diagnostic",JSON.stringify({name,phase,
        snapshot:await ownedProductionSnapshot(page,name,ObjectType.Building).catch(()=>({contextGone:true}))}));
    await show("before-offer");
    const checkOffer=({name,type}:{name:string;type:ObjectType}) => {
        const d = (window as any).__ra2debug, g = d?.game, p = d?.localPlayer;
        if (!g || !p || p.defeated || g.status===2) return {failed:"Match not live while preparing "+name,
            tick:g?.currentTick,screen:d?.mainMenuController?.getCurrentScreen?.()?.constructor?.name,
            score:document.querySelector(".game-result")?.textContent};
        const r = g.rules.getObject(name, type);
        const items = d.gameScreen.playerUi.sidebarModel.tabs.flatMap((t: any) => t.items);
        if (!items.some((i: any) => !i.disabled && i.target?.rules?.name === name)) return false;
        if (!p.production.isAvailableForProduction(r)) throw Error("Sidebar offers " + name + " despite unmet requirements");
        const q=p.production.getQueueForObject(r);
        return {beforeCredits:p.credits,tick:g.currentTick,rulesCost:r.cost,previous:p.getOwnedObjects().map((o:any)=>o.id),
            actionCount:d.gameScreen.replay.actionRecords.length,playerId:g.getPlayerNumber(p),queueType:q.type,technoIndex:r.index,objectType:r.type};
    };
    let offered;
    try{offered=await page.waitForFunction(checkOffer,{name,type:ObjectType.Building},{timeout:15000,polling:100});}
    catch(error){
        await show("no-enabled-offer-after-15s");
        try{offered=await page.waitForFunction(checkOffer,{name,type:ObjectType.Building},{timeout:165000,polling:100});}
        catch(finalError){await show("offer-timeout");throw finalError;}
    }
    const before = await offered.jsonValue() as {beforeCredits:number;tick:number;rulesCost:number;previous:number[];actionCount:number;
        playerId:number;queueType:number;technoIndex:number;objectType:number;failed?:string};
    if(before.failed){await show("offer-terminal");throw Error(JSON.stringify(before));}
    console.log("Owned structure offered",JSON.stringify({name,tick:before.tick,cost:before.rulesCost,credits:before.beforeCredits}));
    const pointer = await clickCameo(page,name);
    const binding={playerId:before.playerId,minimumTick:before.tick,actionType:ActionType.UpdateQueue,queueType:before.queueType,
        updateType:UpdateType.Add,technoIndex:before.technoIndex,objectType:before.objectType,quantity:1};
    // Do not credit an unrelated queue update, AI action or wrong cameo.
    // The exact ordinary human command and corresponding live first item are
    // both required before we start the longer production wait.
    let admission;
    try{admission = await page.waitForFunction(async ({name,building,binding,actionCount})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
        if(!g||!p||p.defeated||g.status===2)return {failed:"Match not live after cameo click",tick:g?.currentTick,
            screen:d?.mainMenuController?.getCurrentScreen?.()?.constructor?.name,score:document.querySelector(".game-result")?.textContent};
        const path="/src/test/helpers/OwnedQueueAdmissionEvidence.ts";
        const {findOwnedQueueAdmissionTick}=await import(path);
        const records=d.gameScreen.replay.actionRecords.slice(actionCount),admittedTick=findOwnedQueueAdmissionTick(records,binding);
        if(admittedTick===undefined)return false;
        const q=p.production.getQueueForObject(g.rules.getObject(name,building)),item=q.getFirst();
        if(item?.rules?.name!==name)return {failed:"Exact recorded queue update did not admit expected "+name,tick:g.currentTick,
            admittedTick,expected:name,actual:item?.rules?.name??null,status:q.status};
        return {tick:g.currentTick,admittedTick,status:q.status,name:item.rules.name,cost:item.creditsEach};
    },{name,building:ObjectType.Building,binding,actionCount:before.actionCount},{timeout:15_000,polling:50});}
    catch(error){await show("no-exact-admission-after-click");throw error;}
    const queued=await admission.jsonValue();
    console.log("Owned structure cameo admitted",JSON.stringify({name,pointer,queued}));
    if((queued as any).failed){await show("admission-failed");throw Error(JSON.stringify(queued));}
    let ready;
    try {ready = await page.waitForFunction(({name,ready,building}) => {
        const d=(window as any).__ra2debug,p=d?.localPlayer,g=d?.game;
        if(!g||!p||p.defeated||g.status===2)return {failed:"Match not live while producing "+name,tick:g?.currentTick,
            screen:d?.mainMenuController?.getCurrentScreen?.()?.constructor?.name,score:document.querySelector(".game-result")?.textContent};
        const r=g.rules.getObject(name,building);
        const q=p.production.getQueueForObject(r), i=q.getFirst();
        if(q.status!==ready||i?.rules?.name!==name) return false;
        if(i.progress!==1||i.creditsSpent!==i.creditsEach||i.creditsEach<=0)
            throw Error("Structure was not paid and completed by the ordinary queue: "+name);
        return {tick:g.currentTick,paid:i.creditsSpent,credits:p.credits};
    },{name,ready:QueueStatus.Ready,building:ObjectType.Building},wait);}
    catch(error){await show("paid-ready-timeout");throw error;}
    const payment = await ready.jsonValue();
    if((payment as any).failed){await show("paid-ready-terminal");throw Error(JSON.stringify(payment));}
    console.log("Owned structure paid and ready",JSON.stringify({name,payment}));
    const placement = await page.evaluate(({name,yardId}) => {
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer, yard=g.getObjectById(yardId);
        const worker=g.getConstructionWorker(p);
        for(let ring=2;ring<=12;ring++) for(let dy=-ring;dy<=ring;dy++) for(let dx=-ring;dx<=ring;dx++) {
            if(Math.max(Math.abs(dx),Math.abs(dy))!==ring) continue;
            const t=g.map.tiles.getByMapCoords(yard.tile.rx+dx,yard.tile.ry+dy);
            if(t&&worker.canPlaceAt(name,t,{normalizedTile:true})) {
                d.actionsApi.placeBuilding(name,t.rx,t.ry);
                return {rx:t.rx,ry:t.ry,tick:g.currentTick};
            }
        }
        throw Error("No ordinary adjacent build tile for "+name);
    },{name,yardId});
    const placed = await page.waitForFunction(({name,before,action,placement})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
        if(!g||!p||p.defeated||g.status===2)return {failed:"Match not live while placing "+name,tick:g?.currentTick,
            screen:d?.mainMenuController?.getCurrentScreen?.()?.constructor?.name};
        const b=p.getOwnedObjects().find((o:any)=>o.name===name && o.isSpawned && !o.isDestroyed && !before.previous.includes(o.id));
        if(!b)return false;
        const actionSeen=d.gameScreen.replay.actionRecords.slice(before.actionCount).some((r:any)=>{
            if(r.actionType!==action||r.playerId!==before.playerId||!(r.data instanceof Uint8Array)||r.data.byteLength!==8)return false;
            const bytes=new DataView(r.data.buffer,r.data.byteOffset,r.data.byteLength);
            return bytes.getUint32(0,true)===before.technoIndex&&bytes.getUint16(4,true)===placement.rx&&bytes.getUint16(6,true)===placement.ry;
        });
        if(!actionSeen||g.currentTick<placement.tick) throw Error("Missing exact ordinary placement action for "+name);
        return {id:b.id,tick:g.currentTick,rx:b.tile.rx,ry:b.tile.ry};
    },{name,before,placement,action:ActionType.PlaceBuilding},wait);
    const object=await placed.jsonValue();if((object as any).failed){await show("placement-terminal");throw Error(JSON.stringify(object));}
    const result={name,offered:before.tick,cost:before.rulesCost,payment,placement,object};
    console.log("Owned structure built and placed:",JSON.stringify(result));return result;
}

/** If the first small real movement has not uncovered an attackable target,
 * explore towards the other authored starting waypoint through ordinary
 * recorded Move orders. The waypoint comes from the lobby's known start
 * assignment, never hidden enemy positions or synthetic visibility. */
async function scoutForVisibleNamedPrimary(page: Page, id: number, primary: string) {
    const visited: number[][]=[];
    for(let attempt=0;attempt<5;attempt++) {
        const next=await page.evaluate(({id,primary,air,move,visited})=>{
            const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,u=g.getObjectById(id);
            if(!u?.isSpawned||u.isDestroyed||u.owner!==p||p.defeated)throw Error("Produced named infantry lost before the primary-hit gate");
            const shroud=g.mapShroudTrait.getPlayerShroud(p);
            const eligible=g.world.getAllObjects().some((o:any)=>{
                if(!o.isTechno?.()||!o.isSpawned||o.isDestroyed||o.owner===p||
                    (!o.owner?.isNeutral&&g.alliances.areAllied(p,o.owner))||o.zone===air||
                    !o.healthTrait||o.healthTrait.getHitPoints()<=0||o.rules.insignificant||
                    shroud.isShrouded(o.tile,o.tileElevation))return false;
                const w=u.attackTrait?.selectWeaponVersus(u,o,g,!!o.owner?.isNeutral);
                return w===u.primaryWeapon&&w?.rules?.name===primary&&w.rules.damage>0;
            });
            if(eligible)return {ready:true};
            const goal=g.map.getStartingLocation(1),from=u.tile;
            if(!goal)return {ready:false};
            const remaining=Math.hypot(goal.x-from.rx,goal.y-from.ry),options:any[]=[];
            for(let dy=-8;dy<=8;dy++)for(let dx=-8;dx<=8;dx++){
                const hop=Math.max(Math.abs(dx),Math.abs(dy));if(hop<4||hop>8)continue;
                const t=g.map.tiles.getByMapCoords(from.rx+dx,from.ry+dy);
                if(!t||!g.map.mapBounds.isWithinBounds(t)||t.z!==from.z||
                    visited.some(v=>v[0]===t.rx&&v[1]===t.ry)||
                    g.map.terrain.getPassableSpeed(t,u.rules.speedType,!!u.onBridge,false)<=0)continue;
                const left=Math.hypot(goal.x-t.rx,goal.y-t.ry);
                if(left+2>=remaining)continue;
                // Check occupancy only on already visible cells, not hidden
                // enemy objects. A blocked destination remains a real order.
                if(!shroud.isShrouded(t,0)&&g.map.tileOccupation.getObjectsOnTile(t).length)continue;
                options.push({t,left});
            }
            options.sort((a,b)=>a.left-b.left||a.t.rx-b.t.rx||a.t.ry-b.t.ry);
            const t=options[0]?.t;if(!t)return {ready:false};
            const before={ready:false,from:[from.rx,from.ry],to:[t.rx,t.ry],tick:g.currentTick,records:d.gameScreen.replay.actionRecords.length};
            d.actionsApi.orderUnits([id],move,t.rx,t.ry);
            return before;
        },{id,primary,air:ZoneType.Air,move:OrderType.Move,visited});
        if(next.ready)return;
        if(!next.to)break;
        visited.push(next.to);
        const moved=await page.waitForFunction(({id,next,orderAction})=>{
            const d=(window as any).__ra2debug,u=d.game.getObjectById(id);
            if(!u?.isSpawned||u.isDestroyed||u.owner!==d.localPlayer||d.localPlayer.defeated)
                throw Error("Produced named infantry lost during ordinary target scouting");
            const advanced=u.tile.rx!==next.from![0]||u.tile.ry!==next.from![1];
            const reached=u.tile.rx===next.to![0]&&u.tile.ry===next.to![1];
            const recorded=d.gameScreen.replay.actionRecords.slice(next.records).some((r:any)=>r.actionType===orderAction&&r.playerId===d.game.getPlayerNumber(d.localPlayer));
            // A blocked path can settle without reaching the requested tile;
            // record that separately and only select a fresh ordinary waypoint.
            if(recorded&&d.game.currentTick>next.tick!+20&&(reached||u.unitOrderTrait?.isIdle()))
                return {tick:d.game.currentTick,tile:[u.tile.rx,u.tile.ry],advanced,reached};
            return false;
        },{id,next,orderAction:ActionType.OrderUnits},{timeout:90_000,polling:100});
        console.log("MO real ordinary scout order toward known map start:",JSON.stringify({requested:next.to,actual:await moved.jsonValue()}));
    }
}

export async function playMentalOmegaUnits(page: Page, pageErrors: string[]) {
    const terminal=await page.evaluateHandle(defeat=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
        const receipt={end:null as any,defeats:[] as any[],stop:()=>{}};
        const local=()=>({defeated:p.defeated,credits:p.credits,owned:p.getOwnedObjects().map((o:any)=>({id:o.id,name:o.name,hp:o.healthTrait?.getHitPoints()}))});
        const stopped=g.events.subscribe(defeat,(e:any)=>receipt.defeats.push({tick:g.currentTick,local:e.target===p,slot:e.target?.playerListIndex}));
        const onEnd=()=>{receipt.end={tick:g.currentTick,status:g.status,local:local(),survivors:g.getCombatants().map((v:any)=>({slot:v.playerListIndex,isAi:v.isAi,defeated:v.defeated}))};};
        g.onEnd.subscribe(onEnd);receipt.stop=()=>{stopped();g.onEnd.unsubscribe(onEnd);};return receipt;
    },EventType.PlayerDefeated);
    try{await playMentalOmegaUnitsObserved(page,pageErrors);}
    finally{
        console.log("MO retained actual terminal receipt",JSON.stringify(await terminal.evaluate(v=>({end:v.end,defeats:v.defeats})).catch(()=>({contextGone:true}))));
        await terminal.evaluate(v=>v.stop()).catch(()=>{});await terminal.dispose();
    }
}

async function playMentalOmegaUnitsObserved(page: Page, pageErrors: string[]) {
    const initial = await page.evaluate(async ({unitName,infantry,building,spec}) => {
        const enginePath="/src/engine/Engine.ts";
        const { Engine }=await import(enginePath);
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
        if(g.campaignMode || d.matchContent?.profile !== "mental-omega" || p.country.id.toLowerCase()!==spec.country || p.isAi ||
            !g.rules.hasObject(unitName,infantry)) throw Error("Live match did not start with the named MO faction/infantry");
        // Compare the actual profile source and original base registry, not just
        // the rendered label or presence of an ID in the merged runtime.
        const authored=Engine.getRequiredIni("rulesmo.ini").getSection(unitName);
        const vanilla=Engine.getRequiredIni("rulesmd.ini");
        const rule=g.rules.getObject(unitName,infantry);
        if(!authored || !vanilla.getSection("E1") || vanilla.getSection(unitName) ||
            !authored.getString("Primary") || !authored.getString("OccupyWeapon") ||
            authored.getNumber("Cost")!==spec.cost || authored.getNumber("Strength")!==spec.hp || authored.getString("Primary")!==spec.primary ||
            authored.getString("OccupyWeapon")!==spec.garrison || authored.getString("Prerequisite")!==spec.barracks ||
            rule.cost!==authored.getNumber("Cost") ||
            rule.strength!==authored.getNumber("Strength") || rule.primary!==authored.getString("Primary") ||
            rule.occupyWeapon!==authored.getString("OccupyWeapon") || rule.occupier!==authored.getBool("Occupier"))
            throw Error("Named infantry rules do not agree with the installed MO-only definition");
        const source=Engine.vfs.explain("rulesmo.ini").winner;
        if(spec.bioReactor){
            const weapon=Engine.getRequiredIni("rulesmo.ini").getSection(spec.primary);
            if(source?.archive?.toLowerCase()!=="expandmo99.mix"||weapon?.getNumber("Damage")!==55||weapon?.getString("Warhead")!=="ARROWWH")
                throw Error("Named Archer source weapon identity does not match MO 3.3.6");
        }
        const mcv=p.getOwnedObjects().find((o:any)=>g.rules.general.baseUnit.includes(o.name) && o.name===spec.mcv && o.rules.deploysInto?.toUpperCase()===spec.yard);
        const ai=g.getCombatants().find((v:any)=>v.isAi && v.country.id.toLowerCase()==="pacific");
        if(!source || !mcv || !ai || !mcv.isSpawned || !mcv.rules.deploysInto || p.getOwnedObjects().some((o:any)=>o.isBuilding()))
            throw Error("No clean named faction/Pacific Front MCV-only skirmish");
        if(p.production.isAvailableForProduction(rule)) throw Error(unitName+" is purchasable without its authored factory");
        const evidencePath="/src/test/helpers/OwnedMapEvidence.ts";
        const {verifyOwnedMapEvidence}=await import(evidencePath);
        const mapEvidence=await verifyOwnedMapEvidence(g.gameOpts.mapName,g.gameOpts.mapDigest,g.gameOpts.mapSizeBytes,
            d.gameScreen.debugMapFile, (filename:string)=>Engine.vfs.openFileWithRfs(filename));
        return {map:g.gameOpts.mapName,digest:mapEvidence.digest,mapEvidence,tick:g.currentTick,source:source.archive,provenance:source.provenance,
            mcv:mcv.name,id:mcv.id,unit:{name:rule.name,cost:rule.cost,strength:rule.strength,
                primary:rule.primary,garrison:rule.occupyWeapon,prerequisite:rule.prerequisite},
            ai:{slot:ai.playerListIndex,buildings:ai.getUnitsBuilt(building),mobiles:ai.getUnitsBuilt()-ai.getUnitsBuilt(building)}};
    },{unitName,infantry:ObjectType.Infantry,building:ObjectType.Building,spec});
    console.log("MO loaded mod-only unit and correctly locked it before its factory:",JSON.stringify(initial));
    const deployReceipt=await page.evaluateHandle(async ({id,order,yardName,action,selection,morph})=>{
        const path="/src/test/helpers/OwnedUntargetedOrderEvidence.ts";
        const {findOwnedUntargetedOrderTick}=await import(path);
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,actor=g.getObjectById(id);
        const record=d.gameScreen.replay.actionRecords.length;
        const binding={playerId:g.getPlayerNumber(p),minimumTick:g.currentTick,actorId:id,selectionAction:selection,orderAction:action,order};
        const receipt={event:null as any,orderTick:()=>findOwnedUntargetedOrderTick(d.gameScreen.replay.actionRecords.slice(record),binding),close:()=>{}};
        receipt.close=g.events.subscribe(morph,(e:any)=>{
            if(e.from===actor&&e.to?.owner===p&&e.to.name===yardName)receipt.event={tick:g.currentTick,from:e.from.id,to:e.to.id};
        });
        d.actionsApi.orderUnits([id],order);return receipt;
    },{id:initial.id,order:OrderType.DeploySelected,yardName:spec.yard,action:ActionType.OrderUnits,selection:ActionType.SelectUnits,morph:EventType.ObjectMorph});
    let yard:{id:number,tick:number};
    try{
        const handle=await page.waitForFunction(({v,yardName})=>{
            const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
            const orderTick=v.orderTick(),ev=v.event;if(orderTick===undefined||!ev||orderTick>ev.tick)return false;
            const y=g.getObjectById(ev.to);return y?.owner===p&&y.name===yardName&&y.isSpawned&&!y.isDestroyed&&y.factoryTrait&&
                {id:y.id,tick:g.currentTick,orderTick,morphTick:ev.tick,from:ev.from,hp:y.healthTrait.getHitPoints(),factory:y.factoryTrait.type};
        },{v:deployReceipt,yardName:spec.yard},wait);
        yard=await handle.jsonValue();console.log("MO ordinary exact MCV→construction yard",JSON.stringify(yard));
    }finally{await deployReceipt.evaluate(v=>v.close()).catch(()=>{});await deployReceipt.dispose();}
    const power=await buildOwnedStructure(page,spec.power,yard.id);
    await buildOwnedStructure(page,spec.barracks,yard.id);

    console.log("MO named infantry offer diagnostic",JSON.stringify(await ownedProductionSnapshot(page,unitName,ObjectType.Infantry)));
    let ready;
    try{ready=await page.waitForFunction(({unitName,infantry,barracksName})=>{
        const d=(window as any).__ra2debug,p=d?.localPlayer,g=d?.game;
        if(!g||!p||p.defeated||g.status===2)return {failed:"Match not live while preparing named infantry",tick:g?.currentTick,
            screen:d?.mainMenuController?.getCurrentScreen?.()?.constructor?.name};
        const r=g.rules.getObject(unitName,infantry),q=p.production.getQueueForObject(r);
        const items=d.gameScreen.playerUi.sidebarModel.tabs.flatMap((t:any)=>t.items);
        const barracks=p.getOwnedObjects().find((o:any)=>o.name===barracksName&&o.isSpawned&&!o.isDestroyed);
        if(!barracks||!p.production.isAvailableForProduction(r)||!items.some((i:any)=>!i.disabled&&i.target?.rules?.name===unitName))return false;
        return {tick:g.currentTick,credits:p.credits,priorIds:p.getOwnedObjects(true).map((o:any)=>o.id),built:p.getUnitsBuilt(infantry),
            playerId:g.getPlayerNumber(p),queueType:q.type,technoIndex:r.index,objectType:r.type};
    },{unitName,infantry:ObjectType.Infantry,barracksName:spec.barracks},{timeout:30_000,polling:100});}
    catch(error){console.error("MO named infantry offer timeout",JSON.stringify(await ownedProductionSnapshot(page,unitName,ObjectType.Infantry).catch(()=>null)));throw error;}
    const purchase=await ready.jsonValue() as {tick:number;credits:number;priorIds:number[];built:number;playerId:number;queueType:number;
        technoIndex:number;objectType:number;failed?:string};
    if(purchase.failed)throw Error(JSON.stringify(purchase));
    const observe=await page.evaluateHandle(({unitName,builtEvent,queueType})=>{
        const d=(window as any).__ra2debug,g=d.game;
        const evidence={events:[] as {id:number,tick:number,price:number,paid:number,progress:number}[],stop:()=>{}};
        evidence.stop=g.events.subscribe(builtEvent,(e:any)=>{
            if(e.paid===true&&e.target?.owner===d.localPlayer&&e.target.name===unitName) {
                const item=d.localPlayer.production.getQueue(queueType).getFirst();
                // The factory emits the delivery event before clearing the
                // ready queue. Observe the full cost at that exact boundary.
                if(item?.rules?.name===unitName)
                    evidence.events.push({id:e.target.id,tick:g.currentTick,price:item.creditsEach,
                        paid:item.creditsSpent,progress:item.progress});
            }
        });
        return evidence;
    },{unitName,builtEvent:EventType.FactoryProduceUnit,queueType:QueueType.Infantry});
    let newId:number;
    try {
        const paidBefore=await page.evaluate(()=> (window as any).__ra2debug.gameScreen.replay.actionRecords.length);
        const pointer=await clickCameo(page,unitName);
        const binding={playerId:purchase.playerId,minimumTick:purchase.tick,actionType:ActionType.UpdateQueue,queueType:purchase.queueType,
            updateType:UpdateType.Add,technoIndex:purchase.technoIndex,objectType:purchase.objectType,quantity:1};
        let partial;
        try{partial=await page.waitForFunction(async ({unitName,type,count,binding})=>{
            const d=(window as any).__ra2debug,p=d?.localPlayer,g=d?.game;
            if(!g||!p||p.defeated||g.status===2)return {failed:"Match not live while purchasing named infantry",tick:g?.currentTick,
                screen:d?.mainMenuController?.getCurrentScreen?.()?.constructor?.name};
            const q=p.production.getQueue(type),i=q.getFirst(),path="/src/test/helpers/OwnedQueueAdmissionEvidence.ts";
            const {findOwnedQueueAdmissionTick}=await import(path);
            const admittedTick=findOwnedQueueAdmissionTick(d.gameScreen.replay.actionRecords.slice(count),binding);
            if(i?.rules?.name!==unitName||i.creditsSpent<=0||i.creditsEach<=0||i.progress<=0||admittedTick===undefined)return false;
            return {tick:g.currentTick,admittedTick,creditsSpent:i.creditsSpent,cost:i.creditsEach};
        },{unitName,type:QueueType.Infantry,count:paidBefore,binding},{timeout:30_000,polling:100});}
        catch(error){console.error("MO named infantry exact paid admission failed",JSON.stringify({pointer,snapshot:await ownedProductionSnapshot(page,unitName,ObjectType.Infantry).catch(()=>null)}));throw error;}
        const paid=await partial.jsonValue() as {tick:number;admittedTick:number;creditsSpent:number;cost:number;failed?:string};
        if(paid.failed)throw Error(JSON.stringify(paid));
        const spawned=await page.waitForFunction(({observation,priorIds,unitName,infantry,built,paidTick})=>{
            const d=(window as any).__ra2debug,p=d.localPlayer,g=d.game;
            const event=observation.events.find((e:any)=>e.tick>=paidTick&&!priorIds.includes(e.id));
            if(!event)return false;
            const o=g.getObjectById(event.id);
            if(!o?.isSpawned||o.isDestroyed||o.owner!==p||o.name!==unitName||p.getUnitsBuilt(infantry)<=built ||
                event.progress!==1||event.price<=0||event.paid!==event.price)
                throw Error("Factory delivery does not agree with live named infantry identity, production count and fully paid queue");
            return {id:o.id,tick:event.tick,price:event.price,paid:event.paid};
        },{observation:observe,priorIds:purchase.priorIds,unitName,infantry:ObjectType.Infantry,built:purchase.built,paidTick:paid.tick},wait);
        const delivered=await spawned.jsonValue() as {id:number;tick:number};
        newId=delivered.id;
        console.log("MO actual paid factory delivery:",JSON.stringify({purchase,paid,delivered}));
    } finally { await observe.evaluate(v=>v.stop()).catch(()=>{}); await observe.dispose(); }

    const art=await page.waitForFunction(id=>{
        const d=(window as any).__ra2debug,o=d.game.getObjectById(id),r=d.renderableManager.getRenderableByGameObject(o);
        if(!r?.mainObject)return false;
        const sprite=r.shpRenderable, image=r.imageFinder.findByObjectArt(r.objectArt);
        if(r.placeholder || !sprite || sprite.builder?.shpFile!==image || sprite.get3DObject()!==r.mainObject || !r.mainObject.parent ||
            !image?.filename || image.numImages<=0 || !image.images?.length) throw Error("Named infantry has no scene-attached original sprite");
        return {file:image.filename,frames:image.numImages,imageName:r.objectArt.imageName};
    },newId,wait);
    const rendered=await art.jsonValue() as {file:string;frames:number;imageName:string};
    const artSource=await page.evaluate(async filename=>{
        const enginePath="/src/engine/Engine.ts";
        const {Engine}=await import(enginePath);
        const winner=Engine.vfs.explain(filename).winner;
        if(!winner || ![winner.archive,...winner.provenance].some((v:string)=>/expandmo\d+\.mix/i.test(v)))
            throw Error("Live named infantry sprite could not be attributed to the mod archive: "+filename);
        return {archive:winner.archive,provenance:winner.provenance,bytes:Engine.vfs.openFile(filename).getSize()};
    },rendered.file);
    console.log("MO original art attached to delivered unit:",JSON.stringify({...rendered,...artSource}));
    if(process.env.PLAYTEST_PRIVATE_SHOTS&&process.env.PLAYTEST_MO_VIEWPORT!=="1")await page.screenshot({path:join(process.env.PLAYTEST_PRIVATE_SHOTS,spec.bioReactor?"mo-archer.png":"mo-knightframe.png")});

    await page.waitForFunction(id=>{
        const d=(window as any).__ra2debug,u=d.game.getObjectById(id);
        return u?.isSpawned && !u.isDestroyed && u.unitOrderTrait?.isIdle() &&
            !d.localPlayer.getOwnedObjects().some((b:any)=>b.factoryTrait?.deliveringUnit===u);
    },newId,wait);
    if(spec.bioReactor){
        await verifyActualMentalOmegaBioReactor(page,newId,power.object.id);
        // Ordinary evacuation adds a real Scatter task. Wait for it to finish
        // rather than replacing it while the unit exits the reactor.
        await page.waitForFunction(id=>{
            const d=(window as any).__ra2debug,u=d.game.getObjectById(id);
            return u?.isSpawned&&!u.isDestroyed&&u.owner===d.localPlayer&&u.unitOrderTrait?.isIdle();
        },newId,wait);
    }
    if(process.env.PLAYTEST_MO_VIEWPORT==="1")await verifyNamedOwnedViewport(page,newId,yard.id);
    const movement=await page.evaluate(({id,move})=>{
        const d=(window as any).__ra2debug,g=d.game,u=g.getObjectById(id),from=u.tile;
        for(let ring=2;ring<=4;ring++)for(let dy=-ring;dy<=ring;dy++)for(let dx=-ring;dx<=ring;dx++){
            if(Math.max(Math.abs(dx),Math.abs(dy))!==ring)continue;
            const t=g.map.tiles.getByMapCoords(from.rx+dx,from.ry+dy);
            if(t && g.map.mapBounds.isWithinBounds(t) && t.z===from.z &&
                !g.map.tileOccupation.getObjectsOnTile(t).length && g.map.terrain.getPassableSpeed(t,u.rules.speedType,!!u.onBridge,false)>0) {
                d.actionsApi.orderUnits([id],move,t.rx,t.ry);
                return {from:[from.rx,from.ry],to:[t.rx,t.ry],tick:g.currentTick,previous:d.gameScreen.replay.actionRecords.length};
            }
        }
        throw Error("No nearby passable tile for delivered named infantry");
    },{id:newId,move:OrderType.Move});
    const moved=await page.waitForFunction(({id,movement,action})=>{
        const d=(window as any).__ra2debug,u=d.game.getObjectById(id);
        return u?.isSpawned && u.tile.rx===movement.to[0] && u.tile.ry===movement.to[1] &&
            d.game.currentTick>movement.tick &&
            d.gameScreen.replay.actionRecords.slice(movement.previous).some((r:any)=>r.actionType===action) &&
            {tick:d.game.currentTick,tile:[u.tile.rx,u.tile.ry]};
    },{id:newId,movement,action:ActionType.OrderUnits},wait);
    console.log("MO delivered named infantry followed normal movement order:",JSON.stringify(await moved.jsonValue()));
    await scoutForVisibleNamedPrimary(page,newId,initial.unit.primary);

    // Require an actual hostile/neutral visible object and positive health
    // damage attributed to this very unit; not a global damage counter or AI kill.
    const hit=await page.evaluateHandle(async ({id,attack,forceAttack,damageEvent,fireEvent,air,primary,action,selection})=>{
        const evidencePath="/src/test/helpers/OwnedWeaponDamageEvidence.ts";
        const {readOwnedWeaponDamageEvidence,findOwnedTargetOrderTick}=await import(evidencePath);
        const enginePath="/src/engine/Engine.ts";
        const {Engine}=await import(enginePath);
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,u=g.getObjectById(id);
        const shroud=g.mapShroudTrait.getPlayerShroud(p);
        const candidates=g.world.getAllObjects().filter((o:any)=>o.isTechno?.() && o.isSpawned && !o.isDestroyed &&
            o.owner!==p && (o.owner?.isNeutral||!g.alliances.areAllied(p,o.owner)) &&
            o.zone!==air && o.healthTrait?.getHitPoints()>0 &&
            !shroud.isShrouded(o.tile,o.tileElevation) && !o.rules.insignificant);
        const distance=(o:any)=>Math.max(Math.abs(o.tile.rx-u.tile.rx),Math.abs(o.tile.ry-u.tile.ry));
        candidates.sort((a:any,b:any)=>distance(a)-distance(b)||a.id-b.id);
        let selectedWeapon:any;
        const target=candidates.find((o:any)=>{
            const weapon=u.attackTrait?.selectWeaponVersus(u,o,g,!!o.owner?.isNeutral);
            if(weapon===u.primaryWeapon&&weapon?.rules?.name===primary&&weapon.rules.damage>0) {
                selectedWeapon=weapon;return true;
            }
            return false;
        });
        if(!target||!selectedWeapon)throw Error("No visible, legitimately attackable ground target for the authored primary; choose a city map or scout further");
        const armorId=target.rules.armor, armor=g.rules.armorRegistry?.get(armorId), warhead=selectedWeapon.warhead?.rules;
        const authored=Engine.getRequiredIni("rulesmo.ini");
        const rawTarget=authored.getSection(target.name),rawWarhead=authored.getSection(warhead?.name??"");
        const rawWeapon=authored.getSection(primary);
        if(!rawWeapon||selectedWeapon.rules.damage!==rawWeapon.getNumber("Damage")||warhead?.name!==rawWeapon.getString("Warhead"))
            throw Error("Actual selected primary weapon/warhead does not match its installed authored entry");
        const evidence={target:target.id,targetName:target.name,tick:g.currentTick,fireTick:null as number|null,
            step:0,recordedActionTick:null as number|null,hit:null as any,
            armor:{id:armorId,name:armor?.name??null,inheritedFrom:armor?.inheritedFrom??null,
                authored:rawTarget?.getString("Armor")||null,
                explicitVersus:armor?.name?rawWarhead?.getString("Versus."+armor.name)||null:null,
                effectiveVersus:warhead?.verses?.get(armorId)??1},
            baseDamage:selectedWeapon.rules.damage, stop:()=>{}};
        const actionCount=d.gameScreen.replay.actionRecords.length,desiredOrder=target.owner?.isNeutral?forceAttack:attack;
        const orderBinding={playerId:g.getPlayerNumber(p),minimumTick:evidence.tick,actorId:id,targetId:target.id,selectionAction:selection,orderAction:action,order:desiredOrder};
        const a=g.events.subscribe(fireEvent,(e:any)=>{
            if(e.gameObject!==u||e.weapon!==selectedWeapon||e.weapon.rules.name!==primary||evidence.fireTick!==null)return;
            const actionTick=findOwnedTargetOrderTick(d.gameScreen.replay.actionRecords.slice(actionCount),orderBinding);
            if(actionTick!==undefined&&actionTick<=g.currentTick)evidence.fireTick=g.currentTick;
        });
        const b=g.events.subscribe(damageEvent,(e:any)=>{
            if(evidence.hit||evidence.fireTick===null||u.owner!==p)return;
            // Actual projectile Warhead.inflictDamage dispatches WeaponInfo as
            // the attacker, not the GameObject itself. Require the same actor,
            // actual selected Weapon reference, expected rule and target,
            // and a genuine positive integer/clamped HP loss at this event.
            const observed=readOwnedWeaponDamageEvidence(e,u,target,selectedWeapon,primary);
            if(!observed)return;
            const actionTick=findOwnedTargetOrderTick(d.gameScreen.replay.actionRecords.slice(actionCount),orderBinding);
            if(actionTick===undefined||actionTick>evidence.fireTick)return;
            evidence.step=g.currentTick;evidence.hit=observed;evidence.recordedActionTick=actionTick;
        });
        evidence.stop=()=>{a();b();};
        d.actionsApi.orderUnits([id],desiredOrder,target.id);
        return evidence;
    },{id:newId,attack:OrderType.Attack,forceAttack:OrderType.ForceAttack,damageEvent:EventType.InflictDamage,
        fireEvent:EventType.WeaponFire,air:ZoneType.Air,primary:initial.unit.primary,action:ActionType.OrderUnits,selection:ActionType.SelectUnits});
    try {
        const result=await page.waitForFunction(({e,expected})=>{
            if(e.step<=e.tick||!e.hit||e.recordedActionTick===null||e.fireTick===null||e.fireTick>e.step)return false;
            if(e.hit.weapon!==expected||e.hit.hpLost<=0)throw Error("Wrong live primary impact: "+JSON.stringify(e.hit));
            return {target:e.target,targetName:e.targetName,tick:e.step,orderTick:e.recordedActionTick,fireTick:e.fireTick,baseDamage:e.baseDamage,
                armor:e.armor,...e.hit};
        },{e:hit,expected:initial.unit.primary},wait);
        console.log("MO actual primary hit attributed to the produced named infantry (armor metadata and integer HP loss):",JSON.stringify(await result.jsonValue()));
        if(process.env.PLAYTEST_PRIVATE_SHOTS&&process.env.PLAYTEST_MO_VIEWPORT!=="1")await page.screenshot({path:join(process.env.PLAYTEST_PRIVATE_SHOTS,spec.bioReactor?"mo-archer-hit.png":"mo-knightframe-hit.png")});
    } finally { await hit.evaluate(e=>e.stop()).catch(()=>{}); await hit.dispose(); }

    const opponent=await page.waitForFunction(({ai,building})=>{
        const d=(window as any).__ra2debug,g=d.game,p=g.playerList.getAll().find((v:any)=>v.playerListIndex===ai.slot);
        const buildings=p?.getUnitsBuilt(building),mobiles=p?.getUnitsBuilt()-buildings;
        return p?.isAi && buildings>ai.buildings && mobiles>ai.mobiles && {tick:g.currentTick,buildings,mobiles,slot:ai.slot};
    },{ai:initial.ai,building:ObjectType.Building},wait);
    if(process.env.PLAYTEST_MO_GARRISON==="1") {
        const target = await page.evaluate(({id,occupy})=>{
            const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,u=g.getObjectById(id);
            if(!u?.isSpawned||!u.rules.occupier)throw Error("Produced named infantry is unavailable or has no authored garrison capability");
            const shroud=g.mapShroudTrait.getPlayerShroud(p);
            const candidates=g.world.getAllObjects().filter((b:any)=>b.isBuilding?.()&&b.owner?.isNeutral&&b.isSpawned&&!b.isDestroyed &&
                !shroud.isShrouded(b.tile,b.tileElevation)&&b.garrisonTrait?.getAvailableOccupantSlots()>0&&
                b.garrisonTrait.canAcceptOccupant(u,g));
            candidates.sort((a:any,b:any)=>Math.hypot(a.tile.rx-u.tile.rx,a.tile.ry-u.tile.ry)-Math.hypot(b.tile.rx-u.tile.rx,b.tile.ry-u.tile.ry)||a.id-b.id);
            const b=candidates[0];
            if(!b)throw Error("No visible neutral building accepts the produced named infantry; urban map needed for garrison gate");
            d.actionsApi.orderUnits([id],occupy,b.id);
            return {id:b.id,tick:g.currentTick,name:b.name,records:d.gameScreen.replay.actionRecords.length};
        },{id:newId,occupy:OrderType.Occupy});
        const occupied=await page.waitForFunction(({target,id,expected,action})=>{
            const d=(window as any).__ra2debug,g=d.game,b=g.getObjectById(target.id);
            if(!b?.isSpawned||!b.garrisonTrait?.captureState().occupantObjectIds.includes(id))return false;
            const weapons=[b.primaryWeapon?.rules?.name,b.secondaryWeapon?.rules?.name];
            if(!weapons.includes(expected) || !d.gameScreen.replay.actionRecords.slice(target.records).some((r:any)=>r.actionType===action))
                throw Error("Named infantry occupied the target but authored garrison weapon/order is missing");
            return {tick:g.currentTick,target:target.name,occupant:id,weapons};
        },{target,id:newId,expected:initial.unit.garrison,action:ActionType.OrderUnits},wait);
        console.log("PASS: normal MO named infantry garrison with authored occupancy weapon:",JSON.stringify(await occupied.jsonValue()));
    }
    if(pageErrors.length)throw Error("MO unit playtest browser failure: "+pageErrors[0]);
    console.log("PASS: MO "+unitName+" prerequisite, actual paid production, original scene art, movement, attributed weapon damage, and same AI production",
        JSON.stringify(await opponent.jsonValue()));
}
