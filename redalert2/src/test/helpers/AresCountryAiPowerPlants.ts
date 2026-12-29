import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { BoxedVar } from "@/util/BoxedVar";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ObjectType } from "@/engine/type/ObjectType";
import { QueueType, QueueStatus } from "@/game/player/production/ProductionQueue";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";
interface HumanPowerPlacement { available:string[]; before:number; after:number; ready:number; placed:number; id:number;
    name:string; owner:string; at:number[]; power:number; drain:number; queue:number }
export type CountryPowerProbe={list?:string,otherList?:string,stockAvailable?:boolean,edition?:NpatchEdition,phobos?:PhobosEdition,
    drain?:number,credits?:number,listKey?:string,humanBuild?:boolean,authoredStockPlan?:number,npatchStockPlan?:number};
export function runCountryPower(o:CountryPowerProbe={}){
 const {list,otherList,stockAvailable=true,edition="none",phobos="none",drain=300,credits=2000,listKey="AI.PowerPlants",humanBuild=false,authoredStockPlan,npatchStockPlan}=o;
 const cfg=rules.clone(),ar=art.clone();
 cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
MultipleFactory=1
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=10
Power=-${drain}
TechLevel=-1
[BuildingTypes]
1=NAPOWR
2=MODGEN
3=LOCKEDGEN
4=FOREIGNGEN
5=LOCK
[NAPOWR]
Owner=${stockAvailable?"Indigo,Ochre":"Indigo"}
RequiredHouses=${stockAvailable?"Indigo,Ochre":"Indigo"}
Strength=150
TechLevel=1
Cost=100
Power=200
Adjacent=6
BuildCat=Tech
BaseNormal=yes
${authoredStockPlan===undefined?"":"AIBasePlanningSide=1\nAIBuildCounts="+Array(3).fill(authoredStockPlan).join(",")}
${npatchStockPlan===undefined?"":"AIBasePlanningSide=1\nAIBasePlanningCount="+npatchStockPlan}
[MODGEN]
Owner=Indigo,Ochre
Strength=150
TechLevel=1
Cost=100
Power=200
Adjacent=6
BuildCat=Tech
BaseNormal=yes
[LOCKEDGEN]
Owner=Indigo,Ochre
Strength=150
TechLevel=1
Cost=100
Power=200
Prerequisite=LOCK
Adjacent=6
BuildCat=Tech
BaseNormal=yes
[FOREIGNGEN]
Owner=Indigo
RequiredHouses=Indigo
Strength=150
TechLevel=1
Cost=100
Power=200
Adjacent=6
BuildCat=Tech
BaseNormal=yes
[LOCK]
Owner=Indigo,Ochre
Strength=150
TechLevel=-1
Cost=100
BaseNormal=yes
${list===undefined?"":"[Ochre]\n"+listKey+"="+list}
${otherList===undefined?"":"[Indigo]\nAI.PowerPlants="+otherList}`));
 ar.mergeWith(new IniFile(["NAPOWR","MODGEN","LOCKEDGEN","FOREIGNGEN","LOCK"].map(n=>`[${n}]\nFoundation=1x1`).join("\n")));
 const map=new MapFile().fromString(`[Basic]
Name=Authored country AI generator choice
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
1=Spawn2,DEPOT,256,24,23,0,None,0,0,1,Guard,0,0,0,0,0`);
 const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Counts,fixture.ini,standard,yes"),()=>cfg);
 const aiPlayers=[{countryId:1,colorId:1,startPos:1,teamId:1,difficulty:AiDifficulty.Brutal}];
 const commands:string[]=[];
 const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,
  {gameSpeed:5,gameMode:0,credits,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,
  humanPlayers:[{name:"Blue",countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers} as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),{debug:(text:string)=>commands.push(text)},"legacy",edition,phobos);
 const blue=game.getPlayerByName("Blue"),bot=game.getPlayerByName(game.getAiPlayerName(aiPlayers[0]));game.init(blue);game.start();
 const queue=new ActionQueue(),factory=new ActionFactory();new ActionFactoryReg().register(factory,game,blue.name);
 const actions=new ActionsApi(game as any,factory,queue,blue);
 const turns=new SoloPlayTurnManager(game,blue,queue,undefined,{recordActions(){}});turns.init();
 const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
 const placements:{tick:number,name:string,id:number,x:number,y:number,bank:number,power:number,drain:number}[]=[];
 const power=()=>({total:bot.powerTrait.power,drain:bot.powerTrait.drain,low:bot.powerTrait.isLowPower()});
 const available=()=>bot.production.getAvailableObjects().filter(o=>o.name!=="DEPOT").map(o=>o.name).sort();
 try{
  const initial={available:available(),power:power(),bank:bot.credits,country:bot.country.name,ai:bot.isAi};
  for(let i=0;i<500;i++){
   tick();
   for(const o of bot.buildings)if(o.name!=="DEPOT"&&!placements.some(p=>p.id===o.id)) placements.push({tick:game.currentTick,name:o.name,id:o.id,x:o.tile.rx,y:o.tile.ry,bank:bot.credits,power:bot.powerTrait.power,drain:bot.powerTrait.drain});
  }
  const result={initial,placements,power:power(),bank:bot.credits,queue:bot.production.getQueue(QueueType.Structures).currentSize,
   orders:commands.filter(c=>/Add to queue |Place building |Cancel /.test(c)),human:undefined as HumanPowerPlacement|undefined};
  if(!humanBuild)return result;
  // The country list affects only the actual built-in AI. A human in the
  // same ruleset must still manually buy/place a nonlisted legal type.
  const humanAvailable=blue.production.getAvailableObjects().map(o=>o.name).sort(),before=blue.credits;
  const q=blue.production.getQueue(QueueType.Structures),tile=game.map.tiles.getByMapCoords(20,15);
  actions.queueForProduction(QueueType.Structures,ObjectType.Building,"NAPOWR",1);
  for(let i=0;i<300&&q.status!==QueueStatus.Ready;i++)tick();
  if(q.status!==QueueStatus.Ready||!game.getConstructionWorker(blue).canPlaceAt("NAPOWR",tile))throw Error("Human legal paid structure failed to become ready");
  const ready=game.currentTick;actions.placeBuilding("NAPOWR",tile.rx,tile.ry);tick();
  const placed=Array.from(blue.buildings).find((b:any)=>b.name==="NAPOWR") as any;
  if(!placed)throw Error("Human actual placement failed");
  return {...result,human:{available:humanAvailable,before,after:blue.credits,ready,placed:game.currentTick,id:placed.id,
      name:placed.name,owner:placed.owner.name,at:[placed.tile.rx,placed.tile.ry],power:blue.powerTrait.power,drain:blue.powerTrait.drain,queue:q.currentSize}};
 }finally{turns.dispose();game.dispose();}
}

export const countryPowerCases=[
 ["default",{},"NAPOWR"],["only-other-country",{otherList:"MODGEN"},"NAPOWR"],["listed",{list:"MODGEN"},"MODGEN"],
 ["listed-no-stock",{list:"MODGEN",stockAvailable:false},"MODGEN"],["prerequisite",{list:"LOCKEDGEN,MODGEN"},"MODGEN"],
 ["ownership",{list:"FOREIGNGEN,MODGEN"},"MODGEN"],["invalid",{list:"NOT_REGISTERED"},"NAPOWR"],
 ["empty",{list:""},"NAPOWR"],["explicit-stock",{list:"NAPOWR"},"NAPOWR"],
 ["selected-npatch",{list:"MODGEN",edition:"extended-169"},"MODGEN"],["selected-phobos",{list:"MODGEN",phobos:"0.4.0.2"},"MODGEN"],
 ["selected-mixed",{list:"MODGEN",edition:"extended-169",phobos:"0.4.0.2"},"MODGEN"],
 ["normalized",{list:" <none>, modgen, MODGEN, NOT_REGISTERED",listKey:"aI.PoWeRpLaNtS"},"MODGEN"],
 ["nonpositive-nonbuilding",{list:"LOCK,MECHANIC,DEPOT"},"NAPOWR"],
 ["blocked-only",{list:"LOCKEDGEN"},null],["foreign-only",{list:"FOREIGNGEN"},null],
 ["human-manual",{list:"MODGEN",otherList:"MODGEN",humanBuild:true},"MODGEN"],
] as const satisfies readonly (readonly [string,CountryPowerProbe,string|null])[];
export const countryPowerPlanCases=[
 ["authored-plan",{list:"MODGEN",authoredStockPlan:1},1],
 ["npatch-plan",{list:"MODGEN",npatchStockPlan:2,edition:"extended-169"},2],
] as const satisfies readonly (readonly [string,CountryPowerProbe,number])[];
