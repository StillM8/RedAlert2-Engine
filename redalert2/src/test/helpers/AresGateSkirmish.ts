import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { rules,art,solidOverlayPack } from "./AuthoredRelayContent";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { AresGateTrait } from "@/game/gameobject/trait/AresGateTrait";

export const gateCases=["friendly","allied","hostile","passable","start-on-gate","break-before","break-late","break-on-cell","global","mixed","mixed-up","no-sounds","infantry","infantry-hostile","passable-hostile"] as const;
export type GateMode=typeof gateCases[number];
export function gateSkirmish(mode:GateMode){
    const cfg=rules.clone(),graphics=art.clone(),infantry=mode.startsWith("infantry"),passable=mode.startsWith("passable"),hostile=mode.endsWith("hostile")||mode==="hostile";
    cfg.mergeWith(new IniFile(`[General]
CloseEnough=0
[AudioVisual]
${mode==="no-sounds"?"":"GateDown=GlobalOpen\nGateUp=GlobalClose"}
[BuildingTypes]
1=BORDER
2=DOOR
[BORDER]
Strength=1000
Owner=Indigo,Ochre
Selectable=no
[DOOR]
Strength=500
Owner=Indigo,Ochre
Selectable=yes
Gate=${passable?"no":"yes"}
IsPassable=${passable?"yes":"no"}
${(mode==="global"||mode==="no-sounds")?"":mode==="mixed"?"GateDownSound=AuthoredOpen":mode==="mixed-up"?"GateUpSound=AuthoredClose":"GateDownSound=AuthoredOpen\nGateUpSound=AuthoredClose"}
[VehicleTypes]
1=WALKER
[WALKER]
Strength=200
Owner=Indigo,Ochre
Cost=100
Speed=6
ROT=10
Sight=4
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[InfantryTypes]
1=FOOT
[FOOT]
Strength=200
Owner=Indigo,Ochre
Cost=100
Speed=6
Sight=4
SpeedType=Foot
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[Clear]
Track=100%
Wheel=100%
Foot=100%
Amphibious=100%`));
    graphics.mergeWith(new IniFile("[BORDER]\nFoundation=1x1\n[DOOR]\nFoundation=1x1\n[WALKER]\nVoxel=yes\n[FOOT]"));
    const border:number[][]=[];
    for(let x=21;x<=29;x++){border.push([x,24],[x,26]);}
    border.push([21,25],[29,25]);
    const owner=hostile?"Amber":(mode==="allied"||mode.startsWith("break-"))?"Azure":"Blue";
    const map=new MapFile().fromString(`[Basic]
Name=Authored gate corridor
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
2=30030
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,36,0,None,0,0,1,Guard,0,0,0,0,0
2=Azure,DEPOT,256,30,30,0,None,0,0,1,Guard,0,0,0,0,0
3=${owner},DOOR,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0
${border.map(([x,y],i)=>`${4+i}=Blue,BORDER,256,${x},${y},0,None,0,0,1,Guard,0,0,0,0,0`).join("\n")}
${infantry?"[Infantry]\n0=Blue,FOOT,256,22,25,1,Guard,0,None,0,0,0,0,0":"[Units]\n0=Blue,WALKER,256,"+(mode==="start-on-gate"?25:22)+",25,0,Guard,None,0,0,0,0,0"}`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,"none",graphics,true);
    const actor=local.getOwnedObjects().find(o=>o.name===(infantry?"FOOT":"WALKER"))!,door=game.world.getAllObjects().find(o=>o.name==="DOOR")!;
    if(mode==="allied"||mode.startsWith("break-"))game.alliances.forceAlliance(local,door.owner);
    const gate=door.traits.getAll().find((t:any)=>t instanceof AresGateTrait);
    const sounds:any[]=[],positions:any[]=[],states:any[]=[],teleports:number[]=[];
    game.events.subscribe(EventType.ObjectTeleport,(e:any)=>teleports.push(game.currentTick));
    game.events.subscribe(EventType.TriggerSoundFx,(e:any)=>sounds.push({tick:game.currentTick,key:e.soundId,gate:gate?.isOpen()}));
    const read=()=>({t:game.currentTick,cell:[actor.tile.rx,actor.tile.ry],open:gate?.isOpen()??null,actors:game.map.tileOccupation.getObjectsOnTile(door.tile).filter(o=>o.isUnit()).map(o=>o.id),state:actor.unitOrderTrait.getTasks().map((t:any)=>t.constructor.name),friendly:game.areFriendly(actor,door),offset:[actor.position.getTileOffset().x,actor.position.getTileOffset().y],
        reserved:actor.moveTrait.reservedPathNodes.map(n=>[n.tile.rx,n.tile.ry]),hp:actor.healthTrait.getHitPoints(),waypoint:actor.moveTrait.currentWaypoint?.tile?[actor.moveTrait.currentWaypoint.tile.rx,actor.moveTrait.currentWaypoint.tile.ry]:null});
    try{
        const start=read(),obstacles=game.map.terrain.findObstacles({tile:door.tile,onBridge:false},actor).map(o=>({name:o.obj.name,static:o.static}));
        for(let i=0;i<4;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());
        actions.orderUnits([actor.id],OrderType.Move,28,25);
        const breakTick=mode==="break-before"?38:mode==="break-late"?52:mode==="break-on-cell"?58:null;
        const boundaries:any[]=[];
        for(let i=0;i<480;i++){
            if(game.currentTick===breakTick){
                boundaries.push({change:"before-break",...read()});
                game.alliances.breakAlliance(local,door.owner);
                boundaries.push({change:"after-break",...read()});
            }
            if((mode==="break-before"||mode==="break-late")&&game.currentTick===180){
                boundaries.push({change:"before-reform",...read()});
                game.alliances.forceAlliance(local,door.owner);
                actions.orderUnits([actor.id],OrderType.Move,28,25);
            }
            turns.doGameTurn(game.currentTick*turns.getTurnMillis());const now=read(),prev=positions.at(-1);
            if(breakTick!==null&&game.currentTick===breakTick+1)boundaries.push({change:"after-break-turn",...now});
            if(!prev||prev.cell[0]!==now.cell[0]||prev.cell[1]!==now.cell[1])positions.push(now);
            if(!states.length||states.at(-1).open!==now.open)states.push(now);
            if(now.cell[0]===28&&now.cell[1]===25&&!actor.unitOrderTrait.hasTasks())break;
        }
        return {mode,start,obstacles,allied:game.areFriendly(actor,door),positions,states,sounds,teleports,boundaries,end:read(),door:{present:door.isSpawned,id:door.id,hp:door.healthTrait.getHitPoints()}};
    }finally{turns.dispose();game.dispose();}
}
