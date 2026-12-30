import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
export type FilterConfig={target:"unit"|"building"|"infantry"|"owner"|"ally";mask?:string;houses?:string;stock?:boolean;mixed?:boolean;wheelSource?:boolean;wheelTarget?:boolean;passive?:boolean;infantrySource?:boolean;noAlternate?:boolean;occupierSource?:boolean};
export function runPhobosTargetFilter(c:FilterConfig){
 const cfg=rules.clone().mergeWith(new IniFile(`${c.target==="ally"?"[MultiplayerDialogSettings]\nAlliesAllowed=yes\n":""}[General]
CloseEnough=0
[DEPOT]
Sight=15
Strength=500
ThreatPosed=0
[VehicleTypes]
1=DRIVER
2=VICTIM
[DRIVER]
Strength=200
Cost=100
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=15
SpeedType=${c.wheelSource?"Wheel":"Track"}
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=${c.passive?"yes":"no"}
CanRetaliate=no
Primary=Probe
Secondary=Fallback
[VICTIM]
Strength=500
Armor=steel
Owner=Indigo,Ochre
Speed=3
Sight=2
ThreatPosed=10
SpeedType=${c.wheelTarget?"Wheel":"Track"}
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[InfantryTypes]
1=FOOT
${c.infantrySource?"2=FOOTSOURCE\n":""}[FOOT]
Strength=500
Armor=none
Owner=Indigo,Ochre
Speed=3
Sight=2
ThreatPosed=0
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
CanPassiveAquire=no
CanRetaliate=no
${c.infantrySource?`[FOOTSOURCE]
Strength=200
Cost=100
Armor=none
Owner=Indigo,Ochre
Speed=6
Sight=15
SpeedType=Foot
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=${c.passive?"yes":"no"}
CanRetaliate=no
Occupier=${c.occupierSource?"yes":"no"}
Primary=Probe
${c.noAlternate?"":"Secondary=Fallback"}
`:""}[Probe]
Damage=25
ROF=300
Range=10
Projectile=Flash
Warhead=DAMAGE
FireOnce=yes
${c.mask===undefined?"":"CanTarget="+c.mask}
${c.houses===undefined?"":"CanTargetHouses="+c.houses}
[Fallback]
Damage=11
ROF=300
Range=10
Projectile=Flash
Warhead=DAMAGE
FireOnce=yes
[Flash]
Inviso=yes
AG=yes
[DAMAGE]
Verses=${Array(11).fill("100%").join(",")}
Wood=yes
Wall=yes
CellSpread=0
[Clear]
Wheel=100%
Track=100%
Foot=100%`));
 const graphics=art.clone().mergeWith(new IniFile("[DRIVER]\nVoxel=yes\n[VICTIM]\nVoxel=yes\n[FOOT]"+(c.infantrySource?"\n[FOOTSOURCE]":"")));
 const map=new MapFile().fromString(`[Basic]
Name=Authored Phobos target filter
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=19019
1=36036
2=28023
[Structures]
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,23,23,0,None,0,0,1,Guard,0,0,0,0,0
2=Azure,DEPOT,256,28,23,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
${c.infantrySource?"":"0=Blue,DRIVER,256,19,22,0,Guard,None,0,0,0,0,0,0\n"}1=${c.target==="owner"?"Blue":c.target==="ally"?"Azure":"Amber"},VICTIM,256,22,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Amber,FOOT,256,21,23,1,Guard,0,None,0,0,0,0
${c.infantrySource?"1=Blue,FOOTSOURCE,256,19,22,1,Guard,0,None,0,0,0,0\n":""}`);
 const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,c.mixed?"extended-169":"none",graphics,true,c.stock?"none":"0.4.0.2");
 const shooter:any=local.getOwnedObjects().find(o=>o.name===(c.infantrySource?"FOOTSOURCE":"DRIVER"))!;
 const target:any=c.target==="building"?game.getPlayerByName("Amber").getOwnedObjects().find(o=>o.name==="DEPOT")!:game.world.getAllObjects().find(o=>o.name===(c.target==="infantry"?"FOOT":"VICTIM"))!;
 if(!shooter||!target)throw Error("missing real authored target filter objects");
 const shots:string[]=[];
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===shooter)shots.push(e.weapon.name);});
 const step=(n:number)=>{while(n-->0)if(!turns.doGameTurn(game.currentTick*turns.getTurnMillis()))throw Error("target filter turn failed");};
 try {
  // Lobby team IDs alone do not form alliances unless the authored rules
  // enable initial teams. Witness actual ownership and mutual diplomacy
  // before the ordinary queued order; never mock or replace the relation.
  if(c.infantrySource&&(!shooter.isInfantry()||shooter.zone!==ZoneType.Ground||shooter.onBridge||
      shooter.stance===StanceType.Deployed||shooter.stance===StanceType.Paradrop||
      shooter.rules.locomotor!==LocomotorType.Infantry||shooter.rules.speedType!==SpeedType.Foot||
      shooter.rules.movementZone!==MovementZone.Infantry||shooter.rules.organic!==true||
      shooter.rules.occupier!==!!c.occupierSource||!!shooter.secondaryWeapon===!!c.noAlternate))
    throw Error("target filter ordinary placed infantry source precondition");
  const expectedOwner=c.target==="owner"?"Blue":c.target==="ally"?"Azure":"Amber";
  if(shooter.owner!==local||target.owner!==game.getPlayerByName(expectedOwner))throw Error("target filter owner precondition");
  const allied=c.target==="ally";
  if(game.alliances.areAllied(shooter.owner,target.owner)!==allied||
     game.alliances.areAllied(target.owner,shooter.owner)!==allied||
     game.alliances.areAllied(local,game.getPlayerByName("Amber"))||
     game.alliances.areAllied(game.getPlayerByName("Amber"),local))throw Error("target filter mutual alliance precondition");
  if(!c.passive)step(5);const before=target.healthTrait.getHitPoints();
  if(!c.passive)actions.orderUnits([shooter.id],c.target==="owner"||c.target==="ally"?OrderType.ForceAttack:OrderType.Attack,target.id);
  step(100);return {before,after:target.healthTrait.getHitPoints(),shots};
 }finally{turns.dispose();game.dispose();}
}
