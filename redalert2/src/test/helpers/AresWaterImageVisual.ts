import * as THREE from "three";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {TerrainType} from "@/engine/type/TerrainType";
import {LandType} from "@/game/type/LandType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {Vehicle as RenderVehicle} from "@/engine/renderable/entity/Vehicle";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";

export type AresWaterImageCase="enabled"|"alt-nohva"|"absent"|"unregistered"|"missing-type"|"missing-art"|
    "shp-alt"|"same-image"|"missing-vxl"|"wrong-section"|"unsafe-reference"|"simple-deployer"|"turret"|"no-spawn-alt"|
    "hover"|"non-amphibious"|"phobos-mixed"|"npatch-only"|"npatch-conflict"|"npatch-waterimage-only";
export const aresWaterImageCases:readonly AresWaterImageCase[]=["enabled","alt-nohva","absent","unregistered","missing-type","missing-art",
    "shp-alt","same-image","missing-vxl","wrong-section","unsafe-reference","simple-deployer","turret","no-spawn-alt","hover","non-amphibious",
    "phobos-mixed","npatch-only","npatch-conflict","npatch-waterimage-only"];
export function expectedAresWaterImage(kind:AresWaterImageCase):"ares"|"npatch"|"none"{
    return kind==="enabled"||kind==="alt-nohva"?"ares":kind==="npatch-only"||kind==="npatch-conflict"?"npatch":"none";
}

/** Actual game-created rules/art and vehicle objects; all resource presence
 * and VXL geometry are synthetic test seams. No imported content or audio. */
