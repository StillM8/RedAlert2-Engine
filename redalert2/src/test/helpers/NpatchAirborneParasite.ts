import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export function runAirborneParasite(edition:NpatchEdition="extended-169",fly=true,external=false,tryOrder=false){
 const cfg=rules.clone().mergeWith(new IniFile(`[General]
FlightLevel=400
NoParachuteMaxFallRate=-16
[AircraftTypes]
1=HELI
[HELI]
Strength=100
Armor=steel
Owner=Indigo,Ochre
Speed=12
ROT=15
Sight=6
Landable=yes
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
SpeedType=Winged
Crashable=yes
AirportBound=no
MoveToShroud=yes
Parasiteable=yes
CanPassiveAquire=no
CanRetaliate=no
Passengers=2
SizeLimit=2
[VehicleTypes]
1=DRONE
2=GUN
[DRONE]
Strength=100
Armor=light
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=9
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
SpeedType=Track
Primary=Infect
CanPassiveAquire=no
CanRetaliate=no
Organic=no
[Infect]
Range=8
Damage=25
ROF=60
Speed=100
Projectile=Flash
Warhead=InfestWH
LimboLaunch=yes
[Flash]
Inviso=yes
AG=yes
AA=yes
[InfestWH]
Parasite=yes
Paralyzes=0
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[GUN]
Strength=150
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=14
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
SpeedType=Track
Primary=Kill
CanPassiveAquire=no
CanRetaliate=no
Turret=yes
[Kill]
Range=12
ROF=600
Damage=200
Speed=100
Projectile=Flash
Warhead=DAMAGE
[Clear]
Track=100%
Wheel=100%`));
 const graphics=art.clone().mergeWith(new IniFile("[DRONE]\nVoxel=yes\n[HELI]\nVoxel=yes\n[GUN]\nVoxel=yes"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored airborne parasite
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
1=Amber,DEPOT,256,29,25,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,DRONE,256,22,22,0,Guard,None,0,0,0,0,0,0
1=Blue,GUN,256,20,24,0,Guard,None,0,0,0,0,0,0
[Aircraft]
0=Amber,HELI,256,24,22,0,Guard,None,0,0,0,0,0,0,0`);
 const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
 const amber=game.getPlayerByName("Amber");
 const objects=game.world.getAllObjects() as any[],host=objects.find(o=>o.name==="HELI"),drone=objects.find(o=>o.name==="DRONE"),gun=objects.find(o=>o.name==="GUN");
 if(!host||!drone||!gun)throw Error("Missing aircraft or parasite");
 const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
 const other=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});other.init();
 const amberActions=new ActionsApi(game as any,factory,queue,amber);
 let active=turns;
 const events:any[]=[];
 const unit=(o:any)=>({id:o.id,hp:o.healthTrait.getHitPoints(),zone:o.zone,alt:o.position.worldPosition.y,
   tile:[o.tile?.rx,o.tile?.ry],spawned:o.isSpawned,dead:o.isDestroyed,crash:o.isCrashing,limbo:!!o.limboData,
   task:o.unitOrderTrait?.getCurrentTask()?.getDeterministicState()?.type??null});
 const add=(kind:string,e:any,object:any)=>{events.push({kind,tick:game.currentTick,id:object.id,host:unit(host),drone:unit(drone),killer:e.attackerInfo?.obj?.id??e.attacker?.obj?.id??null,amount:e.damageHitPoints??null});};
 game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(e.gameObject===drone||e.target===drone)add("spawn",e,drone);});
 game.events.subscribe(EventType.ObjectCrashing,(e:any)=>{if(e.gameObject===host)add("crash",e,host);});
 game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===host||e.target===drone)add("death",e,e.target);});
 game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===host)add("damage",e,host);});
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===drone||e.gameObject===gun)add("fire",e,e.gameObject);});
 const read=()=>({tick:game.currentTick,hash:game.getHash(),host:unit(host),drone:unit(drone),parasite:host.parasiteableTrait?.getParasite()?.id??null,
   ledger:{blueKilled:local.getUnitsKilled(),blueLost:local.getUnitsLost(),amberKilled:amber.getUnitsKilled(),amberLost:amber.getUnitsLost()},
   hostOwner:host.owner.name,droneOwner:drone.owner.name,ownerHasDrone:local.getOwnedObjects(true).includes(drone),events:events.slice()});
 const tick=()=>active.doGameTurn(game.currentTick*active.getTurnMillis());
 const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
 const until=(p:()=>boolean,label:string,n=700)=>{for(let i=0;i<n&&!p();i++)tick();if(!p())throw Error(label+" "+JSON.stringify(read()));};
 try{
   step(5);const initial=read();
   actions.orderUnits([drone.id],OrderType.Attack,host.id);
   until(()=>host.parasiteableTrait?.getParasite()===drone,"Actual infestation failed");
   const infested=read();
   let airborne:any;
   if(fly){
      active=other;amberActions.orderUnits([host.id],OrderType.Move,30,24);
      until(()=>host.zone===ZoneType.Air&&host.position.worldPosition.y>=400,"Infested aircraft did not take off");
      // A landable aircraft will come down again at its destination. Send
      // a succession of real traversals before its actual lethal infest tick.
      airborne=read();
   }
   if(external){active=turns;actions.orderUnits([gun.id],OrderType.Attack,host.id);}
   let ejected:any,refusal:any,attempted=false,attemptedStop=false;const trace:any[]=[];
   for(let i=0;i<650&&(!host.isDestroyed||(!drone.isDestroyed&&!ejected));i++){
      if(fly&&!external&&host.isSpawned&&!host.isCrashing&&!host.isDestroyed&&i%18===0){
         active=other;amberActions.orderUnits([host.id],OrderType.Move,i%36===0?23:30,i%36===0?24:22);
      }
      tick();
      if(!ejected&&drone.isSpawned){
         ejected=read();
         if(tryOrder){
            // A real mid-fall descriptor must not be silently dropped by
            // the unqualified strict order-task restore path.
            const state=drone.unitOrderTrait.captureState(),hash=game.getHash();
            let message="";try{drone.unitOrderTrait.restoreState(state,{strict:true,game,resolveObjectById:(id:number)=>game.world.getObjectById(id)});}catch(e){message=String(e);}
            refusal={message,unchanged:game.getHash()===hash&&JSON.stringify(drone.unitOrderTrait.captureState())===JSON.stringify(state),state};
            active=turns;actions.orderUnits([drone.id],OrderType.Move,21,24);attempted=true;
         }
      }
      else if(tryOrder&&attempted&&!attemptedStop&&!drone.isDestroyed){
         actions.orderUnits([drone.id],OrderType.Stop);attemptedStop=true;
      }
      if(ejected&&!drone.isDestroyed)trace.push({tick:game.currentTick,alt:drone.position.worldPosition.y,zone:drone.zone,tile:[drone.tile.rx,drone.tile.ry],hash:game.getHash()});
   }
   for(let i=0;i<140&&!drone.isDestroyed;i++){
      tick();trace.push({tick:game.currentTick,alt:drone.position.worldPosition.y,zone:drone.zone,tile:[drone.tile.rx,drone.tile.ry],hash:game.getHash()});
   }
   return {initial,infested,airborne,ejected,trace,refusal,attempted,attemptedStop,final:read(),air:ZoneType.Air,ground:ZoneType.Ground};
 }finally{turns.dispose();other.dispose();game.dispose();}
}
