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

export function buildCountSkirmish(difficulty=AiDifficulty.Brutal, seed=71, counts="3,2,1", extra="0,0,0", ticks=475, prebuilt=false, armory=false) {
    const cfg=rules.clone(), ar=art.clone();
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
MultipleFactory=1
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=10
Power=100
TechLevel=-1
[BuildingTypes]
1=HALL
[HALL]
Owner=Indigo,Ochre
Strength=150
TechLevel=1
Cost=100
Adjacent=6
BuildCat=${armory?"Combat":"Tech"}
BaseNormal=yes
AIBasePlanningSide=1
AIBuildCounts=${counts}
AIExtraCounts=${extra}`));
    ar.mergeWith(new IniFile("[HALL]\nFoundation=1x1"));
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
${prebuilt?"2=Spawn2,HALL,256,21,21,0,None,0,0,1,Guard,0,0,0,0,0":""}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Counts,fixture.ini,standard,yes"),()=>cfg);
    const aiPlayers=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty}];
    const commands:string[]=[];
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],seed,1,
        {gameSpeed:5,gameMode:0,credits:2000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
        humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}], aiPlayers} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),{debug:(text:string)=>commands.push(text)});
    const blue=game.getPlayerByName("Blue"),bot=game.getPlayerByName(game.getAiPlayerName(aiPlayers[0]));
    game.init(blue);game.start();
    const turns=new SoloPlayTurnManager(game,blue,new ActionQueue(),undefined,{recordActions(){}});
    turns.init();
    const placements:{tick:number,id:number,x:number,y:number}[]=[];
    try {
        for(let i=0;i<ticks;i++){
            turns.doGameTurn(game.currentTick*turns.getTurnMillis());
            for(const o of bot.getOwnedObjects().filter(o=>o.name==="HALL")){
                if(!placements.some(p=>p.id===o.id)) placements.push({tick:game.currentTick,id:o.id,x:o.tile.rx,y:o.tile.ry});
            }
        }
        return {placements,credits:bot.credits,queue:bot.production.getQueue(armory?QueueType.Armory:QueueType.Structures).currentSize,
                botIsAi:bot.isAi,commands};
    } finally {turns.dispose();game.dispose();}
}
