// Independently authored mission for the ordinary timed-guard slice;
// real trigger/team/actor, cell event, ordinary actions and replay recorder.
import { startBranchingCampaign, campaignCatalog } from "./BranchingCampaign";
import { campaignLaunchToGameScreenParams } from "@/campaign/CampaignLaunch";
import { createCampaignLaunch } from "@/campaign/CampaignSession";
import { IniFile } from "@/data/IniFile";
import { EventType } from "@/game/event/EventType";
import { GameStatus } from "@/game/Game";
import { OrderType } from "@/game/order/OrderType";
import { Replay } from "@/network/gamestate/Replay";

export const A=[21,20], B=[24,21], C=[24,24];
export const samePoint=(a:number[]|null|undefined,b:number[])=>!!a&&a.length===2&&a[0]===b[0]&&a[1]===b[1];
export type GuardScope="stock"|"legacy"|"phobos"|"npatch"|"multiplayer";
export type GuardVariant="timed"|"plain"|"zero"|"negative"|"too-long"|"huge"|"repeat"|"tail"|"sparse"|"alias"|"multi"|"vehicle"|"area"|"near-threat"|"plain-threat"|"reinforcement"|"unarmed"|"destroy"|"same-waypoint"|"missing-waypoint";
const ops=(...actions:[number,string|number][])=>[actions.length,...actions.flatMap(([id,param])=>[id,0,param,0,0,0,0,0])].join(",");
const coord=(point:number[])=>point[1]*1000+point[0];

export function guardMission(variant:GuardVariant,duration:number,source:string){
    const tagged=variant==="destroy";
    const wait=variant==="zero"?0:variant==="negative"?-1:variant==="too-long"?121:variant==="huge"?2147483647:duration;
    const program=variant==="plain-threat"?["3,2"]:["3,2",...(variant==="plain"?[]:[`5,${wait}`]),...(variant==="repeat"?["5,1"]:[]),
      variant==="same-waypoint"?"3,2":variant==="missing-waypoint"?"3,9999":"3,3",...(variant==="tail"?["999,0"]:[])];
    const keys=program.map((line,index)=>(variant==="sparse"&&index>=1?index+1:index)+"="+line);
    if(variant==="alias")keys.splice(2,0,"01=5,2");
    // Native guard scope needs an ordinary Guard actor. Existing action7
    // reinforcement assigns AreaGuard and a spawn anchor to human units;
    // therefore use a naturally map-spawned member and actual action4
    // recruitment, not a test-side reset of either guard field.
    const unit=variant==="reinforcement"?"":variant==="vehicle"?"[Units]\n0=Lead,VAN,256,19,19,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0\n":
        "2=Lead,SENTINEL,256,19,19,1,Guard,0,"+(tagged?"ACTORTAG":"None")+",0,0,0,0\n"+
        (variant==="multi"?"3=Lead,SENTINEL,256,19,20,1,Guard,0,None,0,0,0,0\n":"");
    // Remove the inherited beacon couriers, so the actual ordinary team
    // has one real eligible player infantry rather than fallback enrollment
    // of unrelated mechanics on an unsupported script.
    let map=source.replace(/^0=Lead,MECHANIC,256,20,22,1,Guard,0,PRIMARYTAG,0,0,0,0\n1=Lead,MECHANIC,256,20,21,1,Guard,0,ALTTAG,0,0,0,0\n/m,"")
        .replace("[VariableNames]",unit+"[VariableNames]");
    if(tagged)map=map
        .replace("[Triggers]","ACTORTAG=0,Actor actually destroyed by mission,ACTORLOSS\n[Triggers]")
        .replace("[Events]","ACTORLOSS=Lead,<none>,Timed destruction of actual member,0,1,1,1,0\n[Events]")
        .replace("[Actions]","ACTORLOSS=1,13,0,5\n[Actions]")
        .replace(/^VICTORY=1,1,0,Lead,0,0,0,0,0$/m,m=>m+"\nACTORLOSS="+ops([32,0]));
    // Both objective events are real EnteredBy cell tags; the B trigger is
    // disabled until A. The timer has no authority to set the victory flag.
    return map.replace("PRIMARY=1,33,0,0","PRIMARY=1,13,0,1")
        .replace(/^PRIMARY=5,.+$/m,"PRIMARY="+ops([29,1],[variant==="reinforcement"?7:4,"GUARDTEAM"],[54,"ALTERNATE"],[54,"PRIMARY"]))
        .replace("99=19019\n[Houses]",`99=19019\n2=${coord(A)}\n3=${coord(B)}\n[Houses]`)
        .replace("0=Guard,DEPOT,256,22,22,0,None",`0=Guard,DEPOT,256,${variant==="near-threat"||variant==="plain-threat"?"22,20":"26,26"},0,None`)
        .replace("7=BeaconArmed,0\n[Tags]","7=RealGuardCellReached,0\n8=RealExitCellReached,0\n[Tags]")
        .replace("[Triggers]","TAGA=0,Real guard cell,REACHA\nTAGB=0,Real exit cell,REACHB\n[Triggers]")
        .replace("[Events]","REACHA=Lead,<none>,Arrive at A,0,1,1,1,0\nREACHB=Lead,<none>,Arrive at B after A,1,1,1,1,0\n[Events]")
        .replace("[Actions]","REACHA=1,1,0,Lead\nREACHB=1,1,0,Lead\n[Actions]")
        .replace(/^VICTORY=1,1,0,Lead,0,0,0,0,0$/m,m=>m+"\nREACHA="+ops([56,7],[53,"REACHB"])+"\nREACHB="+ops([56,8]))
        +`\n[CellTags]\n${coord(A)}=TAGA\n${coord(B)}=TAGB\n[TeamTypes]\n0=GUARDTEAM\n[GUARDTEAM]\nName=Guard then march\nHouse=Lead\nTaskForce=GUARDFORCE\nScript=GUARDSCRIPT\nWaypoint=0\n[TaskForces]\n0=GUARDFORCE\n[GUARDFORCE]\n0=${variant==="multi"?2:1},${variant==="vehicle"?"VAN":"SENTINEL"}\n[ScriptTypes]\n0=GUARDSCRIPT\n[GUARDSCRIPT]\nName=Move, guard, move\n${keys.join("\n")}\n`;
}

