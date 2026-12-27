import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {EventType} from "@/game/event/EventType";
import {ParadropTask} from "@/game/gameobject/task/ParadropTask";

export function startCanopy(edition:NpatchEdition="extended-169", sw="AmerParaDrop", payload="PACKER",count=1,
        bomb="FREIGHTCANOPY", infantry="FOOTCANOPY") {
    const cfg=rules.clone(), graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
FlightLevel=256
ParadropPlane=PARACARRIER
ParadropRadius=1024
ParachuteMaxFallRate=-16
NoParachuteMaxFallRate=-16
Parachute=${infantry}
BombParachute=${bomb}
AmerParaDropInf=${payload}
AmerParaDropNum=${count}
AllyParaDropInf=${payload}
AllyParaDropNum=${count}
[AudioVisual]
Parachute=WRONGPARA
BombParachute=WRONGBOMB
[Animations]
0=FOOTCANOPY
1=FREIGHTCANOPY
2=WRONGPARA
3=WRONGBOMB
[BuildingTypes]
1=AIRFIELD
[AIRFIELD]
SuperWeapon=GIVEDROP
Strength=1000
Owner=Indigo,Ochre
Power=100
Sight=15
[SuperWeaponTypes]
0=GIVEDROP
[GIVEDROP]
Type=${sw}
RechargeTime=0.01
IsPowered=no
[AircraftTypes]
0=PARACARRIER
[PARACARRIER]
Speed=24
ROT=10
FlightLevel=256
Strength=200
Owner=Indigo,Ochre
Landable=no
AirportBound=no
MovementZone=Fly
SpeedType=Winged
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
[VehicleTypes]
1=PACKER
[PACKER]
Speed=6
Strength=150
ROT=5
CanPassiveAquire=no
Owner=Indigo,Ochre
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[Clear]
Wheel=100%
Track=100%
Winged=100%
Foot=100%
`));
    graphics.mergeWith(new IniFile("[AIRFIELD]\nFoundation=1x1\n[PACKER]\nVoxel=no\n[MECHANIC]\nSequence=FOOTSEQ\n[FOOTSEQ]\nReady=0,1,0\nParadrop=0,1,0\n[FOOTCANOPY]\nLoopCount=-1\n[FREIGHTCANOPY]\nLoopCount=-1\n[WRONGPARA]\nLoopCount=-1\n[PARACARRIER]\nVoxel=yes\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored canopy delivery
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
0=Blue,AIRFIELD,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,31,24,0,None,0,0,1,Guard,0,0,0,0,0
`);
    const {game,turns,actions,local}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    let launches=0;
    game.events.subscribe(EventType.SuperWeaponActivate,(e:any)=>{if(e.owner===local) launches++;});
    const av=game.rules.audioVisual as any;
    const objs=()=>game.world.getAllObjects() as any[];
    return {game, step:(n=1)=>{for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());},
        activate:()=>actions.activateSuperWeapon("GIVEDROP",{rx:24,ry:22}),
        read:()=>({tick:game.currentTick, launches, rules:[av.parachute,av.bombParachute??null],
            planes:objs().filter(o=>o.name==="PARACARRIER").map(o=>[o.id,o.tile.rx,o.tile.ry,o.tileElevation]),
            passengers:objs().filter(o=>o.name===payload && o.owner===local && (o.isVehicle()||o.isInfantry())).map(o=>({id:o.id,tile:[o.tile.rx,o.tile.ry],zone:o.zone,
                alt:o.position.worldPosition.y,fall:o.unitOrderTrait.getCurrentTask() instanceof ParadropTask,
                health:o.healthTrait.getHitPoints()})),
        }), dispose(){turns.dispose();game.dispose();}};
}
