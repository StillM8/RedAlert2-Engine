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
import {ObjectType} from "@/engine/type/ObjectType";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export interface SlaveLiberationOptions{
 edition?:NpatchEdition;
 mode?:"storm"|"dominator"|"weapon"|"nonlethal";
 caster?:"Blue"|"Azure";
 checkpoint?:{at:"initial"|"contact";trace:number[];bind:(game:any,blue:any)=>void};
}
/** Deployed miner's starting workforce is created by the actual BuildStatus
 * lifecycle. Only a real player order/launch kills the miner in this fixture. */
export function runSlaveLiberation({edition="extended-169",mode="storm",caster="Blue",checkpoint}:SlaveLiberationOptions={}){
 const cfg=rules.clone(),graphics=art.clone();
 cfg.mergeWith(new IniFile(`[General]
LightningDeferment=0
LightningDamage=250
LightningWarhead=BenchWH
LightningStormDuration=1
LightningHitDelay=1
LightningScatterDelay=0
LightningCellSpread=0
DominatorFireAtPercentage=0
DominatorDamage=250
DominatorWarhead=BenchWH
DominatorFirstAnim=BenchCloud
[BuildingTypes]
1=MINER
[MINER]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Enslaves=HAND
SlavesNumber=2
Power=0
Sight=3
[InfantryTypes]
1=HAND
[HAND]
Strength=120
Armor=none
Owner=Indigo,Ochre
Speed=3
Sight=3
Slaved=yes
Storage=10
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
[VAN]
Strength=200
Armor=steel
ROT=15
Turret=yes
Sight=14
CanPassiveAquire=no
CanRetaliate=no
Primary=Probe
[Probe]
Damage=250
Range=12
ROF=600
Speed=100
Projectile=ProbeBolt
Warhead=BenchWH
[ProbeBolt]
Inviso=yes
AG=yes
[DEPOT]
SuperWeapon=LIBERATOR
Power=100
Strength=1000
Sight=14
[SuperWeaponTypes]
0=LIBERATOR
[LIBERATOR]
Type=${mode==="storm"?"LightningStorm":"PsychicDominator"}
RechargeTime=0.01
IsPowered=no
DisableableFromShell=no
SW.InitialReady=yes
SW.FireIntoShroud=yes
SW.Deferment=0
SW.Damage=${mode==="nonlethal"?20:250}
SW.Warhead=BenchWH
Lightning.Duration=1
Lightning.HitDelay=1
Lightning.ScatterDelay=0
Lightning.ScatterCount=0
Dominator.Capture=no
[Warheads]
1=BenchWH
[BenchWH]
Verses=${Array(11).fill("100%").join(",")}
CellSpread=0.5
PercentAtMax=100%
[AudioVisual]
WeatherConClouds=BenchCloud
WeatherConBolts=BenchBolt
[Animations]
1=BenchCloud
2=BenchBolt
[Clear]
Track=100%
Wheel=100%`));
 graphics.mergeWith(new IniFile("[MINER]\nFoundation=1x1\nDockingOffset0=-256,0,0\n[HAND]\n[BenchCloud]\nRate=900\nStart=0\nEnd=1\n[BenchBolt]\nRate=900\nStart=0\nEnd=1"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored slave liberator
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
1=30024
2=24019
[Structures]
0=Blue,DEPOT,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,24,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,MINER,256,25,22,0,None,0,0,1,Guard,0,0,0,0,0
3=Azure,DEPOT,256,24,19,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,21,21,0,Guard,None,0,0,0,0,0,0`);
 const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,true);
 const amber=game.getPlayerByName("Amber"),azure=game.getPlayerByName("Azure"),neutral=game.getCivilianPlayer();
 const factory=new ActionFactory(),queue=new ActionQueue();
 new ActionFactoryReg().register(factory,game,blue.name);
 const allyTurns=new SoloPlayTurnManager(game,azure,queue,undefined,{recordActions(){}});allyTurns.init();
 const allyApi=new ActionsApi(game as any,factory,queue,azure);
 let active=turns;
 const objects=game.world.getAllObjects() as any[];
 const miner=objects.find(o=>o.name==="MINER");
 const gun=objects.find(o=>o.name==="VAN"&&o.owner===blue&&o.tile.rx===21);
 if(!miner||!gun)throw Error("Missing authored miner/gun");
 const events:any[]=[],shots:any[]=[],warheads:any[]=[];
 game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(e.target.name==="HAND")events.push({kind:"owner",id:e.target.id,from:e.prevOwner.playerListIndex,to:e.target.owner.playerListIndex,tick:game.currentTick})});
 game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===miner||e.target.name==="HAND")events.push({kind:"destroy",id:e.target.id,player:e.attackerInfo?.player?.playerListIndex??null,weapon:e.attackerInfo?.weapon?.name??null,source:e.attackerInfo?.obj?.id??null,tick:game.currentTick});});
 game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.target.rules.name==="BenchWH")warheads.push({owner:e.sourcePlayer?.playerListIndex??null,tick:game.currentTick});});
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===gun)shots.push({id:gun.id,weapon:e.weapon.name,tick:game.currentTick});});
 const players=[blue,amber,azure,neutral];
 let workers:any[]=[];
 const worker=(o:any)=>({id:o.id,owner:o.owner.playerListIndex,hp:o.healthTrait.getHitPoints(),present:game.world.hasObjectId(o.id),
     membership:players.map(p=>p.getOwnedObjects(true).includes(o))});
 const read=()=>({tick:game.currentTick,hash:game.getHash(),miner:{id:miner.id,owner:miner.owner.playerListIndex,hp:miner.healthTrait.getHitPoints(),present:game.world.hasObjectId(miner.id)},
    gun:gun.id,workers:workers.map(worker),workerCounts:players.map(p=>p.getOwnedObjects(true).filter(o=>o.name==="HAND").length),
    kills:[blue,amber,azure].map(p=>p.getUnitsKilled(ObjectType.Building)),amberLosses:amber.getUnitsLost(ObjectType.Building),events:events.slice(),shots:shots.slice(),warheads:warheads.slice()});
 let tracing=false;
 const tick=()=>{active.doGameTurn(game.currentTick*active.getTurnMillis());if(tracing)checkpoint!.trace.push(game.getHash());};
 const bind=(stage:"initial"|"contact")=>{if(checkpoint?.at===stage){checkpoint.bind(game,blue);tracing=true;}};
 const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
 const until=(p:()=>boolean,label:string,n=300)=>{for(let i=0;i<n&&!p();i++)tick();if(!p())throw Error(label+" "+JSON.stringify(read()));};
 try{
  until(()=>amber.getOwnedObjects(true).filter(o=>o.name==="HAND").length===2,"Worker lifecycle did not spawn two slaves");
  workers=amber.getOwnedObjects(true).filter(o=>o.name==="HAND").sort((a,b)=>a.id-b.id);
  step(30);const initial=read();bind("initial");
  if(mode==="weapon")actions.orderUnits([gun.id],OrderType.Attack,miner.id);
  else {
    if(caster==="Azure")active=allyTurns;
    (caster==="Azure"?allyApi:actions).activateSuperWeapon("LIBERATOR",{rx:miner.tile.rx,ry:miner.tile.ry});
  }
  if(mode==="nonlethal")until(()=>miner.healthTrait.getHitPoints()<200,"Nonlethal effect failed to hit");
  else until(()=>miner.isDestroyed,"Actual lethal input did not destroy miner");
  const contact=read();bind("contact");step(45);const final=read();
  return {initial,contact,final};
 }finally{turns.dispose();allyTurns.dispose();game.dispose();}
}

/** Independent actual-input matched roster, no arbitrary object graph rebuild. */
export function rebindSlaveLiberation(at:"initial"|"contact",mode:"storm"|"dominator"="storm"){
 const capture=(g:any)=>JSON.parse(JSON.stringify({world:captureWorldState(g),extension:captureExtensionState(g)}));
 let save:any,hash=0,displaced=false,restored=false,snapshotExact=false;
 const left:number[]=[],right:number[]=[];
 const source=runSlaveLiberation({mode,checkpoint:{at,trace:left,bind:game=>{save=capture(game);hash=game.getHash();}}});
 const rebound=runSlaveLiberation({mode,checkpoint:{at,trace:right,bind:(game,blue)=>{
    blue.credits+=19;displaced=game.getHash()!==hash;
    restoreWorldState(game,save.world,{strict:true,unspawnObject:o=>game.restoreUnspawnedObject(o),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t)});
    restoreExtensionState(game,save.extension,{strict:true,superWeaponWorld:game});
    restored=game.getHash()===hash;snapshotExact=JSON.stringify(capture(game))===JSON.stringify(save);
 }}});
 return {source,rebound,displaced,restored,snapshotExact,left,right};
}
