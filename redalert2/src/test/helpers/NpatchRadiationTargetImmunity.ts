import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventType} from "@/game/event/EventType";
import {AttackOrder} from "@/game/order/AttackOrder";
import {OrderType} from "@/game/order/OrderType";
import {PointerType} from "@/engine/type/PointerType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export type RadiationTargetCase={
    immune?: boolean; secondary?: boolean; nonRadiation?: boolean;
    stock?: boolean; mixed?: boolean; force?: boolean; passive?: boolean;
    wheel?: boolean; primaryArmorInvalid?: boolean;
};

/** Real authored player orders against placed infantry (no RadLevel field
 * creation, no injected hit or fabricated task, no real-world media). */
export function runNpatchRadiationTargetImmunity(c:RadiationTargetCase) {
    const np=c.stock?"none":"extended-169",ph=c.mixed?"0.4.0.2":"none";
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
NormalTargetingDelay=4
GuardAreaTargetingDelay=4
[DEPOT]
ThreatPosed=0
[VehicleTypes]
1=WATCH
[WATCH]
Strength=300
Armor=steel
Cost=100
Owner=Indigo,Ochre
Sight=15
ROT=10
Speed=6
SpeedType=${c.wheel?"Wheel":"Track"}
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=${c.passive?"yes":"no"}
CanRetaliate=no
Primary=Probe
${c.secondary?"Secondary=Fallback":""}
[InfantryTypes]
1=SUBJECT
[SUBJECT]
Strength=500
Armor=none
Owner=Indigo,Ochre
Speed=3
SpeedType=Foot
Sight=3
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
ThreatPosed=10
ImmuneToRadiation=${c.immune?"yes":"no"}
CanPassiveAquire=no
CanRetaliate=no
[Probe]
Damage=25
ROF=300
Range=8
Speed=100
Projectile=ProbeInstant
Warhead=PROBEWH
FireOnce=yes
[Fallback]
Damage=11
ROF=300
Range=8
Speed=100
Projectile=ProbeInstant
Warhead=DAMAGE
FireOnce=yes
[ProbeInstant]
Inviso=yes
AG=yes
[PROBEWH]
Verses=${Array(11).fill(c.primaryArmorInvalid?"0%":"100%").join(",")}
CellSpread=0
Radiation=${c.nonRadiation?"no":"yes"}
[DAMAGE]
Verses=${Array(11).fill("100%").join(",")}
CellSpread=0
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    const gfx=art.clone().mergeWith(new IniFile("[WATCH]\nVoxel=yes\n[SUBJECT]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored #169 radiation targeting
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
1=Amber,DEPOT,256,29,29,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,WATCH,256,19,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Amber,SUBJECT,256,22,22,1,Guard,0,None,0,0,0,0`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,np,gfx,false,ph);
    try {
        const actor:any=local.getOwnedObjects().find(o=>o.name==="WATCH");
        const target:any=game.world.getAllObjects().find(o=>o.name==="SUBJECT");
        if(!actor||!target||game.campaignMode!==false||game.rules.npatchEdition!==np||game.rules.phobosEdition!==ph||
            actor.owner!==local||actor.owner.isAi||!actor.owner.isCombatant()||!target.owner.isCombatant()||game.areFriendly(actor,target)||
            !actor.isVehicle()||actor.zone!==ZoneType.Ground||actor.onBridge||
            actor.rules.locomotor!==LocomotorType.Vehicle||actor.rules.movementZone!==MovementZone.Normal||
            actor.rules.speedType!==(c.wheel?SpeedType.Wheel:SpeedType.Track)||!!actor.ammoTrait||
            !target.isInfantry()||target.zone!==ZoneType.Ground||target.onBridge||
            target.rules.locomotor!==LocomotorType.Infantry||target.rules.movementZone!==MovementZone.Infantry||
            target.rules.speedType!==SpeedType.Foot||target.stance===StanceType.Paradrop||target.stance===StanceType.Deployed||
            target.rules.immuneToRadiation!==!!c.immune||!actor.primaryWeapon||
            !!actor.secondaryWeapon!==!!c.secondary||actor.primaryWeapon.warhead.rules.radiation===!!c.nonRadiation||
            actor.primaryWeapon.rules.radLevel!==0||actor.primaryWeapon.warhead.rules.cellSpread!==0||
            actor.attackTrait.canTargetArmor(actor.primaryWeapon.warhead.rules,target,{forceFire:false,passiveAcquire:false,retaliate:false})===!!c.primaryArmorInvalid)
            throw Error("Actual ordinary #169 source or victim preconditions not met");
        const shots:{tick:number;weapon:string}[]=[];
        game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor)shots.push({tick:game.currentTick,weapon:e.weapon.rules.name});});
        const step=(n:number)=>{for(let i=0;i<n;i++)if(!turns.doGameTurn(game.currentTick*turns.getTurnMillis()))throw Error("Actual radiation targeting turn refused");};
        const initial=target.healthTrait.getHitPoints();
        if(!c.passive)step(5);
        const order=new AttackOrder(game,{noIvanBomb:true,forceAttack:!!c.force}).set(actor,game.createTarget(target,target.tile));
        const rejected=order.rejectsNpatchRadiationImmunity(),valid=order.isValid(),pointer=order.getPointerType(false,[actor]);
        const start=[actor.tile.rx,actor.tile.ry];
        if(!c.passive)actions.orderUnits([actor.id],c.force?OrderType.ForceAttack:OrderType.Attack,target.id);
        step(100);
        return {initial,after:target.healthTrait.getHitPoints(),shots,rejected,valid,noAction:pointer===PointerType.NoAction,
            start,end:[actor.tile.rx,actor.tile.ry],tasks:actor.unitOrderTrait.hasTasks(),moving:actor.moveTrait.isMoving(),hasAmmoTrait:!!actor.ammoTrait};
    } finally {turns.dispose();game.dispose();}
}
