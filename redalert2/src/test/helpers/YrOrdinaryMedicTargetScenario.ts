import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EngineType} from "@/engine/EngineType";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionType} from "@/game/action/ActionType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {OrderType} from "@/game/order/OrderType";
import {AttackOrder} from "@/game/order/AttackOrder";
import {NotifyHeal} from "@/game/gameobject/trait/interface/NotifyHeal";
import {EventType} from "@/game/event/EventType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {Replay} from "@/network/gamestate/Replay";
import {BoxedVar} from "@/util/BoxedVar";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {findOwnedTargetOrderTick} from "./OwnedWeaponDamageEvidence";
import type {YrAreaArmorProfile} from "@/game/rules/YrOrdinaryAreaArmorPolicy";

export const mountedYr={id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge} as const;
export interface MedicCase {profile?:YrAreaArmorProfile|null;infantryTarget?:boolean;vehicleSource?:boolean;organicVehicle?:boolean;healthy?:boolean;force?:boolean;}
function ensure(v:unknown,label:string):asserts v {if(!v)throw Error(label);}
function setup(c:MedicCase){
 const cfg=rules.clone().mergeWith(new IniFile(`[Indigo]
Armor=1
Firepower=1
[Ochre]
Armor=1
Firepower=1
[DEPOT]
Sight=14
[InfantryTypes]
1=MEDIC
2=FOOTMAN
[MEDIC]
Strength=100
Cost=200
Owner=Indigo,Ochre
Speed=6
ROT=8
Sight=10
Armor=none
Fearless=yes
Fraidycat=no
Organic=yes
Primary=MEND
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[FOOTMAN]
Strength=100
Owner=Indigo,Ochre
Speed=6
ROT=8
Sight=8
Armor=none
Fearless=yes
Fraidycat=no
Organic=yes
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[VehicleTypes]
1=HEALVAN
[VAN]
Strength=100
Speed=6
ROT=100
Sight=14
Armor=steel
Organic=${c.organicVehicle?"yes":"no"}
MovementZone=Normal
SpeedType=Track
CanPassiveAquire=no
CanRetaliate=no
[HEALVAN]
Strength=100
Owner=Indigo,Ochre
Speed=6
ROT=100
Sight=14
Armor=steel
Primary=MEND
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[MEND]
Damage=-10
ROF=8
Range=8
Speed=100
Projectile=MEDFLASH
Warhead=MEDWH
[MEDFLASH]
Inviso=yes
AG=yes
[Warheads]
1=MEDWH
[MEDWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
AffectsOwner=yes
AffectsAllies=yes
[AudioVisual]
ConditionGreen=1
ConditionYellow=.5
ConditionRed=.25
[Clear]
Foot=100%
Track=100%`));
 const ar=art.clone().mergeWith(new IniFile("[MEDIC]\n[FOOTMAN]\n[HEALVAN]\nVoxel=yes"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary infantry medic target witness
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
[Structures]
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,${c.healthy?256:128},24,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
${c.vehicleSource?"1=Blue,HEALVAN,256,21,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":""}
[Infantry]
${c.vehicleSource?"":"0=Blue,MEDIC,256,21,20,1,Guard,0,None,0,0,0,0,0"}
1=Blue,FOOTMAN,${c.healthy?256:128},23,18,1,Guard,0,None,0,0,0,0,0`);
 const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Medic,fixture.ini,standard,yes"),()=>cfg);
 const opts={gameSpeed:5,gameMode:1,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,
  cratesAppear:false,superWeapons:false,humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
 const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy","none","none",undefined,c.profile===null?undefined:c.profile??mountedYr);
 const blue=game.getPlayerByName("Blue");game.init(blue);game.start();
 const source=blue.getOwnedObjects().find(o=>o.name===(c.vehicleSource?"HEALVAN":"MEDIC")) as any;
 const target=blue.getOwnedObjects().find(o=>o.name===(c.infantryTarget?"FOOTMAN":"VAN")) as any;
 ensure(source&&target,"authored healer/target missing");
 const observe=()=>({tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),wallet:blue.credits,
   hp:target.healthTrait.getHitPoints(),actorCell:[source.tile.rx,source.tile.ry],targetCell:[target.tile.rx,target.tile.ry],
   targetId:target.id,sourceId:source.id,sourceZone:source.zone,targetZone:target.zone,
   targetOwner:target.owner.name,sourceOwner:source.owner.name,
   task:source.unitOrderTrait.getCurrentTask()?.constructor.name??null});
 const heals:any[]=[];
 // Observe the actual HealthTrait healing notification; negative weapon
 // delivery does not dispatch the positive InflictDamage event.
 target.traits.add({[NotifyHeal.onHeal]:(unit:any,world:any,amount:number,healer:any)=>{
  ensure(unit===target&&world===game&&healer===source&&amount>0,"unattributed actual heal");
  heals.push({tick:game.currentTick,amount,hp:target.healthTrait.getHitPoints()});
 }});
 return {game,opts,blue,source,target,observe,heals};
}
export function replayMedicCase(c:MedicCase,serial:string){
 const {game,blue,observe}=setup(c),r=new Replay();r.unserialize(serial);
 const f=new ActionFactory();new ActionFactoryReg().register(f,game,blue.name);
 const viewer=new ReplayTurnManager(game,r,f);viewer.init();const rows:ReturnType<typeof observe>[]=[];
 try{while(game.currentTick<r.finishedTick){ensure(viewer.doGameTurn(game.currentTick*viewer.getTurnMillis()),"recorded turn refused");rows.push(observe());}
 viewer.doGameTurn(game.currentTick*viewer.getTurnMillis());ensure(viewer.isFinished(),"viewer not finished");return rows;
 }finally{viewer.dispose();game.dispose();}
}
export function playMedicCase(c:MedicCase={}){
 const {game,opts,blue,source,target,observe,heals}=setup(c);
 const weapon=source.primaryWeapon,r=new Replay();r.gameOpts=opts;r.gameTimestamp=game.startTimestamp;r.name="Authored ordinary medic";
 const recorder=new ReplayRecorder(game,r),f=new ActionFactory(),q=new ActionQueue();new ActionFactoryReg().register(f,game,blue.name);
 const turn=new SoloPlayTurnManager(game,blue,q,undefined,recorder);turn.init();
 const api=new ActionsApi(game as any,f,q,blue),rows:ReturnType<typeof observe>[]=[],fires:any[]=[],projectiles:any[]=[];
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===source){ensure(e.weapon===weapon,"other weapon");fires.push({tick:game.currentTick,targetId:source.attackTrait.currentTarget?.obj?.id,weapon:e.weapon.rules.name});}});
 game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{const p=e.gameObject;if(p.isProjectile?.()&&p.fromObject===source){
  ensure(p.fromWeapon===weapon,"other projectile");projectiles.push({tick:game.currentTick,target:p.target.obj?.id,raw:weapon.rules.damage});
 }});
 try{
  ensure(source.zone===ZoneType.Ground&&target.zone===ZoneType.Ground&&source.owner===blue&&target.owner===blue,"wrong ground ownership");
  const start=observe(),ref=game.createTarget(target,target.tile);
  const ordinary=new AttackOrder(game,{forceAttack:false,noIvanBomb:true}).set(source,ref);
  const force=new AttackOrder(game,{forceAttack:true,noIvanBomb:true}).set(source,ref);
  const valid=ordinary.isValid()&&ordinary.isAllowed(),forceValid=force.isValid()&&force.isAllowed(),
      canTarget=weapon.targeting.canTarget(target,target.tile,game,false,false);
  const orderType=c.force?OrderType.ForceAttack:OrderType.Attack;
  const at=game.currentTick;api.orderUnits([source.id],orderType,target.id);
  for(let i=0;i<150;i++){ensure(turn.doGameTurn(game.currentTick*turn.getTurnMillis()),"actual turn refused");rows.push(observe());}
  const wire=findOwnedTargetOrderTick(r.actionRecords,{playerId:game.getPlayerNumber(blue),minimumTick:at,actorId:source.id,targetId:target.id,
   selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order:orderType});
  r.finish(game.currentTick);return {start,final:observe(),valid,forceValid,canTarget,wire,heals,fires,projectiles,rows,serial:r.serialize(),
    actions:r.actionRecords.map(a=>({tick:a.tick,type:a.actionType,data:Array.from(a.data),player:a.playerId}))};
 }finally{turn.dispose();game.dispose();}
}
