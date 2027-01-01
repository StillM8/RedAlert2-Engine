// Entirely authored conventional ground-carrier delivery. Timer action 7
// creates the ordinary team; no direct state/event/order injection.
import { startBranchingCampaign, campaignCatalog } from "./BranchingCampaign";
import { campaignLaunchToGameScreenParams } from "@/campaign/CampaignLaunch";
import { createCampaignLaunch } from "@/campaign/CampaignSession";
import { EventType } from "@/game/event/EventType";
import { GameStatus } from "@/game/Game";
import { Replay } from "@/network/gamestate/Replay";

export type TransportProgram = "board" | "recruit" | "recruit-lost" | "preloaded" | "foot" | "arg" | "tail" | "repeat" | "late" | "multi" | "no-fit" | "no-host" | "wait-full" | "wait-partial" | "wait-arg" | "wait-late" | "wait-without-board" | "wait-special" | "wait-too-many" | "wait-bad-size";
export type TransportScope = "stock" | "legacy" | "phobos" | "npatch" | "multiplayer";
export const goal = [24,23];
const ops=(...actions:[number,string|number][])=>[actions.length,...actions.flatMap(([id,p2])=>[id,0,p2,0,0,0,0,0])].join(",");
export function transportMission(program:TransportProgram, source:string) {
    const lines=["wait-full","wait-partial","wait-special","wait-too-many","wait-bad-size"].includes(program)?["14,0","43,0","3,2","8,2","20,0","39,8"]:
        program==="wait-arg"?["14,0","43,1","3,2","8,2","20,0","39,8"]:
        program==="wait-late"?["14,0","3,2","43,0","8,2","20,0","39,8"]:
        program==="wait-without-board"?["43,0","3,2","8,2","20,0","39,8"]:
        program==="foot"?["3,2","20,0","39,8"]:
        [...(program==="preloaded"?[]:[...(program==="late"?["3,2"]:[]),program==="arg"?"14,1":"14,0",
            ...(program==="repeat"?["14,0"]:[])]),
            "3,2","8,2","20,0",...(program==="tail"?["999,0"]:[]),"39,8"];
    const roster=program==="foot"||program==="no-host"?["1,MECHANIC"]:
        ["1,VAN",program==="multi"?"2,MECHANIC":"1,MECHANIC"];
    const recruited=program==="recruit"||program==="recruit-lost",lost=program==="recruit-lost";
    const mapSource=recruited?source
        .replace("[VariableNames]","2=Guard,MECHANIC,256,20,20,1,Guard,0,None,0,0,0,0\n[Units]\n0=Guard,VAN,256,19,19,64,Guard,"+(lost?"CARRIERLOSS":"None")+",0,-1,0,0,0,-1,None,None,None,0\n[VariableNames]"):source;
    return (lost?mapSource.replace("[Triggers]","CARRIERLOSS=0,Actual tagged carrier,LOSTCARRIER\n[Triggers]")
        .replace("[Events]","LOSTCARRIER=Guard,<none>,Destroy carrier before loading,0,1,1,1,0\n[Events]")
        .replace("[Actions]","LOSTCARRIER=1,13,0,2\n[Actions]")
        .replace(/^VICTORY=1,1,0,Lead,0,0,0,0,0$/m,match=>match+"\nLOSTCARRIER="+ops([32,0])):mapSource)
        .replace("PRIMARY=1,33,0,0", "PRIMARY=1,13,0,1")
        .replace(/^PRIMARY=5,.+$/m,"PRIMARY="+ops([29,1],[recruited?4:7,"CARGOTEAM"],[54,"ALTERNATE"],[54,"PRIMARY"]))
        .replace("99=19019\n[Houses]","99=19019\n2=23024\n[Houses]")
        .replace("7=BeaconArmed,0\n[Tags]","7=BeaconArmed,0\n8=Delivered,0\n[Tags]")
        + "\n[TeamTypes]\n0=CARGOTEAM\n[CARGOTEAM]\nName=Courier delivery\nHouse=Guard\nTaskForce=CARGOFORCE\nScript=CARGOSCRIPT\nWaypoint=0\n[TaskForces]\n0=CARGOFORCE\n[CARGOFORCE]\nName=Conventional courier\n"
        +roster.map((line,i)=>i+"="+line).join("\n")
        +"\n[ScriptTypes]\n0=CARGOSCRIPT\n[CARGOSCRIPT]\nName=Physical passenger delivery\n"
        +lines.map((line,i)=>i+"="+line).join("\n")
        +"\n[VAN]\nSpeedType=Wheel\nMovementZone=Normal\nROT=15\nPassengers="+(program==="wait-too-many"?3:["wait-partial","wait-bad-size"].includes(program)?2:1)+(program==="wait-special"?"\nPassengers.BySize=no":"")+"\nSizeLimit="+(program==="no-fit"?0:program==="wait-bad-size"?2:1)+"\nSize=2\n[MECHANIC]\nSize="+(program==="wait-bad-size"?2:1)+"\n[Clear]\nFoot=100%\nWheel=100%\nTrack=100%\n";
}
export function startTransportMission(program:TransportProgram,scope:TransportScope="stock",resume?:Replay,viewer=false) {
    const opts=resume?.gameOpts??campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts;
    if(scope==="legacy")delete opts.stockTeamObjectiveScripts;
    const run=startBranchingCampaign(resume,opts,1,s=>transportMission(program,s),
        scope==="phobos"?{edition:"0.4.0.2"}:scope==="npatch"?{edition:"none",npatchEdition:"extended-169"}:undefined,
        scope!=="multiplayer",viewer,true);
    const {game}=run;
    const recruited=program==="recruit"||program==="recruit-lost";
    const initial=new Set(game.world.getAllObjects().filter((o:any)=>!recruited||
        !(o.owner?.name==="Guard"&&["VAN","MECHANIC"].includes(o.name))).map(o=>o.id));
    const members=()=>[...new Map(game.getAllPlayers().flatMap(p=>p.getOwnedObjects(true))
        .filter((o:any)=>!initial.has(o.id)&&["VAN","MECHANIC"].includes(o.name)).map((o:any)=>[o.id,o])).values()]
        .sort((a:any,b:any)=>a.id-b.id) as any[];
    const events:object[]=[];
    const off=[
        game.events.subscribe(EventType.EnterTransport,(e:any)=>events.push({type:"enter",tick:game.currentTick,host:e.target.id})),
        game.events.subscribe(EventType.EnterObject,(e:any)=>events.push({type:"enterObject",tick:game.currentTick,host:e.target.id,rider:e.source.id})),
        game.events.subscribe(EventType.LeaveTransport,(e:any)=>events.push({type:"leave",tick:game.currentTick,host:e.target.id})),
        game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(!initial.has(e.target.id))events.push({type:"owner",tick:game.currentTick,id:e.target.id,to:e.target.owner.name});}),
        game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(!initial.has(e.target.id))events.push({type:"destroy",tick:game.currentTick,id:e.target.id});}),
    ];
    const read=()=>({tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),team:game.teamRuntime.captureState(),
        objective:game.triggers.getLocalVariable(8),ended:game.status===GameStatus.Ended,
        result:game.campaignResult?{victory:game.campaignResult.victory,scripted:game.campaignResult.scripted,next:game.campaignResult.nextScenario}:null,
        members:members().map(o=>({id:o.id,name:o.name,pos:[o.tile.rx,o.tile.ry],hp:o.healthTrait.getHitPoints(),owner:o.owner.name,
            spawned:o.isSpawned,inWorld:game.world.hasObjectId(o.id),limbo:!!o.limboData?.inTransport,
            tasks:o.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name),hold:o.transportTrait?.units.map((u:any)=>u.id)??[],
            load:o.transportTrait?.captureState().loadQueueUnitIds??[]})),events:events.map(e=>({...e}))});
    return {...run,members,read,events,dispose(){for(const f of off)f();run.dispose();}};
}
export type TransportMission=ReturnType<typeof startTransportMission>;
export function observeTransportMission(program:TransportProgram,scope:TransportScope="stock",limit=430){
    const run=startTransportMission(program,scope);
    try{
        const initial=run.read(),rows=[initial];
        while(!run.read().ended&&run.game.currentTick<limit){run.step();rows.push(run.read());}
        return {initial,rows,local:run.local.name,events:[...run.events],
            records:run.replay.actionRecords.map(r=>({tick:r.tick,action:r.actionType,owner:r.playerId,data:Array.from(r.data)}))};
    }finally{run.dispose();}
}