export function guardRules(variant:GuardVariant){
    return new IniFile(`[InfantryTypes]
1=SENTINEL
[SENTINEL]
Strength=60
Armor=none
Cost=100
TechLevel=1
Owner=Indigo,Ochre
Speed=6
Sight=3
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
SpeedType=Foot
DefaultToGuardArea=${variant==="area"?"yes":"no"}
${variant==="unarmed"?"":"Primary=HoldProbe"}
CanPassiveAquire=yes
CanRetaliate=yes
[HoldProbe]
Damage=1
Range=2
ROF=15
Speed=100
Warhead=DAMAGE
Projectile=Quick
[Quick]
Inviso=yes
AG=yes
[DEPOT]
Strength=200
ThreatPosed=25
[VAN]
SpeedType=Wheel
MovementZone=Normal
ROT=15
[Clear]
Foot=100%
Wheel=100%
Track=100%
`);
}

export function startGuardMission(duration=2,variant:GuardVariant="timed",scope:GuardScope="stock",resume?:Replay,viewer=false){
    const opts={...(resume?.gameOpts??campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts)};
    if(scope==="legacy")delete opts.stockTeamObjectiveScripts;
    const run=startBranchingCampaign(resume,opts,1,source=>guardMission(variant,duration,source),
        {edition:scope==="phobos"?"0.4.0.2":"none",npatchEdition:scope==="npatch"?"extended-169":"none",
         rulesOverlay:guardRules(variant),artOverlay:new IniFile("[SENTINEL]\n")},scope!=="multiplayer",viewer,true);
    const {game}=run,kind=variant==="vehicle"?"VAN":"SENTINEL";
    const members=()=>game.world.getAllObjects().filter((o:any)=>o.name===kind).sort((a:any,b:any)=>a.id-b.id) as any[];
    const events:any[]=[];
    const off=[
        game.events.subscribe(EventType.EnterTile,(e:any)=>{if(e.source.name===kind)events.push({type:"tile",tick:game.currentTick,id:e.source.id,point:[e.target.rx,e.target.ry],owner:e.source.owner.name});}),
        game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject.name===kind)events.push({type:"fire",tick:game.currentTick,id:e.gameObject.id,weapon:e.weapon.rules.name});}),
        game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target.name===kind)events.push({type:"destroy",tick:game.currentTick,id:e.target.id});})
    ];
    const read=()=>({tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),team:game.teamRuntime.captureState(),
        actors:members().map(o=>({id:o.id,hp:o.healthTrait.getHitPoints(),owner:o.owner.name,point:[o.tile.rx,o.tile.ry],
            idle:o.unitOrderTrait.isIdle(),tasks:o.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name),
            defaultArea:!!o.defaultToGuardArea,guardMode:!!o.guardMode,guardAnchor:o.guardArea?[o.guardArea.tile.rx,o.guardArea.tile.ry]:null,
            ordinaryGuard:!o.defaultToGuardArea&&!o.guardMode&&!o.guardArea,weapon:o.primaryWeapon?.rules.name??null})),
        armed:game.triggers.getLocalVariable(7),arrived:game.triggers.getLocalVariable(8),ended:game.status===GameStatus.Ended,
        result:game.campaignResult?{victory:game.campaignResult.victory,scripted:game.campaignResult.scripted,next:game.campaignResult.nextScenario}:null});
    return {...run,members,events,read,
        moveElsewhere(){const a=members()[0];if(!a||a.owner!==run.local||!a.unitOrderTrait.isIdle()||!samePoint([a.tile.rx,a.tile.ry],A))throw Error("No real settled local guard");run.actions.orderUnits([a.id],OrderType.Move,C[0],C[1]);},
        dispose(){for(const f of off)f();run.dispose();}};
}
export type GuardMission=ReturnType<typeof startGuardMission>;
export function observeGuardMission(duration=2,variant:GuardVariant="timed",scope:GuardScope="stock",limit=350){
    const run=startGuardMission(duration,variant,scope);try{
        for(const [index,p] of [A,B].entries()){const tile=run.game.map.getTileAtWaypoint(index+2);if(!tile||!samePoint([tile.rx,tile.ry],p)||!run.game.map.isWithinBounds(tile))throw Error("Invalid authored waypoint "+index);}
        const rows=[run.read()];while(run.game.currentTick<limit&&!run.read().ended){run.step();rows.push(run.read());}
        return {rows,events:[...run.events],local:run.local.name,
            records:run.replay.actionRecords.map(r=>({tick:r.tick,type:r.actionType,bytes:Array.from(r.data)}))};
    }finally{run.dispose();}
}
