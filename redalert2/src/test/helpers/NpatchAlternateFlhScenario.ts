import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EventType } from "@/game/event/EventType";
import { OrderType } from "@/game/order/OrderType";
import { art,rules,solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

export type FlhClass="vehicle"|"infantry"|"building"|"aircraft";
export type FlhSlot="primary"|"elite"|"secondary";
export const authoredBaseFlh={
    primary:[64,48,28], elite:[78,-20,71], secondary:[-12,35,42],
};
export const authoredAlternateFlhs=[[18,10,4],[45,-75,14],[-8,31,26],[30,-50,-10],[0,99,50]];
export interface EmittedOrigin {
    id:number; tick:number; weapon:string; facing:number; ownerFacing:number;
    source:number[]; origin:number[]; target:number[];
}

/** Both simulation origin and visual path begin with an actual spawned
 * projectile, emitted through normal player Attack, not a constructed shot.
 * The optional render observer receives that same live projectile object.
 */
export function startNpatchAlternateFlhScenario(
    edition:NpatchEdition, flag?:boolean, kind:FlhClass="vehicle", slot:FlhSlot="primary",
    burst=8, rofAsDelay=true, missing:boolean|"non-finite"=false, otherFacing=false,
    observeProjectile?:(obj:any,game:any,sample:EmittedOrigin)=>void,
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
[${section}]
${kind==="aircraft"?0:1}=TESTFLH
[TESTFLH]
Strength=200
Cost=100
Armor=steel
Speed=12
ROT=25
Sight=12
Owner=Indigo,Ochre
Trainable=${slot==="elite"?"yes":"no"}
Primary=TestBeam
${slot==="secondary"?"Secondary=TestAlternate":""}
${slot==="elite"?"ElitePrimary=TestElite":""}
CanPassiveAquire=no
${classRules}
${flag===undefined?"":"UseAlternateFLH="+(flag?"yes":"no")}
${rofAsDelay?"UseROFAsBurstDelays=yes":""}
BurstDelay0=2
BurstDelay1=5
BurstDelay2=9
BurstDelay3=4
[TestBeam]
Damage=1
ROF=12
Burst=${burst}
Range=15
Speed=100
Projectile=TestInstant
Warhead=${slot==="secondary"?"TestBlocked":"DAMAGE"}
IsLaser=yes
LaserDuration=15
LaserThickness=8
[TestBlocked]
Verses=0%,0%,0%,0%,0%,0%,0%,0%,0%,0%,0%
[TestAlternate]
Damage=1
ROF=12
Burst=${burst}
Range=15
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
IsLaser=yes
LaserDuration=15
LaserThickness=8
[TestElite]
Damage=1
ROF=12
Burst=${burst}
Range=15
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
IsLaser=yes
LaserDuration=15
LaserThickness=8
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
    graphics.mergeWith(new IniFile(`[TESTFLH]
${kind==="building"?"Foundation=1x1":kind==="infantry"?"":"Voxel=yes"}
PrimaryFireFLH=${authoredBaseFlh.primary}
ElitePrimaryFireFLH=${authoredBaseFlh.elite}
SecondaryFireFLH=${authoredBaseFlh.secondary}
${authoredAlternateFlhs.map((v,i)=>missing&&i===2?(missing==="non-finite"?"AlternateFLH2=Infinity,0,0":""):"AlternateFLH"+i+"="+v.join(",")).join("\n")}
AlternateFLH5=400,500,600
`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored alternate firing origin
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
1=Amber,DEPOT,256,${otherFacing?"22,27":"27,22"},0,None,0,0,1,Guard,0,0,0,0,0
${kind==="building"?"2=Blue,TESTFLH,256,22,22,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Units]
${kind==="vehicle"?`0=Blue,TESTFLH,256,22,22,0,Guard,None,${slot==="elite"?2:0},0,0,0,0,0`:""}
[Infantry]
${kind==="infantry"?"0=Blue,TESTFLH,256,22,22,1,Guard,0,None,0,0,0,0,0":""}
[Aircraft]
${kind==="aircraft"?"0=Blue,TESTFLH,256,22,22,0,Guard,None,0,0,0,0,0,0,0":""}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const objs=game.world.getAllObjects() as any[];
    const shooter=objs.find(o=>o.name==="TESTFLH"&&o.owner===local);
    const target=objs.find(o=>o.name==="DEPOT"&&o.owner!==local);
    if(!shooter||!target)throw Error("Missing authored alternate FLH fixture");
    const origins:EmittedOrigin[]=[],shots:any[]=[];
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
        const obj=e.gameObject;
        if(!obj.isProjectile?.()||obj.fromObject!==shooter)return;
        const sample={id:obj.id,tick:game.currentTick,weapon:obj.fromWeapon.name,facing:obj.direction,
            ownerFacing:shooter.direction,source:shooter.position.worldPosition.toArray(),
            origin:obj.position.worldPosition.toArray(),target:obj.target.getWorldCoords().toArray()};
        origins.push(sample);
        observeProjectile?.(obj,game,sample);
    });
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject!==shooter)return;
        shots.push({tick:game.currentTick,weapon:e.weapon.name,index:e.weapon.getBurstsFired(),
            cooldown:e.weapon.getCooldownTicks()});
    });
    return {read:()=>({tick:game.currentTick,hp:target.healthTrait.getHitPoints(),origins:origins.slice(),shots:shots.slice(),
            rank:shooter.veteranLevel,air:shooter.zone===1}),
        attack:()=>actions.orderUnits([shooter.id],OrderType.Attack,target.id),
        move:()=>actions.orderUnits([shooter.id],OrderType.Move,23,23),
        stop:()=>actions.orderUnits([shooter.id],OrderType.Stop),
        step:()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis()),
        dispose(){turns.dispose();game.dispose();}
    };
}
