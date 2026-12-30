import {expect,test} from "bun:test";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {rules,art,solidOverlayPack} from "../helpers/AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "../helpers/AuthoredNpatchSkirmish";
type C={allow?:string;c4:string;stock?:boolean;mixed?:boolean;wheelSource?:boolean};
function battle(c:C){
 const cfg=rules.clone().mergeWith(new IniFile(`[General]
CloseEnough=0
[DEPOT]
Sight=15
Strength=500
CanC4=${c.c4}
${c.allow===undefined?"":"AllowAirstrike="+c.allow}
[VehicleTypes]
1=DESIGNATOR
[DESIGNATOR]
Strength=200
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=15
SpeedType=${c.wheelSource?"Wheel":"Track"}
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
Primary=Beacon
AirstrikeTeamType=TESTFLYER
AirstrikeTeam=1
[AircraftTypes]
0=TESTFLYER
[TESTFLYER]
Strength=40
Armor=steel
Cost=100
Owner=Indigo,Ochre
Speed=12
ROT=15
Sight=8
Landable=yes
AirportBound=no
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
Spawned=yes
Ammo=3
FlightLevel=400
[Beacon]
Damage=1
ROF=300
Range=10
Projectile=Flash
Warhead=MARK
FireOnce=yes
[Flash]
Inviso=yes
AG=yes
[Warheads]
1=MARK
[MARK]
Verses=${Array(11).fill("100%").join(",")}
Airstrike=yes
CellSpread=0
[Clear]
Wheel=100%
Track=100%
Foot=100%`));
 const graphics=art.clone().mergeWith(new IniFile("[DESIGNATOR]\nVoxel=yes\n[TESTFLYER]\nVoxel=yes"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored Phobos airstrike admission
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
[Structures]
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,23,23,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,DESIGNATOR,256,19,22,0,Guard,None,0,0,0,0,0,0
`);
 const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,c.mixed?"extended-169":"none",graphics,false,c.stock?"none":"0.4.0.2");
 const shooter:any=local.getOwnedObjects().find(o=>o.name==="DESIGNATOR")!;const target:any=game.getPlayerByName("Amber").getOwnedObjects().find(o=>o.name==="DEPOT")!;
 if(!shooter?.airstrikeTrait||!target)throw Error("missing actual designator/target");
 const shots:string[]=[];game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===shooter)shots.push(e.weapon.name);});
 const tick=()=>{if(!turns.doGameTurn(game.currentTick*turns.getTurnMillis()))throw Error("airstrike turn failed");};
 try {
  for(let i=0;i<5;i++)tick();const before=target.healthTrait.getHitPoints();
  actions.orderUnits([shooter.id],OrderType.Attack,target.id);
  for(let i=0;i<100&&!shooter.airstrikeTrait.isActive();i++)tick();
  return {before,after:target.healthTrait.getHitPoints(),shots,active:shooter.airstrikeTrait.isActive(),c4:target.rules.canC4};
 }finally{turns.dispose();game.dispose();}
}
for(const [name,c,active] of [
 ["default CanC4 allowed",{c4:"yes"},true],
 ["default CanC4 denied",{c4:"no"},false],
 ["explicit allow overrides CanC4 no",{c4:"no",allow:"yes"},true],
 ["explicit deny overrides CanC4 yes",{c4:"yes",allow:"no"},false],
 ["stock preserves original route",{c4:"yes",allow:"no",stock:true},true],
 ["mixed preserves original route",{c4:"yes",allow:"no",mixed:true},true],
 ["wheel designator keeps prior",{c4:"yes",allow:"no",wheelSource:true},true],
 ["malformed remains held",{c4:"yes",allow:"unknown"},true],
] as const)test("ordinary Phobos airstrike admission: "+name,()=>{
 const r=battle(c);expect(r.before).toBe(500);expect(r.after).toBe(500);expect(r.c4).toBe(c.c4==="yes");
 expect(r.active).toBe(active);expect(r.shots).toEqual(active?["Beacon"]:[]);
},30000);
