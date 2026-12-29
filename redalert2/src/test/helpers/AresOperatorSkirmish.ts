import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { ObjectType } from "@/engine/type/ObjectType";
import { OrderType } from "@/game/order/OrderType";
import { QueueType } from "@/game/player/production/ProductionQueue";
import { art,rules,solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export const operatorCases=["omitted","none","case-none","empty","driver","mixed","any","wrong","vehicle-driver","building-omitted","building-none","building-driver","building-vehicle"] as const;
type Mode=typeof operatorCases[number];
export function operatorSkirmish(mode:Mode,hostX=26) {
    const building=mode.startsWith("building"), vehicle=mode==="vehicle-driver"||mode==="building-vehicle";
    const requirement=(mode==="omitted"||mode==="building-omitted")?"":mode==="none"||mode==="building-none"?"Operator=none":mode==="case-none"?"Operator=  NoNe  ":mode==="empty"?"Operator=":mode==="any"?"Operator=_ANY_":mode==="wrong"?"Operator=UNKNOWN":mode==="mixed"?"Operator=none,RIDER":vehicle?"Operator=CARGO":"Operator=RIDER";
    const cfg=rules.clone(),graphics=art.clone();
    const hostKey=building?"DEPOT":"VAN";
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.3
MaximumQueuedObjects=5
[${hostKey}]
Strength=500
Cost=250
Owner=Indigo,Ochre
Armor=steel
Sight=10
Primary=OperatorProbe
CanPassiveAquire=no
ROT=10
Passengers=2
SizeLimit=2
${requirement}
${building?"Factory=InfantryType\nPower=100\nInfantryAbsorb=yes\nUnitAbsorb=yes":"Speed=6\nTurret=yes\nMovementZone=Normal\nSpeedType=Track"}
[OperatorProbe]
Damage=10
Range=12
ROF=30
Speed=100
Projectile=ProbeInstant
Warhead=DAMAGE
[ProbeInstant]
Inviso=yes
AG=yes
AA=no
[BuildingTypes]
1=TARGET
[TARGET]
Strength=5000
Owner=Indigo,Ochre
Armor=steel
Sight=4
[InfantryTypes]
1=RIDER
2=SCOUT
[RIDER]
Strength=100
Cost=100
Owner=Indigo,Ochre
TechLevel=1
Sight=4
Speed=6
Size=1
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[SCOUT]
Strength=100
Cost=100
Owner=Indigo,Ochre
TechLevel=1
Prerequisite=DEPOT
Sight=4
Speed=6
Size=1
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
[VehicleTypes]
1=CARGO
[CARGO]
ROT=10
Strength=100
Cost=100
Owner=Indigo,Ochre
TechLevel=1
Sight=4
Speed=6
Size=1
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[TARGET]\nFoundation=1x1\n[CARGO]\nVoxel=yes\n[RIDER]\n[SCOUT]"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored Operator gates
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
0=25025
1=37037
[Structures]
${building?`0=Blue,DEPOT,256,${hostX},25,0,None,0,0,1,Guard,0,0,0,0,0`:"0=Blue,DEPOT,256,25,21,0,None,0,0,1,Guard,0,0,0,0,0"}
1=Amber,TARGET,256,31,25,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
${building?"":`0=Blue,VAN,256,${hostX},25,0,Guard,None,0,0,0,0,0,0`}
${vehicle?"1=Blue,CARGO,256,22,25,0,Guard,None,0,0,0,0,0,0":""}
[Infantry]
${vehicle?"":"0=Blue,RIDER,256,22,25,1,Guard,0,None,0,0,0,0"}
1=Amber,MECHANIC,256,34,25,1,Guard,0,None,0,0,0,0`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    const host=local.getOwnedObjects().find(o=>o.name===hostKey) as any;
    const passenger=local.getOwnedObjects().find(o=>o.name===(vehicle?"CARGO":"RIDER")) as any;
    const target=game.world.getAllObjects().find(o=>o.name==="TARGET") as any;
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const step=(n:number)=>{while(n-->0)tick();};
    const read=()=>({tile:[host.tile.rx,host.tile.ry],trait:!!host.operatorTrait,offline:host.operatorTrait?.isOffline()??false,
        moveDisabled:host.moveTrait?.isDisabled?.()??false,attackDisabled:host.attackTrait?.isDisabled?.()??false,
        operator:host.rules.operator,any:host.rules.operatorAny,held:host.transportTrait?.units.map((u:any)=>u.name)??[],
        passengerSpawned:passenger.isSpawned,passengerTile:[passenger.tile.rx,passenger.tile.ry],passengerTasks:passenger.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name),hostTasks:host.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name),hostMove:host.moveTrait?.moveState,hasHold:!!host.transportTrait,targetHp:target.healthTrait.getHitPoints(),credits:local.credits,
        power:(local.powerTrait as any).power});
    const move=(x:number,y:number)=>{actions.orderUnits([host.id],OrderType.Move,x,y);step(65);return read();};
    const attack=()=>{actions.orderUnits([host.id],OrderType.Attack,target.id);step(80);actions.orderUnits([host.id],OrderType.Stop);step(3);return read();};
    try{
        step(4);const before=read();
        let emptyMove=building?undefined:move(27,25);
        const emptyAttack=attack();
        let paid:any;
        if(building){
            const bank=local.credits;
            actions.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"SCOUT",1);tick();
            const accepted=local.production.getQueue(QueueType.Infantry).currentSize;
            for(let i=0;i<600&&local.production.getQueue(QueueType.Infantry).currentSize;i++)tick();
            paid={accepted,spent:bank-local.credits,delivered:local.getOwnedObjects().filter(o=>o.name==="SCOUT"&&o.isSpawned).length,power:(local.powerTrait as any).power};
        }
        actions.orderUnits([passenger.id],building?OrderType.Occupy:OrderType.EnterTransport,host.id);
        for(let i=0;i<300&&!host.transportTrait?.units.length;i++)tick();
        step(5);const boarded=read();
        const boardedMove=building?undefined:move(28,25);
        const boardedAttack=attack();
        let unloaded,unloadedMove,unloadedAttack;
        if(!building){
            actions.orderUnits([host.id],OrderType.DeploySelected);
            for(let i=0;i<300&&host.transportTrait?.units.length;i++)tick();
            step(5);unloaded=read();unloadedMove=move(29,25);unloadedAttack=attack();
        }
        return {before,emptyMove,emptyAttack,paid,boarded,boardedMove,boardedAttack,unloaded,unloadedMove,unloadedAttack};
    }finally{turns.dispose();game.dispose();}
}
