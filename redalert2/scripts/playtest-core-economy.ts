// Opt-in, actual owned stock RA2/YR match. Only ordinary lobby handlers,
// real sidebar clicks and replay-recorded player commands. No state injection,
// forced visibility, debug ticks, clocks, fabricated damage, or native game.
import type { Page } from "@playwright/test";
import { ObjectType } from "../src/engine/type/ObjectType";
import { OrderType } from "../src/game/order/OrderType";
import { ActionType } from "../src/game/action/ActionType";
import { QueueType } from "../src/game/player/production/ProductionQueue";
import { EventType } from "../src/game/event/EventType";
import { SlotOccupation } from "../src/gui/screen/mainMenu/lobby/component/viewmodel/lobby";
import { TiberiumType } from "../src/engine/type/TiberiumType";
import { buildOwnedStructure,clickCameo } from "./playtest-mo-units";
const wait={timeout:180_000,polling:100};
const eraUnits={yard:"GACNST",power:"GAPOWR",barracks:"GAPILE",refinery:"GAREFN",factory:"GAWEAP",infantry:"E1",vehicle:"MTNK"};

function requestedCoreLobby(){
    const map=process.env.PLAYTEST_CORE_MAP?.trim();
    const aiStart=Number(process.env.PLAYTEST_CORE_AI_START??1);
    if(map&&!/^[a-z0-9_-]+\.map$/i.test(map))throw Error("PLAYTEST_CORE_MAP must be an installed stock map filename");
    if(!Number.isSafeInteger(aiStart)||aiStart<1||aiStart>7)throw Error("PLAYTEST_CORE_AI_START must be a nonzero waypoint index 1–7");
    return {map,aiStart};
}

export async function configureRetailCoreEconomyLobby(page:Page) {
    const {map,aiStart}=requestedCoreLobby();
    if(map){
        // As in the real menu, use Choose Map and its normal selection
        // handler. Membership and start indices must come from the current
        // installed Standard-mode catalog; never substitute map bytes.
        await page.evaluate(()=>{
            const c=(window as any).__ra2debug.mainMenuController,s=c.getCurrentScreen();
            const b=c.mainMenu.sidebarButtonsRawConfigs.find((v:any)=>v.label===s.strings.get("GUI:ChooseMap"));
            if(!b||b.disabled)throw Error("Choose Map unavailable in stock lobby");
            b.onClick();
        });
        await page.waitForFunction(()=>{
            const s=(window as any).__ra2debug.mainMenuController.getCurrentScreen();
            return s?.constructor?.name==="MapSelScreen"&&s.form&&s.allMaps?.length;
        },undefined,wait);
        await page.evaluate(({name,aiStart})=>{
            const s=(window as any).__ra2debug.mainMenuController.getCurrentScreen();
            const found=s.computeAvailableMaps().find((m:any)=>m.mapName.toLowerCase()===name.toLowerCase()&&m.maxSlots>aiStart);
            if(!found)throw Error("Requested stock map/start absent from actual mode catalog: "+name+" / "+aiStart);
            s.handleSelectMap(found.mapName,true);
        },{name:map,aiStart});
        await page.waitForFunction(name=>{
            const d=(window as any).__ra2debug;
            return d.mainMenuController.getCurrentScreen()?.constructor?.name==="SkirmishScreen"&&
                d.skirmishLobby.gameOpts?.mapName.toLowerCase()===name.toLowerCase();
        },map,wait);
    }
    const setup=await page.evaluate(({occupied,closed,aiStart})=>{
        const d=(window as any).__ra2debug,lobby=d.mainMenuController.getCurrentScreen(),props=()=>lobby.buildFormProps();
        const human=props().availablePlayerCountries.find((s:string)=>s.toLowerCase()==="americans");
        const ai=props().availablePlayerCountries.find((s:string)=>s.toLowerCase()==="russians");
        if(!human||!ai)throw Error("Stock Allied and Soviet countries not offered");
        props().playerSlots.forEach((s:any,i:number)=>{if(s&&i>1)props().onSlotChange(closed,i);});
        props().onSlotChange(occupied,1,2);
        props().onCountrySelect(human,0);props().onCountrySelect(ai,1);
        if(aiStart>=lobby.pregameController.getGameOpts().maxSlots)throw Error("Requested opposing waypoint is not in the selected map");
        props().onStartPosSelect(0,0);props().onStartPosSelect(aiStart,1);
        props().onChangeCredits(10000);props().onChangeUnitCount(0);props().onChangeGameSpeed(5);
        props().onToggleShortGame(true);props().onToggleCratesAppear(false);
        props().onToggleSuperWeapons(false);
        const opts=lobby.pregameController.getGameOpts(),form=props();
        if(opts.unitCount!==0||opts.credits!==10000||opts.gameSpeed!==5||opts.cratesAppear||opts.superWeapons||!opts.shortGame||
            opts.aiPlayers.filter(Boolean).length!==1||opts.humanPlayers.filter(Boolean).length!==1||
            opts.humanPlayers[0].startPos!==0||opts.aiPlayers[1]?.startPos!==aiStart||
            form.playerSlots[0].country!==human||form.playerSlots[1].country!==ai)
            throw Error("Could not configure actual stock skirmish lobby: "+JSON.stringify(opts));
        return {map:opts.mapName,mode:opts.gameMode,human,ai,starts:[0,aiStart],credits:opts.credits,unitCount:opts.unitCount};
    },{occupied:SlotOccupation.Occupied,closed:SlotOccupation.Closed,aiStart});
    console.log("CORE actual stock lobby",JSON.stringify(setup));
}

