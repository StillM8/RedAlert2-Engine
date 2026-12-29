import * as THREE from "three";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { LandType } from "@/game/type/LandType";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { TerrainType } from "@/engine/type/TerrainType";
import { Vehicle } from "@/engine/renderable/entity/Vehicle";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import { startAuthoredNpatchSkirmish } from "./AuthoredNpatchSkirmish";
import { rules, art, solidOverlayPack } from "./AuthoredRelayContent";

export type WaterArtCase = "enabled"|"disabled"|"omitted"|"simple-deployer"|"missing-image"|"missing-type"|"shp-alt"|"hover";
export function runWaterArt(edition:NpatchEdition, kind:WaterArtCase, onPresent?:(object:THREE.Object3D,label:string)=>void) {
    const cfg=rules.clone(), graphics=art.clone();
    cfg.mergeWith(new IniFile(`[VehicleTypes]
1=SWIMART
[General]
HoverHeight=64
HoverBob=0.1
HoverAcceleration=0.1
HoverBrake=0.1
[VAN]
Strength=120
Speed=6
Sight=4
MovementZone=Amphibious
SpeedType=${kind==="hover"?"Hover":"Amphibious"}
Locomotor=${kind==="hover"?"{4A582742-9839-11d1-B709-00A024DDAFD1}":"{4A582741-9839-11d1-B709-00A024DDAFD1}"}
Owner=Indigo,Ochre
${kind==="omitted"?"":"AlternateOnWaterArt="+(kind==="disabled"?"no":"yes")}
${kind==="simple-deployer"?"IsSimpleDeployer=yes":""}
UnloadingClass=${kind==="missing-type"?"DOESNOTEXIST":"SWIMART"}
[SWIMART]
Strength=50
Image=SWIM_IMAGE
Owner=Indigo,Ochre
[Clear]
Amphibious=100%
[Water]
Amphibious=100%`));
    graphics.mergeWith(new IniFile(`[VAN]
Voxel=yes
[SWIM_IMAGE]
Voxel=${kind==="shp-alt"?"no":"yes"}
`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored water image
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
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0,0
`);
    const {game,local,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
    const unit=local.getOwnedObjects().find(o=>o.name==="VAN")!;
    const resources=new Map<string,string>([["van.vxl","dry"]]);
    if(kind!=="missing-image") resources.set("swim_image.vxl","wet");
    const creates:string[]=[];
    const builders:any[]=[];
    const factory={create(resource:string,_hva:any){
        creates.push(resource);
        const mesh=new THREE.Mesh(new THREE.BoxGeometry(.8,.8,.8),new THREE.MeshBasicMaterial({color:resource==="wet"?0x00ff00:0xff0000}));
        mesh.name=resource;
        const builder={build:()=>mesh,dispose:()=>{mesh.geometry.dispose();mesh.material.dispose();}};
        builders.push(builder);return builder;
    }};
    const palette={clone(){return this;},remap(){return this;}};
    const renderer=new Vehicle(unit as any,game.rules,game.art,undefined,undefined,resources,new Map(),palette,undefined,{compute:()=>new THREE.Vector3()},false,{value:5},undefined,factory,false,undefined,undefined);
    let scene:THREE.Object3D|undefined;
    const states:any[]=[];
    try{
        scene=renderer.createMainObject();
        const observe=(label:string)=>{
            const before=game.getHash();renderer.updateBodyVxl();
            const visible=scene!.children.filter(o=>o.visible).map(o=>o.name);
            onPresent?.(scene!,label);
            states.push({label,visible,land:unit.tile.landType,height:unit.tileElevation,zone:unit.zone,unchanged:before===game.getHash(),name:unit.name,id:unit.id,at:[unit.tile.rx,unit.tile.ry]});
        };
        // Actual HoverBobTrait initializes the positive hover elevation.
        // Advance the game before the real hovering probe; remaining height
        // transitions are deliberately controlled fixture state.
        if(kind==="hover"){
            for(let i=0;i<5;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());
            unit.tile.landType=LandType.Water;
            observe("actual-hover");
            unit.tile.landType=LandType.Clear;
            unit.position.tileElevation=0;
        }
        observe("land");
        const wetTile=unit.tile;wetTile.landType=LandType.Water;wetTile.terrainType=TerrainType.Water;
        unit.zone=ZoneType.Water;
        observe("surface");
        // Controlled altitude/bridge probes on the real vehicle object;
        // this fixture does not claim a full shipyard/bridge lifecycle.
        unit.position.tileElevation=.5;observe("above-water");
        unit.position.tileElevation=-.25;observe("below-water");
        unit.position.tileElevation=0;unit.zone=ZoneType.Air;observe("air-zone");
        unit.zone=ZoneType.Water;unit.onBridge=true;observe("bridge");
        unit.onBridge=false;observe("surface-again");
        wetTile.landType=LandType.Clear;wetTile.terrainType=TerrainType.Clear;unit.zone=ZoneType.Ground;
        observe("land-again");
        return {creates,states,parsed:unit.rules.alternateOnWaterArt};
    }finally{
        builders.forEach(b=>b.dispose());turns.dispose();game.dispose();
    }
}
