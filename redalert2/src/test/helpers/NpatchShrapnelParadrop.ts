import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {Coords} from "@/game/Coords";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {ParadropTask} from "@/game/gameobject/task/ParadropTask";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {startAuthoredNpatchSkirmish} from "@/test/helpers/AuthoredNpatchSkirmish";
import {art,rules,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export type Case={edition:NpatchEdition,route:"child"|"direct",phase:"falling"|"landed";mixed?:boolean;ripple?:boolean;late?:boolean;healing?:"verses"|"falloff";elevated?:boolean;zeroBody?:boolean;house?:"enemies"|"npatch-mask"|"owner"|"ally"};
function observe(o:Case,replayWire?:string){
 const defs=rules.clone().mergeWith(new IniFile(`${o.house==="ally"?"[MultiplayerDialogSettings]\nAlliesAllowed=yes\n":""}[General]
FlightLevel=256
ParadropPlane=PARACARRIER
ParadropRadius=1024
ParachuteMaxFallRate=-8
NoParachuteMaxFallRate=-8
AmerParaDropInf=LANDER
AmerParaDropNum=1
[BuildingTypes]
1=AIRFIELD
[AIRFIELD]
SuperWeapon=GIVEDROP
Strength=1000
Owner=Indigo,Ochre
Power=100
Sight=16
[SuperWeaponTypes]
0=GIVEDROP
[GIVEDROP]
Type=AmerParaDrop
RechargeTime=0.01
IsPowered=no
[AircraftTypes]
0=PARACARRIER
[PARACARRIER]
Speed=24
ROT=10
FlightLevel=256
Strength=200
Owner=Indigo,Ochre
Landable=no
AirportBound=no
MovementZone=Fly
SpeedType=Winged
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
[VehicleTypes]
1=WATCHER
2=CENTER
3=NEIGHBOR
[WATCHER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Sight=18
Speed=6
ROT=25
Turret=yes
Primary=${o.route==="child"?"ParentHit":"DirectHit"}
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[CENTER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Sight=10
Speed=9
ROT=15
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[NEIGHBOR]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Sight=10
Speed=9
ROT=15
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[InfantryTypes]
1=LANDER
[LANDER]
Strength=100
Armor=none
Speed=9
Sight=8
Owner=Indigo,Ochre
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Trainable=no
[ParentHit]
Damage=${o.healing?20:1}
ROF=600
Range=15
Speed=100
FireOnce=yes
Projectile=ParentShot
Warhead=ParentWH
[ParentShot]
Inviso=yes
AG=yes
AA=no
ShrapnelCount=1
ShrapnelWeapon=ChildHit
[ChildHit]
Damage=20
ROF=600
Range=2
Speed=100
Projectile=ChildShot
Warhead=ChildWH
[ChildShot]
Inviso=yes
AG=yes
AA=no
[DirectHit]
Damage=20
ROF=600
Range=15
Speed=100
FireOnce=yes
Projectile=DirectShot
Warhead=ChildWH
[DirectShot]
Inviso=yes
AG=yes
AA=no
[Warheads]
1=ParentWH
2=ChildWH
[ParentWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=${o.healing?2:0}
PercentAtMax=1
PreventScatter=yes
AffectsAllies=no
[ChildWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=2
${o.ripple?"Ripple.Radius=5":""}
${o.healing==="verses"?"Versus.none=-100%":o.zeroBody?"Versus.none=0%":""}
PercentAtMax=${o.healing==="falloff"?-2:1}
PreventScatter=yes
AffectsAllies=${o.house==="owner"||o.house==="ally"?"yes":"no"}
${o.house==="owner"||o.house==="ally"?"AffectsOwner=yes":o.house==="enemies"?"AffectsEnemies=no":o.house==="npatch-mask"?"DoesntAffectEnemies=yes":""}
[Clear]
Wheel=100%
Track=100%
Winged=100%
Foot=100%
`));
 const graphics=art.clone().mergeWith(new IniFile("[AIRFIELD]\nFoundation=1x1\n[WATCHER]\nVoxel=yes\n[CENTER]\nVoxel=yes\n[NEIGHBOR]\nVoxel=yes\n[LANDER]\n[PARACARRIER]\nVoxel=yes"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored normal shrapnel and paradrop observation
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
1=26026
${o.house==="ally"?"2=20030":""}
[Structures]
0=${o.house==="owner"?"Amber":"Blue"},AIRFIELD,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,31,24,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=${o.house==="ally"?"Azure":"Amber"},WATCHER,256,25,24,0,Guard,None,0,0,0,0,0,0
1=${o.house==="ally"?"Amber":"Blue"},CENTER,256,25,18,0,Guard,None,0,0,0,0,0,0
2=${o.house==="ally"?"Amber":"Blue"},NEIGHBOR,256,24,19,0,Guard,None,0,0,0,0,0,0
`);
 if(o.elevated)for(const tile of map.tiles)if(tile)tile.z=1;
 const {game,local,turns:starter,actions,factory:localFactory,queue:localQueue}=startAuthoredNpatchSkirmish(defs,map,o.edition,graphics,o.house==="ally",o.mixed?"0.4.0.2":"none");
 starter.dispose();
 const recorded=new Replay();recorded.gameOpts=game.gameOpts;recorded.gameId="authored-b48";recorded.engineVersion="fixture";recorded.modHash="fixture";
 const recorder=new ReplayRecorder(game,recorded);
 const turns=new SoloPlayTurnManager(game,local,localQueue,undefined,recorder);turns.init();
 const enemy=game.getPlayerByName(o.house==="ally"?"Azure":"Amber"),payloadOwner=o.house==="owner"?enemy:local,world=game.world.getAllObjects() as any[];
 const watcher=world.find(x=>x.name==="WATCHER"),center=world.find(x=>x.name==="CENTER"),neighbor=world.find(x=>x.name==="NEIGHBOR");
 const fac=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(fac,game,enemy.name);
 const remote=new SoloPlayTurnManager(game,enemy,queue,undefined,recorder);remote.init();
 const inputReplay=replayWire?new Replay():undefined; if(inputReplay)inputReplay.unserialize(replayWire!);
 const playback=inputReplay?new ReplayTurnManager(game,inputReplay,localFactory):undefined;playback?.init();
 const enemyActions=new ActionsApi(game as any,fac,queue,enemy);
 const spawns:any[]=[],launches:any[]=[],shots:any[]=[],bullets:any[]=[],damage:any[]=[],detonations:any[]=[],rows:any[]=[],orders:any[]=[],healthTransitions:any[]=[];
 let subject:any;
 const cell=(x:any)=>x?.tile?[x.tile.rx,x.tile.ry]:null;
 const heightAboveSurface=(x:any)=>x.position.worldPosition.y-(o.elevated?Coords.tileHeightToWorld(x.tile.z):0);
 const state=(x:any)=>x?{id:x.id,name:x.name,hp:x.healthTrait?.getHitPoints(),cell:cell(x),alt:x.position.worldPosition.y,zone:x.zone,
  ...(o.elevated?{tileZ:x.tile.z,ramp:x.tile.rampType,onBridge:x.onBridge,relativeY:heightAboveSurface(x)}:{}),
  ...(o.zeroBody||o.house?{flashFrames:x.flashTrait?.getRemainingFrames?.()??null}:{}),
  ...(o.house?{owner:x.owner?.name??null}:{}),
  stance:x.stance,fall:x.unitOrderTrait?.getCurrentTask() instanceof ParadropTask,spawned:x.isSpawned,dead:x.isDestroyed,offset:x.position.getTileOffset().toArray()}:null;
 const watch=()=>({tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),next:game.nextObjectId.value,lander:state(subject),center:state(center),neighbor:state(neighbor),
   bullets:game.world.getAllObjects().filter((x:any)=>x.isProjectile()).map((x:any)=>({id:x.id,name:x.name,cell:cell(x),targetId:x.target?.obj?.id??null,targetCell:cell(x.target),shrapnel:x.isShrapnel}))});
 game.events.subscribe(EventType.SuperWeaponActivate,(e:any)=>{if(e.owner===payloadOwner)launches.push({tick:game.currentTick,owner:e.owner.name,cell:[e.atTile.rx,e.atTile.ry]});});
 game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{const p=e.gameObject;if(p.name==="LANDER"&&p.owner===payloadOwner){subject=p;spawns.push({tick:game.currentTick,unit:state(p)});}
  if(p.isProjectile())bullets.push({tick:game.currentTick,id:p.id,name:p.name,weapon:p.fromWeapon?.rules.name,source:p.fromObject?.id??null,
   owner:p.fromPlayer?.name,targetId:p.target?.obj?.id??null,targetCell:cell(p.target),cell:cell(p),shrapnel:p.isShrapnel,subject:state(subject)});});
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===watcher)shots.push({tick:game.currentTick,id:watcher.id,weapon:e.weapon.rules.name,subject:state(subject)});});
 game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(["ParentWH","ChildWH"].includes(e.target.rules?.name))detonations.push({tick:game.currentTick,warhead:e.target.rules.name,
   source:e.sourceObject?.id??null,owner:e.sourcePlayer?.name,cell:[e.centerTile.rx,e.centerTile.ry],zone:e.zone,alt:e.position?.y,...(o.ripple?{rippleRadius:e.rippleRadius}:{}),...(o.house&&subject?{houseWitness:{source:e.sourcePlayer?.name??null,victim:subject.owner.name,allied:game.alliances.areAllied(subject.owner,e.sourcePlayer),reverseAllied:game.alliances.areAllied(e.sourcePlayer,subject.owner),canAffect:e.target.canAffectTarget(subject,e.sourcePlayer,game)}}:{}),subject:state(subject)});});
 game.events.subscribe(EventType.InflictDamage,(e:any)=>{if([subject,center,neighbor].includes(e.target))damage.push({tick:game.currentTick,id:e.target.id,name:e.target.name,
  amount:e.damageHitPoints,weapon:e.attacker?.weapon?.rules?.name,owner:e.attacker?.player?.name,source:e.attacker?.obj?.id??null,state:state(e.target)});});
 if(o.healing)game.events.subscribe(EventType.HealthChange,(e:any)=>{if(e.target===subject)healthTransitions.push({tick:game.currentTick,prev:e.prevHealth,current:e.currentHealth,state:state(subject)});});
 const step=(a=turns)=>{const manager=playback??a;if(!manager.doGameTurn(game.currentTick*manager.getTurnMillis()))throw Error("Ordinary turn failed");rows.push(watch());};
 const until=(p:()=>boolean,label:string,max=350)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error(label+" "+JSON.stringify(watch()));};
 try {
  if(playback&&inputReplay){
   while(game.currentTick<inputReplay.finishedTick)step();
   if(playback.doGameTurn(game.currentTick)||!playback.isFinished())throw Error("Missing replay end");
  }else {
  for(let i=0;i<30;i++)step();
  if(o.house==="owner"){enemyActions.activateSuperWeapon("GIVEDROP",{rx:24,ry:22});step(remote);}else{actions.activateSuperWeapon("GIVEDROP",{rx:24,ry:22});step();}
  until(()=>!!subject&&subject.unitOrderTrait.getCurrentTask() instanceof ParadropTask,"No falling infantry");
  if(o.phase==="landed")until(()=>subject.zone===ZoneType.Ground&&!(subject.unitOrderTrait.getCurrentTask() instanceof ParadropTask),"No real landing");
  else until(()=>subject.unitOrderTrait.getCurrentTask() instanceof ParadropTask&&subject.stance===StanceType.Paradrop&&heightAboveSurface(subject)<=(o.late?8.1:112)&&heightAboveSurface(subject)>=(o.late?7.9:88),"No actual low falling window");
  const attackTarget=o.route==="child"?center:neighbor;
  orders.push({tick:game.currentTick,target:state(attackTarget),subject:state(subject)});
  enemyActions.orderUnits([watcher.id],OrderType.Attack,attackTarget.id);step(remote);
  until(()=>detonations.some(d=>d.warhead==="ChildWH"),"No actual child/ordinary area detonation",60);
  until(()=>subject.isDestroyed||(subject.zone===ZoneType.Ground&&subject.stance!==StanceType.Paradrop&&!(subject.unitOrderTrait.getCurrentTask() instanceof ParadropTask)),"No terminal falling state",100);
  for(let i=0;i<12;i++)step();
  recorded.finish(game.currentTick);
  }
  const trace={o,profile:game.rules.npatchEdition,phobosProfile:game.rules.phobosEdition,air:ZoneType.Air,ground:ZoneType.Ground,paradrop:StanceType.Paradrop,watcher:watcher.id,spawns,launches,orders,shots,bullets,damage,detonations,final:watch(),rows,...(o.healing?{healthTransitions}:{} as {healthTransitions?:any[]})};
  const records=(inputReplay??recorded).actionRecords.map(a=>({tick:a.tick,player:a.playerId,type:a.actionType,data:[...a.data]}));
  return {trace,records,wire:replayWire??recorded.serialize()};
 }finally{playback?.dispose();remote.dispose();turns.dispose();game.dispose();}
}

/** Cold command-history replay only, not active-world snapshot. */
export function runShrapnelParadrop(o:Case){
 const live=observe(o),cold=observe(o,live.wire);
 const {orders,...expected}=live.trace,{orders:_ignored,...observed}=cold.trace;
 return {...live.trace,records:live.records,cold:observed,coldRecords:cold.records};
}