async function trainPaidUnit(page:Page,name:string,type:ObjectType,queue:QueueType) {
    const offered=await page.waitForFunction(({name,type})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,r=g.rules.getObject(name,type);
        if(p.defeated)throw Error("Player lost before "+name);
        if(!p.production.isAvailableForProduction(r)||
            !d.gameScreen.playerUi.sidebarModel.tabs.flatMap((t:any)=>t.items).some((i:any)=>!i.disabled&&i.target?.rules?.name===name))return false;
        return {tick:g.currentTick,cost:r.cost,credits:p.credits,built:p.getUnitsBuilt(type),
            previous:p.getOwnedObjects(true).map((o:any)=>o.id),actionCount:d.gameScreen.replay.actionRecords.length};
    },{name,type},wait);
    const before=await offered.jsonValue();
    const observe=await page.evaluateHandle(({name,queue,builtEvent})=>{
        const d=(window as any).__ra2debug,g=d.game;
        const rows={events:[] as any[],stop:()=>{}};
        rows.stop=g.events.subscribe(builtEvent,(e:any)=>{
            if(e.target?.owner!==d.localPlayer||e.target.name!==name)return;
            const q=d.localPlayer.production.getQueue(queue),i=q.getFirst();
            if(i?.rules?.name===name)rows.events.push({id:e.target.id,tick:g.currentTick,price:i.creditsEach,paid:i.creditsSpent,
                progress:i.progress,paidDelivery:e.paid});
        });return rows;
    },{name,queue,builtEvent:EventType.FactoryProduceUnit});
    try{
        await clickCameo(page,name);
        const delivered=await page.waitForFunction(({observation,before,name,type,action})=>{
            const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
            const e=observation.events.find((r:any)=>!before.previous.includes(r.id));if(!e)return false;
            const o=g.getObjectById(e.id);
            if(!o?.isSpawned||o.isDestroyed||o.owner!==p||o.name!==name||p.getUnitsBuilt(type)<=before.built||
                e.progress!==1||!e.paidDelivery||e.price<=0||e.price!==e.paid||
                !d.gameScreen.replay.actionRecords.slice(before.actionCount).some((r:any)=>r.actionType===action))
                throw Error("Paid factory delivery failed "+name+" "+JSON.stringify(e));
            return {...e,hp:o.healthTrait.getHitPoints(),maxHp:o.healthTrait.maxHitPoints,
                position:[o.tile.rx,o.tile.ry],credits:p.credits,built:p.getUnitsBuilt(type)};
        },{observation:observe,before,name,type,action:ActionType.UpdateQueue},wait);
        const receipt={name,before,delivered:await delivered.jsonValue()};
        console.log("CORE paid actual unit",JSON.stringify(receipt));return receipt;
    } finally {await observe.evaluate(o=>o.stop()).catch(()=>{});await observe.dispose();}
}

