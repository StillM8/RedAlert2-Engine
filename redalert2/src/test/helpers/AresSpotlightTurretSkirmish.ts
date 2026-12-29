import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { art,rules,solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";

export const spotlightTurretCases=["turret","body","default-body","no-turret","body-no-turret","disabled","turret-east-only66"] as const;
type Mode=typeof spotlightTurretCases[number];
export function spotlightTurretSkirmish(mode:Mode) {
    const hullOnly=mode==="no-turret"||mode==="body-no-turret",eastOnly=mode==="turret-east-only66";
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[VehicleTypes]
1=LIGHT
2=NORTH
3=EAST
[LIGHT]
Strength=500
Cost=100
Owner=Indigo,Ochre
Sight=3
Speed=5
ROT=15
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Turret=${hullOnly?"no":"yes"}
Primary=PointerProbe
CanPassiveAquire=no
HasSpotlight=${mode==="disabled"?"no":"yes"}
Spotlight.Distance=1024
${mode==="default-body"?"":`Spotlight.AttachedTo=${["turret","no-turret","disabled","turret-east-only66"].includes(mode)?"turret":"body"}`}
[PointerProbe]
Damage=10
Range=6
ROF=30
Speed=100
Projectile=ProbeInstant
Warhead=DAMAGE
[ProbeInstant]
Inviso=yes
AG=yes
AA=no
[NORTH]
Strength=1000
Cost=100
Owner=Indigo,Ochre
Sight=1
Speed=5
ROT=15
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[EAST]
Strength=1000
Cost=100
Owner=Indigo,Ochre
Sight=1
Speed=5
ROT=15
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile("[LIGHT]\nVoxel=yes\n[NORTH]\nVoxel=yes\n[EAST]\nVoxel=yes"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored spotlight hull and turret alignment
MultiplayerOnly=yes
[Map]
Size=0,0,36,36
LocalSize=2,3,31,30
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${solidOverlayPack(255)}
[OverlayDataPack]
1=${solidOverlayPack(0)}
[Waypoints]
0=25017
1=38037
[Structures]
0=Blue,DEPOT,256,19,30,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,32,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,LIGHT,256,26,28,0,Guard,SPOTTAG,0,0,0,0,0,0
${eastOnly?"":"1=Amber,NORTH,256,26,27,0,Guard,None,0,0,0,0,0,0"}
2=Amber,EAST,256,27,28,0,Guard,None,0,0,0,0,0,0
[VariableNames]
77=Found target,0
[Tags]
SPOTTAG=0,Spotlight event,SPOT
[Triggers]
SPOT=Blue,<none>,Spotlight event,0,1,1,1,0
[Events]
SPOT=1,${eastOnly?66:35},0,0
[Actions]
SPOT=1,56,0,77,0,0,0,0,0`);
    const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics);
    const amber=game.getPlayerByName("Amber"),light=blue.getOwnedObjects().find(o=>o.name==="LIGHT") as any,
        north=amber.getOwnedObjects().find(o=>o.name==="NORTH") as any,east=amber.getOwnedObjects().find(o=>o.name==="EAST") as any;
    const finds:Array<{tick:number;enemy:string;hull:number;turret:number|null}>=[];
    const turretFacing=()=>light.turretTrait?.captureState()?.facing??null;
    const unsub=game.events.subscribe(EventType.AresSpotlightDiscovery,(e:any)=>{
        if(e.target===light&&(e.enemy===north||e.enemy===east))finds.push({tick:game.currentTick,enemy:e.enemy.name,hull:light.direction,turret:turretFacing()});
    });
    const tick=()=>turns.doGameTurn(game.currentTick*turns.getTurnMillis());
    const step=(n:number)=>{while(n-->0)tick();};
    const read=()=>({tick:game.currentTick,tile:[light.tile.rx,light.tile.ry],hull:light.direction,turret:turretFacing(),
        attached:light.rules.aresSpotlight?.attachedTo??null,trait:!!light.aresSpotlightTrait,
        found:light.aresSpotlightTrait?.captureState().found.map((id:number)=>id===north?.id?"NORTH":id===east.id?"EAST":String(id)).sort()??[],
        discoveries:finds.map(f=>f.enemy),northHp:north?.healthTrait.getHitPoints()??null,eastHp:east.healthTrait.getHitPoints(),
        trigger:game.triggers.getLocalVariable("77")});
    const attack=(target:any)=>{actions.orderUnits([light.id],OrderType.Attack,target.id);step(75);return read();};
    try{
        const initial=read();step(4);const stationary=read();
        const turnedEast=attack(east),turnedNorth=north?attack(north):undefined;
        return {initial,stationary,turnedEast,turnedNorth,finds};
    }finally{unsub();turns.dispose();game.dispose();}
}
