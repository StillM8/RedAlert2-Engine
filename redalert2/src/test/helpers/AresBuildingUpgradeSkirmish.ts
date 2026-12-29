import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { QueueType, QueueStatus } from "@/game/player/production/ProductionQueue";
import { OrderType } from "@/game/order/OrderType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { EventType } from "@/game/event/EventType";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

type Mode="single"|"capacity"|"capture"|"limit"|"unsupported"|"cash"|"restore"|"captureCash";
export function buildingUpgradeSkirmish(mode:Mode="single", restoreFrom?:any) {
    const cfg=rules.clone(), ar=art.clone();
    const incomeMode=mode==="cash"||mode==="restore"||mode==="captureCash";
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.3
MaximumQueuedObjects=5
RefundPercent=50%
[DEPOT]
Factory=InfantryType
Power=0
[BuildingTypes]
1=YARD
2=HUB
3=MODULE
4=TOLL
[YARD]
Factory=BuildingType
ConstructionYard=yes
Strength=300
Power=0
Owner=Indigo,Ochre
[HUB]
Strength=400
Cost=200
TechLevel=1
Owner=Indigo,Ochre
Capturable=yes
Upgrades=2
Power=100
ProduceCashDisplay=yes
[MODULE]
Strength=80
Cost=120
TechLevel=1
Prerequisite=HUB
BuildCat=Tech
PowersUpBuilding=HUB
PowersUpToLevel=${mode==="unsupported"?2:-1}
Owner=Indigo,Ochre
Power=50
BuildLimit=${mode==="limit"?1:2}
ProduceCashAmount=${incomeMode?10:0}
ProduceCashDelay=10
[TOLL]
Strength=80
Cost=60
TechLevel=1
Prerequisite=HUB
BuildCat=Tech
PowersUpBuilding=HUB
PowersUpToLevel=1
Owner=Indigo,Ochre
Power=-25
ProduceCashStartup=${incomeMode?-20:0}
ProduceCashAmount=${incomeMode?5:0}
ProduceCashDelay=17
[InfantryTypes]
1=SCOUT
2=ADVSCOUT
3=BASIC
[SCOUT]
Strength=100
Cost=100
Speed=7
TechLevel=1
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Prerequisite=MODULE
[ADVSCOUT]
Strength=100
Cost=100
Speed=7
TechLevel=1
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Prerequisite=MODULE,TOLL
[BASIC]
Strength=100
Cost=100
Speed=7
TechLevel=1
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Prerequisite=MODULE
Prerequisite.Negative=TOLL`));
    ar.mergeWith(new IniFile("[YARD]\nFoundation=1x1\n[HUB]\nFoundation=2x2\n[MODULE]\nFoundation=1x1\n[TOLL]\nFoundation=1x1\n[SCOUT]\n[ADVSCOUT]\n[BASIC]"));
    const objects=["Blue,YARD,256,18,22,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,HUB,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,DEPOT,256,21,24,0,None,0,0,1,Guard,0,0,0,0,0",
        "Amber,YARD,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0",
        "Amber,HUB,256,25,22,0,None,0,0,1,Guard,0,0,0,0,0",
        "Amber,DEPOT,256,26,25,0,None,0,0,1,Guard,0,0,0,0,0"];
    if(mode==="limit")objects.push("Blue,HUB,256,23,19,0,None,0,0,1,Guard,0,0,0,0,0");
    const map=new MapFile().fromString(`[Basic]
Name=Existing building upgrades
MultiplayerOnly=yes
[Map]
Size=0,0,24,24
LocalSize=2,3,19,18
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=26026
[Structures]
${objects.map((o,i)=>i+"="+o).join("\n")}
[Infantry]
0=Amber,MECHANIC,256,22,20,1,Guard,0,None,0,0,0,0`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Building upgrades,fixture.ini,standard,yes"),()=>cfg);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:2000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1));
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
    const controller=(owner:any)=>{
        const factory=new ActionFactory(),queue=new ActionQueue();
        new ActionFactoryReg().register(factory,game,owner.name);
        const turns=new SoloPlayTurnManager(game,owner,queue,undefined,{recordActions(){}});turns.init();
        return {turns,api:new ActionsApi(game as any,factory,queue,owner)};
    };
    const b=controller(blue),a=controller(amber);let active=b;
    const tick=()=>active.turns.doGameTurn(game.currentTick*active.turns.getTurnMillis());
    const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
    const q=blue.production.getQueue(QueueType.Structures),worker=game.getConstructionWorker(blue);
    const getRules=(name:string)=>game.rules.getObject(name,name==="SCOUT"?ObjectType.Infantry:ObjectType.Building);
    const available=(owner:any,name:string)=>owner.production.getAvailableObjects().some(o=>o.name===name);
    const build=(name:string)=>{
        b.api.queueForProduction(QueueType.Structures,ObjectType.Building,name,1);tick();
        if(!q.currentSize)return false;
        for(let i=0;i<800 && q.status!==QueueStatus.Ready;i++)tick();
        if(q.status!==QueueStatus.Ready)throw Error("Upgrade production not ready");
        return true;
    };
    const place=(name:string,x:number,y:number)=>{
        b.api.placeBuilding(name,x,y);tick();return q.currentSize===0;
    };
    const power=(owner:any)=>[owner.powerTrait.power,owner.powerTrait.drain];
    const host=blue.getOwnedObjects().find(o=>o.name==="HUB") as any;
    const names=()=>host.aresUpgradeTrait?.getInstalledNames()??[];
    const bank=()=>blue.credits;
    const incomeEvents:{tick:number,amount:number,owner:string}[]=[];
    game.events.subscribe(EventType.AresProduceCash,(e:any)=>{
        if(e.building===host)incomeEvents.push({tick:game.currentTick,amount:e.amount,owner:e.building.owner.name});
    });
    try {
        step(50);const initiallyScout=available(blue,"SCOUT"),before=bank(),powerBefore=power(blue);
        const initialAvailable=available(blue,"MODULE"),id=host.id,purchaseValue=host.purchaseValue;
        if(mode==="unsupported") {
            const queued=build("MODULE");return {initialAvailable,queued};
        }
        if(!build("MODULE"))throw Error("Module unavailable");
        // Actual preview/canPlaceAt should permit only the clicked footprint of a compatible own host.
        const ownTile=game.map.tiles.getByMapCoords(21,21);
        const enemyTile=game.map.tiles.getByMapCoords(25,22),empty=game.map.tiles.getByMapCoords(19,20);
        const preview=worker.getPlacementPreview("MODULE",ownTile).map(t=>t.buildable);
        const placementChecks=[worker.canPlaceAt("MODULE",ownTile),worker.canPlaceAt("MODULE",enemyTile),worker.canPlaceAt("MODULE",empty)];
        const wrong1=place("MODULE",25,22),wrong2=place("MODULE",19,20);
        const readyAfterInvalid=q.status===QueueStatus.Ready;
        const installed=place("MODULE",21,21);
        const first={initialAvailable,initiallyScout,preview,placementChecks,wrong1,wrong2,readyAfterInvalid,installed,
            paid:before-bank(),slots:names(),worldModule:game.world.getAllObjects().filter(o=>o.name==="MODULE").length,
            hostIdentity:host.id===id&&host.isSpawned&&host.purchaseValue===purchaseValue,
            ownedCount:blue.getBuildLimitCount(getRules("MODULE")),unlocked:available(blue,"SCOUT"),advancedFirst:available(blue,"ADVSCOUT"),basicFirst:available(blue,"BASIC"),power:power(blue),powerBefore};
        if(mode==="single") {
            b.api.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",1);
            for(let i=0;i<600&&!blue.getOwnedObjects().some(o=>o.name==="SCOUT");i++)tick();
            return {...first,unitDelivered:blue.getOwnedObjects().some(o=>o.name==="SCOUT")};
        }
        if(mode==="limit")return {...first,canQueueAnother:available(blue,"MODULE"),queuedAgain:build("MODULE")};
        if(mode==="capture") {
            active=a;const engineer=amber.getOwnedObjects().find(o=>o.name==="MECHANIC");
            a.api.orderUnits([engineer.id],OrderType.Capture,host.id);
            for(let i=0;i<300&&host.owner!==amber;i++)tick();
            step(3);
            return {...first,owner:host.owner.name,afterSlots:names(),blueUnlocked:available(blue,"SCOUT"),amberUnlocked:available(amber,"SCOUT"),
                blueCount:blue.getBuildLimitCount(getRules("MODULE")),amberCount:amber.getBuildLimitCount(getRules("MODULE")),
                bluePower:power(blue),amberPower:power(amber)};
        }
        if(!build("TOLL"))throw Error("Second module unavailable");
        const paidBeforeToll=bank();
        const second=place("TOLL",20,20),startTick=game.currentTick,afterToll=bank();
        const filled={...first,second,filled:names(),canQueueAnother:available(blue,"MODULE"),powerAfterSecond:power(blue),
            afterSecondCost:before-afterToll,startupFee:paidBeforeToll-afterToll,advancedSecond:available(blue,"ADVSCOUT"),basicSecond:available(blue,"BASIC")};
        if(mode==="capacity") {
            b.api.sellBuilding(host.id);
            for(let i=0;i<100&&game.world.hasObjectId(host.id);i++)tick();
            step(2);
            return {...filled,afterSellPower:power(blue),afterSellCount:blue.getBuildLimitCount(getRules("MODULE")),
                scoutAfterSell:available(blue,"SCOUT"),hostGone:!game.world.hasObjectId(host.id)};
        }
        if(mode==="captureCash") {
            active=a; const engineer=amber.getOwnedObjects().find(o=>o.name==="MECHANIC"),oldAmber=amber.credits;
            a.api.orderUnits([engineer.id],OrderType.Capture,host.id);
            for(let i=0;i<300&&host.owner!==amber;i++)tick();
            if(host.owner!==amber)throw Error("Capture of upgraded host failed");
            const capturedAmber=amber.credits,capturedTick=game.currentTick,oldBlue=blue.credits;
            step(35);
            return {...filled,capturedAmber,oldAmber,capturedTick,afterAmber:amber.credits,oldBlue,afterBlue:blue.credits,
                amberAdvanced:available(amber,"ADVSCOUT"),blueAdvanced:available(blue,"ADVSCOUT"),
                amberPower:power(amber),bluePower:power(blue),incomeEvents};
        }
        if(mode==="restore") {
            step(3);
            const trace=()=>{const entries=[];for(let i=0;i<35;i++){tick();entries.push({credits:bank(),power:power(blue),slots:names()});}return entries;};
            if(restoreFrom) {
                step(7); // prove actual canonical slot timer restore beyond replay alone
                restoreWorldState(game,restoreFrom,{strict:true,
                    unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
                return {...filled,restoredTrace:trace(),restoredSlotState:host.aresUpgradeTrait.captureState()};
            }
            const snapshot=JSON.parse(JSON.stringify(captureWorldState(game)));
            const originalTrace=trace(), originalSlotState=host.aresUpgradeTrait.captureState();
            const other=buildingUpgradeSkirmish("restore",snapshot);
            return {...filled,originalTrace,originalSlotState,restoredTrace:other.restoredTrace,restoredSlotState:other.restoredSlotState};
        }
        // Independent cash cycles after the second placement (10 vs 17 frames).
        step(90);
        return {...filled,startTick,afterToll,final:bank(),incomeEvents};
    } finally {a.turns.dispose();b.turns.dispose();game.dispose();}
}