async function observeOreDeposit(page:Page,refineryId:number){
    const loaded=await page.waitForFunction(({refineryId,oreType,gemsType})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
        if(p.defeated)throw Error("Player lost before refinery could unload");
        const refinery=g.getObjectById(refineryId);
        if(!refinery?.isSpawned||refinery.isDestroyed||refinery.owner!==p)throw Error("Paid refinery was lost");
        const miner=p.getOwnedObjects().find((o:any)=>o.isSpawned&&!o.isDestroyed&&o.harvesterTrait&&o.harvesterTrait.getStoredTiberium()>0);
        if(!miner)return false;const h=miner.harvesterTrait;
        return {id:miner.id,name:miner.name,tick:g.currentTick,cargo:h.getStoredTiberium(),ore:h.ore,gems:h.gems,
            creditValue:h.ore*g.rules.getTiberium(oreType).value+h.gems*g.rules.getTiberium(gemsType).value,
            credits:p.credits,refineryId,tasks:miner.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)};
    },{refineryId,oreType:TiberiumType.Ore,gemsType:TiberiumType.Gems},wait);
    const start=await loaded.jsonValue();
    const dep=await page.waitForFunction(start=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,o=g.getObjectById(start.id);
        if(!o||o.isDestroyed||p.defeated)throw Error("Harvester lost before actual deposit");
        const cargo=o.harvesterTrait.getStoredTiberium(),delta=p.credits-start.credits;
        if(cargo>=start.cargo||delta<=0)return false;
        if(delta<start.creditValue)throw Error("Deposit credit smaller than observed cargo: "+delta+" vs "+start.creditValue);
        return {id:o.id,tick:g.currentTick,cargo,credits:p.credits,delta,position:[o.tile.rx,o.tile.ry],
            tasks:o.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)};
    },start,wait);
    const receipt={loaded:start,deposited:await dep.jsonValue()};
    console.log("CORE actual miner cargo and ore credits",JSON.stringify(receipt));return receipt;
}

