import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {OrderType} from "@/game/order/OrderType";
import {AttackOrder} from "@/game/order/AttackOrder";
import {PointerType} from "@/engine/type/PointerType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {EventType} from "@/game/event/EventType";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export interface OrganicRepairOptions {edition?:NpatchEdition;ordinary?:boolean;mode?:number;aresMode?:boolean;damagedGarage?:boolean;repairSpread?:number;airport?:boolean;airportOwner?:"Blue"|"Azure"|"Amber";repairEngineer?:boolean;voiceFixture?:{nativeIfv?:boolean;global?:string;perType?:string};}
/** Real paid authored vehicles and infantry, actual loading, and direct
 * player repair orders. Targets start with authored map damage and identical
 * armor; neither their health nor the selected IFV slot is assigned by tests. */
export function startOrganicRepair({edition="extended-169",ordinary=false,mode=1,aresMode=false,damagedGarage=false,repairSpread=0,airport=false,airportOwner="Blue",repairEngineer=true,voiceFixture}:OrganicRepairOptions={}){
    const cfg=rules.clone(),graphics=art.clone(),ifvName=voiceFixture?.nativeIfv?"FV":"FIELDVAN",hostName=ordinary?"MENDER":ifvName;
    cfg.mergeWith(new IniFile(`[AudioVisual]
${voiceFixture?.global?"VoiceIFVRepair="+voiceFixture.global:""}
[General]
BuildSpeed=0.15
MaximumQueuedObjects=4
[DEPOT]
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Power=100
Sight=12
[BuildingTypes]
1=GARAGE
2=BARRACK
[GARAGE]
Factory=UnitType
WeaponsFactory=yes
Strength=300
Cost=200
Owner=Indigo,Ochre
Power=20
Sight=10
[BARRACK]
Factory=InfantryType
Strength=300
Cost=200
Owner=Indigo,Ochre
Power=20
Sight=10
[InfantryTypes]
1=RIDER
[RIDER]
Strength=100
Cost=100
TechLevel=1
Prerequisite=BARRACK
Owner=Indigo,Ochre
Speed=6
Sight=5
Size=1
Engineer=${repairEngineer?"yes":"no"}
IFVMode=${mode}
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[VehicleTypes]
1=${ifvName}
2=MENDER
3=HUSK
4=PLATE
[${ifvName}]
${voiceFixture?"VoiceAttack=GenericAttack"+(voiceFixture.perType?"\nVoiceIFVRepair="+voiceFixture.perType:""):""}
Strength=100
Cost=160
TechLevel=1
Prerequisite=GARAGE
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=10
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Selectable=yes
IsSelectableCombatant=yes
Gunner=yes
Passengers=1
SizeLimit=1
Turret=yes
TurretCount=3
NormalTurretWeapon=0
NormalTurretIndex=0
RepairTurretWeapon=${mode}
RepairTurretIndex=${mode}
${aresMode?"WeaponTurretIndex1=0\nWeaponTurretIndex3=2\nWeaponUIName3=AuthoredRepair":""}
WeaponCount=3
Weapon1=STANDARD
Weapon2=${mode===1?"MEND":"STANDARD"}
Weapon3=${mode===2?"MEND":"STANDARD"}
CanPassiveAquire=no
CanRetaliate=no
[MENDER]
${voiceFixture?"VoiceAttack=GenericAttack":""}
Strength=100
Cost=160
TechLevel=1
Prerequisite=GARAGE
Owner=Indigo,Ochre
Speed=6
ROT=10
Sight=10
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Turret=yes
Primary=MEND
CanPassiveAquire=no
CanRetaliate=no
[HUSK]
Strength=100
Cost=100
Organic=yes
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=8
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
[PLATE]
Strength=100
Cost=100
Organic=no
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=8
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
[STANDARD]
Damage=5
ROF=30
Range=8
Speed=100
Projectile=GAME_INSTANT
Warhead=DAMAGE
[MEND]
Damage=-25
ROF=12
Range=8
Speed=100
Projectile=GAME_INSTANT
Warhead=MENDWH
[Warheads]
1=MENDWH
[MENDWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=${repairSpread}
[GAME_INSTANT]
Inviso=yes
AG=yes
AA=no
[Clear]
Track=100%
Wheel=100%
Foot=100%`));
    if(airport)cfg.mergeWith(new IniFile(`[MultiplayerDialogSettings]
AlliesAllowed=yes
[General]
FlightLevel=256
[BuildingTypes]
3=PAD
4=ALT
[PAD]
Strength=500
Owner=Indigo,Ochre
Sight=20
Helipad=yes
NumberOfDocks=1
[ALT]
Strength=500
Owner=Indigo,Ochre
Sight=20
Helipad=yes
NumberOfDocks=1
[AircraftTypes]
0=FIGHTER
[FIGHTER]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Sight=12
Speed=16
ROT=15
Landable=yes
AirportBound=yes
Fighter=yes
Dock=PAD,ALT
MovementZone=Fly
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
SpeedType=Winged
MoveToShroud=yes
IsSelectableCombatant=yes
CanPassiveAquire=no
[Clear]
Winged=100%`));
    if(airport)graphics.mergeWith(new IniFile("[FIGHTER]\nVoxel=yes\n[PAD]\nFoundation=1x1\nDockingOffset0=0,0,0\n[ALT]\nFoundation=1x1\nDockingOffset0=0,0,0"));
    graphics.mergeWith(new IniFile(`[GARAGE]\nFoundation=3x2\n[BARRACK]\nFoundation=2x2\n[${ifvName}]\nVoxel=yes\n[MENDER]\nVoxel=yes\n[HUSK]\nVoxel=yes\n[PLATE]\nVoxel=yes\n[RIDER]`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored organic direct IFV repair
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
${airportOwner==="Azure"?"2=24026":""}
[Structures]
0=Blue,DEPOT,256,18,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Blue,GARAGE,${damagedGarage?128:256},23,19,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,BARRACK,256,20,22,0,None,0,0,1,Guard,0,0,0,0,0
3=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
${airport?`4=${airportOwner},PAD,256,22,26,0,None,0,0,1,Guard,0,0,0,0,0\n5=${airportOwner},ALT,256,27,23,0,None,0,0,1,Guard,0,0,0,0,0`:""}
${airportOwner==="Azure"?"6=Azure,DEPOT,256,24,27,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Units]
0=Blue,HUSK,128,26,24,0,Guard,None,0,0,0,0,0,0
1=Blue,PLATE,128,28,21,0,Guard,None,0,0,0,0,0,0
2=Blue,HUSK,128,27,26,0,Guard,None,0,0,0,0,0,0
3=Amber,HUSK,256,29,25,0,Guard,None,0,0,0,0,0,0
${airport?`[Aircraft]\n0=${airportOwner},FIGHTER,128,22,25,0,None,None,0,0,0,Guard,None,0`:""}
`);
    const {game,local,actions,turns,factory,queue}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,airportOwner==="Azure");
    const unit=(name:string)=>local.getOwnedObjects(true).find(o=>o.name===name);
    const garage=unit("GARAGE")!,husks=local.getOwnedObjects(true).filter(o=>o.name==="HUSK").sort((a,b)=>a.id-b.id),husk=husks[0],forcedHusk=husks[1],plate=unit("PLATE")!,enemy=game.getPlayerByName("Amber").getOwnedObjects().find(o=>o.name==="HUSK")!;
    const produced:{name:string;id:number;value:number;tick:number}[]=[],shots:{name:string;tick:number}[]=[],impacts:{wh:string;at:number[];tick:number}[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target.owner===local)produced.push({name:e.target.name,id:e.target.id,value:e.target.purchaseValue,tick:game.currentTick});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject.name===hostName)shots.push({name:e.weapon.name,tick:game.currentTick});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourceObject?.name===hostName)impacts.push({wh:e.target.rules.name,at:[e.centerTile.rx,e.centerTile.ry],tick:game.currentTick});});
    const pos=(o:any)=>[o.tile.rx,o.tile.ry];
    const hp=()=>({organic:husk.healthTrait.getHitPoints(),forceOrganic:forcedHusk.healthTrait.getHitPoints(),normal:plate.healthTrait.getHitPoints()});
    let trace:string[]|undefined,traceState:()=>unknown=()=>null;
    const beginTrace=()=>trace=[];
    const getTrace=()=>trace??[];
    const step=(n=1)=>{while(n-->0){
        turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        if(trace)trace.push(JSON.stringify({state:traceState(),hash:game.getHash()}));
    }};
    const wait=(p:()=>boolean,label:string,max=1400)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error(label+" "+JSON.stringify({hp:hp(),produced,owned:local.getOwnedObjects(true).map(o=>[o.name,o.id,pos(o)]),tick:game.currentTick}));};
    try{
        step(45);const initial={credits:local.credits,hp:hp()};
        actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,hostName,1);
        wait(()=>!!unit(hostName)&&!garage.factoryTrait.deliveringUnit,"Paid repair host did not emerge");
        const host=unit(hostName)!;
        actions.orderUnits([host.id],OrderType.Move,25,23);wait(()=>pos(host).join(",")==="25,23","Repair host did not move");
        step(25);
        const defaultMode={weapon:host.armedTrait.primaryWeapon?.name,slot:host.armedTrait.getSpecialWeaponIndex(),mode:host.gunnerTrait?.getIfvMode()?.mode??null,turret:host.turretNo??null};
        let passenger:any=null;
        if(!ordinary){
            actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"RIDER",1);
            wait(()=>!!unit("RIDER"),"Paid engineer not produced");passenger=unit("RIDER")!;
            step(45);actions.orderUnits([passenger.id],OrderType.EnterTransport,host.id);
            wait(()=>host.transportTrait.units.includes(passenger)&&host.armedTrait.primaryWeapon?.name==="MEND","Engineer failed boarding or repair slot selection");
        }
        const booked={tick:game.currentTick,credits:local.credits,host:host.id,hostValue:host.purchaseValue,passenger:passenger?.id??null,passengerValue:passenger?.purchaseValue??null,
            engineer:!!passenger?.rules.engineer,contained:passenger?host.transportTrait.units.includes(passenger):false,passengerSpawned:passenger?.isSpawned??null,
            gunner:!!host.gunnerTrait,aresIfv:!!host.rules.ares?.ifv.weaponTurretIndexes.size,turret:host.turretNo??null,weapon:host.armedTrait.primaryWeapon?.name,mode:host.gunnerTrait?.getIfvMode()?.mode??null,slot:host.armedTrait.getSpecialWeaponIndex(),hp:hp()};
        traceState=()=>({tick:game.currentTick,hp:hp(),host:host.id,at:pos(host),weapon:host.armedTrait.primaryWeapon?.name,slot:host.armedTrait.getSpecialWeaponIndex(),
            mode:host.gunnerTrait?.getIfvMode()?.mode??null,passengers:host.transportTrait?.units.map((p:any)=>p.id)??[],passengerSpawned:passenger?.isSpawned??null,
            shots:shots.slice(),impacts:impacts.slice(),credits:local.credits,enemyHP:enemy.healthTrait.getHitPoints()});
        const attempt=(target:any,force=false)=>{
            const ref=game.createTarget(target,target.tile),order=new AttackOrder(game,{forceAttack:force,noIvanBomb:true}).set(host,ref);
            const selected=host.attackTrait.selectWeaponVersus(host,ref,game,force),valid=order.isValid();
            const repairCursor=valid&&order.getPointerType(false,[host])===PointerType.RepairMove;
            const before=hp(),shotStart=shots.length,impactStart=impacts.length,credits=local.credits;
            actions.orderUnits([host.id],force?OrderType.ForceAttack:OrderType.Attack,target.id);
            step(90);actions.orderUnits([host.id],OrderType.Stop);step(18);
            return {id:target.id,at:pos(target),organic:target.rules.organic,force,selected:selected?.name??null,valid,repairCursor,before,after:hp(),
                creditsDelta:local.credits-credits,shots:shots.slice(shotStart),impacts:impacts.slice(impactStart)};
        };
        const exercise=()=>{
            const organic=attempt(husk),forced=attempt(forcedHusk,true),normal=attempt(plate);
            let unloaded:any=null,standardAttack:any=null;
            // The separately tracked Ares empty-passenger mode-reset issue is
            // not part of B37; Ares-tagged cases qualify the occupied route.
            if(!ordinary&&!aresMode){
                actions.orderUnits([host.id],OrderType.Deploy,host.id);
                wait(()=>passenger.isSpawned&&host.armedTrait.primaryWeapon?.name==="STANDARD","Engineer failed disembark or ordinary slot not restored");
                unloaded={weapon:host.armedTrait.primaryWeapon?.name,mode:host.gunnerTrait.getIfvMode()?.mode,slot:host.armedTrait.getSpecialWeaponIndex(),turret:host.turretNo??null,passengerSpawned:passenger.isSpawned,
                    passenger:passenger.id,passengers:host.transportTrait.units.map((p:any)=>p.id)};
                const hpBefore=enemy.healthTrait.getHitPoints(),selected=host.attackTrait.selectWeaponVersus(host,game.createTarget(enemy,enemy.tile),game);
                const shotStart=shots.length;actions.orderUnits([host.id],OrderType.Attack,enemy.id);step(80);actions.orderUnits([host.id],OrderType.Stop);step(3);
                standardAttack={selected:selected?.name??null,before:hpBefore,after:enemy.healthTrait.getHitPoints(),shots:shots.slice(shotStart)};

            }
            return {initial,defaultMode,booked,organic,forced,normal,unloaded,standardAttack,produced};
        };
        return {game,actions,turns,factory,queue,step,wait,garage,plate,host,shots,impacts,produced,initial,booked,exercise,beginTrace,getTrace,unit,dispose(){turns.dispose();game.dispose();}};
    }catch(e){turns.dispose();game.dispose();throw e;}
}

export function runOrganicRepair(o:OrganicRepairOptions={}){
    const g=startOrganicRepair(o);try{return g.exercise();}finally{g.dispose();}
}
export function rebindOrganicRepair(){
    const a=startOrganicRepair({mode:2}),b=startOrganicRepair({mode:2});
    try{
        restoreExtensionState(b.game,JSON.parse(JSON.stringify(captureExtensionState(a.game))),{strict:true,superWeaponWorld:b.game});
        const initialEqual=a.game.getHash()===b.game.getHash()&&JSON.stringify(a.booked)===JSON.stringify(b.booked);
        a.beginTrace();b.beginTrace();const first=a.exercise(),second=b.exercise();
        const left=a.getTrace(),right=b.getTrace();
        return {first,compared:left.length,equal:initialEqual&&left.length===right.length&&left.every((s,i)=>s===right[i])&&JSON.stringify(first)===JSON.stringify(second)};
    }finally{a.dispose();b.dispose();}
}
