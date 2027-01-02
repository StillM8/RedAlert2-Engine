// Entirely original authored harbor campaign. MapFile reads actual packed water
// tiles before GameFactory; no state/counter/event injection after launch.
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {GameFactory} from "@/game/GameFactory";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionsApi} from "@/game/api/ActionsApi";
import {OrderType} from "@/game/order/OrderType";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {Replay} from "@/network/gamestate/Replay";
import {GameStatus} from "@/game/Game";
import {rules,art} from "@/test/helpers/AuthoredRelayContent";
import {campaignCatalog} from "@/test/helpers/BranchingCampaign";
import {profile,type Variant} from "@/test/helpers/YrStockCampaignAiCreditScenario";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import {createCampaignLaunch} from "@/campaign/CampaignSession";

import {navyClearedMap,navyClearedRules,navyClearedArt,navyClearedTile,readNavyCleared,actNavyCleared,observeNavyEvents,type NavyVariant} from "./YrStockNavyClearedScenario";

export type LandCase = "transport-survivor"|"delayed-transport"|"initial-zero"|"initial-warship"|"ground-survivor"|"infantry-survivor"|"ground-death"|"infantry-death"|"ground-recreated"|"transfer-ferry"|"loaded-foot"|"loaded-vehicle"|"ground-delayed"|"infantry-delayed"|"infantry-recreated"|"malformed-capacity"|"special-building"|"special-infantry"|"special-carrier"|"duplicate-country"|"late-special"|"initial-delayed"|"armed-infantry-survivor"|"armed-infantry-death"|"capacity-one"|"capacity-five"|"malformed-naval"|"drive-held";
export type LandVariant = NavyVariant & { landCase: LandCase };
// Original authored naval map seam reused without changing Event55.
function ensure(ok:unknown, why:string):asserts ok{if(!ok)throw Error("Actual authored land campaign order refused: "+why);}
const removeGuardInfantry = (map: string) => map.replace(/^1=Guard,MECHANIC,.*$/m, "");
export function landClearedMap(v:LandVariant){
 const c=v.landCase;
 if(["transport-survivor","malformed-capacity","special-carrier","capacity-one","capacity-five","malformed-naval","drive-held"].includes(c))return navyClearedMap({...v,kind:"event56-transport",eventType:56});
 if(c==="duplicate-country")return removeGuardInfantry(navyClearedMap({...v,kind:"duplicate-country",eventType:56}));
 if(c==="late-special")return removeGuardInfantry(navyClearedMap({...v,kind:"late-special",eventType:56}));
 if(c==="delayed-transport")return removeGuardInfantry(navyClearedMap({...v,kind:"delayed",eventType:56}));
 if(c==="loaded-foot"||c==="loaded-vehicle")return navyClearedMap({...v,kind:c==="loaded-foot"?"loaded":"loaded-vehicle",eventType:56});
 if(c==="transfer-ferry"){
  return removeGuardInfantry(navyClearedMap({...v,kind:"transfer",eventType:56}))
    .replace("PATROL,256,29,22,64,Guard,SHIFT","PATROL,256,29,22,64,Guard,None")
    .replace("FERRY,256,30,23,64,Guard,None","FERRY,256,30,23,64,Guard,SHIFT");
 }
 let map=removeGuardInfantry(navyClearedMap({...v,kind:c.endsWith("recreated")?"rebuilt":c.endsWith("delayed")?"delayed":"initial-empty",eventType:56}));
 if(c.endsWith("recreated")||c.endsWith("delayed"))map=map.replace(/^0=Guard,PATROL,.*$/m,"").replace(/^1=Guard,FERRY,.*$/m,"").replace("2=22031","2=35034").replace("0=1,PATROL",c.startsWith("infantry")?"0=1,MECHANIC":"0=1,VAN");
 if(c==="initial-warship"||c.includes("ground")||c.includes("infantry"))map=map.replace("[Units]","[Units]\n4=Guard,TUG,256,30,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0");
 if(c.includes("ground"))map=map.replace("[Units]","[Units]\n3=Guard,VAN,256,30,27,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0");
 if(c.includes("infantry"))map=map.replace("[Infantry]","[Infantry]\n1=Guard,MECHANIC,256,30,27,1,Guard,0,None,0,0,0,0");
 if(c==="ground-death"||(c==="infantry-death"||c==="armed-infantry-death")||c.endsWith("recreated")||(c!=="initial-delayed"&&c.endsWith("delayed")))map=map.replace("[Units]","[Units]\n5=Lead,VAN,256,27,27,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0");
 return map;
}
export function landClearedRules(v:LandVariant){
 const c=v.landCase;
 const original=navyClearedRules({...v,kind:c==="loaded-foot"?"loaded":c==="loaded-vehicle"?"loaded-vehicle":c==="capacity-one"||c==="capacity-five"||c==="malformed-naval"||c==="drive-held"?c:"event56-transport"});
 if(c==="ground-death"||(c==="infantry-death"||c==="armed-infantry-death")||c.endsWith("recreated")||(c!=="initial-delayed"&&c.endsWith("delayed")))original.getSection("VAN")!.set("Primary","ShoalProbe");
 if(c.startsWith("armed-infantry")){original.getSection("MECHANIC")!.set("Engineer","no");original.getSection("MECHANIC")!.set("Primary","ShoalProbe");original.getSection("MECHANIC")!.set("CanPassiveAquire","no");original.getSection("MECHANIC")!.set("CanRetaliate","no");}
 if(c==="special-building")original.getSection("DEPOT")!.set("UndeploysInto","VAN");
 if(c==="special-infantry")original.getSection("MECHANIC")!.set("DontScore","yes");
 if(c==="special-carrier")original.getSection("FERRY")!.set("DontScore","yes");
 if(c==="malformed-capacity"||c==="late-special")original.getSection("FERRY")!.set("Passengers","02");
 return original;
}
export function actLandCleared(game:any,actions:any,v:LandVariant){
 const c=v.landCase;
 if(["transport-survivor","malformed-capacity","special-carrier","capacity-one","capacity-five","malformed-naval","drive-held","late-special","duplicate-country","delayed-transport","loaded-foot","loaded-vehicle","transfer-ferry"].includes(c)){
  return actNavyCleared(game,actions,{...v,kind:["transport-survivor","malformed-capacity","special-carrier","capacity-one","capacity-five","malformed-naval","drive-held"].includes(c)?"event56-transport":c==="late-special"?"late-special":c==="duplicate-country"?"duplicate-country":c==="delayed-transport"?"delayed":c==="loaded-foot"?"loaded":c==="loaded-vehicle"?"loaded-vehicle":"transfer"});
 }
 if(game.currentTick===20&&(c==="ground-death"||(c==="infantry-death"||c==="armed-infantry-death")||c.endsWith("recreated")||(c!=="initial-delayed"&&c.endsWith("delayed")))){
  const a=game.getPlayerByHouseName("Lead").getOwnedObjects(true).find((o:any)=>o.name==="VAN");
  const target=game.getPlayerByHouseName("Guard").getOwnedObjects(true).find((o:any)=>o.name===(c.includes("infantry")?"MECHANIC":"VAN"));
  ensure(a&&target&&a.isSpawned&&target.isSpawned,"actual ground attacker and target");
  actions.orderUnits([a.id],OrderType.Attack,target.id);
 }
}

