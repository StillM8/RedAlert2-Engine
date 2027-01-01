import {IniFile} from "@/data/IniFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {EventType} from "@/game/event/EventType";
import {GameStatus} from "@/game/Game";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import {createCampaignLaunch} from "@/campaign/CampaignSession";
import type {Replay} from "@/network/gamestate/Replay";
import {startBranchingCampaign,campaignCatalog} from "./BranchingCampaign";
import {guardMission,guardRules,type GuardScope} from "./StockTeamTimedGuard";

export type DeleteProgram="depart"|"bad-arg"|"tail"|"bad-waypoint"|"multi"|"vehicle"|"armed"|"plain";
export function deleteMission(program:DeleteProgram,source:string){
    const variant=program==="multi"?"multi":program==="vehicle"?"vehicle":"plain";
    return guardMission(variant,2,source)
      .replace(program==="vehicle"?"[Units]":"[VariableNames]","9=Lead,MECHANIC,256,20,22,1,Guard,0,None,0,0,0,0\n"+(program==="vehicle"?"[Units]":"[VariableNames]"))
      .replace("VICTORY=1,36,0,8","VICTORY=2,36,0,7,61,2,0,SENTINEL")
      .replace(/Name=Move, guard, move\n[\s\S]*$/,`Name=Courier exits mission\n0=3,${program==="bad-waypoint"?9999:2}\n${program==="plain"?"":`1=37,${program==="bad-arg"?1:0}\n`}${program==="tail"?"2=39,8\n":""}`);
}
export function startDeleteMission(program:DeleteProgram="depart",scope:GuardScope="stock",resume?:Replay,viewer=false){
    const opts={...(resume?.gameOpts??campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts)};
    if(scope==="legacy")delete opts.stockTeamObjectiveScripts;
    const run=startBranchingCampaign(resume,opts,1,source=>deleteMission(program,source),{
      edition:scope==="phobos"?"0.4.0.2":"none",npatchEdition:scope==="npatch"?"extended-169":"none",
      rulesOverlay:guardRules(program==="armed"?"plain":"unarmed"),artOverlay:new IniFile("[SENTINEL]\n")},scope!=="multiplayer",viewer,true);
    const {game,local}=run,actors=game.world.getAllObjects().filter((o:any)=>o.name===(program==="vehicle"?"VAN":"SENTINEL"));
    const survivor=game.world.getAllObjects().find((o:any)=>o.name==="MECHANIC");
    const events:any[]=[];const off=[game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(actors.includes(e.gameObject))events.push({event:"unspawn",id:e.gameObject.id,tick:game.currentTick,point:[e.gameObject.tile.rx,e.gameObject.tile.ry],hp:e.gameObject.healthTrait.getHitPoints()});}),
      game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(actors.includes(e.target))events.push({event:"death",id:e.target.id,tick:game.currentTick});})];
    const read=()=>({tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),team:game.teamRuntime.captureState(),
      arrived:game.triggers.getLocalVariable(7),ended:game.status===GameStatus.Ended,
      outcome:game.campaignResult?{victory:game.campaignResult.victory,scripted:game.campaignResult.scripted,next:game.campaignResult.nextScenario}:null,
      actors:actors.map((u:any)=>({id:u.id,point:[u.tile.rx,u.tile.ry],hp:u.healthTrait.getHitPoints(),destroyed:u.isDestroyed,
          disposed:u.isDisposed,spawned:u.isSpawned,targetable:game.isValidTarget(u),occupied:game.map.tileOccupation.isTileOccupiedBy(u.tile,u),world:game.world.hasObjectId(u.id),owned:local.getOwnedObjectById(u.id)===u,tasks:u.isDisposed?[]:u.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)})),
      survivor:survivor?{world:game.world.hasObjectId(survivor.id),owned:local.getOwnedObjectById(survivor.id)===survivor,hp:survivor.healthTrait.getHitPoints()}:null,
      infantryOwned:local.getOwnedObjectsByType(ObjectType.Infantry,true).length,lost:local.getUnitsLost(ObjectType.Infantry),kills:local.getUnitsKilled(),credits:local.credits,score:local.score,other:game.getAllPlayers().filter((p:any)=>p!==local).map((p:any)=>[p.name,p.getUnitsLost(),p.getUnitsKilled(),p.credits,p.score,p.getOwnedObjects(true).length])});
    return {...run,actors,survivor,events,read,dispose(){off.forEach(f=>f());run.dispose();}};
}
export type DeleteMission=ReturnType<typeof startDeleteMission>;
