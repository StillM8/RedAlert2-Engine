import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export interface MindBuildingOptions{
 edition?:NpatchEdition;
 immunity?:boolean|"omitted";
 permanent?:boolean;
 mode?:"capture"|"damage"|"release"|"acquire-only"|"reuse";
 checkpoint?:{at:"acquired"|"captured";trace:number[];bind:(context:any)=>void};
}
export function runEngineerMindBuilding({edition="extended-169",immunity=false,permanent=false,mode="capture",checkpoint}:MindBuildingOptions={}){
 const cfg=rules.clone(),graphics=art.clone();
 cfg.mergeWith(new IniFile(`[General]
EngineerCaptureLevel=${mode==="damage"?"50%":"100%"}
EngineerDamage=25%
[BuildingTypes]
1=WORKS
[WORKS]
Strength=200
Armor=steel
Capturable=yes
Owner=Indigo,Ochre
Power=100
${immunity==="omitted"?"":"ImmuneToPsionics="+(immunity?"yes":"no")}
[InfantryTypes]
1=BEAMER
2=SUBJECT
[BEAMER]
Strength=50
Armor=none
Sight=10
Speed=5
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Primary=ControlPulse
CanPassiveAquire=no
CanRetaliate=no
[SUBJECT]
Strength=50
Armor=none
Sight=3
Speed=5
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
CanPassiveAquire=no
[ControlPulse]
Range=10
ROF=20
Damage=1
Speed=100
Projectile=Instant
Warhead=ControlWH
[ControlWH]
MindControl=yes
MindControl.Permanent=${permanent?"yes":"no"}
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[Instant]
Inviso=yes
AG=yes
[VAN]
Strength=150
Armor=steel
ROT=15
Turret=yes
Sight=15
Primary=BenchShot
CanPassiveAquire=no
CanRetaliate=no
[BenchShot]
Range=12
ROF=5
Damage=100
Speed=100
Projectile=Instant
Warhead=DAMAGE
[Clear]
Track=100%
Wheel=100%`));
 graphics.mergeWith(new IniFile("[WORKS]\nFoundation=1x1\n[BEAMER]\n[SUBJECT]"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored engineer mind link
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
1=27024
2=24019
[Structures]
0=Blue,DEPOT,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0
2=Azure,DEPOT,256,24,19,0,None,0,0,1,Guard,0,0,0,0,0
3=Azure,WORKS,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Amber,BEAMER,256,26,22,1,Guard,0,None,0,0,0,0,0
1=Blue,MECHANIC,256,22,23,1,Guard,0,None,0,0,0,0,0
2=Azure,SUBJECT,256,26,20,1,Guard,0,None,0,0,0,0,0
[Units]
0=Blue,VAN,256,21,21,0,Guard,None,0,0,0,0,0,0`);
 const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,true);
 const amber=game.getPlayerByName("Amber"),azure=game.getPlayerByName("Azure");
 const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
 const remoteTurns=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remoteTurns.init();
 const remoteApi=new ActionsApi(game as any,factory,queue,amber);
 const objects=game.world.getAllObjects() as any[];
 const controller=objects.find(o=>o.name==="BEAMER"),work=objects.find(o=>o.name==="WORKS"),
 engineer=objects.find(o=>o.name==="MECHANIC"),gun=objects.find(o=>o.name==="VAN"&&o.owner===blue&&o.tile.rx===21),subject=objects.find(o=>o.name==="SUBJECT");
 if(!controller||!work||!engineer||!gun||!subject)throw Error("Missing authored mind building fixture");
 let active=turns;
 const events:any[]=[],shots:any[]=[];
 game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(e.target===work||e.target===subject)events.push({kind:"owner",id:e.target.id,from:e.prevOwner.playerListIndex,to:e.target.owner.playerListIndex,tick:game.currentTick})});
 game.events.subscribe(EventType.BuildingCapture,(e:any)=>{if(e.target===work)events.push({kind:"capture",id:work.id,from:e.oldOwner.playerListIndex,to:work.owner.playerListIndex,tick:game.currentTick})});
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===controller||e.gameObject===gun)shots.push({id:e.gameObject.id,weapon:e.weapon.name,tick:game.currentTick})});
 game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===controller)events.push({kind:"destroy",id:controller.id,killer:e.attackerInfo?.obj?.id??null,tick:game.currentTick});});
 const obj=(o:any)=>({id:o.id,owner:o.owner.playerListIndex,hp:o.healthTrait.getHitPoints(),linked:o.mindControllableTrait?.getController()?.id??null,
    original:o.mindControllableTrait?.getOriginalOwner()?.playerListIndex??null,permanent:o.mindControllableTrait?.isPermanent()??false,present:game.world.hasObjectId(o.id)});
 const read=()=>({tick:game.currentTick,hash:game.getHash(),work:obj(work),subject:obj(subject),controller:obj(controller),
    roster:controller.mindControllerTrait?.getTargets().map(o=>o.id)??[],capacity:controller.mindControllerTrait?.isAtCapacity()??false,
    captureCount:blue.buildingsCaptured,engineerPresent:game.world.hasObjectId(engineer.id),gun:gun.id,
    power:[blue,amber,azure].map(p=>p.powerTrait.power),events:events.slice(),shots:shots.slice()});
 let tracing=false;
 const tick=()=>{active.doGameTurn(game.currentTick*active.getTurnMillis());if(tracing)checkpoint!.trace.push(game.getHash());};
 const bind=(stage:"acquired"|"captured")=>{if(checkpoint?.at===stage){
    checkpoint.bind({game,work,controller,blue});tracing=true;
 }};
 const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
 const until=(p:()=>boolean,label:string,n=200)=>{for(let i=0;i<n&&!p();i++)tick();if(!p())throw Error(label+" "+JSON.stringify(read()));};
 try{
    step(5);const initial=read();active=remoteTurns;
    remoteApi.orderUnits([controller.id],OrderType.Attack,work.id);
    // Wait for a real emitted shot plus enough time for impact, even if
    // admission rejects the building. Then stop additional targeting.
    if(immunity!==true)until(()=>shots.length>0,"Control weapon did not fire");
    step(15);remoteApi.orderUnits([controller.id],OrderType.Stop);step(5);
    const acquired=read();bind("acquired");
    if(mode==="acquire-only"||work.owner!==amber)return {initial,acquired};
    if(mode!=="release"){
        active=turns;actions.orderUnits([engineer.id],OrderType.Capture,work.id);
        until(()=>!game.world.hasObjectId(engineer.id),"Engineer did not enter");
        step(5);
    }
    const captured=read();bind("captured");
    let reused:any;
    if(mode==="reuse"){
        active=remoteTurns;remoteApi.orderUnits([controller.id],OrderType.Attack,subject.id);
        until(()=>subject.owner===amber,"Controller could not acquire next ordinary subject");
        remoteApi.orderUnits([controller.id],OrderType.Stop);step(5);reused=read();
    }
    active=turns;actions.orderUnits([gun.id],OrderType.Attack,controller.id);
    until(()=>controller.isDestroyed,"Controller was not destroyed");
    step(20);
    return {initial,acquired,captured,reused,final:read()};
 }finally{turns.dispose();remoteTurns.dispose();game.dispose();}
}

/** Fresh independent instances recreate the actual linked (or captured)
 * roster, then a strict world/extension checkpoint restores dislocated state. */
export function rebindEngineerMindBuilding(at:"acquired"|"captured"){
 const capture=(g:any)=>JSON.parse(JSON.stringify({world:captureWorldState(g),extension:captureExtensionState(g)}));
 let save:any,hash=0,displaced=false,restored=false,snapshotExact=false;
 const left:number[]=[],right:number[]=[];
 const source=runEngineerMindBuilding({checkpoint:{at,trace:left,bind:({game})=>{save=capture(game);hash=game.getHash();}}});
 const rebound=runEngineerMindBuilding({checkpoint:{at,trace:right,bind:({game,work,blue})=>{
    if(at==="acquired")work.mindControllableTrait.makePermanent(false);
    else blue.credits+=19;
    displaced=game.getHash()!==hash;
    restoreWorldState(game,save.world,{strict:true,unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
    restoreExtensionState(game,save.extension,{strict:true,superWeaponWorld:game});
    restored=game.getHash()===hash;snapshotExact=JSON.stringify(capture(game))===JSON.stringify(save);
 }}});
 return {source,rebound,displaced,restored,snapshotExact,left,right};
}
