import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export const technicianCases=["amber","blue","captured","zero","omitted","invalid-id","vehicle-id","missing-side","no-survivor","override","stock"] as const;
export type TechnicianCase=typeof technicianCases[number];
export function technicianPilotSkirmish(mode:TechnicianCase) {
    const cfg=rules.clone(),graphics=art.clone(),ownerName=mode==="blue"?"Blue":"Amber";
    const names=["BASIC","BLUETECH","AMBERTECH","OVERRIDE"] as const;
    cfg.mergeWith(new IniFile(`[General]
AlliedCrew=BASIC
SovietCrew=BASIC
AlliedSurvivorDivisor=100
SovietSurvivorDivisor=100
RefundPercent=50%
[GDI]
Crew=BASIC
Technician=BLUETECH
[Nod]
Crew=BASIC
${mode==="missing-side"?"":"Technician="+(mode==="invalid-id"?"MISSING":mode==="vehicle-id"?"VAN":"AMBERTECH")}
[VehicleTypes]
1=CREWCAR
2=FIRER
[CREWCAR]
Strength=100
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Cost=200
Crewed=yes
CanPassiveAquire=no
CanRetaliate=no
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
${mode==="stock"?"":"Survivor.Pilots=1\nSurvivor.PilotChance="+(mode==="no-survivor"?"0":"100")}
${mode==="omitted"?"":"Crew.TechnicianChance="+(mode==="zero"?"0":"100")}
${mode==="override"?"Survivor.Side1=OVERRIDE":""}
[FIRER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=20
Turret=yes
Primary=BenchShot
CanPassiveAquire=no
CanRetaliate=no
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[MECHANIC]
Engineer=no
Primary=ControlShot
Sight=12
CanPassiveAquire=no
CanRetaliate=no
[ControlShot]
Damage=1
ROF=600
Range=12
Speed=100
Projectile=Flash
Warhead=ControlWH
[ControlWH]
MindControl=yes
MindControl.Permanent=yes
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[BenchShot]
Damage=200
ROF=600
Range=15
Speed=100
Projectile=Flash
Warhead=DAMAGE
[Flash]
Inviso=yes
AG=yes
[InfantryTypes]
${names.map((n,i)=>(i+1)+"="+n).join("\n")}
${names.map((n,i)=>"["+n+"]\nStrength="+[100,120,80,60][i]+"\nArmor=steel\nSpeed=6\nOwner=Indigo,Ochre\nMovementZone=Infantry\nLocomotor={4A582744-9839-11d1-B709-00A024DDAFD1}").join("\n")}
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[CREWCAR]\nVoxel=yes\n[FIRER]\nVoxel=yes\n"+names.map(n=>"["+n+"]").join("\n")));
    const map=new MapFile().fromString(`[Basic]
Name=Authored grounded technician pilot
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
0=Blue,DEPOT,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,28,23,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=${ownerName},CREWCAR,256,24,22,0,Guard,None,0,0,0,0,0,0
1=${ownerName==="Blue"||mode==="captured"?"Amber":"Blue"},FIRER,256,21,22,0,Guard,None,0,0,0,0,0,0
${mode==="captured"?"[Infantry]\n0=Blue,MECHANIC,256,24,21,1,Guard,0,None,0,0,0,0":""}`);
    const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    const amber=game.getPlayerByName("Amber"),factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const remote=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remote.init();
    const remoteApi=new ActionsApi(game as any,factory,queue,amber);
    const actor=ownerName==="Blue"||mode==="captured"?remote:turns,api=ownerName==="Blue"||mode==="captured"?remoteApi:actions;
    const trace:number[][]=[];
    const step=()=>{actor.doGameTurn(game.currentTick*actor.getTurnMillis());
        trace.push([game.currentTick,game.getHash(),game.prng.getHash()]);};
    const car=game.world.getAllObjects().find(o=>o.name==="CREWCAR")!,gun=game.world.getAllObjects().find(o=>o.name==="FIRER")!;
    let shots=0,deaths=0;
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===gun)shots++;});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===car)deaths++;});
    try {
        for(let n=0;n<30;n++)step();
        const initial={owner:car.owner.name,zone:car.zone,side:car.owner.country.sideDefinition?.id};
        if(mode==="captured"){
            const controller=game.world.getAllObjects().find(o=>o.name==="MECHANIC")!;
            actions.orderUnits([controller.id],OrderType.Attack,car.id);
            for(let n=0;n<180&&car.owner!==blue;n++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());
            if(car.owner!==blue||!car.mindControllableTrait?.isPermanent())throw Error("No actual permanent capture");
        }
        const destructionOwner=car.owner.name;
        api.orderUnits([gun.id],OrderType.Attack,car.id);
        for(let n=0;n<200&&!car.isDestroyed;n++)step();
        if(!car.isDestroyed)throw Error("No actual lethal shot");
        for(let n=0;n<15;n++)step();
        const pilots=game.world.getAllObjects().filter(o=>(names as readonly string[]).includes(o.name)&&o.isSpawned&&!o.isDestroyed)
            .map(o=>({type:o.name,owner:o.owner.name,health:o.healthTrait.getHitPoints(),max:o.healthTrait.getMaxHitPoints(),owned:o.owner.getOwnedObjects().includes(o),zone:o.zone}));
        return {initial,destructionOwner,pilots,shots,deaths,trace};
    }finally{turns.dispose();remote.dispose();game.dispose();}
}
