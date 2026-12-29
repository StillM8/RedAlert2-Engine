import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {BoxedVar} from "@/util/BoxedVar";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";

export type ApplyDamageProbe={flag?:string; delivery:"instant"|"travel"; noOrder?:boolean; route?:"particles"|"sonic"|"area"|"ripple"|"flash"; profile?:"npatch"|"phobos"; slot?:"secondary"|"gattling"|"numbered"};
const end=240, followup=120;

/** Generic authored ground combat, not an owned game asset or special weapon.
 * A normal selected attack from the first shooter is followed by a different
 * ordinary untagged shot. Every position, projectile, hit, ammo transition and
 * replay record comes from the normal GameFactory and turn/action path. */
function makeWorld(o:ApplyDamageProbe){
 const cfg=rules.clone().mergeWith(new IniFile(`[General]
NormalTargetingDelay=1
GuardAreaTargetingDelay=1
[DEPOT]
Strength=1000
TechLevel=-1
ConstructionYard=yes
Factory=BuildingType
Sight=12
[VehicleTypes]
1=PROBE
2=CONTROL
3=MARKER
[PROBE]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=12
TechLevel=-1
Ammo=2
Reload=999
Trainable=no
${o.slot==="secondary"?"Primary=AirOnly\nSecondary=AuthoredProbe\nLandTargeting=2":
    o.slot==="gattling"?"WeaponCount=2\nIsGattling=yes\nWeaponStages=1\nWeapon1=AuthoredProbe\nWeapon2=AirOnly\nRateUp=1\nRateDown=50":
    o.slot==="numbered"?"WeaponCount=1\nWeapon1=AuthoredProbe":"Primary=AuthoredProbe"}
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Turret=yes
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[CONTROL]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=12
TechLevel=-1
Ammo=2
Reload=999
Trainable=no
Primary=AuthoredControl
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Turret=yes
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[MARKER]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=12
TechLevel=-1
Trainable=no
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[AuthoredProbe]
Damage=23
Ammo=1
Range=9
ROF=1000
FireOnce=yes
Speed=${o.delivery==="instant"?100:15}
Projectile=${o.delivery==="instant"?"InstantProbe":"TravelProbe"}
Warhead=Ordinary
${o.flag===undefined?"":"ApplyDamage="+o.flag}
${o.route==="particles"?"UseFireParticles=yes":o.route==="sonic"?"IsSonic=yes\nAmbientDamage=3":""}
${o.slot==="secondary"||o.slot==="gattling"?`[AirOnly]
Damage=23
Ammo=1
Range=9
ROF=1000
FireOnce=yes
Speed=100
Projectile=AirProjectile
Warhead=Ordinary
[AirProjectile]
Inviso=yes
AG=no
AA=yes`:""}
[AuthoredControl]
Damage=11
Ammo=1
Range=9
ROF=1000
FireOnce=yes
Speed=100
Projectile=InstantProbe
Warhead=Ordinary
[InstantProbe]
Inviso=yes
AG=yes
AA=no
[TravelProbe]
ROT=1
AG=yes
AA=no
Acceleration=20
[Warheads]
80=Ordinary
[Ordinary]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=${o.route==="area"?1:0}
${o.route==="ripple"?"Ripple.Radius=5":o.route==="flash"?"Flash.Duration=9":""}
PreventScatter=yes
AffectsAllies=no
[Clear]
Track=100%
Wheel=100%
`)),graphics=art.clone().mergeWith(new IniFile("[PROBE]\nVoxel=yes\n[CONTROL]\nVoxel=yes\n[MARKER]\nVoxel=yes\n[TravelProbe]\n[InstantProbe]"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary ApplyDamage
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
1=26030
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,25,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,PROBE,256,22,22,64,Guard,None,0,0,0,0,0,0
1=Blue,CONTROL,256,22,23,64,Guard,None,0,0,0,0,0,0
2=Amber,MARKER,256,27,22,64,Guard,None,0,0,0,0,0,0
`);
 const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const modes=new GameModes(new IniFile("[Battle]\n0=Battle,ApplyDamage fixture,fixture.ini,standard,yes"),()=>cfg);
 const game=GameFactory.create(map as any,terrain,cfg,graphics,new IniFile(),new IniFile(),[],71,1,
  {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,
   humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]} as any,
  modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",o.profile==="npatch"?"extended-169":"none",o.profile==="phobos"?"0.4.0.2":"none");
 const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
 const source=blue.getOwnedObjects().find(o=>o.name==="PROBE") as any,control=blue.getOwnedObjects().find(o=>o.name==="CONTROL") as any,
  target=amber.getOwnedObjects().find(o=>o.name==="MARKER") as any;
 if(!source||!control||!target)throw Error("Missing normal authored world subjects");
 const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
 const api=new ActionsApi(game as any,factory,queue,blue);
 const shots:any[]=[],spawns:any[]=[],hits:any[]=[],deaths:any[]=[],detonations:any[]=[];
 const point=(obj:any)=>[obj.tile.rx,obj.tile.ry];
 const shooters=[source,control], ids=shooters.map(x=>x.id);
 const probeWeapon=o.slot==="secondary"?source.secondaryWeapon:source.primaryWeapon;
 game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{const p=e.gameObject;if(p?.isProjectile()&&shooters.includes(p.fromObject))
  spawns.push({tick:game.currentTick,id:p.id,projectile:p.name,source:p.fromObject.id,targetHp:target.healthTrait.getHitPoints(),
   projected:target.healthTrait.getProjectedHitPoints(),cell:point(p)});});
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(!shooters.includes(e.gameObject))return;
  shots.push({tick:game.currentTick,id:e.gameObject.id,weapon:e.weapon.rules.name,ammo:e.gameObject.ammoTrait?.ammo??null,
   cooldown:e.weapon.getCooldownTicks(),targetHp:target.healthTrait.getHitPoints(),projected:target.healthTrait.getProjectedHitPoints(),
    ...(o.slot?{slot:e.weapon.type,actualPrimary:e.weapon===e.gameObject.primaryWeapon,actualSecondary:e.weapon===e.gameObject.secondaryWeapon,
        weaponCount:e.gameObject.rules.weaponCount,gattling:e.gameObject.rules.isGattling}:{} )});});
 game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===target)
  hits.push({tick:game.currentTick,id:e.attacker?.obj?.id??null,weapon:e.attacker?.weapon?.rules?.name??null,damage:e.damageHitPoints,hp:target.healthTrait.getHitPoints(),
    ...(o.route==="flash"?{flashFrames:target.flashTrait?.getRemainingFrames()??null}:{} )});});
 game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===target||shooters.includes(e.target))
  deaths.push({tick:game.currentTick,id:e.target.id,source:e.attackerInfo?.obj?.id??null});});
 game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.target.rules?.name==="Ordinary"&&shooters.includes(e.sourceObject))
  detonations.push({tick:game.currentTick,id:e.sourceObject.id,warhead:e.target.rules.name,cell:e.centerTile&&[e.centerTile.rx,e.centerTile.ry],anim:e.explodeAnim??null,...(o.route==="ripple"?{rippleRadius:e.rippleRadius}:{} )});});
 const sample=()=>({tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),next:game.nextObjectId.value,
  target:{id:target.id,hp:target.healthTrait.getHitPoints(),projected:target.healthTrait.getProjectedHitPoints(),cell:point(target),alive:target.isSpawned&&!target.isDestroyed,
     ...(o.route==="flash"?{flashFrames:target.flashTrait?.getRemainingFrames()??null}:{} )},
  shooters:shooters.map(x=>({id:x.id,owner:x.owner.name,ammo:x.ammoTrait?.ammo??null,hp:x.healthTrait.getHitPoints(),
   cell:point(x),weapon:(x===source?probeWeapon:x.primaryWeapon).captureState(),
    ...(o.slot==="secondary"&&x===source?{unusedPrimary:x.primaryWeapon.captureState()}:{} )})),
  flight:game.world.getAllObjects().filter((x:any)=>x.isProjectile()&&ids.includes(x.fromObject?.id)).map((x:any)=>({id:x.id,name:x.name,cell:point(x)})),
  counts:[shots.length,spawns.length,hits.length,deaths.length,detonations.length]});
 const init={campaign:game.campaignMode,players:game.getCombatants().map(p=>({name:p.name,ai:p.isAi})),
  extensions:[game.rules.npatchEdition,game.rules.phobosEdition],target:target.name,source:source.name,control:control.name,
  authoredFlag:cfg.getSection("AuthoredProbe")?.getString("ApplyDamage"),damage:probeWeapon.rules.damage,
  flags:[probeWeapon.rules.isSonic,probeWeapon.rules.isMagBeam,probeWeapon.rules.isLaser,probeWeapon.rules.limboLaunch],
  ...(o.slot?{authoredSlots:[source.rules.primary??null,source.rules.secondary??null],weaponCount:source.rules.weaponCount,
    gattling:source.rules.isGattling,selectedSlot:probeWeapon.type}:{} ),
  ids:{source:source.id,control:control.id,target:target.id},initial:sample()};
 return {game,blue,source,control,target,api,factory,queue,shots,spawns,hits,deaths,detonations,sample,init};
}
function collect(w:ReturnType<typeof makeWorld>,run:()=>any){
 const trace=[w.sample()];
 for(let i=0;i<end;i++){if(!run())throw Error("Authored turn failed at "+w.game.currentTick);trace.push(w.sample());}
 return trace;
}
export function runApplyDamage(o:ApplyDamageProbe){
 const world=makeWorld(o),replay=new Replay();replay.gameId="authored-ares-applydamage";replay.engineVersion="fixture";replay.modHash="fixture";replay.gameOpts=world.game.gameOpts;
 const turns=new SoloPlayTurnManager(world.game,world.blue,world.queue,undefined,new ReplayRecorder(world.game,replay));turns.init();
 let live:ReturnType<typeof collect>,encoded:string,records:any[],events:any,init:any;
 try{
  live=collect(world,()=>{
   if(!o.noOrder&&world.game.currentTick===0)world.api.orderUnits([world.source.id],OrderType.Attack,world.target.id);
   if(!o.noOrder&&world.game.currentTick===followup)world.api.orderUnits([world.control.id],OrderType.Attack,world.target.id);
   return turns.doGameTurn(world.game.currentTick*turns.getTurnMillis());
  });
  replay.finish(end);records=replay.actionRecords.map(a=>({tick:a.tick,player:a.playerId,type:a.actionType,bytes:[...a.data]}));
  encoded=replay.serialize();events={shots:world.shots,spawns:world.spawns,hits:world.hits,deaths:world.deaths,detonations:world.detonations};init=world.init;
 }finally{turns.dispose();world.game.dispose();}
 const cold=makeWorld(o),r=new Replay();r.unserialize(encoded);
 const playback=new ReplayTurnManager(cold.game,r,cold.factory);playback.init();
 try{
  const trace=collect(cold,()=>playback.doGameTurn(cold.game.currentTick*playback.getTurnMillis()));
  if(playback.doGameTurn(end)||!playback.isFinished())throw Error("Missing ordinary replay end");
  const coldEvents={shots:cold.shots,spawns:cold.spawns,hits:cold.hits,deaths:cold.deaths,detonations:cold.detonations};
  // Reconstruct the real in-flight shot from action history at tick 12,
  // then continue with normal live input. No world snapshot or projectile
  // codec is passed to the resume manager.
  let history:undefined|{trace:typeof live,events:typeof events,resumeTick:number,activeFlight:number[]};
  if(o.delivery==="travel"&&!o.route&&!o.profile&&!o.noOrder){
   const w=makeWorld(o),resumeTick=12;
   const resume=new SoloPlayTurnManager(w.game,w.blue,w.queue,undefined,undefined,{
    records:r.actionRecords.filter(a=>a.tick<resumeTick),untilTick:resumeTick,actionFactory:w.factory});resume.init();
   let activeFlight:number[]=[];
   try{
    const resumed=collect(w,()=>{
     if(w.game.currentTick===resumeTick){
      if(resume.isResuming())throw Error("Action history failed to complete at frontier");
      activeFlight=w.sample().flight.map(p=>p.id);
      if(activeFlight.length!==1)throw Error("Expected genuine active projectile at history frontier");
     }
     if(w.game.currentTick===followup)w.api.orderUnits([w.control.id],OrderType.Attack,w.target.id);
     return resume.doGameTurn(w.game.currentTick*resume.getTurnMillis());
    });
    history={trace:resumed,events:{shots:w.shots,spawns:w.spawns,hits:w.hits,deaths:w.deaths,detonations:w.detonations},
     resumeTick,activeFlight};
   }finally{resume.dispose();w.game.dispose();}
  }
  return {o,init,live,records,events,cold:trace,coldEvents,history};
 }finally{playback.dispose();cold.game.dispose();}
}
