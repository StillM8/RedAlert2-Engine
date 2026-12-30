// Independently authored ordinary timed infantry route and actual return-cell
// objective. No direct game state, cursor, tile, or trigger event injection.
import { startBranchingCampaign,campaignCatalog } from "./BranchingCampaign";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import {createCampaignLaunch} from "@/campaign/CampaignSession";
import {IniFile} from "@/data/IniFile";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {GameStatus} from "@/game/Game";
import {Replay} from "@/network/gamestate/Replay";

export const A=[21,20], B=[24,21], C=[24,24];
export const samePoint=(a:number[]|null|undefined,b:number[])=>!!a&&a[0]===b[0]&&a[1]===b[1];
export type LoopProgram="loop"|"first"|"plain"|"manual"|"zero"|"negative"|"self"|"forward"|"outside"|"sparse"|"alias"|"unknown"|"flags"|"multi"|"vehicle"|"cell"|"destroy"|"cycle"|"duplicate-waypoint"|"missing-waypoint"|"single-leg";
export type LoopScope="stock"|"legacy"|"phobos"|"npatch"|"multiplayer";
const ops=(...actions:[number,string|number][])=>[actions.length,...actions.flatMap(([id,p2])=>[id,0,p2,0,0,0,0,0])].join(",");
const coord=(point:number[])=>point[1]*1000+point[0];
function lines(program:LoopProgram):string[]{
    const start=["3,2", "3,3", "3,4"];
    if(program==="plain"||program==="manual")return start;
    if(program==="cell")start[1]=`4,${128*B[1]+B[0]}`;
    if(program==="duplicate-waypoint")start[1]="3,2";
    if(program==="missing-waypoint")start[1]="3,9999";
    const argument=program==="first"?1:program==="zero"?0:program==="negative"?-1:program==="single-leg"?3:program==="self"?4:program==="forward"?5:program==="outside"?99:2;
    const tail=program==="forward"?["3,2"]:program==="unknown"?["999,0"]:program==="flags"?["39,10"]:[];
    return [...start,`6,${argument}`,...tail];
}
export function loopMission(program:LoopProgram,source:string){
    const recruited=program==="destroy";
    const map = recruited ? source
        .replace("[VariableNames]", "2=Lead,RUNNER,256,19,19,1,Guard,0,ACTORTAG,0,0,0,0\n[VariableNames]")
        .replace("[Triggers]", "ACTORTAG=0,Actual patrol runner,ACTORLOSS\n[Triggers]")
        .replace("[Events]", "ACTORLOSS=Lead,<none>,Lose moving patrol actor,0,1,1,1,0\n[Events]")
        .replace("[Actions]", "ACTORLOSS=1,13,0,2\n[Actions]")
        .replace(/^VICTORY=1,1,0,Lead,0,0,0,0,0$/m,m=>m+"\nACTORLOSS="+ops([32,0])) : source;
    const script=lines(program).map((line,index)=>(program==="sparse"&&index>=2?index+1:index)+"="+line);
    if(program==="alias")script.splice(2,0,"01=3,3");
    return map.replace("PRIMARY=1,33,0,0","PRIMARY=1,13,0,1")
        .replace(/^PRIMARY=5,.+$/m,"PRIMARY="+ops([29,1],[recruited?4:7,"LOOPTEAM"],[54,"ALTERNATE"],[54,"PRIMARY"]))
        .replace("99=19019\n[Houses]",`99=19019\n2=${coord(A)}\n3=${coord(B)}\n4=${coord(C)}\n[Houses]`)
        .replace("7=BeaconArmed,0\n[Tags]","7=TurnaroundReached,0\n8=SecondArrival,0\n10=ForbiddenFlag,0\n[Tags]")
        .replace("[Triggers]","TAGB=0,Actual return cell,RETURNB\nTAGC=0,Actual turnaround cell,REACHC\n[Triggers]")
        .replace("[Events]","REACHC=Lead,<none>,Turn around after real arrival,0,1,1,1,0\nRETURNB=Lead,<none>,Return to B only after C,1,1,1,1,0\n[Events]")
        .replace("[Actions]","REACHC=1,1,0,Lead\nRETURNB=1,1,0,Lead\n[Actions]")
        .replace("VICTORY=1,36,0,8",program==="cycle"?"VICTORY=1,36,0,10":"VICTORY=1,36,0,8")
        .replace(/^VICTORY=1,1,0,Lead,0,0,0,0,0$/m,m=>m+"\nREACHC="+ops([56,7],[53,"RETURNB"])+"\nRETURNB="+ops([56,8]))
        +`\n[CellTags]\n${coord(B)}=TAGB\n${coord(C)}=TAGC\n[TeamTypes]\n0=LOOPTEAM\n[LOOPTEAM]\nName=Walk repeated route\nHouse=Lead\nTaskForce=LOOPFORCE\nScript=LOOPSCRIPT\nWaypoint=0\n[TaskForces]\n0=LOOPFORCE\n[LOOPFORCE]\nName=One ordinary patrol\n0=${program==="multi"?2:1},${program==="vehicle"?"VAN":"RUNNER"}\n[ScriptTypes]\n0=LOOPSCRIPT\n[LOOPSCRIPT]\nName=Reach A, B, C, jump to B\n${script.join("\n")}\n`;
}
export function loopRules(){return new IniFile(`[InfantryTypes]
1=RUNNER
[RUNNER]
Strength=60
Armor=none
Cost=100
TechLevel=1
Owner=Indigo,Ochre
Speed=6
Sight=5
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
SpeedType=Foot
CanPassiveAquire=no
CanRetaliate=no
[VAN]
SpeedType=Wheel
MovementZone=Normal
ROT=15
[Clear]
Foot=100%
Wheel=100%
Track=100%
`);}
export function startLoopMission(program:LoopProgram,scope:LoopScope="stock",resume?:Replay,viewer=false){
    const opts={...(resume?.gameOpts??campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts)};
    if(scope==="legacy")delete opts.stockTeamObjectiveScripts;
    const run=startBranchingCampaign(resume,opts,1,s=>loopMission(program,s),
        {edition:scope==="phobos"?"0.4.0.2":"none",npatchEdition:scope==="npatch"?"extended-169":"none",rulesOverlay:loopRules(),artOverlay:new IniFile("[RUNNER]\n")},
        scope!=="multiplayer",viewer,true);
    const {game}=run,kind=program==="vehicle"?"VAN":"RUNNER";
    const members=()=>game.world.getAllObjects().filter((o:any)=>o.name===kind).sort((a:any,b:any)=>a.id-b.id) as any[];
    const events:any[]=[];
    const off=[game.events.subscribe(EventType.EnterTile,(e:any)=>{if(e.source.name===kind)events.push({type:"tile",tick:game.currentTick,id:e.source.id,point:[e.target.rx,e.target.ry],own:e.source.owner.name});}),
        game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target.name===kind)events.push({type:"destroy",tick:game.currentTick,id:e.target.id});})];
    const read=()=>({tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),team:game.teamRuntime.captureState(),
        actors:members().map(o=>({id:o.id,owner:o.owner.name,hp:o.healthTrait.getHitPoints(),point:[o.tile.rx,o.tile.ry],idle:o.unitOrderTrait.isIdle(),tasks:o.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)})),
        turnaround:game.triggers.getLocalVariable(7),returned:game.triggers.getLocalVariable(8),forbidden:game.triggers.getLocalVariable(10),ended:game.status===GameStatus.Ended,
        result:game.campaignResult?{victory:game.campaignResult.victory,scripted:game.campaignResult.scripted,next:game.campaignResult.nextScenario}:null,events:events.map(e=>({...e}))});
    return {...run,members,events,read,
        moveToB(){const a=members()[0];if(!a||a.owner!==run.local||!a.unitOrderTrait.isIdle()||!samePoint([a.tile.rx,a.tile.ry],C)||!game.triggers.getLocalVariable(7))throw Error("No real settled courier at C");run.actions.orderUnits([a.id],OrderType.Move,B[0],B[1]);},
        dispose(){for(const f of off)f();run.dispose();}};
}
export type LoopMission=ReturnType<typeof startLoopMission>;
export function observeLoopMission(program:LoopProgram,scope:LoopScope="stock",limit=380){
    const run=startLoopMission(program,scope);try{
        for(const [i,p] of [A,B,C].entries()){
            const tile=run.game.map.getTileAtWaypoint(i+2);if(!tile||!run.game.map.isWithinBounds(tile)||!samePoint([tile.rx,tile.ry],p))throw Error("Bad authored waypoint "+i);
        }
        const initial=run.read(),rows=[initial];let manualTick:number|null=null;
        while(!run.read().ended&&run.game.currentTick<limit){
            const row=run.read(),a=row.actors[0];
            if(program==="manual"&&manualTick===null&&a?.idle&&samePoint(a.point,C)&&row.turnaround&&!row.team.scripts?.length){manualTick=row.tick;run.moveToB();}
            run.step();rows.push(run.read());
        }
        const triggers=run.game.triggers.captureState();
        return {initial,rows,events:run.events.slice(),local:run.local.name,manualTick,triggerProof:{retiredTags:triggers.retired?.tags??[],pendingEvents:triggers.pendingEventCount},records:run.replay.actionRecords.map(r=>({tick:r.tick,type:r.actionType,bytes:Array.from(r.data)}))};
    }finally{run.dispose();}
}