export function startAresWaterImageVisual(kind:AresWaterImageCase){
    const npatch=kind.startsWith("npatch-"),old=kind==="npatch-only"||kind==="npatch-conflict";
    const reference=kind==="unregistered"?"UNREGISTERED":kind==="missing-type"?"UNDEFINED":kind==="unsafe-reference"?"../SWIMART":kind==="npatch-conflict"?"OTHERART":"SWIMART";
    const hasWaterImage=kind!=="absent"&&kind!=="wrong-section"&&kind!=="npatch-only";
    const cfg=rules.clone().mergeWith(new IniFile(`[VehicleTypes]
1=SWIMART
2=OTHERART
[General]
HoverHeight=64
HoverBob=0.1
HoverAcceleration=0.1
HoverBrake=0.1
[VAN]
Strength=120
TechLevel=1
Speed=6
Sight=4
MovementZone=${kind==="non-amphibious"?"Normal":"Amphibious"}
SpeedType=${kind==="hover"?"Hover":kind==="non-amphibious"?"Track":"Amphibious"}
Locomotor=${kind==="hover"?"{4A582742-9839-11d1-B709-00A024DDAFD1}":"{4A582741-9839-11d1-B709-00A024DDAFD1}"}
Owner=Indigo,Ochre
${hasWaterImage?"WaterImage="+reference:""}
${old?"AlternateOnWaterArt=yes\nUnloadingClass=SWIMART":""}
${kind==="simple-deployer"?"IsSimpleDeployer=yes":""}
${kind==="turret"?"Turret=yes":""}
${kind==="no-spawn-alt"?"NoSpawnAlt=yes":""}
[SWIMART]
Strength=50
TechLevel=-1
Image=${kind==="same-image"?"VAN":"SWIM_IMAGE"}
Owner=Indigo,Ochre
[OTHERART]
Strength=50
TechLevel=-1
Image=OTHER_IMAGE
Owner=Indigo,Ochre
[UNREGISTERED]
Strength=50
Image=SWIM_IMAGE
Owner=Indigo,Ochre
[Clear]
Amphibious=100%
Track=100%
[Water]
Amphibious=100%`));
    const graphics=art.clone().mergeWith(new IniFile(`[VAN]
Voxel=yes
${kind==="wrong-section"?"WaterImage=SWIMART":""}
${kind==="missing-art"?"":`[SWIM_IMAGE]\nVoxel=${kind==="shp-alt"?"no":"yes"}\nNoHva=${kind==="alt-nohva"?"yes":"no"}`}
[OTHER_IMAGE]
Voxel=yes
`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored amphibious image aliases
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
    const {game,local,turns}=startAuthoredNpatchSkirmish(cfg,map,npatch?"extended-169":"none",graphics,false,kind==="phobos-mixed"?"0.4.0.2":"none");
    const unit=local.getOwnedObjects().find(o=>o.name==="VAN")! as any;
    if(!unit||!unit.isVehicle())throw Error("actual authored vehicle missing");
    const resources=new Map<string,string>([["van.vxl","dry"],["other_image.vxl","other"]]);
    if(kind!=="missing-vxl")resources.set("swim_image.vxl","wet");
    const animations=new Map<string,string>([["van.hva","dry-hva"],["swim_image.hva","wet-hva"],["other_image.hva","other-hva"]]);
    return {game,unit,cfg,graphics,resources,animations,dispose(){turns.dispose();game.dispose();}};
}

export function runAresWaterImageVisual(kind:AresWaterImageCase,onPresent?:(object:THREE.Object3D,label:string)=>void){
    const w=startAresWaterImageVisual(kind),{game,unit,resources,animations}=w;
    const creates:{resource:string;hva:string|null}[]=[],builders:any[]=[];
    const factory={create(resource:string,hva:string|undefined){
        creates.push({resource,hva:hva??null});
        const mesh=new THREE.Mesh(new THREE.BoxGeometry(.8,.8,.8),new THREE.MeshBasicMaterial({color:resource==="wet"?0x00ff00:resource==="other"?0x0000ff:0xff0000}));
        mesh.name=resource;
        const builder={build:()=>mesh,dispose:()=>{mesh.geometry.dispose();mesh.material.dispose();}};
        builders.push(builder);return builder;
    }};
    const palette={clone(){return this;},remap(){return this;}};
    const renderer=new RenderVehicle(unit,game.rules,game.art,undefined,undefined,resources,animations,palette,undefined,{compute:()=>new THREE.Vector3()},false,{value:5},undefined,factory,false,undefined,undefined);
    const snapshot=()=>({id:unit.id,name:unit.name,hp:unit.healthTrait.getHitPoints(),owner:unit.owner.name,rawImage:unit.rules.imageName,
        cell:[unit.tile.rx,unit.tile.ry],land:unit.tile.landType,height:unit.tileElevation,zone:unit.zone,onBridge:unit.onBridge,
        position:unit.position.worldPosition.toArray()});
    const initialRules=game.rules.getIni().toString(),initialArt=game.art.getIni().toString();
    const states:{label:string;visible:string[];unchanged:boolean;state:ReturnType<typeof snapshot>}[]=[];
    try{
        const object=renderer.createMainObject();
        const observe=(label:string)=>{const before=snapshot();renderer.updateBodyVxl();
            states.push({label,visible:object.children.filter(o=>o.visible).map(o=>o.name),unchanged:JSON.stringify(before)===JSON.stringify(snapshot()),state:snapshot()});
            onPresent?.(object,label);};
        // Controlled rendering inputs on the actual registered vehicle. This
        // does not claim a movement, bridge, or hover physics qualification.
        unit.position.tileElevation=0;unit.zone=ZoneType.Ground;
        observe("land");const tile=unit.tile;tile.landType=LandType.Water;tile.terrainType=TerrainType.Water;unit.zone=ZoneType.Water;
        observe("surface");unit.position.tileElevation=.5;observe("above");unit.position.tileElevation=-.25;observe("below");
        unit.position.tileElevation=0;unit.zone=ZoneType.Air;observe("air");unit.zone=ZoneType.Water;unit.onBridge=true;observe("bridge");
        unit.onBridge=false;unit.zone=ZoneType.Ground;observe("ground-over-water");unit.zone=ZoneType.Water;observe("surface-again");
        tile.landType=LandType.Clear;tile.terrainType=TerrainType.Clear;unit.zone=ZoneType.Ground;observe("land-again");
        const alternateRegistered=game.rules.hasObject("SWIMART",ObjectType.Vehicle),alternateArt=game.art.hasObject("SWIMART",ObjectType.Vehicle);
        return {creates,states,metadata:{alternateRegistered,alternateArt,alternateImage:alternateArt?game.art.getObject("SWIMART",ObjectType.Vehicle).imageName:null,
            rawWaterImage:game.rules.getIni().getSection("VAN")?.getString("WaterImage")??"",rulesUnchanged:game.rules.getIni().toString()===initialRules,
            artUnchanged:game.art.getIni().toString()===initialArt}};
    }finally{builders.forEach(b=>b.dispose());w.dispose();}
}
