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
import { captureExtensionState, restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

type PlanMode="after"|"before"|"plain"|"alias"|"live"|"no-factory"|"restore"|"alias-veto";
export function upgradeFactoryPlansSkirmish(mode:PlanMode="after",restoreFrom?:any) {
    const cfg=rules.clone(), ar=art.clone();
    const tag=mode==="plain"?"FactoryOwners.Permanent=no":mode==="alias"?"FactoryOwners.HaveAllPlans=yes":
        mode==="alias-veto"?"FactoryOwners.HaveAllPlans=yes\nFactoryOwners.Permanent=no":
        mode==="live"?"FactoryOwners.HasAllPlans=yes":"FactoryOwners.Permanent=yes";
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.3
MaximumQueuedObjects=5
RefundPercent=50%
[DEPOT]
Factory=InfantryType
[BuildingTypes]
1=YARD
2=HUB
3=PLANS
[YARD]
Factory=BuildingType
ConstructionYard=yes
Strength=300
Owner=Indigo,Ochre
[HUB]
Strength=400
Cost=200
TechLevel=1
Owner=Indigo,Ochre
Capturable=yes
Upgrades=2
[PLANS]
Strength=80
Cost=120
TechLevel=1
Prerequisite=HUB
BuildCat=Tech
PowersUpBuilding=HUB
PowersUpToLevel=-1
Owner=Indigo,Ochre
${tag}
[InfantryTypes]
1=SPECIAL
2=BANNED
[SPECIAL]
Strength=100
Cost=100
Speed=7
TechLevel=1
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Prerequisite=YARD
FactoryOwners=Indigo
[BANNED]
Strength=100
Cost=100
Speed=7
TechLevel=1
Owner=Indigo,Ochre
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Prerequisite=YARD
FactoryOwners=Indigo
FactoryOwners.Forbidden=Indigo`));
    ar.mergeWith(new IniFile("[YARD]\nFoundation=1x1\n[HUB]\nFoundation=2x2\n[PLANS]\nFoundation=1x1\n[SPECIAL]\n[BANNED]"));
    const objects=["Blue,YARD,256,18,22,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,HUB,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0",
        "Blue,DEPOT,256,21,24,0,None,0,0,1,Guard,0,0,0,0,0",
        "Amber,YARD,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0"];
    if(mode!=="no-factory")objects.push("Amber,DEPOT,256,26,25,0,None,0,0,1,Guard,0,0,0,0,0");
    const map=new MapFile().fromString(`[Basic]
Name=Inherited factory plans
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
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Factory plans,fixture.ini,standard,yes"),()=>cfg);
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
    const host=blue.getOwnedObjects().find(o=>o.name==="HUB") as any;
    const available=(name:string)=>amber.production.getAvailableObjects().some(o=>o.name===name);
    const plans=()=>amber.production.serializeState().permanentFactoryOwnerPlans;
    const install=(owner:any,control:typeof b)=>{
        active=control;
        const q=owner.production.getQueue(QueueType.Structures);
        control.api.queueForProduction(QueueType.Structures,ObjectType.Building,"PLANS",1);
        for(let i=0;i<600&&q.status!==QueueStatus.Ready;i++)tick();
        if(q.status!==QueueStatus.Ready)throw Error("Plans upgrade never produced");
        control.api.placeBuilding("PLANS",21,21);tick();
        if(!host.aresUpgradeTrait?.getInstalledNames().includes("PLANS"))throw Error("Plans upgrade did not install");
    };
    const capture=()=>{
        active=a; const engineer=amber.getOwnedObjects().find(o=>o.name==="MECHANIC");
        a.api.orderUnits([engineer.id],OrderType.Capture,host.id);
        for(let i=0;i<300&&host.owner!==amber;i++)tick();
        if(host.owner!==amber)throw Error("Normal capture failed");
    };
    const produce=()=>{
        active=a; const q=amber.production.getQueue(QueueType.Infantry),before=amber.credits;
        a.api.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SPECIAL",1);tick();
        const queued=q.currentSize;
        for(let i=0;i<500&&!amber.getOwnedObjects().some(o=>o.name==="SPECIAL");i++)tick();
        return {queued,produced:amber.getOwnedObjects().filter(o=>o.name==="SPECIAL").length,paid:before-amber.credits};
    };
    try {
        step(50);const initialAvailable=available("SPECIAL");
        if(mode==="before")install(blue,b);
        capture();
        const afterCapture=available("SPECIAL"),plansAfterCapture=plans(),origin=host.initialFactoryOwnerId;
        if(mode!=="before")install(amber,a);
        const afterInstall=available("SPECIAL"),plansAfterInstall=plans(),bannedAvailable=available("BANNED");
        a.api.sellBuilding(host.id);for(let i=0;i<150&&game.world.hasObjectId(host.id);i++)tick();
        if(game.world.hasObjectId(host.id))throw Error("Host sale incomplete");
        step(3);
        const afterSale=available("SPECIAL"),plansAfterSale=plans();
        const result={initialAvailable,afterCapture,plansAfterCapture,origin,afterInstall,plansAfterInstall,
            bannedAvailable,afterSale,plansAfterSale};
        if(mode==="restore") {
            if(restoreFrom) {
                // Displace the gathered-plan component after replay, so a
                // restored ability cannot simply be attributed to re-execution.
                const state=amber.production.serializeState();
                amber.production.restoreState({...state,permanentFactoryOwnerPlans:[]});
                const displaced=available("SPECIAL");
                restoreWorldState(game,restoreFrom.world,{strict:true,
                    unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
                restoreExtensionState(game,restoreFrom.extension,{strict:true,superWeaponWorld:game});
                return {...result,displaced,restoredPlans:plans(),restoredAvailable:available("SPECIAL"),delivery:produce()};
            }
            const checkpoint=JSON.parse(JSON.stringify({world:captureWorldState(game),extension:captureExtensionState(game)}));
            return {...result,delivery:produce(),restored:upgradeFactoryPlansSkirmish("restore",checkpoint)};
        }
        return {...result,delivery:produce()};
    } finally {a.turns.dispose();b.turns.dispose();game.dispose();}
}
