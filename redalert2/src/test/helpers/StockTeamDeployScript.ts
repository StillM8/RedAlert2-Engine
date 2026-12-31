// Independently authored ordinary ground deployment and objective scenario.
// Timer-triggered team, actual player order path, real target and weapon events.
import {startBranchingCampaign,campaignCatalog} from "./BranchingCampaign";
import {campaignLaunchToGameScreenParams} from "@/campaign/CampaignLaunch";
import {createCampaignLaunch} from "@/campaign/CampaignSession";
import {IniFile} from "@/data/IniFile";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {GameStatus} from "@/game/Game";
import {Replay} from "@/network/gamestate/Replay";
export type DeployProgram="deploy"|"manual"|"plain"|"arg"|"tail"|"repeat"|"no-deployer"|"multi"|"malformed-force"|"area"|"morph"|"move-after"|"destroy";
export type DeployScope="stock"|"legacy"|"phobos"|"npatch"|"multiplayer";
export const deploymentGoal=[21,21];
const ops=(...actions:[number,string|number][])=>[actions.length,...actions.flatMap(([id,p2])=>[id,0,p2,0,0,0,0,0])].join(",");
export function deployMission(program:DeployProgram,source:string){
    const lines=["3,2",...(program==="manual"||program==="plain"?[]:[program==="arg"?"9,1":"9,0"]),
        ...(program==="repeat"?["9,0"]:[]),...(program==="tail"?["999,0"]:[]),...(program==="move-after"?["3,0"]:[]),"39,8"];
    const map = program === "destroy" ? source
        .replace("[VariableNames]", "2=Lead,SENTRY,256,19,19,1,Guard,0,ACTORTAG,0,0,0,0\n[VariableNames]")
        .replace("[Triggers]", "ACTORTAG=0,Actual infantry,ACTORLOSS\n[Triggers]")
        .replace("[Events]", "ACTORLOSS=Lead,<none>,Destroy moving member,0,1,1,1,0\n[Events]")
        .replace("[Actions]", "ACTORLOSS=1,13,0,2\n[Actions]")
        .replace(/^VICTORY=1,1,0,Lead,0,0,0,0,0$/m,m=>m+"\nACTORLOSS="+ops([32,0])) : source;
    return map.replace("PRIMARY=1,33,0,0","PRIMARY=1,13,0,1")
        .replace(/^PRIMARY=5,.+$/m,"PRIMARY="+ops([29,1],[program==="destroy"?4:7,"DEPLOYTEAM"],[54,"ALTERNATE"],[54,"PRIMARY"]))
        .replace("99=19019\n[Houses]","99=19019\n2=21021\n[Houses]")
        .replace("0=Guard,DEPOT,256,22,22,0,None","0=Guard,DEPOT,256,24,23,0,TARGETTAG")
        .replace("7=BeaconArmed,0\n[Tags]","7=BeaconArmed,0\n8=PositionalObjective,0\n9=ActualTargetLoss,0\n[Tags]")
        .replace("[Triggers]","TARGETTAG=0,Actual target building,TARGETLOST\n[Triggers]")
        .replace("[Events]","TARGETLOST=Guard,<none>,Target actually destroyed,0,1,1,1,0\n[Events]")
        .replace("VICTORY=1,36,0,8","VICTORY=2,36,0,8,36,0,9\nTARGETLOST=1,7,0,0")
        .replace(/^VICTORY=1,1,0,Lead,0,0,0,0,0$/m,m=>m+"\nTARGETLOST="+ops([56,9]))
        +"\n[TeamTypes]\n0=DEPLOYTEAM\n[DEPLOYTEAM]\nName=Stationary defensive infantry\nHouse=Lead\nTaskForce=DEPLOYFORCE\nScript=DEPLOYSCRIPT\nWaypoint=0\n[TaskForces]\n0=DEPLOYFORCE\n[DEPLOYFORCE]\n0="+(program==="multi"?2:1)+",SENTRY\n"+(program==="malformed-force"?"1=bad,SENTRY\n":"")+"[ScriptTypes]\n0=DEPLOYSCRIPT\n[DEPLOYSCRIPT]\nName=Move and assume deployment stance\n"
        +lines.map((line,i)=>i+"="+line).join("\n");
}
export function deployRules(program:DeployProgram){
 return new IniFile(`[InfantryTypes]
1=SENTRY
[SENTRY]
Strength=60
Armor=none
Cost=100
TechLevel=1
Owner=Indigo,Ochre
Speed=6
Sight=8
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
SpeedType=Foot
Deployer=${program==="no-deployer"?"no":"yes"}
DeployFire=yes
${program==="morph"?"DeploysInto=DEPOT":""}
DeployFireWeapon=1
Primary=WalkProbe
Secondary=FortifiedProbe
CanPassiveAquire=no
CanRetaliate=no
[WalkProbe]
Damage=1
Range=1
ROF=15
Speed=100
Warhead=NOHIT
Projectile=Quick
[FortifiedProbe]
Damage=11
Range=5
ROF=15
Burst=1
Speed=100
Warhead=DAMAGE
${program==="area"?"AreaFire=yes":""}
Projectile=Quick
[Quick]
Inviso=yes
AG=yes
[Warheads]
7=NOHIT
[NOHIT]
Verses=0%,0%,0%,0%,0%,0%,0%,0%,0%,0%,0%
[DEPOT]
Strength=33
ThreatPosed=25
[Clear]
Foot=100%
Track=100%
Wheel=100%
`);
}
export function startDeployMission(program:DeployProgram,scope:DeployScope="stock",resume?:Replay,viewer=false){
    const opts={...(resume?.gameOpts??campaignLaunchToGameScreenParams(createCampaignLaunch(campaignCatalog.campaigns[0],{difficulty:"hard"})!).gameOpts)};
    if(scope==="legacy")delete opts.stockTeamObjectiveScripts;
    const run=startBranchingCampaign(resume,opts,1,s=>deployMission(program,s),
        {edition:scope==="phobos"?"0.4.0.2":"none",npatchEdition:scope==="npatch"?"extended-169":"none",
            rulesOverlay:deployRules(program),artOverlay:new IniFile("[SENTRY]\n")},
        scope!=="multiplayer",viewer,true);
    const {game}=run,target=game.world.getAllObjects().find(o=>o.name==="DEPOT") as any;
    const member=()=>game.world.getAllObjects().find((o:any)=>o.name==="SENTRY") as any;
    const events:any[]=[];
    const off=[
        game.events.subscribe(EventType.UnitDeployUndeploy,(e:any)=>{if(e.unit===member())events.push({type:"deploy",tick:game.currentTick,id:e.unit.id,kind:e.deployType,stance:e.unit.stance})}),
        game.events.subscribe(EventType.WeaponFire,(e:any)=>{const actor=member();if(actor&&e.gameObject===actor)events.push({type:"fire",tick:game.currentTick,id:actor.id,weapon:e.weapon.rules.name,secondary:e.weapon===actor.secondaryWeapon,deployed:actor.deployerTrait?.isDeployed()===true})}),
        game.events.subscribe(EventType.InflictDamage,(e:any)=>{const actor=member();if(actor&&e.target===target&&e.attacker?.obj===actor)
            events.push({type:"hit",tick:game.currentTick,id:actor.id,target:target.id,weapon:e.attacker.weapon?.rules.name,secondary:e.attacker.weapon===actor.secondaryWeapon,
                damage:e.damageHitPoints,hp:target.healthTrait.getHitPoints()})}),
        game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===target||e.target.name==="SENTRY")events.push({type:"destroy",tick:game.currentTick,id:e.target.id,source:e.attackerInfo?.obj?.id??null})}),
    ];
    const read=()=>{const actor=member();return {tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),team:game.teamRuntime.captureState(),
        actor:actor?{id:actor.id,hp:actor.healthTrait.getHitPoints(),pos:[actor.tile.rx,actor.tile.ry],owner:actor.owner.name,
            stance:actor.stance,deployed:actor.deployerTrait?.isDeployed()??false,hasDeployer:!!actor.deployerTrait,
            defaultWeapon:actor.attackTrait?.selectDefaultWeapon(actor)?.rules.name??null,idle:actor.unitOrderTrait.isIdle(),
            tasks:actor.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name)}:null,
        target:{id:target.id,hp:target.healthTrait.getHitPoints(),destroyed:target.isDestroyed,inWorld:game.world.hasObjectId(target.id)},
        flag:game.triggers.getLocalVariable(8),loss:game.triggers.getLocalVariable(9),ended:game.status===GameStatus.Ended,
        result:game.campaignResult?{victory:game.campaignResult.victory,scripted:game.campaignResult.scripted,next:game.campaignResult.nextScenario}:null,
        events:events.map(e=>({...e}))};};
    return {...run,target,member,read,events,
        deploy(){const a=member();if(!a||a.owner!==run.local||!a.unitOrderTrait.isIdle())throw Error("Not a ready actual local deployer");run.actions.orderUnits([a.id],OrderType.DeploySelected);},
        attack(){const a=member();if(!a||a.owner!==run.local||!a.deployerTrait?.isDeployed()||target.isDestroyed||game.areFriendly(a,target))throw Error("Cannot issue real post-deploy hostile target order");
            run.actions.orderUnits([a.id],OrderType.Attack,target.id);},
        dispose(){for(const f of off)f();run.dispose();}};
}
export type DeployMission=ReturnType<typeof startDeployMission>;
export function observeDeployMission(program:DeployProgram,scope:DeployScope="stock",limit=430){
 const run=startDeployMission(program,scope);
 try{
    const initial=run.read(),rows=[initial];
    let manualOrderTick:number|null=null,attackOrderTick:number|null=null;
    while(run.game.currentTick<limit&&!run.read().ended){
        const row=run.read();
        if(program==="manual"&&manualOrderTick===null&&row.actor?.idle&&row.flag&&row.actor.pos.join(",")===deploymentGoal.join(",")){
            manualOrderTick=row.tick;run.deploy();
        }
        if((program==="manual"||program==="deploy")&&attackOrderTick===null&&row.actor?.deployed&&row.actor.idle){
            attackOrderTick=row.tick;run.attack();
        }
        run.step();rows.push(run.read());
    }
    return {initial,rows,events:[...run.events],manualOrderTick,attackOrderTick,local:run.local.name,
        records:run.replay.actionRecords.map(r=>({tick:r.tick,type:r.actionType,bytes:Array.from(r.data)}))};
 }finally{run.dispose();}
}
