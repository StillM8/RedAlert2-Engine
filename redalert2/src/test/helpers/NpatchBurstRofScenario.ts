import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { art,rules,solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
export type BurstClass="vehicle"|"infantry"|"building"|"aircraft";

/** A normal Attack order on a distant, stationary enemy structure. Record
 * the actual firing event tick, active weapon timing and resulting HP without
 * modifying weapon state, health, cooldown, flh or the target.
 */
export function startNpatchBurstRofScenario(
    edition:NpatchEdition, kind:BurstClass="vehicle", flag?:boolean,
    burst=5, rof=12, explicitDelays=false, secondary=false, elite=false,
) {
    const cfg=rules.clone(), graphics=art.clone();
    const section={vehicle:"VehicleTypes",infantry:"InfantryTypes",building:"BuildingTypes",aircraft:"AircraftTypes"}[kind];
    const classRules={
        vehicle:"Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}\nTurret=yes",
        infantry:"Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}\nMovementZone=Infantry",
        building:"Powered=no",
        aircraft:"Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}\nMovementZone=Fly\nLandable=yes\nAirportBound=no\nFlightLevel=400\nFighter=yes",
    }[kind];
    cfg.mergeWith(new IniFile(`[General]
FlightLevel=400
VeteranRatio=100
VeteranROF=0.5
[${section}]
${kind==="aircraft"?0:1}=TESTBURSTER
[TESTBURSTER]
Strength=200
Cost=100
Armor=steel
Speed=12
ROT=15
Sight=12
Owner=Indigo,Ochre
Trainable=${elite?"yes":"no"}
${elite?"EliteAbilities=ROF":""}
Primary=TestBurst
${secondary?"Secondary=TestAlternate":""}
CanPassiveAquire=no
${classRules}
${flag===undefined?"":"UseROFAsBurstDelays="+(flag?"yes":"no")}
BurstDelay0=${explicitDelays?rof:2}
BurstDelay1=${explicitDelays?rof:5}
BurstDelay2=${explicitDelays?rof:9}
BurstDelay3=${explicitDelays?rof:4}
[TestBurst]
Damage=1
ROF=${rof}
Burst=${burst}
Range=10
Speed=100
Projectile=TestInstant
Warhead=${secondary?"TestBlocked":"DAMAGE"}
[TestBlocked]
Verses=0%,0%,0%,0%,0%,0%,0%,0%,0%,0%,0%
[TestAlternate]
Damage=1
ROF=7
Burst=3
Range=10
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[TestInstant]
Inviso=yes
AA=no
AG=yes
[DEPOT]
Strength=10000
[Clear]
Amphibious=100%
Track=100%
Wheel=100%
`));
    graphics.mergeWith(new IniFile("[TESTBURSTER]\n"+(kind==="building"?"Foundation=1x1":kind==="infantry"?"":"Voxel=yes")+"\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored burst timing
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
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
${kind==="building"?"2=Blue,TESTBURSTER,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Units]
${kind==="vehicle"?`0=Blue,TESTBURSTER,256,22,22,0,Guard,None,${elite?2:0},0,0,0,0,0`:""}
[Infantry]
${kind==="infantry"?"0=Blue,TESTBURSTER,256,22,22,1,Guard,0,None,0,0,0,0,0":""}
[Aircraft]
${kind==="aircraft"?"0=Blue,TESTBURSTER,256,22,22,0,Guard,None,0,0,0,0,0,0,0":""}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const objs=game.world.getAllObjects() as any[];
    const shooter=objs.find(o=>o.name==="TESTBURSTER"&&o.owner===local);
    const target=objs.find(o=>o.name==="DEPOT"&&o.owner!==local);
    if(!shooter||!target)throw Error("Missing authored burst fixture");
    const shots:any[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject!==shooter)return;
        const weapon=e.weapon;
        shots.push({tick:game.currentTick,weapon:weapon.name,zone:shooter.zone,
            cooldown:weapon.getCooldownTicks(),left:weapon.captureState().burstsLeft,
            index:weapon.getBurstsFired()});
    });
    return {
        read:()=>({tick:game.currentTick,hp:target.healthTrait.getHitPoints(),shots:shots.slice(),
            shooterTile:[shooter.tile.rx,shooter.tile.ry],air:shooter.zone===1,rank:shooter.veteranLevel}),
        attack:()=>actions.orderUnits([shooter.id],OrderType.Attack,target.id),
        move:()=>actions.orderUnits([shooter.id],OrderType.Move,23,23),
        stop:()=>actions.orderUnits([shooter.id],OrderType.Stop),
        step:()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis()),
        dispose(){turns.dispose();game.dispose();}
    };
}