async function damageAndRepair(page:Page,yardId:number,tankId:number) {
    const observation=await page.evaluateHandle(({yardId,tankId,fire,damage,health,repair,stopOrder})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,target=g.getObjectById(yardId),
            tank=g.getObjectById(tankId),weapon=tank.primaryWeapon;
        if(!target?.rules.repairable||!target.rules.clickRepairable||target.owner!==p||tank.owner!==p||!weapon?.rules.name)
            throw Error("Actual yard/tank not an eligible stock repair/attack pair");
        const r={start:{hp:target.healthTrait.getHitPoints(),maxHp:target.healthTrait.maxHitPoints,credits:p.credits,
            tick:g.currentTick,actions:d.gameScreen.replay.actionRecords.length,weapon:weapon.rules.name},
            fires:[] as any[],damage:[] as any[],health:[] as any[],repair:[] as any[],stopTick:null as number|null,stop:()=>{}};
        const subs=[
            g.events.subscribe(fire,(e:any)=>{if(e.gameObject===tank&&e.weapon===weapon)
                r.fires.push({tick:g.currentTick,source:tank.id,weapon:weapon.rules.name});}),
            g.events.subscribe(damage,(e:any)=>{
                if(e.target!==target||!(e.damageHitPoints>0))return;
                // InflictDamageEvent.attacker carries WeaponInfo, not a
                // bare GameObject. Match the actual projectile's source and
                // selected weapon to a real WeaponFire event.
                const attacker=e.attacker?.obj,impactWeapon=e.attacker?.weapon,
                    ownTank=attacker===tank&&impactWeapon===weapon&&r.fires.some(f=>f.tick<=g.currentTick);
                r.damage.push({tick:g.currentTick,attacker:attacker?.id,weapon:impactWeapon?.rules?.name,
                    ownTank,damage:e.damageHitPoints,hp:target.healthTrait.getHitPoints()});
                // Stop by the ordinary recorded command after the first
                // actual hurt, even if attribution fails; never continue
                // destroying the test structure while polling the browser.
                if(r.stopTick===null){r.stopTick=g.currentTick;d.actionsApi.orderUnits([tankId],stopOrder);}
            }),
            g.events.subscribe(health,(e:any)=>{if(e.target===target)r.health.push({tick:g.currentTick,previous:e.prevHealth,
                current:e.currentHealth,hp:target.healthTrait.getHitPoints(),credits:p.credits});}),
            g.events.subscribe(repair,(e:any)=>{if(e.target===target)r.repair.push({tick:g.currentTick,
                hp:target.healthTrait.getHitPoints(),credits:p.credits});}),
        ];r.stop=()=>subs.forEach(s=>s());return r;
    },{yardId,tankId,fire:EventType.WeaponFire,damage:EventType.InflictDamage,health:EventType.HealthChange,
        repair:EventType.BuildingRepairStart,stopOrder:OrderType.Stop});
    try{
        // Ctrl-force-fire at the owned yard is an ordinary recorded combat
        // command. The durable yard gives the delivered tank time to stop after
        // a real damage event. No synthetic HP mutation or artificial attacker.
        await page.evaluate(({tankId,yardId,order})=>(window as any).__ra2debug.actionsApi.orderUnits([tankId],order,yardId),
            {tankId,yardId,order:OrderType.ForceAttack});
        const damaged=await page.waitForFunction(({observation,yardId,orderAction})=>{
            const d=(window as any).__ra2debug,g=d.game;
            if(!g.getWorld().hasObjectId(yardId))throw Error("Yard destroyed before ordinary damage/repair proof");
            const y=g.getObjectById(yardId);
            if(y.isDestroyed)throw Error("Yard destroyed before ordinary damage/repair proof");
            if(observation.damage.length&&!observation.damage.some((v:any)=>v.ownTank&&v.damage>0))
                throw Error("Observed positive damage without delivered tank/weapon provenance: "+JSON.stringify(observation.damage));
            if(!observation.damage.some((v:any)=>v.ownTank&&v.damage>0)||y.healthTrait.getHitPoints()>=observation.start.maxHp||
                d.gameScreen.replay.actionRecords.slice(observation.start.actions).filter((r:any)=>r.actionType===orderAction).length<2)return false;
            return {tick:g.currentTick,hp:y.healthTrait.getHitPoints(),credits:d.localPlayer.credits};
        },{observation,yardId,orderAction:ActionType.OrderUnits},wait);
        const damageBoundary=await damaged.jsonValue();
        await page.waitForFunction(tankId=>{
            const t=(window as any).__ra2debug.game.getObjectById(tankId);return t?.unitOrderTrait?.isIdle();
        },tankId,wait);
        await page.evaluate(yardId=>(window as any).__ra2debug.actionsApi.toggleRepairWrench(yardId),yardId);
        const repaired=await page.waitForFunction(({observation,yardId,repairAction})=>{
            const d=(window as any).__ra2debug,g=d.game,y=g.getObjectById(yardId);
            if(!y||y.isDestroyed)throw Error("Yard lost before wrench recovery");
            const started=observation.repair[0];if(!started)return false;
            const heals=observation.health.filter((v:any)=>v.tick>=started.tick&&v.current>v.previous);
            // Other queues are idle. A positive HP pulse with a lower balance
            // than the previous repair event proves paid healing even when
            // the refinery occasionally adds cash in the background.
            const paid=heals.some((v:any,i:number)=>v.credits<(i?heals[i-1].credits:started.credits));
            if(!paid||y.healthTrait.getHitPoints()<=started.hp||
                !d.gameScreen.replay.actionRecords.slice(observation.start.actions).some((r:any)=>r.actionType===repairAction))return false;
            return {tick:g.currentTick,hp:y.healthTrait.getHitPoints(),credits:d.localPlayer.credits,paid,heals};
        },{observation,yardId,repairAction:ActionType.ToggleRepair},wait);
        const result={damageBoundary,repaired:await repaired.jsonValue(),events:await observation.evaluate(r=>({
            start:r.start,fires:r.fires,damage:r.damage,repair:r.repair,health:r.health,stopTick:r.stopTick}))};
        console.log("CORE actual force-fire health and paid wrench repair",JSON.stringify(result));
        return result;
    }catch(error){
        console.error("CORE damage/repair observation",JSON.stringify(await observation.evaluate(r=>({
            start:r.start,fires:r.fires,damage:r.damage,repair:r.repair,health:r.health,stopTick:r.stopTick})).catch(()=>null)));
        throw error;
    }finally{await observation.evaluate(r=>r.stop()).catch(()=>{});await observation.dispose();}
}

