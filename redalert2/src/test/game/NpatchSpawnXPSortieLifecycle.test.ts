import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {WeaponType} from "@/game/WeaponType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {art,rules,solidOverlayPack} from "@/test/helpers/AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "@/test/helpers/AuthoredNpatchSkirmish";

// F22 evidence-only: actual launch, one-ammo shot, same linked return,
// actual reload, new player order and independent rank cap. No seed of child,
// link, health, ammo, XP or airborne state; carrier loss is an actual hostile order.
function scenario(edition:NpatchEdition,carrierTrainable=true,childTrainable=true,lossWindow=false){
 const cfg=rules.clone().mergeWith(new IniFile(`[General]
VeteranRatio=1
FlightLevel=400
[VAN]
Strength=200
Armor=steel
Cost=120
ROT=15
Turret=yes
Sight=12
Trainable=${carrierTrainable?"yes":"no"}
CanPassiveAquire=no
CanRetaliate=no
Primary=F22DISPATCH
Spawns=F22CHILD
SpawnsNumber=1
SpawnRegenRate=600
SpawnReloadRate=5
[F22DISPATCH]
Damage=1
ROF=30
Range=10
Speed=100
Spawner=yes
Projectile=F22INSTANT
Warhead=DAMAGE
[F22INSTANT]
Inviso=yes
AG=yes
AA=no
[AircraftTypes]
0=F22CHILD
[F22CHILD]
Strength=40
Armor=steel
Cost=120
Owner=Indigo,Ochre
Speed=12
ROT=15
Sight=8
Landable=yes
AirportBound=no
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
Trainable=${childTrainable?"yes":"no"}
Spawned=yes
Ammo=1
FlightLevel=400
Primary=F22CHILDFIRE
ElitePrimary=F22CHILDELITE
CanPassiveAquire=no
CanRetaliate=no
[F22CHILDFIRE]
Damage=25
ROF=30
Range=5
Speed=100
Projectile=F22INSTANT
Warhead=DAMAGE
[F22CHILDELITE]
Damage=30
ROF=30
Range=5
Speed=100
Projectile=F22INSTANT
Warhead=DAMAGE
[VehicleTypes]
1=F22HUNTER
[F22HUNTER]
Strength=400
Armor=steel
Cost=120
Speed=7
ROT=15
Sight=10
Turret=yes
Owner=Indigo,Ochre
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Primary=F22HUNTFIRE
[F22HUNTFIRE]
Damage=1000
ROF=30
Range=6
Speed=100
Projectile=F22INSTANT
Warhead=DAMAGE
[BuildingTypes]
1=F22GOAL
[F22GOAL]
Strength=10
Armor=steel
Cost=121
Owner=Indigo,Ochre
CanPassiveAquire=no
CanRetaliate=no
[DEPOT]
Strength=10000
CanPassiveAquire=no
CanRetaliate=no
[Clear]
Amphibious=100%
Track=100%
Wheel=100%`));
 const graphics=art.clone().mergeWith(new IniFile("[F22CHILD]\nVoxel=yes\n[F22HUNTER]\nVoxel=yes\n[F22GOAL]\nFoundation=1x1"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored repeated carrier sortie XP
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
1=30026
[Structures]
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Amber,F22GOAL,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
3=Amber,F22GOAL,256,${lossWindow?30:27},23,0,None,0,0,1,Guard,0,0,0,0,0
4=Amber,F22GOAL,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0
1=Amber,F22HUNTER,256,23,21,0,Guard,None,0,0,0,0,0`);
 const {game,local,turns,actions}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
 const amber=game.getPlayerByName("Amber"),factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,amber.name);
 const remote=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remote.init();const remoteActions=new ActionsApi(game as any,factory,queue,amber);
 const objects=game.world.getAllObjects() as any[],carrier=objects.find(o=>o.name==="VAN"&&o.owner===local&&o.tile.rx===22&&o.tile.ry===22),hunter=objects.find(o=>o.name==="F22HUNTER"&&o.owner===amber);
 const targets=objects.filter(o=>o.name==="F22GOAL"&&o.owner===amber).sort((a,b)=>a.tile.ry-b.tile.ry);
 if(!carrier||!hunter||targets.length!==3)throw Error("Missing actual F22 carrier, hunter or three goal buildings");
 let child:any;const shoots:{tick:number;id:number;name:string;zone:number;owner:string;parent:number|null;weapon:string}[]=[],deaths:{tick:number;id:number;actor:number|null;parent:number|null;owner:string}[]=[],promotions:{tick:number;id:number;level:number}[]=[];
 const provenance:any[]=[];
 const observation=(kind:string,detail:Record<string,unknown>)=>{if(lossWindow)provenance.push({edition,kind,tick:game.currentTick,...detail});};
 const childState=(source:any)=>({id:source.id,owner:source.owner.name,zone:source.zone,tile:[source.tile.rx,source.tile.ry],spawned:source.isSpawned,destroyed:source.isDestroyed,crashing:source.isCrashing,parent:source.spawnLinkTrait?.getParent()?.id??null,parentDestroyed:source.spawnLinkTrait?.getParent()?.isDestroyed??null,ammo:source.ammoTrait?.ammo??null});
 const weaponIdentity=(source:any,weapon:any)=>({weapon:weapon?.name??null,weaponType:weapon?.type??null,primary:weapon===source.armedTrait?.primaryWeapon,secondary:weapon===source.armedTrait?.secondaryWeapon,death:weapon===source.armedTrait?.deathWeapon});
 const off=[game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject.name!=="F22CHILD"&&e.gameObject!==carrier)return;const source=e.gameObject;if(source.name==="F22CHILD"&&source.owner===local){child??=source;expect(source).toBe(child);}
  shoots.push({tick:game.currentTick,id:source.id,name:source.name,zone:source.zone,owner:source.owner.name,parent:source.spawnLinkTrait?.getParent()?.id??null,weapon:e.weapon.name});
  if(lossWindow&&source.name==="F22CHILD")observation("weapon-fire",{source:childState(source),identity:weaponIdentity(source,e.weapon)});}),
  game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(!lossWindow)return;const projectile=e.gameObject,source=projectile?.fromObject;if(projectile?.isProjectile?.()!==true||source?.name!=="F22CHILD")return;
   observation("projectile-spawn",{source:childState(source),identity:weaponIdentity(source,projectile.fromWeapon),projectileId:projectile.id,projectileTile:[projectile.tile.rx,projectile.tile.ry],targetId:projectile.target?.obj?.id??null,targetTile:projectile.target?.tile?[projectile.target.tile.rx,projectile.target.tile.ry]:null});}),
  game.events.subscribe(EventType.ObjectCrashing,(e:any)=>{if(lossWindow&&e.gameObject?.name==="F22CHILD")observation("crashing",{source:childState(e.gameObject)});}),
  game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(!targets.includes(e.target)&&e.target!==carrier&&e.target!==child)return;const actor=e.attackerInfo?.obj;deaths.push({tick:game.currentTick,id:e.target.id,actor:actor?.id??null,parent:actor?.spawnLinkTrait?.getParent()?.id??null,owner:e.target.owner.name});if(lossWindow&&(e.target===child||e.target===carrier))observation("destroy",{id:e.target.id,name:e.target.name,actor:actor?.id??null,owner:e.target.owner.name,crashing:e.target.isCrashing,spawned:e.target.isSpawned});}),
  game.events.subscribe(EventType.UnitPromote,(e:any)=>{if(e.target===carrier||e.target===child)promotions.push({tick:game.currentTick,id:e.target.id,level:e.level});})];
 const step=(actor=turns)=>{actor.doGameTurn(game.currentTick*actor.getTurnMillis());child??=(game.world.getAllObjects() as any[]).find(o=>o.name==="F22CHILD"&&o.owner===local&&o.spawnLinkTrait?.getParent()===carrier);};
 const wait=(until:()=>boolean,label:string,max=1000)=>{for(let i=0;i<max&&!until();i++)step();if(!until())throw Error("Actual F22 wait limit: "+label);};
 const xp=(o:any)=>o?.veteranTrait?.captureState()??{level:0,xp:0};
 const read=()=>({tick:game.currentTick,carrier:{id:carrier.id,spawned:carrier.isSpawned,destroyed:carrier.isDestroyed,xp:xp(carrier),stored:carrier.airSpawnTrait.availableSpawns},child:child?{id:child.id,owner:child.owner.name,spawned:child.isSpawned,destroyed:child.isDestroyed,crashing:child.isCrashing,zone:child.zone,ammo:child.ammoTrait.ammo,parent:child.spawnLinkTrait.getParent()?.id??null,xp:xp(child)}:null,targets:targets.map(t=>({id:t.id,hp:t.healthTrait.getHitPoints(),destroyed:t.isDestroyed})),shots:shoots.slice(),deaths:deaths.slice(),promotions:promotions.slice()});
 const sortie=(target:any)=>{
  const before=read();expect(before.carrier.stored).toBe(1);expect(target.healthTrait.getHitPoints()).toBe(10);expect(target.isDestroyed).toBe(false);
  actions.orderUnits([carrier.id],OrderType.Attack,target.id);
  wait(()=>target.isDestroyed,"actual linked target kill");const killed=read();expect(killed.child).not.toBeNull();
  const actual=shoots.slice(before.shots.length).filter(s=>s.name==="F22CHILD");expect(actual).toHaveLength(1);
  expect(actual[0]).toMatchObject({id:child.id,owner:"Blue",zone:ZoneType.Air,parent:carrier.id});
  expect(deaths.filter(d=>d.id===target.id)).toEqual([{tick:deaths.find(d=>d.id===target.id)!.tick,id:target.id,actor:child.id,parent:carrier.id,owner:"Amber"}]);
  // The original child must actually return, be unspawned into its parent's
  // manager, and recover its one ammunition before any fresh order.
  actions.orderUnits([carrier.id],OrderType.Stop);
  wait(()=>carrier.airSpawnTrait.availableSpawns===1&&!child.isSpawned&&!child.isDestroyed&&child.ammoTrait.ammo===1,"same child returned and reloaded");
  const settled=read();expect(settled.child?.id).toBe(killed.child?.id);expect(settled.child?.parent).toBe(carrier.id);expect(settled.child?.owner).toBe("Blue");
  expect(settled.shots.filter(s=>s.name==="F22CHILD")).toHaveLength(before.shots.filter(s=>s.name==="F22CHILD").length+1);
  return {before,killed,settled,weapon:actual[0].weapon};
 };
 return {game,local,carrier,hunter,targets,turns,remote,remoteActions,actions,step,wait,read,sortie,provenance,dispose(){off.forEach(f=>f());remote.dispose();turns.dispose();game.dispose();}};
}
function repeated(edition:NpatchEdition,carrierTrainable=true,childTrainable=true){
 const s=scenario(edition,carrierTrainable,childTrainable);
 try{
  expect(s.read().carrier).toMatchObject({stored:1,xp:{level:0,xp:0}});expect(s.read().child).toBeNull();
  const rows=s.targets.map(t=>s.sortie(t));const awarded=edition==="extended-169"&&carrierTrainable&&childTrainable;
  const expectedChild=childTrainable?[1,2,2]:[0,0,0],expectedCarrier=awarded?[1,2,2]:[0,0,0];
  expect(rows.map(r=>r.settled.child?.xp)).toEqual(expectedChild.map(level=>({level,xp:0})));
  expect(rows.map(r=>r.settled.carrier.xp)).toEqual(expectedCarrier.map(level=>({level,xp:0})));
  expect(new Set(rows.map(r=>r.settled.child?.id)).size).toBe(1);
  expect(rows.map(r=>r.weapon)).toEqual(childTrainable?["F22CHILDFIRE","F22CHILDFIRE","F22CHILDELITE"]:["F22CHILDFIRE","F22CHILDFIRE","F22CHILDFIRE"]);
  const observed=s.read();expect(observed.targets.every(t=>t.destroyed)).toBe(true);expect(observed.deaths).toHaveLength(3);
  expect(observed.promotions.filter(p=>p.id===s.carrier.id).map(p=>p.level)).toEqual(awarded?[1,2]:[]);
  expect(observed.promotions.filter(p=>p.id===observed.child?.id).map(p=>p.level)).toEqual(childTrainable?[1,2]:[]);
  return {edition,carrierTrainable,childTrainable,sorties:rows.map(r=>({target:r.killed.deaths.at(-1),weapon:r.weapon,child:r.settled.child,carrier:r.settled.carrier})),promotions:observed.promotions};
 }finally{s.dispose();}
}
function loseBeforeShot(edition:NpatchEdition){
 // Use only this loss control's farther second goal. It remains in the
 // carrier's authored Range=10 but requires actual child flight into Range=5.
 // Repeated-sortie fixtures retain their original map geometry and timing.
 const s=scenario(edition,true,true,true);
 try{
  const first=s.sortie(s.targets[0]);const childId=first.settled.child!.id,shotsBefore=first.settled.shots.filter(x=>x.name==="F22CHILD").length;
  expect(s.provenance.map(r=>r.kind)).toEqual(["projectile-spawn","weapon-fire"]);
  expect([s.targets[1].tile.rx,s.targets[1].tile.ry]).toEqual([30,23]);
  s.actions.orderUnits([s.carrier.id],OrderType.Attack,s.targets[1].id);
  // The first actual diagnostic established that waiting until Air before
  // ordering the hunter let the new child fire three ticks before the hunter.
  // Admit the genuine enemy order immediately after this real dispatch/link,
  // never before dispatch and never by seeding a task/frame/ammo/HP.
  const dispatched=()=>s.read().shots.slice(first.settled.shots.length).filter(x=>x.id===s.carrier.id&&x.weapon==="F22DISPATCH");
  s.wait(()=>dispatched().length>0,"genuine second carrier dispatch");
  const launch=s.read(),dispatches=dispatched();expect(dispatches).toHaveLength(1);
  expect(dispatches[0]).toMatchObject({id:s.carrier.id,owner:"Blue",name:"VAN",weapon:"F22DISPATCH",zone:ZoneType.Ground});
  expect(launch.carrier).toMatchObject({spawned:true,destroyed:false,stored:0,xp:first.settled.carrier.xp});
  expect(launch.child).toMatchObject({id:childId,owner:"Blue",parent:s.carrier.id,spawned:true,destroyed:false,crashing:false,ammo:1,xp:first.settled.child!.xp});
  expect(launch.shots.filter(x=>x.name==="F22CHILD")).toHaveLength(shotsBefore);expect(launch.targets[1]).toMatchObject({hp:10,destroyed:false});
  s.remoteActions.orderUnits([s.hunter.id],OrderType.Attack,s.carrier.id);s.step(s.remote);
  const admitted=s.read();expect(admitted.tick).toBe(launch.tick+1);expect(s.hunter.attackTrait.currentTarget?.obj).toBe(s.carrier);
  s.wait(()=>!s.carrier.isDestroyed&&s.read().child?.spawned===true&&s.read().child?.zone===ZoneType.Air,"genuine airborne linked second sortie before enemy lethal action");
  const flying=s.read();expect(flying.child).toMatchObject({id:childId,owner:"Blue",parent:s.carrier.id,spawned:true,destroyed:false,crashing:false,zone:ZoneType.Air});
  expect(flying.carrier.destroyed).toBe(false);expect(flying.tick).toBeGreaterThan(dispatches[0].tick);
  expect(flying.shots.filter(x=>x.name==="F22CHILD")).toHaveLength(shotsBefore);expect(flying.targets[1].hp).toBe(10);
  s.wait(()=>s.carrier.isDestroyed,"actual Amber attack destroyed Blue carrier");const lost=s.read();
  expect(lost.deaths.find(d=>d.id===s.carrier.id)?.tick).toBeGreaterThanOrEqual(flying.tick);
  expect(lost.deaths.some(d=>d.id===s.carrier.id&&d.actor===s.hunter.id&&d.owner==="Blue")).toBe(true);expect(lost.carrier.xp).toEqual(first.settled.carrier.xp);
  // This fixture intentionally concerns loss BEFORE the next child's shot,
  // not an invented delayed shot or post-impact attribution. The original
  // manager's actual crash/disposal must end the second sortie.
  expect(lost.shots.filter(x=>x.name==="F22CHILD")).toHaveLength(shotsBefore);
  expect(lost.child?.crashing||lost.child?.destroyed).toBe(true);
  expect(lost.child).toMatchObject({id:childId,parent:s.carrier.id,spawned:true,destroyed:false,crashing:true,zone:ZoneType.Air,ammo:1,xp:first.settled.child!.xp});
  s.wait(()=>s.read().child?.destroyed===true&&!s.read().child?.spawned,"genuine linked child terminal destruction");
  const after=s.read();expect(after.child?.id).toBe(childId);expect(after.child?.xp).toEqual(first.settled.child?.xp);expect(after.carrier.xp).toEqual(first.settled.carrier.xp);
  // An actual DeathWeapon is a distinct equipped Weapon instance even
  // when the ordinary crash fallback uses the same rules/name as Primary.
  // Observe both WeaponFire and Projectile ObjectSpawn; no row is discarded.
  const rows=s.provenance;
  expect(shotsBefore).toBe(1);
  expect(rows.map(r=>r.kind)).toEqual(["projectile-spawn","weapon-fire","destroy","crashing","projectile-spawn","weapon-fire","destroy"]);
  const [primaryProjectile,primaryFire,carrierDeath,crash,deathProjectile,deathFire,childDeath]=rows;
  const primaryIdentity={weapon:"F22CHILDFIRE",weaponType:WeaponType.Primary,primary:true,secondary:false,death:false};
  const deathIdentity={weapon:"F22CHILDFIRE",weaponType:WeaponType.DeathWeapon,primary:false,secondary:false,death:true};
  const airborneSource={id:childId,owner:"Blue",zone:ZoneType.Air,spawned:true,destroyed:false,crashing:false,parent:s.carrier.id,parentDestroyed:false,ammo:1};
  expect(primaryProjectile).toMatchObject({edition,identity:primaryIdentity,source:airborneSource,targetId:s.targets[0].id,targetTile:[s.targets[0].tile.rx,s.targets[0].tile.ry]});
  expect(primaryFire).toMatchObject({edition,tick:primaryProjectile.tick,identity:primaryIdentity,source:airborneSource});
  expect(primaryFire.tick).toBe(first.killed.shots.find(r=>r.id===childId)!.tick);
  expect(primaryFire.tick).toBeLessThan(dispatches[0].tick);
  expect(carrierDeath).toMatchObject({edition,id:s.carrier.id,name:"VAN",actor:s.hunter.id,owner:"Blue",crashing:false,spawned:true});
  expect(carrierDeath.tick).toBe(after.deaths.find(d=>d.id===s.carrier.id)!.tick);
  expect(crash).toMatchObject({edition,source:{...airborneSource,crashing:true,parentDestroyed:true}});
  expect(crash.tick).toBeGreaterThanOrEqual(carrierDeath.tick);
  expect(crash.tick).toBeLessThan(deathFire.tick);
  const terminalSource={...airborneSource,zone:ZoneType.Ground,destroyed:true,crashing:true,parentDestroyed:true};
  expect(deathProjectile).toMatchObject({edition,identity:deathIdentity,source:terminalSource,targetId:childId,targetTile:deathProjectile.source.tile,projectileTile:deathProjectile.source.tile});
  expect(deathFire).toMatchObject({edition,tick:deathProjectile.tick,identity:deathIdentity,source:terminalSource});
  expect(deathProjectile.projectileId).not.toBe(primaryProjectile.projectileId);
  expect(deathFire.tick).toBeGreaterThanOrEqual(lost.tick);
  expect(childDeath).toMatchObject({edition,tick:deathFire.tick,id:childId,name:"F22CHILD",actor:s.hunter.id,owner:"Blue",crashing:true,spawned:true});
  expect(after.deaths.filter(d=>d.id===childId)).toEqual([{tick:childDeath.tick,id:childId,actor:s.hunter.id,parent:null,owner:"Blue"}]);
  expect(after.tick).toBe(childDeath.tick+1);
  expect(after.child).toMatchObject({id:childId,owner:"Blue",parent:s.carrier.id,spawned:false,destroyed:true,crashing:true,zone:ZoneType.Ground,ammo:1});
  expect(after.targets[1]).toMatchObject({hp:10,destroyed:false});
   expect(after.targets).toEqual(first.settled.targets);
   expect(after.shots.filter(x=>x.id===s.carrier.id)).toHaveLength(first.settled.shots.filter(x=>x.id===s.carrier.id).length+1);
  expect(after.shots.filter(x=>x.name==="F22CHILD")).toEqual([
   ...first.settled.shots.filter(x=>x.name==="F22CHILD"),
   {tick:deathFire.tick,id:childId,name:"F22CHILD",zone:ZoneType.Ground,owner:"Blue",parent:s.carrier.id,weapon:"F22CHILDFIRE"}
  ]);
  expect(after.deaths.filter(d=>d.id===s.targets[1].id)).toEqual([]);
  expect(after.promotions).toEqual(first.settled.promotions);
  expect(first.settled.child?.xp).toEqual({level:1,xp:0});
  expect(first.settled.carrier.xp).toEqual({level:edition==="extended-169"?1:0,xp:0});
  console.log("NPATCH_F22_CRASH_PROVENANCE "+JSON.stringify({edition,rows,retainedTarget:after.targets[1],terminalChild:after.child,carrierXP:after.carrier.xp}));
  return {edition,carrier:lost.carrier,child:after.child,first:first.settled.deaths,loss:after.deaths,retainedTarget:after.targets[1],
   dispatch:dispatches[0],launchTick:launch.tick,hostileAdmissionTick:admitted.tick,airborneTick:flying.tick,carrierLostTick:lost.tick};
 }finally{s.dispose();}
}
test("F22 same genuine aircraft returns, reloads and earns two promotions independently with live carrier on three sorties",()=>{
 const r=repeated("extended-169");console.log("NPATCH_F22_SORTIES "+JSON.stringify(r));
});
test("F22 stock and either untrainable participant retain their own ordinary rank eligibility on actual repeated sorties",()=>{
 repeated("none");repeated("extended-169",false,true);repeated("extended-169",true,false);
});
// Separate loss controls: ordinary second attack must never fire; exactly
// one legitimate same-name terminal DeathWeapon is required in both profiles.
test("F22 genuine enemy carrier destruction ends a linked second sortie before ordinary fire, with one terminal DeathWeapon and no further credit",()=>{
 const r=loseBeforeShot("extended-169");console.log("NPATCH_F22_LOSS "+JSON.stringify(r));
});
test("F22 stock same genuine enemy carrier destruction has only the terminal DeathWeapon",()=>{
 const r=loseBeforeShot("none");console.log("NPATCH_F22_LOSS "+JSON.stringify(r));
});
