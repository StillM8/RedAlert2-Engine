import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {LocomotorType} from "@/game/type/LocomotorType";
import {MovementZone} from "@/game/type/MovementZone";
import {SpeedType} from "@/game/type/SpeedType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export type CivilianEnemyCase = {
    tag?: "yes"|"no"|"malformed"|"list";
    profile?: "ordinary"|"npatch"|"phobos"|"mixed";
    insignificant?: boolean;
    zeroThreat?: boolean;
    illegal?: boolean;
    occupier?: boolean;
    areaGuard?: boolean;
    manual?: boolean;
};

/** The neutral actor is created from the original authored map by the real
 * GameFactory, with the genuine MultiplayPassive Civilian country. Its owner
 * is never changed and no simulated shot/target is injected by the fixture. */
export function runAresCivilianEnemy(c: CivilianEnemyCase) {
    const np=c.profile==="npatch"||c.profile==="mixed"?"extended-169":"none";
    const ph=c.profile==="phobos"||c.profile==="mixed"?"0.4.0.2":"none";
    const authored=c.tag==="list"?"CivilianEnemy[]=yes\nCivilianEnemy[]=no":c.tag===undefined?"":"CivilianEnemy="+c.tag;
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
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=${c.manual?"no":"yes"}
CanRetaliate=no
DefaultToGuardArea=${c.areaGuard?"yes":"no"}
Primary=Probe
[InfantryTypes]
1=CIVTARGET
[CIVTARGET]
Strength=500
Armor=none
Owner=Indigo,Ochre
Speed=3
SpeedType=Foot
Sight=3
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Civilian=yes
ThreatPosed=${c.zeroThreat?0:10}
Insignificant=${c.insignificant?"yes":"no"}
LegalTarget=${c.illegal?"no":"yes"}
Occupier=${c.occupier?"yes":"no"}
CanPassiveAquire=no
CanRetaliate=no
${authored}
[Probe]
Damage=25
ROF=300
Range=8
Speed=100
Projectile=ProbeInstant
Warhead=DAMAGE
FireOnce=yes
[ProbeInstant]
Inviso=yes
AG=yes
[DAMAGE]
Verses=${Array(11).fill("100%").join(",")}
CellSpread=0
[Clear]
Track=100%
Foot=100%`));
    const gfx=art.clone().mergeWith(new IniFile("[WATCH]\nVoxel=yes\n[CIVTARGET]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored opposing passive-house infantry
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
0=Civilian,CIVTARGET,256,22,22,1,Guard,0,None,0,0,0,0`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,np,gfx,false,ph);
    try {
        const guard:any=local.getOwnedObjects().find(o=>o.name==="WATCH");
        const victim:any=game.world.getAllObjects().find(o=>o.name==="CIVTARGET");
        if(!guard||!victim)throw Error("Actual placed neutral infantry or guard missing");
        const owner=victim.owner;
        if(owner!==game.getCivilianPlayer()||owner.isNeutral!==true||owner.country?.isMultiplayerPassive!==true||
            owner.isCombatant()||guard.owner!==local||local.isAi||!local.isCombatant()||
            game.campaignMode!==false||game.rules.npatchEdition!==np||game.rules.phobosEdition!==ph||
            !guard.isVehicle()||guard.zone!==ZoneType.Ground||guard.onBridge||
            guard.rules.locomotor!==LocomotorType.Vehicle||guard.rules.movementZone!==MovementZone.Normal||
            guard.rules.speedType!==SpeedType.Track||!guard.primaryWeapon||!!guard.secondaryWeapon||!!guard.ammoTrait||
            !victim.isInfantry()||victim.zone!==ZoneType.Ground||victim.onBridge||
            victim.rules.locomotor!==LocomotorType.Infantry||victim.rules.movementZone!==MovementZone.Infantry||
            victim.rules.speedType!==SpeedType.Foot||victim.stance===StanceType.Paradrop||victim.stance===StanceType.Deployed||
            victim.rules.civilian!==true||victim.rules.insignificant!==!!c.insignificant||
            victim.rules.legalTarget===!!c.illegal||victim.rules.occupier!==!!c.occupier||
            victim.rules.threatPosed!==(c.zeroThreat?0:10)||game.areFriendly(guard,victim)||
            game.alliances.areAllied(local,owner)||game.alliances.areAllied(owner,local))throw Error("Authored acquisition preconditions not met");
        if(c.tag==="list"&&!Array.isArray(victim.rules.ini.get("CivilianEnemy")))throw Error("CivilianEnemy list not retained");
        const shots:{tick:number;weapon:string}[]=[];
        game.events.subscribe(EventType.WeaponFire,(e:any)=>{
            if(e.gameObject===guard)shots.push({tick:game.currentTick,weapon:e.weapon.rules.name});
        });
        const step=(n:number)=>{for(let i=0;i<n;i++)if(!turns.doGameTurn(game.currentTick*turns.getTurnMillis()))throw Error("Civilian enemy actual turn refused");};
        const initial=victim.healthTrait.getHitPoints(),roster=game.getAllPlayers().map(p=>p);
        if(c.manual){step(5);actions.orderUnits([guard.id],OrderType.Attack,victim.id);}
        step(100);
        if(guard.guardMode!==!!c.areaGuard)throw Error("Unexpected authored guard mode");
        if(victim.owner!==owner||owner.isNeutral!==true||owner.country.isMultiplayerPassive!==true||owner.isCombatant()||
            game.getAllPlayers().some((p,i)=>p!==roster[i])||game.getAllPlayers().length!==roster.length||
            guard.owner!==local||game.areFriendly(guard,victim)||game.alliances.areAllied(local,owner)||game.alliances.areAllied(owner,local))
            throw Error("Ordinary target classification changed house identity or diplomacy");
        return {initial,after:victim.healthTrait.getHitPoints(),shots};
    } finally {turns.dispose();game.dispose();}
}