async function finishByOrdinarySale(page:Page) {
    const observed=await page.evaluateHandle(({order,defeat})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer,screen=d.gameScreen;
        const buildings=p.getOwnedObjects().filter((o:any)=>o.isBuilding()&&o.isSpawned&&!o.isDestroyed);
        if(!buildings.length||buildings.some((o:any)=>!screen.playerUi.sellMode.isRefundableObject(o)))
            throw Error("Local structures are not all ordinary refundable buildings");
        const receipt={start:g.currentTick,ids:buildings.map((o:any)=>o.id),ended:undefined as any,stop:()=>{}};
        const unsub=g.events.subscribe(defeat,(e:any)=>{
            if(e.target===p)receipt.ended={tick:g.currentTick,defeated:p.defeated,
                remaining:g.getCombatants().map((v:any)=>({slot:v.playerListIndex,ai:v.isAi})),sales:screen.replay.actionRecords
                    .filter((r:any)=>r.actionType===order&&r.tick>=receipt.start).length};
        });receipt.stop=unsub;
        d.helpers.activateSellMode();if(!d.helpers.isSellModeActive())throw Error("Normal HUD sell control missing");
        for(const object of buildings)screen.playerUi.sellMode.execute({tile:object.tile,gameObject:object},false);
        return receipt;
    },{order:ActionType.SellObject,defeat:EventType.PlayerDefeated});
    try{
        const end=await page.waitForFunction(receipt=>receipt.ended??false,observed,wait);
        const actual=await end.jsonValue();
        const ids=await observed.evaluate(r=>r.ids);
        if(!actual.defeated||actual.remaining.length!==1||!actual.remaining[0].ai||actual.sales!==ids.length)
            throw Error("Defeat did not follow the recorded HUD sales: "+JSON.stringify({actual,ids}));
        await page.waitForFunction(()=>{
            const screen=(window as any).__ra2debug?.mainMenuController?.getCurrentScreen?.();
            return screen?.constructor?.name==="ScoreScreen"&&
                document.querySelector(".game-result")?.textContent===screen.strings.get("gui:gameresultdefeat");
        },undefined,wait);
        console.log("CORE actual sale-driven local defeat and score",JSON.stringify({ids,actual}));
        return {ids,actual};
    }finally{await observed.evaluate(r=>r.stop()).catch(()=>{});await observed.dispose();}
}

