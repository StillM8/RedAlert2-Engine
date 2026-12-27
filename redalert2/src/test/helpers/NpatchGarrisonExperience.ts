import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
export interface GarrisonExperienceOptions {
 edition?:NpatchEdition; switchShooter?:boolean; sameWeapon?:boolean; trainable?:boolean; neutral?:boolean;
 deadShooter?:boolean; staticHost?:boolean; activeProbe?:boolean;
 checkpoint?:{trace:number[];bind:(g:any,people:any[])=>void};
}
export function runGarrisonExperience({edition="extended-169",switchShooter=true,sameWeapon=false,trainable=true,neutral=true,deadShooter=false,staticHost=false,activeProbe=false,checkpoint}:GarrisonExperienceOptions={}){
 const cfg=rules.clone(),graphics=art.clone();
 cfg.mergeWith(new IniFile(`[General]
VeteranRatio=1
VeteranCap=2
[BuildingTypes]
1=SHELTER
2=MARKER
[SHELTER]
Strength=1000
Armor=steel
Owner=Indigo,Ochre
CanBeOccupied=yes
MaxNumberOccupants=3
CanPassiveAquire=no
CanRetaliate=no
Sight=15
${staticHost?"Primary=UrbanShot":""}
[MARKER]
Strength=10
Armor=steel
Cost=120
Owner=Indigo,Ochre
CanPassiveAquire=no
CanRetaliate=no
[InfantryTypes]
1=SENTRY
2=RIVAL
[SENTRY]
Strength=100
Armor=steel
Speed=9
Sight=5
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Occupier=yes
OccupyWeapon=UrbanShot
Trainable=${trainable?"yes":"no"}
Cost=100
CanPassiveAquire=no
CanRetaliate=no
[RIVAL]
Strength=100
Armor=steel
Speed=9
Sight=5
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Occupier=yes
OccupyWeapon=${sameWeapon?"UrbanShot":"OtherShot"}
Trainable=yes
Cost=100
CanPassiveAquire=no
CanRetaliate=no
[VehicleTypes]
1=SHOOTER
[SHOOTER]
Strength=200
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
ROF=600
Damage=500
Speed=100
Projectile=Flash
Warhead=DAMAGE
[Flash]
Inviso=yes
AG=yes
[UrbanShot]
Damage=40
Range=14
ROF=600
FireOnce=yes
Speed=8
Projectile=Slow
Warhead=UrbanWH
[OtherShot]
Damage=30
Range=14
ROF=600
FireOnce=yes
Speed=8
Projectile=Slow
Warhead=UrbanWH
[Slow]
ROT=1
AG=yes
AA=no
Inviso=no
[Warheads]
60=UrbanWH
[UrbanWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
PreventScatter=yes
[Clear]
Foot=100%
Track=100%
Wheel=100%`));
 graphics.mergeWith(new IniFile("[SHELTER]\nFoundation=1x1\n[MARKER]\nFoundation=1x1\n[SENTRY]\n[RIVAL]\n[Slow]\n[SHOOTER]\nVoxel=yes"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored garrison firing credit
MultiplayerOnly=yes
[Map]
Size=0,0,42,42
LocalSize=2,3,37,36
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=26018
1=41039
[Structures]
0=Blue,DEPOT,256,21,30,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,39,33,0,None,0,0,1,Guard,0,0,0,0,0
2=${neutral?"Civilian":"Blue"},SHELTER,256,27,25,0,None,0,0,1,Guard,0,0,0,0,0
3=Amber,MARKER,256,34,25,0,None,0,0,1,Guard,0,0,0,0,0
4=Amber,MARKER,256,33,26,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,SENTRY,256,26,25,1,Guard,0,None,0,0,0,0,0
1=Blue,RIVAL,256,27,26,1,Guard,0,None,0,0,0,0,0
[Units]
0=Amber,SHOOTER,256,30,24,0,Guard,None,0,0,0,0,0,0`);
 const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
 const amber=game.getPlayerByName("Amber");
 const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
 const remoteTurns=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remoteTurns.init();
 const remoteApi=new ActionsApi(game as any,factory,queue,amber);
 let active=turns,tracing=false;
 const all=game.world.getAllObjects() as any[],host=all.find(o=>o.name==="SHELTER"),
 entrants=[all.find(o=>o.name==="SENTRY"),all.find(o=>o.name==="RIVAL")],
 targets=all.filter(o=>o.name==="MARKER").sort((a,b)=>a.id-b.id),gun=all.find(o=>o.name==="SHOOTER");
 if(!host||!gun||entrants.some(o=>!o)||targets.length!==2)throw Error("Missing authored garrison firing graph");
 const shots:any[]=[],deaths:any[]=[],promotions:any[]=[];
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{
    if(e.gameObject===host)shots.push({tick:game.currentTick,weapon:e.weapon.name,selected:host.garrisonTrait.getOccupantWeaponSource()?.id??null});
 });
 game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{
    if(targets.includes(e.target))deaths.push({tick:game.currentTick,id:e.target.id,source:e.attackerInfo?.obj?.id??null,current:host.garrisonTrait.getOccupantWeaponSource()?.id??null,player:e.attackerInfo?.player?.playerListIndex??null});
 });
 game.events.subscribe(EventType.UnitPromote,(e:any)=>{promotions.push({tick:game.currentTick,id:e.gameObject?.id??e.target?.id??null});});
 const read=()=>({tick:game.currentTick,hash:game.getHash(),host:host.id,owner:host.owner.playerListIndex,
    roster:host.garrisonTrait.getOccupantsInEntryOrder().map(o=>o.id),source:host.garrisonTrait.getOccupantWeaponSource()?.id??null,
    people:entrants.map(o=>({id:o.id,owner:o.owner.playerListIndex,spawned:o.isSpawned,dead:o.isDestroyed,hp:o.healthTrait.getHitPoints(),xp:o.veteranTrait?.captureState()??null})),
    targets:targets.map(o=>({id:o.id,hp:o.healthTrait.getHitPoints(),dead:o.isDestroyed})),
    projectiles:game.world.getAllObjects().filter(o=>o.isProjectile()).map(o=>o.id),
    shots:shots.slice(),deaths:deaths.slice(),promotions:promotions.slice(),kills:blue.getUnitsKilled(ObjectType.Building),losses:amber.getUnitsLost(ObjectType.Building)});
 const tick=()=>{active.doGameTurn(game.currentTick*active.getTurnMillis());if(tracing)checkpoint!.trace.push(game.getHash());};
 const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
 const until=(p:()=>boolean,label:string,n=900)=>{for(let i=0;i<n&&!p();i++)tick();if(!p())throw Error(label+" "+JSON.stringify(read()));};
 const enter=(which:number)=>{
    const unit=entrants[which];actions.orderUnits([unit.id],OrderType.Occupy,host.id);
    until(()=>host.garrisonTrait.getOccupantsInEntryOrder().includes(unit),"Actual occupation failed");step(4);
 };
 try{
  step(5);const initial=read();enter(0);enter(1);const occupied=read();
  actions.orderUnits([host.id],OrderType.Attack,targets[0].id);until(()=>shots.length===1,"First weapon didn't fire");const fired=read();
  let probe:any,switched:any;
  if(activeProbe){
    const projectile=game.world.getObjectById(fired.projectiles[0]) as any;
    const bound=projectile.npatchGarrisonFiring;
    const snapshot=JSON.parse(JSON.stringify(captureWorldState(game)));
    const before=game.getHash();
    // Deliberately dislocate an already emitted shot's provenance; do not seed a kill.
    projectile.npatchGarrisonFiring=undefined;const hashChanged=game.getHash()!==before;
    projectile.npatchGarrisonFiring=bound;
    const rejected:string[]=[];
    for(const [label,removeMarker] of [["marker",false],["missing-marker",true]] as const){
       const copy=structuredClone(snapshot);
       if(removeMarker)delete copy.objects.find(o=>o.id===projectile.id)!.core.npatchGarrisonFiringPending;
       let failed=false;try{restoreWorldState(game,copy,{strict:true});}catch{failed=true;}
       if(!failed||game.getHash()!==before)throw Error("Unsupported active garrison state accepted or mutated "+label);
       rejected.push(label);
    }
    probe={occupant:bound?.occupant.id,owner:bound?.owner.playerListIndex,hashChanged,rejected};
  }
  if(switchShooter){
    actions.orderUnits([host.id],OrderType.DeploySelected);until(()=>entrants.every(o=>o.isSpawned),"Actual evacuation failed");
    enter(1);switched=read();
    if(deadShooter){
      active=remoteTurns;remoteApi.orderUnits([gun.id],OrderType.Attack,entrants[0].id);
      until(()=>entrants[0].isDestroyed,"Real shooter not killed during projectile flight");
      active=turns;switched=read();
    }
  }
  until(()=>targets[0].isDestroyed,"First projectile didn't kill");const first=read();
  if(checkpoint){step(30);checkpoint.bind(game,entrants);tracing=true;}
  step(switchShooter?20:650);
  actions.orderUnits([host.id],OrderType.Attack,targets[1].id);until(()=>shots.length>=2,"Second weapon didn't fire");
  until(()=>targets[1].isDestroyed,"Second projectile didn't kill");step(35);const final=read();
  return {initial,occupied,fired,switched,first,final,probe};
 }finally{turns.dispose();remoteTurns.dispose();game.dispose();}
}

/** Matched settled roster: the first projectile has retired, and its firing
 * occupant's earned rank and XP are restored before the other shooter fires. */
export function rebindGarrisonExperience(){
 const capture=(g:any)=>JSON.parse(JSON.stringify({world:captureWorldState(g),extension:captureExtensionState(g)}));
 let save:any,hash=0,displaced=false,restored=false,snapshotExact=false;
 const left:number[]=[],right:number[]=[];
 const source=runGarrisonExperience({checkpoint:{trace:left,bind:game=>{save=capture(game);hash=game.getHash();}}});
 const rebound=runGarrisonExperience({checkpoint:{trace:right,bind:(game,people)=>{
    people[0].veteranTrait.restoreState({level:0,xp:0});displaced=game.getHash()!==hash;
    restoreWorldState(game,save.world,{strict:true,unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
    restoreExtensionState(game,save.extension,{strict:true,superWeaponWorld:game});
    restored=game.getHash()===hash;snapshotExact=JSON.stringify(capture(game))===JSON.stringify(save);
 }}});
 return {source,rebound,displaced,restored,snapshotExact,left,right};
}
