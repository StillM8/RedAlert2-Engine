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
import type { YrAreaArmorProfile } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { EventType } from "@/game/event/EventType";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

type AuditRow={tick:number;hash:number;wallet:number[];owner:string|null;cooldown?:number};
export interface IncomeAudit {
    profile?: YrAreaArmorProfile;
    rows: AuditRow[];
    serialized?: string;
    replayInput?: string;
}
type Case="capture"|"recapture"|"power"|"place"|"restore"|"return";
export function produceCashSkirmish(startup:number, amount:number, delay:number, operation:Case="capture",credits=100,audit?:IncomeAudit) {
    const cfg=rules.clone(), ar=art.clone(), placement=operation==="place",powered=operation==="power";
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.5
MaximumQueuedObjects=5
RefundPercent=50%
[DEPOT]
Factory=BuildingType
Power=0
ConstructionYard=yes
[BuildingTypes]
1=INCOME
2=GEN
[INCOME]
Strength=200
Cost=40
Owner=Indigo,Ochre
TechLevel=1
BuildCat=Tech
Adjacent=3
Prerequisite=DEPOT
Capturable=yes
ProduceCashStartup=${startup}
ProduceCashAmount=${amount}
ProduceCashDelay=${delay}
ProduceCashDisplay=yes
Powered=${powered?"yes":"no"}
Power=${powered?-200:0}
[GEN]
Strength=100
Owner=Indigo,Ochre
Capturable=yes
Power=300`));
    ar.mergeWith(new IniFile("[INCOME]\nFoundation=1x1\n[GEN]\nFoundation=1x1"));
    const objects=["Blue,DEPOT,256,19,22,0,None,0,0,1,Guard,0,0,0,0,0",
        "Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0"];
    if(!placement)objects.push("Civilian,INCOME,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0");
    if(powered)objects.push("Civilian,GEN,256,23,25,0,None,0,0,1,Guard,0,0,0,0,0");
    const infantry=placement?"":`[Infantry]
0=Blue,MECHANIC,256,21,22,1,Guard,0,None,0,0,0,0
1=Amber,MECHANIC,256,25,22,1,Guard,0,None,0,0,0,0
${powered?"2=Blue,MECHANIC,256,22,25,1,Guard,0,None,0,0,0,0":""}`;
    const map=new MapFile().fromString(`[Basic]
Name=Economy ownership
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
${infantry}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Economy,fixture.ini,standard,yes"),()=>cfg);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy","none","none",undefined,audit?.profile);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
    const row=():AuditRow=>{
        const building=game.world.getAllObjects().find(o=>o.name==="INCOME");
        return {tick:game.currentTick,hash:game.getHash(),wallet:[blue.credits,amber.credits],owner:building?.owner.name??null,
            cooldown:building?.oilDerrickTrait?.captureState().cooldown};
    };
    if(audit?.replayInput){
        const recording=new Replay();recording.unserialize(audit.replayInput);
        const factory=new ActionFactory();new ActionFactoryReg().register(factory,game,blue.name);
        const viewer=new ReplayTurnManager(game,recording,factory);viewer.init();
        try{
            while(game.currentTick<recording.finishedTick){
                if(!viewer.doGameTurn(game.currentTick*viewer.getTurnMillis()))throw Error("Recorded turn refused");
                audit.rows.push(row());
            }
            viewer.doGameTurn(game.currentTick*viewer.getTurnMillis());
            if(!viewer.isFinished())throw Error("Record-only replay did not finish");
            return undefined as any;
        }finally{viewer.dispose();game.dispose();}
    }
    const recording=audit?new Replay():undefined;
    if(recording){recording.gameOpts=game.gameOpts;recording.gameTimestamp=game.startTimestamp;recording.name="Authored income ownership";}
    const recorder=recording?new ReplayRecorder(game,recording):{recordActions(){}};
    const controller=(owner:any)=>{
        const factory=new ActionFactory(),queue=new ActionQueue();
        new ActionFactoryReg().register(factory,game,owner.name);
        const turns=new SoloPlayTurnManager(game,owner,queue,undefined,recorder);
        turns.init();return {turns,api:new ActionsApi(game as any,factory,queue,owner)};
    };
    const b=controller(blue),a=controller(amber);
    let active=b;const tick=()=>{
        const advanced=active.turns.doGameTurn(game.currentTick*active.turns.getTurnMillis());
        if(audit&&advanced)audit.rows.push(row());
        return advanced;
    };
    const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
    const payouts:{tick:number,amount:number,owner:string}[]=[];
    game.events.subscribe(EventType.AresProduceCash,(e:any)=>{
        if(e.building.name==="INCOME")payouts.push({tick:game.currentTick,amount:e.amount,owner:e.building.owner.name});
    });
    const capture=(owner:any,command:typeof b,target:any)=>{
        active=command;
        const engineer=owner.getOwnedObjects().find(o=>o.name==="MECHANIC");
        if(!engineer)throw Error("Capture engineer missing");
        command.api.orderUnits([engineer.id],OrderType.Capture,target.id);
        for(let i=0;i<300&&target.owner!==owner;i++)tick();
        if(target.owner!==owner)throw Error("Capture command failed");
    };
    try {
        step(20);
        let source=game.world.getAllObjects().find(o=>o.name==="INCOME") as any;
        const passive=source?.owner;
        const neutralBefore=passive?.credits??0,initialCredits=blue.credits;
        if(placement) {
            const q=blue.production.getQueue(QueueType.Structures);
            b.api.queueForProduction(QueueType.Structures,ObjectType.Building,"INCOME",1);
            for(let i=0;i<500&&q.status!==QueueStatus.Ready;i++)tick();
            if(q.status!==QueueStatus.Ready)throw Error("Building never ready");
            b.api.placeBuilding("INCOME",20,23);
            for(let i=0;i<100&&!blue.getOwnedObjects().some(o=>o.name==="INCOME");i++)tick();
            source=blue.getOwnedObjects().find(o=>o.name==="INCOME");
            if(!source)throw Error("Normal placement failed");
        } else capture(blue,b,source);
        const captureTick=game.currentTick, afterCapture=blue.credits, afterAmberInitial=amber.credits;
        if(operation==="restore") {
            step(3);
            const savedCredits=blue.credits;
            const snapshot=JSON.parse(JSON.stringify(captureWorldState(game)));
            const trace=()=>{const values=[];for(let n=0;n<2*delay;n++){tick();values.push(blue.credits);}return values;};
            const firstTrace=trace();
            restoreWorldState(game,snapshot,{strict:true,
                unspawnObject:o=>game.restoreUnspawnedObject(o),
                spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
            const restoreStart=blue.credits,restoredTrace=trace();
            return {initialCredits,neutralBefore,afterCapture,captureTick,afterAmberInitial,
                finalCredits:blue.credits,payouts,owner:source.owner.name,savedCredits,restoreStart,firstTrace,restoredTrace};
        }
        if(operation==="return") {
            // Scripted/defeat return uses this same ownership lifecycle.
            const passiveCreditsBefore=passive.credits;
            game.changeObjectOwner(source,passive);
            step(delay*3+1);
            return {initialCredits,neutralBefore,afterCapture,captureTick,afterAmberInitial,
                finalCredits:blue.credits,payouts,owner:source.owner.name,passiveCreditsBefore,passiveCreditsAfter:passive.credits};
        }
        if(operation==="recapture") {
            capture(amber,a,source);
            const recaptureTick=game.currentTick, afterRecapture=amber.credits, otherAfter=blue.credits;
            step(2*Math.max(1,delay)+1);
            return {initialCredits,neutralBefore,afterCapture,captureTick,afterAmberInitial,afterRecapture,recaptureTick,
                finalCredits:blue.credits,otherAfter,finalAmber:amber.credits,payouts,owner:source.owner.name};
        }
        if(powered) {
            step(3*Math.max(1,delay)+1); const whileOffline=blue.credits;
            const gen=game.world.getAllObjects().find(o=>o.name==="GEN");
            capture(blue,b,gen);
            const powerReturns=game.currentTick,beforeOnline=blue.credits;
            step(3*Math.max(1,delay)+1);
            return {initialCredits,neutralBefore,afterCapture,captureTick,afterAmberInitial,
                finalCredits:blue.credits,whileOffline,powerReturns,beforeOnline,payouts,owner:source.owner.name};
        }
        step(2*Math.max(1,delay)+1);
        return {initialCredits,neutralBefore,afterCapture,captureTick,afterAmberInitial,finalCredits:blue.credits,payouts,owner:source.owner.name};
    } finally {
        if(recording&&audit){recording.finish(game.currentTick);audit.serialized=recording.serialize();}
        a.turns.dispose();b.turns.dispose();game.dispose();
    }
}