async function observeCoreMatchEnd(page:Page){
    return page.evaluateHandle(({defeat})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
        const receipt={defeats:[] as any[],end:null as any,stop:()=>{}};
        const getLocal=()=>({slot:p.playerListIndex,defeated:p.defeated,credits:p.credits,
            structures:p.getOwnedObjects(true).filter((o:any)=>o.isBuilding()&&!o.isDestroyed)
                .map((o:any)=>({id:o.id,name:o.name,hp:o.healthTrait?.getHitPoints()}))});
        const onDefeat=(e:any)=>receipt.defeats.push({tick:g.currentTick,slot:e.target?.playerListIndex,
            local:e.target===p,ai:e.target?.isAi});
        const unsubscribeDefeat=g.events.subscribe(defeat,onDefeat);
        const onEnd=()=>{receipt.end={tick:g.currentTick,status:g.status,local:getLocal(),
            surviving:g.getCombatants().map((who:any)=>({slot:who.playerListIndex,ai:who.isAi,name:who.country?.id})),
            actions:d.gameScreen?.replay?.actionRecords?.length??null};};
        g.onEnd.subscribe(onEnd);
        receipt.stop=()=>{unsubscribeDefeat();g.onEnd.unsubscribe(onEnd);};
        return receipt;
    },{defeat:EventType.PlayerDefeated});
}
export async function playRetailCoreEconomy(page:Page,pageErrors:string[]){
    const initial=await page.waitForFunction(({ids,infantry,vehicle})=>{
        const d=(window as any).__ra2debug,g=d?.game,p=d?.localPlayer;
        if(!g||!p||g.currentTick<6)return false;
        const mcv=p.getOwnedObjects().find((o:any)=>o.isSpawned&&!o.isDestroyed&&o.rules.deploysInto?.toUpperCase()===ids.yard);
        if(!mcv||p.isAi||g.campaignMode||p.country.id.toLowerCase()!=="americans")throw Error("Expected actual stock US MCV only");
        if(p.production.isAvailableForProduction(g.rules.getObject(ids.infantry,infantry))||
            p.production.isAvailableForProduction(g.rules.getObject(ids.vehicle,vehicle)))throw Error("Units unlocked before their owning factories");
        return {tick:g.currentTick,mcv:{id:mcv.id,name:mcv.name},map:g.gameOpts.mapName,
            credits:p.credits,opponents:g.getCombatants().filter((p:any)=>p.isAi).map((p:any)=>p.country.id),
            actions:d.gameScreen.replay.actionRecords.length};
    },{ids:eraUnits,infantry:ObjectType.Infantry,vehicle:ObjectType.Vehicle},wait);
    const start=await initial.jsonValue();
    if(start.opponents.length!==1)throw Error("No exact opponent in actual match");
    const terminal=await observeCoreMatchEnd(page);
    try{
    const lobby=requestedCoreLobby();
    const liveStarts=await page.evaluate(()=>{
        const opts=(window as any).__ra2debug.game.gameOpts;
        return {map:opts.mapName,official:opts.mapOfficial,human:opts.humanPlayers[0]?.startPos,ai:opts.aiPlayers.filter(Boolean).map((a:any)=>a.startPos)};
    });
    if(liveStarts.human!==0||liveStarts.ai.length!==1||liveStarts.ai[0]!==lobby.aiStart||
        lobby.map&&(!liveStarts.official||liveStarts.map.toLowerCase()!==lobby.map.toLowerCase()))
        throw Error("Actual map/start selection differs from lobby: "+JSON.stringify(liveStarts));
    const ownedMap=await page.evaluate(async()=>{
        const d=(window as any).__ra2debug,g=d.game,enginePath="/src/engine/Engine.ts",evidencePath="/src/test/helpers/OwnedMapEvidence.ts";
        const {Engine}=await import(enginePath),{verifyOwnedMapEvidence}=await import(evidencePath);
        return verifyOwnedMapEvidence(g.gameOpts.mapName,g.gameOpts.mapDigest,g.gameOpts.mapSizeBytes,
            d.gameScreen.debugMapFile,(filename:string)=>Engine.vfs.openFileWithRfs(filename));
    });
    console.log("CORE actual owned map identity",JSON.stringify({ownedMap,liveStarts}));
    await page.evaluate(({id,order})=>(window as any).__ra2debug.actionsApi.orderUnits([id],order),{id:start.mcv.id,order:OrderType.DeploySelected});
    const yardHandle=await page.waitForFunction(({name,before,action})=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
        const y=p.getOwnedObjects().find((o:any)=>o.name===name&&o.isSpawned&&!o.isDestroyed);
        if(!y||!d.gameScreen.replay.actionRecords.slice(before).some((r:any)=>r.actionType===action))return false;
        return {id:y.id,tick:g.currentTick,point:[y.tile.rx,y.tile.ry],hp:y.healthTrait.getHitPoints()};
    },{name:eraUnits.yard,before:start.actions,action:ActionType.OrderUnits},wait);
    const yard=await yardHandle.jsonValue();
    console.log("CORE ordinary MCV deployment",JSON.stringify({start,yard}));
    const structures=[];
    for(const name of [eraUnits.power,eraUnits.barracks,eraUnits.refinery])structures.push(await buildOwnedStructure(page,name,yard.id));
    const deposit=await observeOreDeposit(page,structures[2].object.id);
    structures.push(await buildOwnedStructure(page,eraUnits.factory,yard.id));
    const infantry=await trainPaidUnit(page,eraUnits.infantry,ObjectType.Infantry,QueueType.Infantry);
    const vehicle=await trainPaidUnit(page,eraUnits.vehicle,ObjectType.Vehicle,QueueType.Vehicles);
    const repair=await damageAndRepair(page,yard.id,vehicle.delivered.id);
    const final=await page.evaluate(()=>{
        const d=(window as any).__ra2debug,g=d.game,p=d.localPlayer;
        return {tick:g.currentTick,hash:g.getHash(),credits:p.credits,buildings:p.getOwnedObjects().filter((o:any)=>o.isBuilding()&&o.isSpawned&&!o.isDestroyed)
            .map((o:any)=>({id:o.id,name:o.name,hp:o.healthTrait.getHitPoints()})),
            actions:d.gameScreen.replay.actionRecords.map((r:any)=>({tick:r.tick,type:r.actionType,player:r.playerId}))};
    });
    if(pageErrors.length)throw Error("Uncaught error during real core economy gate: "+pageErrors.join("; "));
    console.log("CORE receipt",JSON.stringify({start,ownedMap,liveStarts,yard,structures,deposit,infantry,vehicle,repair,final}));
    if(process.env.PLAYTEST_CORE_OUTCOME==="1")await finishByOrdinarySale(page);
    if(pageErrors.length)throw Error("Uncaught error during final match outcome gate: "+pageErrors.join("; "));
    console.log("PASS owned stock skirmish deploy, paid buildings and units, earned ore credits, real damage and paid repair.");
    }finally{
        const terminalReceipt=await terminal.evaluate(r=>({end:r.end,defeats:r.defeats})).catch(()=>({terminalContextGone:true}));
        console.log("CORE retained actual terminal observation",JSON.stringify(terminalReceipt));
        await terminal.evaluate(r=>r.stop()).catch(()=>{});await terminal.dispose();
    }
}