export function startLandCleared(v:LandVariant,resume?:Replay,viewer=false){
 const map=new MapFile().fromString(landClearedMap(v));
 ensure(map.maxTileNum===1&&map.tiles.filter(t=>t?.tileNum===1).length===60,"actual encoded authored water map");
 const terrain={getTileImage:navyClearedTile,isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const opts={...(resume?.gameOpts??campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts),
  gameSpeed:5,credits:0,unitCount:0,maxSlots:2,shortGame:false,cratesAppear:false,superWeapons:false,
  multiEngineer:!!v.multiEngineer,humanPlayers:[{name:"Commander",countryId:0,colorId:0,startPos:0,teamId:0}],aiPlayers:[]};
 const scoped=profile({mode:"credit",...v});
 const game=GameFactory.create(map as any,terrain,rules.clone(),art.clone().mergeWith(navyClearedArt()),new IniFile(),landClearedRules(v),[],
  71,1,opts as any,{getById(){throw Error("Campaign does not use skirmish mode");}} as any,v.solo!==false,{},undefined,
  new BoxedVar(false),new BoxedVar(-1),undefined,v.engineerPolicy??"legacy",scoped.npatchEdition,scoped.edition,undefined,scoped.yrAreaArmorProfile);
 const local=v.solo!==false?game.resolveLocalPlayerForSession("Commander"):game.getPlayerByHouseName("Lead");
 game.init(viewer?undefined:local);game.start();
 const replay=new Replay();replay.gameOpts=opts;replay.name="Authored land clearance";
 if(resume){replay.actionRecords=[...resume.actionRecords];replay.eventRecords=[...resume.eventRecords];replay.hashCheckpoints=[...resume.hashCheckpoints];}
 const f=new ActionFactory();new ActionFactoryReg().register(f,game,local.name);const q=new ActionQueue();
 const turns=(()=>{try{return new SoloPlayTurnManager(game,local,q,undefined,new ReplayRecorder(game,replay),resume?{
  records:resume.actionRecords,hashCheckpoints:resume.hashCheckpoints,untilTick:resume.finishedTick!,actionFactory:f,
  extensionState:resume.extensionState,worldState:resume.worldState,
  restoreExtensionState:state=>restoreExtensionState(game,state,{strict:true,pendingSelectionPolicy:"solo-resume",superWeaponWorld:game}),
  restoreWorldState:state=>restoreWorldState(game,state,{strict:true,createObject:(type,name)=>game.createObject(type,name),
    spawnObject:(obj,tile)=>game.restoreSpawnedObject(obj,tile),unspawnObject:obj=>game.restoreUnspawnedObject(obj)})}:undefined);}
  catch(e){game.dispose();throw e;}})();
 turns.init();const actions=new ActionsApi(game as any,f,q,local),events:any[]=[],off=observeNavyEvents(game,events);
 return {game,local,actions,turns,replay,events,read:()=>readNavyCleared(game),act:()=>actLandCleared(game,actions,v),
  step(n=1){for(let i=0;i<n&&game.status!==GameStatus.Ended;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());},
  checkpoint(recorded=true){const r=new Replay();Object.assign(r,{gameOpts:opts,name:replay.name,worldState:captureWorldState(game),extensionState:captureExtensionState(game)});
   if(recorded){r.actionRecords=[...replay.actionRecords];r.eventRecords=[...replay.eventRecords];r.hashCheckpoints=[...replay.hashCheckpoints];}
   const pending=turns.capturePendingSoloCampaignSelections();if(pending)r.extensionState={...r.extensionState as object,pendingSoloCampaignSelections:pending};
   r.finish(game.currentTick);return r.serialize();},
  dispose(){off();turns.dispose();game.dispose();}};
}
export function observeLandCleared(v:LandVariant,limit=600){
 const run=startLandCleared(v);try{
  const rows=[run.read()];while(!run.read().ended&&run.game.currentTick<limit){run.act();run.step();rows.push(run.read());}
  return {rows,events:run.events.slice(),records:run.replay.actionRecords.map(a=>[a.tick,a.actionType,[...a.data]])};
 }finally{run.dispose();}
}
