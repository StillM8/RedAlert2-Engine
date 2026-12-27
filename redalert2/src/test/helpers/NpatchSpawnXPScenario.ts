import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { art,rules,solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "@/test/helpers/AuthoredNpatchSkirmish";
import type { NpatchEdition } from "@/extensions/npatch/Edition";

// Real carrier command, spawn manager, air movement, child firing and kill.
// Only the carrier exists on the initial map; no pre-created aircraft/link.
export function startNpatchSpawnXPScenario(edition:NpatchEdition,carrierTrainable=true,childTrainable=true,carrierElite=false, spawnOwnerModifier?:string, selectionProbe?:{childSelectable:boolean}) {
    const cfg=rules.clone(), graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
VeteranRatio=100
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
Primary=TestDispatch
Spawns=TESTFLYER
SpawnsNumber=1
SpawnRegenRate=600
SpawnReloadRate=5
${spawnOwnerModifier===undefined?"":"Experience.SpawnOwnerModifier="+spawnOwnerModifier}
[TestDispatch]
Damage=1
ROF=30
Range=10
Speed=100
Spawner=yes
Projectile=TestInstant
Warhead=DAMAGE
[TestInstant]
Inviso=yes
AG=yes
AA=no
[AircraftTypes]
0=TESTFLYER
[TESTFLYER]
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
Ammo=2
FlightLevel=400
Primary=TestChildFire
CanPassiveAquire=no
[TestChildFire]
Damage=25
ROF=30
Range=5
Speed=100
Projectile=TestInstant
Warhead=DAMAGE
[Clear]
Amphibious=100%
Track=100%
Wheel=100%
[DEPOT]
Strength=10
Cost=1200
`));
    if(selectionProbe) cfg.mergeWith(new IniFile(`[AircraftTypes]
1=PILOT
[TESTFLYER]
Selectable=${selectionProbe.childSelectable?"yes":"no"}
GroupAs=SALUTE
IsSelectableCombatant=yes
[PILOT]
Strength=40
Cost=75
Owner=Indigo,Ochre
Speed=10
ROT=10
Sight=4
Landable=yes
AirportBound=no
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
Spawned=no
Selectable=yes
GroupAs=SALUTE
IsSelectableCombatant=yes
CanPassiveAquire=no
Primary=TestChildFire`));
    if(selectionProbe)graphics.mergeWith(new IniFile("[PILOT]\nVoxel=yes"));
    graphics.mergeWith(new IniFile("[TESTFLYER]\nVoxel=yes\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored carrier XP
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
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,${carrierElite?2:0},0,0,0,0,0
${selectionProbe?"[Aircraft]\n0=Blue,PILOT,256,17,18,0,None,None,0,0,0,Guard,None,0":""}
`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const objects=game.world.getAllObjects() as any[];
    const carrier=objects.find(o=>o.name==="VAN"&&o.owner===local);
    const target=objects.find(o=>o.name==="DEPOT"&&o.owner!==local);
    if(!carrier||!target)throw Error("Missing carrier fixture");
    let child:any;
    const shots:any[]=[], defeats:any[]=[];
    const observeChild=()=>{
        child??=(game.world.getAllObjects() as any[]).find(o=>o.name==="TESTFLYER"&&o.spawnLinkTrait?.getParent()===carrier);
    };
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{
        if(e.gameObject===carrier||e.gameObject.name==="TESTFLYER"){
            if(e.gameObject.name==="TESTFLYER")child=e.gameObject;
            shots.push({unit:e.gameObject.name,weapon:e.weapon.name,tick:game.currentTick,zone:e.gameObject.zone});
        }
    });
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{
        if(e.target!==target)return;
        const actor=e.attackerInfo?.obj;
        defeats.push({unit:actor?.name,linked:actor?.spawnLinkTrait?.getParent()===carrier,tick:game.currentTick});
    });
    const xp=(o:any)=>o?.veteranTrait?.captureState()??{level:0,xp:0};
    return {
        live:{game,local,carrier,target,actions},
        read:()=>({tick:game.currentTick,targetHp:target.healthTrait.getHitPoints(),dead:target.isDestroyed,
            xp:[xp(carrier),xp(child)],stored:carrier.airSpawnTrait?.availableSpawns,childId:child?.id??null,
            childAirborne:child?.zone===ZoneType.Air,linked:child?.spawnLinkTrait?.getParent()===carrier,
            shots:shots.slice(),defeats:defeats.slice()}),
        attack:()=>actions.orderUnits([carrier.id],OrderType.Attack,target.id),
        step:()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());observeChild();},
        dispose(){turns.dispose();game.dispose();}
    };
}
