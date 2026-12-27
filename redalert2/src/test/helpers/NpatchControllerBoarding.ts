import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
import {EnterTransportOrder} from "@/game/order/EnterTransportOrder";
import {PointerType} from "@/engine/type/PointerType";
import {EventType} from "@/game/event/EventType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export interface ControllerBoardingOptions{
 edition?:NpatchEdition;
 acquire?:boolean;
 survivor?:boolean;
 open?:boolean;
 victimDeath?:boolean;
 checkpoint?:{trace:number[];bind:(game:any,controller:any,subject:any)=>void};
}
export function runControllerBoarding({edition="extended-169",acquire=true,survivor=false,open=true,victimDeath=false,checkpoint}:ControllerBoardingOptions={}){
 const cfg=rules.clone(),graphics=art.clone();
 cfg.mergeWith(new IniFile(`[VAN]
Strength=150
Armor=steel
Speed=6
ROT=15
Sight=8
Passengers=2
SizeLimit=2
OpenTopped=${open?"yes":"no"}
Survivor.PassengerChance=${survivor?"100%":"0%"}
CanPassiveAquire=no
CanRetaliate=no
[InfantryTypes]
1=BEAMER
2=SUBJECT
[BEAMER]
Strength=50
Armor=none
Sight=10
Speed=6
Size=1
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Primary=ControlPulse
CanPassiveAquire=no
CanRetaliate=no
[SUBJECT]
Strength=60
Armor=none
Sight=3
Speed=6
Size=1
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
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[Instant]
Inviso=yes
AG=yes
[VehicleTypes]
1=SHOOTER
[SHOOTER]
Strength=150
Armor=steel
Owner=Indigo,Ochre
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
ROT=15
Turret=yes
Sight=14
Primary=BenchShot
CanPassiveAquire=no
CanRetaliate=no
[BenchShot]
Range=12
ROF=20
Damage=500
Speed=100
Projectile=Instant
Warhead=DAMAGE
[Clear]
Track=100%
Wheel=100%`));
 graphics.mergeWith(new IniFile("[BEAMER]\n[SUBJECT]\n[SHOOTER]\nVoxel=yes"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored mind controller transport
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
[Structures]
0=Blue,DEPOT,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,BEAMER,256,22,23,1,Guard,0,None,0,0,0,0,0
1=Amber,SUBJECT,256,25,22,1,Guard,0,None,0,0,0,0,0
[Units]
0=Blue,VAN,256,22,21,0,Guard,None,0,0,0,0,0,0
1=Amber,SHOOTER,256,27,22,0,Guard,None,0,0,0,0,0,0
2=Blue,VAN,256,19,24,0,Guard,None,0,0,0,0,0,0`);
 const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
 const amber=game.getPlayerByName("Amber");
 const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
 const remoteTurns=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remoteTurns.init();
 const remoteApi=new ActionsApi(game as any,factory,queue,amber);
 let active=turns;
 const objects=game.world.getAllObjects() as any[],controller=objects.find(o=>o.name==="BEAMER"),
 subject=objects.find(o=>o.name==="SUBJECT"),gun=objects.find(o=>o.name==="SHOOTER"),
 host=objects.find(o=>o.name==="VAN"&&o.owner===blue&&o.tile.rx===22);
 if(!controller||!subject||!gun||!host)throw Error("Missing authored boarding graph");
 const events:any[]=[],shots:any[]=[];
 game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(e.target===subject)events.push({kind:"owner",id:subject.id,from:e.prevOwner.playerListIndex,to:subject.owner.playerListIndex,tick:game.currentTick});});
 game.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.target===host)events.push({kind:"enter",id:e.source.id,tick:game.currentTick});});
 game.events.subscribe(EventType.LeaveTransport,(e:any)=>{if(e.target===host)events.push({kind:"leave",tick:game.currentTick});});
 game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===host||e.target===controller||e.target===subject)events.push({kind:"destroy",id:e.target.id,killer:e.attackerInfo?.obj?.id??null,tick:game.currentTick});});
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===controller||e.gameObject===gun||e.gameObject===host)shots.push({id:e.gameObject.id,weapon:e.weapon.name,tick:game.currentTick});});
 const unit=(u:any)=>({id:u.id,owner:u.owner.playerListIndex,hp:u.healthTrait.getHitPoints(),spawned:u.isSpawned,dead:u.isDestroyed,
  limbo:!!u.limboData?.inTransport,linked:u.mindControllableTrait?.getController()?.id??null,original:u.mindControllableTrait?.getOriginalOwner()?.playerListIndex??null});
 const read=()=>({tick:game.currentTick,hash:game.getHash(),controller:unit(controller),subject:unit(subject),host:unit(host),
    roster:controller.mindControllerTrait?.getTargets().map(o=>o.id)??[],cargo:host.transportTrait?.units.map(o=>o.id)??[],
    queue:host.transportTrait?.captureState().loadQueueUnitIds??[],hostWeapon:host.primaryWeapon?.name??null,armedPassengers:host.openToppedTrait?.getArmedPassengerCount()??0,gun:gun.id,events:events.slice(),shots:shots.slice()});
 const pointer=(u:any)=>new EnterTransportOrder(game).set(u,game.createTarget(host,host.tile)).getPointerType(false)===PointerType.Occupy;
 let tracing=false;
 const tick=()=>{active.doGameTurn(game.currentTick*active.getTurnMillis());if(tracing)checkpoint!.trace.push(game.getHash());};
 const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
 const until=(p:()=>boolean,label:string,n=250)=>{for(let i=0;i<n&&!p();i++)tick();if(!p())throw Error(label+" "+JSON.stringify(read()));};
 try{
  step(5);const initial=read();
  if(acquire){
    actions.orderUnits([controller.id],OrderType.Attack,subject.id);until(()=>subject.owner===blue,"Actual control shot failed");
    actions.orderUnits([controller.id],OrderType.Stop);step(5);
  }
  const acquired=read(),controlledCursor=acquire?pointer(subject):null;
  if(acquire){
     actions.orderUnits([subject.id],OrderType.EnterTransport,host.id);step(30);
  }
  const victimAttempt=read(),cursor=pointer(controller);
  actions.orderUnits([controller.id],OrderType.EnterTransport,host.id);
  for(let i=0;i<160&&!host.transportTrait.units.includes(controller);i++)tick();
  step(5);const first=read();
  if(!host.transportTrait.units.includes(controller))return {initial,acquired,victimAttempt,controlledCursor,cursor,first};
  if(checkpoint){checkpoint.bind(game,controller,subject);tracing=true;}
  let victimKilled:any;
  if(victimDeath){
    active=remoteTurns;remoteApi.orderUnits([gun.id],OrderType.Attack,subject.id);
    until(()=>subject.isDestroyed,"Controlled victim not destroyed");
    step(5);victimKilled=read();active=turns;
  }
  actions.orderUnits([host.id],OrderType.DeploySelected);
  until(()=>controller.isSpawned,"Controller did not unload");step(10);const unloaded=read();
  const reboardCursor=pointer(controller);actions.orderUnits([controller.id],OrderType.EnterTransport,host.id);
  until(()=>host.transportTrait.units.includes(controller),"Controller did not reboard");step(5);const reboarded=read();
  active=remoteTurns;remoteApi.orderUnits([gun.id],OrderType.Attack,host.id);
  until(()=>host.isDestroyed,"Carrier not destroyed");step(10);const carrierKilled=read();
  if(survivor&&!controller.isDestroyed){
     until(()=>controller.isSpawned,"Cargo survivor not spawned");
     remoteApi.orderUnits([gun.id],OrderType.Attack,controller.id);
     until(()=>controller.isDestroyed,"Surviving controller not killed");
  }
  step(15);const final=read();
  return {initial,acquired,victimAttempt,controlledCursor,cursor,first,victimKilled,unloaded,reboardCursor,reboarded,carrierKilled,final};
 }finally{turns.dispose();remoteTurns.dispose();game.dispose();}
}

/** Recreate the actual held graph, then displace both reciprocal links
 * before restoring through strict world and extension state. */
export function rebindControllerBoarding(){
 const capture=(g:any)=>JSON.parse(JSON.stringify({world:captureWorldState(g),extension:captureExtensionState(g)}));
 let save:any,hash=0,displaced=false,restored=false,snapshotExact=false;
 const rejected:string[]=[];
 const left:number[]=[],right:number[]=[];
 const source=runControllerBoarding({checkpoint:{trace:left,bind:game=>{save=capture(game);hash=game.getHash();}}});
 const rebound=runControllerBoarding({checkpoint:{trace:right,bind:(game,controller,subject)=>{
    const mark=save.extension.mindControllerStates.find((e:any)=>e.objectId===controller.id);
    const victim=save.extension.mindControlStates.find((e:any)=>e.objectId===subject.id);
    const host=game.world.getObjectById(mark.heldTransportId);
    const spare=game.world.getAllObjects().find((o:any)=>o.name==="VAN"&&o!==host&&o.owner===host.owner);
    if(!spare||!victim)throw Error("Missing checkpoint carrier control");
    const refuse=(label:string,extension:any)=>{
        const before=game.getHash();
        let failed=false;try{restoreExtensionState(game,extension,{strict:true,superWeaponWorld:game});}catch{failed=true;}
        if(!failed||game.getHash()!==before)throw Error("Invalid held identity accepted or mutated graph: "+label);
        rejected.push(label);
    };
    const edit=(label:string,change:(e:any)=>void)=>{const copy=structuredClone(save.extension);change(copy);refuse(label,copy);};
    const record=(e:any)=>e.mindControllerStates.find((r:any)=>r.objectId===controller.id);
    edit("wrong-carrier",e=>record(e).heldTransportId=spare.id);
    edit("missing-marker",e=>delete record(e).heldTransportId);
    edit("wrong-controller-owner",e=>e.mindControlStates.find((r:any)=>r.objectId===subject.id).state.controllerPlayerIndex=1);
    edit("unreciprocated-target",e=>record(e).state.targetIds=[spare.id]);
    edit("missing-reciprocal",e=>e.mindControlStates=e.mindControlStates.filter((r:any)=>r.objectId!==subject.id));
    edit("unrelated-extension",e=>e.moveStates.push({objectId:controller.id,state:controller.moveTrait.captureState()}));
    host.transportTrait.units.splice(0,1);spare.transportTrait.units.push(controller);
    try{refuse("actual-reparent",save.extension);}finally{spare.transportTrait.units.pop();host.transportTrait.units.push(controller);}
    spare.transportTrait.units.push(controller);
    try{refuse("duplicate-hold",save.extension);}finally{spare.transportTrait.units.pop();}
    host.isSpawned=false;
    try{refuse("nonspawned-host",save.extension);}finally{host.isSpawned=true;}
    const owner=controller.owner,other=game.getPlayerByName("Amber");
    owner.removeOwnedObject(controller);other.addOwnedObject(controller);
    try{refuse("foreign-owner",save.extension);}finally{other.removeOwnedObject(controller);owner.addOwnedObject(controller);}
    subject.mindControllableTrait.makePermanent(false);displaced=game.getHash()!==hash;
    restoreWorldState(game,save.world,{strict:true,unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
    restoreExtensionState(game,save.extension,{strict:true,superWeaponWorld:game});
    restored=game.getHash()===hash;snapshotExact=JSON.stringify(capture(game))===JSON.stringify(save);
 }}});
 return {source,rebound,displaced,restored,snapshotExact,left,right,rejected};
}
