import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { OrderType } from "@/game/order/OrderType";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { RepairMode } from "@/gui/screen/game/worldInteraction/RepairMode";
import { captureWorldState, restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState, restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import type { YrAreaArmorProfile } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export type RepairCase="pause"|"stock"|"explicit-stop"|"ai"|"cancel"|"capture"|"engineer-yes"|"engineer-no"|"engineer-default"|"restore"|"fraction-restore";
export interface StockRepairAudit {
    profile?: YrAreaArmorProfile;
    credits:number;
    authoredHealth?:number;
    rows:any[];
    serialized?:string;
    replayInput?:string;
}
export function repairSkirmish(mode:RepairCase="pause",restoreFrom?:any,stock?:StockRepairAudit):any {
    const cfg=rules.clone(),ar=art.clone();
    const ai=mode==="ai",engineer=mode.startsWith("engineer"),fraction=mode==="fraction-restore";
    const flag=mode==="stock"?"":mode==="explicit-stop"?"RepairStopOnInsufficientFunds=yes":"RepairStopOnInsufficientFunds=no";
    const targetTags=mode==="engineer-yes"?"Repairable=no\nEngineerRepairable=yes":
        mode==="engineer-no"?"Repairable=yes\nEngineerRepairable=no":"Repairable=yes";
    cfg.mergeWith(new IniFile(`[General]
RepairPercent=${stock?25:20}%
RepairStep=10
RepairRate=${fraction?0.025:0.02}
${flag}
[BuildingTypes]
1=TARGET
2=INCOME
[TARGET]
Strength=100
Cost=${stock||fraction?230:200}
Owner=Indigo,Ochre
Capturable=yes
ClickRepairable=yes
${targetTags}
[INCOME]
Strength=200
Cost=40
Owner=Indigo,Ochre
Capturable=yes
ProduceCashStartup=12
ProduceCashAmount=4
ProduceCashDelay=20
ProduceCashDisplay=yes`));
    ar.mergeWith(new IniFile("[TARGET]\nFoundation=2x2\n[INCOME]\nFoundation=1x1"));
    const own=ai?"Spawn2":"Blue",other=ai?"Blue":"Amber";
    const objects=[
        `${own},TARGET,${stock?.authoredHealth??128},20,20`,
        `${own},DEPOT,256,18,22`,
        `${other},DEPOT,256,27,24`,
        "Civilian,INCOME,256,24,22",
    ];
    const map=new MapFile().fromString(`[Basic]
Name=Repair and engineer test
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
${objects.map((o,i)=>i+"="+o+",0,None,0,0,1,Guard,0,0,0,0,0").join("\n")}
[Infantry]
0=${own},MECHANIC,256,22,21,1,Guard,0,None,0,0,0,0
1=${other},MECHANIC,256,23,20,1,Guard,0,None,0,0,0,0
2=${other},MECHANIC,256,25,23,1,Guard,0,None,0,0,0,0`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Repair,fixture.ini,standard,yes"),()=>cfg);
    const humans=(ai?["Blue"]:["Blue","Amber"]).map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const aiPlayers=ai?[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Medium}]:[];
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:stock?.credits??(engineer?100:fraction?1:0),unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,
            cratesAppear:false,superWeapons:false,humanPlayers:humans,aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy","none","none",undefined,stock?.profile);
    const blue=game.getPlayerByName("Blue");
    const owner=ai?game.getPlayerByName(game.getAiPlayerName(aiPlayers[0])):blue;
    const opponent=ai?blue:game.getPlayerByName("Amber");
    game.init(blue);game.start();
    const target=game.world.getAllObjects().find(o=>o.name==="TARGET") as any;
    const income=game.world.getAllObjects().find(o=>o.name==="INCOME") as any;
    const inspect=()=>({hp:target.healthTrait.getHitPoints(),credits:target.owner.credits,
        enabled:!target.autoRepairTrait.isDisabled(),owner:target.owner.name,
        state:target.autoRepairTrait.captureState?.()??null});
    const row=()=>({tick:game.currentTick,hash:game.getHash(),...inspect()});
    if(stock?.replayInput){
        const recording=new Replay();recording.unserialize(stock.replayInput);
        const factory=new ActionFactory();new ActionFactoryReg().register(factory,game,blue.name);
        const viewer=new ReplayTurnManager(game,recording,factory);viewer.init();
        try{
            while(game.currentTick<recording.finishedTick){
                if(!viewer.doGameTurn(game.currentTick*viewer.getTurnMillis()))throw Error("Recorded turn refused");
                stock.rows.push(row());
            }
            viewer.doGameTurn(game.currentTick*viewer.getTurnMillis());
            if(!viewer.isFinished())throw Error("Record-only replay did not finish");
            return;
        }finally{viewer.dispose();game.dispose();}
    }
    const recording=stock?new Replay():undefined;
    if(recording){recording.gameOpts=game.gameOpts;recording.gameTimestamp=game.startTimestamp;recording.name="Authored ordinary repair";}
    const recorder=recording?new ReplayRecorder(game,recording):{recordActions(){}};
    const controller=(p:any)=>{
        const factory=new ActionFactory(),queue=new ActionQueue();
        new ActionFactoryReg().register(factory,game,blue.name);
        const turns=new SoloPlayTurnManager(game,p,queue,undefined,recorder);
        turns.init();return {turns,api:new ActionsApi(game as any,factory,queue,p)};
    };
    const b=controller(owner),a=controller(opponent);let active=b;
    const tick=()=>{
        const advanced=active.turns.doGameTurn(game.currentTick*active.turns.getTurnMillis());
        if(stock&&advanced)stock.rows.push(row());
        return advanced;
    };
    const step=(n:number)=>{for(let i=0;i<n;i++)tick();};

    let wrenchClicks=0;
    const wrench=(p:any,controller:typeof b)=>{
        active=controller;
        if(p.isAi) {
            // The same real action a bot sends; this is a dummy AI house,
            // not a claim that a particular bot strategy chooses to repair.
            controller.api.toggleRepairWrench(target.id);
        }else{
            const cursor=new RepairMode(game,p,{},undefined,undefined);
            cursor.onExecute.subscribe((obj)=>{wrenchClicks++;controller.api.toggleRepairWrench(obj.id);});
            cursor.execute({tile:target.tile},false);
        }
        tick();
    };
    const capture=(p:any,controller:typeof b,object:any)=>{
        active=controller;
        const unit=p.getOwnedObjects().filter(o=>o.name==="MECHANIC")
            .sort((x:any,y:any)=>Math.hypot(x.tile.rx-object.tile.rx,x.tile.ry-object.tile.ry)-
                Math.hypot(y.tile.rx-object.tile.rx,y.tile.ry-object.tile.ry))[0];
        if(!unit)throw Error("No engineer for "+object.name);
        controller.api.orderUnits([unit.id],OrderType.Capture,object.id);
        for(let i=0;i<300&&object.owner!==p;i++)tick();
        if(object.owner!==p)throw Error("Capture did not complete "+object.name);
    };
    const resumeAfterIncome=()=>{
        capture(owner,b,income);
        const afterFunds=inspect(),trace=[];
        for(let i=0;i<(fraction?200:130);i++){tick();trace.push(inspect());}
        return {afterFunds,final:inspect(),trace};
    };
    try{
        step(25);
        const initial=inspect();
        if(stock){
            wrench(owner,b);
            const afterWrench=inspect(),trace=[];
            for(let i=0;i<180;i++){tick();trace.push(inspect());}
            return {initial,afterWrench,final:inspect(),trace,wrenchClicks};
        }
        if(engineer){
            if(mode==="engineer-yes")wrench(owner,b);
            const beforeEngineerWrench=inspect();
            const unit=owner.getOwnedObjects().find(o=>o.name==="MECHANIC");
            active=b;b.api.orderUnits([unit.id],OrderType.Repair,target.id);
            step(170);
            const afterEngineer=inspect(),engineerExists=game.world.hasObjectId(unit.id);
            wrench(owner,b);step(100);
            return {initial,beforeEngineerWrench,afterEngineer,engineerExists,afterWrench:inspect(),wrenchClicks};
        }
        wrench(owner,b);
        const afterWrench=inspect();step(45);const empty=inspect();
        if(mode==="restore"||fraction){
            if(restoreFrom){
                const hash=target.getHash();
                step(7);const displaced=inspect(),hashDisplaced=target.getHash()!==hash;
                restoreWorldState(game,restoreFrom.world,{strict:true,
                    unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
                restoreExtensionState(game,restoreFrom.extension,{strict:true,superWeaponWorld:game});
                const recovered=inspect(),hashRestored=target.getHash()===hash;
                return {initial,afterWrench,empty,displaced,recovered,hashDisplaced,hashRestored,
                    ...resumeAfterIncome(),wrenchClicks};
            }
            const checkpoint=JSON.parse(JSON.stringify({world:captureWorldState(game),extension:captureExtensionState(game)}));
            const result=resumeAfterIncome();
            return {initial,afterWrench,empty,...result,wrenchClicks,restored:repairSkirmish(mode,checkpoint)};
        }
        if(mode==="cancel")wrench(owner,b);
        const afterCancel=inspect();
        if(mode==="capture"){
            capture(opponent,a,target);
            const captured=inspect();
            capture(opponent,a,income);
            step(130);
            return {initial,afterWrench,empty,afterCancel,captured,final:inspect(),wrenchClicks};
        }
        return {initial,afterWrench,empty,afterCancel,...resumeAfterIncome(),wrenchClicks,aiOwner:owner.isAi};
    }finally {
        if(recording&&stock){recording.finish(game.currentTick);stock.serialized=recording.serialize();}
        a.turns.dispose();b.turns.dispose();game.dispose();
    }
}
