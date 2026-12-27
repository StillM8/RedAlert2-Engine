import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionQueue } from "@/game/action/ActionQueue";
import { QueueType } from "@/game/player/production/ProductionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { OrderType } from "@/game/order/OrderType";
import { ObjectType } from "@/engine/type/ObjectType";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

export interface BasePlanOptions {
    edition?: NpatchEdition; difficulty?: AiDifficulty; seed?: number;
    count?: number | string; cap?: number; side?: number; prebuilt?: boolean;
    captureSecond?: boolean; credits?: number; prereq?: string; extraTags?: string; powerDemand?:boolean;
}
/** All placements, ownership transfers and products come from ordinary actions
 * in a two-house authored skirmish. Nothing injects a structure or unit. */
export function runBasePlan(o: BasePlanOptions = {}) {
    const {edition="extended-169", difficulty=AiDifficulty.Brutal, seed=71,
        side=1, prebuilt=false, captureSecond=false, credits=2000} = o;
    const facility=o.powerDemand?"NAPOWR":"HALL";
    const cfg=rules.clone(), ar=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
MultipleFactory=1
EngineerCaptureLevel=100%
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=10
Power=${o.powerDemand?-350:100}
TechLevel=-1
[BuildingTypes]
1=${facility}
[${facility}]
Power=${o.powerDemand?200:0}
Owner=Indigo,Ochre
Strength=150
TechLevel=1
Cost=100
Adjacent=6
BuildCat=Tech
Factory=UnitType
Capturable=yes
BaseNormal=yes
AIBasePlanningSide=${side}
${o.count===undefined?"":"AIBasePlanningCount="+o.count}
${o.cap===undefined?"":"BuildLimit="+o.cap}
${o.prereq===undefined?"":"Prerequisite="+o.prereq}
${o.extraTags??""}
[VehicleTypes]
1=COURIER
[COURIER]
Strength=100
Cost=75
Speed=7
ROT=8
TechLevel=1
Owner=Indigo,Ochre
RequiredHouses=Indigo
Prerequisite=${facility}
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[Clear]
Track=100%
Wheel=100%`));
    ar.mergeWith(new IniFile(`[${facility}]\nFoundation=1x1\n[COURIER]\nVoxel=yes`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored AI house building plan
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
0=15017
1=23024
[Structures]
0=Blue,DEPOT,256,17,15,0,None,0,0,1,Guard,0,0,0,0,0
1=Spawn2,DEPOT,256,24,23,0,None,0,0,1,Guard,0,0,0,0,0
${prebuilt?`2=Spawn2,${facility},256,21,21,0,None,0,0,1,Guard,0,0,0,0,0`:""}
[Infantry]
0=Blue,MECHANIC,256,22,20,1,Guard,0,None,0,0,0,0`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Counts,fixture.ini,standard,yes"),()=>cfg);
    const aiPlayers=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty}];
    const commands:string[]=[];
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],seed,1,
        {gameSpeed:5,gameMode:0,credits,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
        humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}], aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),{debug:(text:string)=>commands.push(text)},"legacy",edition);
    const blue=game.getPlayerByName("Blue"),bot=game.getPlayerByName(game.getAiPlayerName(aiPlayers[0]));
    game.init(blue);game.start();

    const q = new ActionQueue(), f = new ActionFactory();
    new ActionFactoryReg().register(f,game,blue.name);
    const api = new ActionsApi(game as any,f,q,blue);
    const turns=new SoloPlayTurnManager(game,blue,q,undefined,{recordActions(){}});
    turns.init();
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const halls=()=>[...bot.buildings].filter(b=>b.name===facility);
    const buildable=()=>blue.production.getAvailableObjects().some(o=>o.name==="COURIER");
    const placements:{tick:number,id:number,x:number,y:number}[]=[];
    try {
        for(let n=0;n<500;n++){
            tick();
            for(const h of halls()) if(!placements.some(p=>p.id===h.id))
                placements.push({tick:game.currentTick,id:h.id,x:h.tile.rx,y:h.tile.ry});
        }
        const plan={placements, credits:bot.credits, botIsAi:bot.isAi, queue:bot.production.getQueue(QueueType.Structures).currentSize,
            purchases:commands.filter(c=>c.includes("Add to queue "+facility)).length,
            places:commands.filter(c=>c.includes("Place building "+facility)).length,
            cancels:commands.filter(c=>c.includes("Cancel "+facility)).length};
        if(!captureSecond) return {plan};
        const before=buildable(), first=halls().find(h=>h.id===placements[0]?.id);
        const second=halls().find(h=>h.id===placements[1]?.id);
        const engineer=blue.getOwnedObjects().find(o=>o.name==="MECHANIC");
        if(!first || !second || !engineer) throw Error("Two paid factories and a real engineer required");
        api.orderUnits([engineer.id],OrderType.Capture,second.id);
        for(let n=0;n<500&&second.owner!==blue;n++)tick();
        if(second.owner!==blue)throw Error("Engineer did not capture additional factory");
        const captureTick=game.currentTick, after=buildable(), initialCredits=blue.credits;
        api.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,"COURIER",1);
        tick();const queued=blue.production.getQueue(QueueType.Vehicles).currentSize;
        let unit;for(let n=0;n<400&&!unit;n++){tick();unit=blue.getOwnedObjects().find(o=>o.name==="COURIER");}
        if(!unit)throw Error("Ordinary vehicle order did not deliver at captured factory");
        const produced={tick:game.currentTick,source:second.factoryTrait?.deliveringUnit===unit?second.id:undefined,
            unit:unit.id,owner:unit.owner.name,at:[unit.tile.rx,unit.tile.ry]};
        // The captured 1x1 factory delivers on its own occupied cell.
        // Attempt an early manual order, then observe the actual footprint
        // transition rather than assuming a delay implies factory exit.
        const inside=()=>second.factoryTrait!.unitIsInsideFactory(unit,second,game);
        const insideAtBirth=inside();
        api.orderUnits([unit.id],OrderType.Move,19,17);tick();
        const early={inside:inside(),task:unit.unitOrderTrait.getCurrentTask()?.constructor.name};
        for(let n=0;n<300&&inside();n++)tick();
        if(inside())throw Error("Paid vehicle never automatically cleared the captured factory");
        const clearance={tick:game.currentTick,at:[unit.tile.rx,unit.tile.ry]};
        const from=[unit.tile.rx,unit.tile.ry];api.orderUnits([unit.id],OrderType.Move,20,18);
        for(let n=0;n<260&&(unit.tile.rx!==20||unit.tile.ry!==18);n++)tick();
        return {plan,capture:{before,after,captureTick,firstOwnedByBot:first.owner===bot,
            replacementIds:halls().map(b=>b.id),botCreditsAfterCapture:bot.credits,
            capturedId:second.id,queued,paid:initialCredits-blue.credits,produced,insideAtBirth,early,clearance,from,to:[unit.tile.rx,unit.tile.ry]}};
    } finally {turns.dispose();game.dispose();}
}
