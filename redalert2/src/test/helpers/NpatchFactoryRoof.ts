import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ShpFile} from "@/data/ShpFile";
import {ShpImage} from "@/data/ShpImage";
import {Palette} from "@/data/Palette";
import {IsoCoords} from "@/engine/IsoCoords";
import {Building as RenderBuilding} from "@/engine/renderable/entity/Building";
import {Animation} from "@/engine/Animation";
import {AnimProps} from "@/engine/AnimProps";
import {ShpAggregator} from "@/engine/renderable/builder/ShpAggregator";
import {AnimationType} from "@/engine/renderable/entity/building/AnimationType";
import {WorldScene} from "@/engine/renderable/WorldScene";
import {RenderableManager} from "@/engine/RenderableManager";
import {BoxedVar} from "@/util/BoxedVar";
import {ShadowQuality} from "@/engine/renderable/entity/unit/ShadowQuality";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {ObjectType} from "@/engine/type/ObjectType";
import {FactoryStatus} from "@/game/gameobject/trait/FactoryTrait";
import {EventType} from "@/game/event/EventType";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import * as THREE from "three";

export const roofCases=["continuous","return-during","return-after","stock-continuous","stock-return","ground-continuous","ground-return"] as const;
export type RoofCase=typeof roofCases[number];

export function factoryRoofBattle(mode:RoofCase,draw?:(world:WorldScene,tick:number)=>{checksum:number,calls:number}|undefined){
    const cfg=rules.clone(),graphics=art.clone(),ground=mode.startsWith("ground");
    cfg.mergeWith(new IniFile(`[General]
BuildSpeed=.08
FlightLevel=400
[BuildingTypes]
1=WORKS
[WORKS]
WeaponsFactory=yes
Factory=UnitType
Strength=300
Owner=Indigo,Ochre
TechLevel=1
Cost=240
Sight=10
[VehicleTypes]
1=ROTOR
2=TRACK
[ROTOR]
Strength=100
Cost=120
TechLevel=1
Prerequisite=DEPOT
Owner=Indigo,Ochre
Speed=12
ROT=15
Sight=9
Landable=yes
MovementZone=Fly
Locomotor={92612C46-F71F-11d1-AC9F-006008055BB5}
SpeedType=Winged
JumpJet=yes
ConsideredAircraft=yes
JumpjetHeight=400
JumpjetClimb=10
JumpjetCrash=25
AirportBound=no
MoveToShroud=yes
CanPassiveAquire=no
CanRetaliate=no
[TRACK]
Strength=100
Cost=120
TechLevel=1
Prerequisite=DEPOT
Owner=Indigo,Ochre
Speed=7
ROT=8
Sight=4
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
[Clear]
Track=100%
Wheel=100%
[Animations]
1=ROOFA
2=UNDERROOF
3=DOORA
4=UNDERDOOR`));
    graphics.mergeWith(new IniFile(`[WORKS]
Foundation=3x2
Height=3
RoofDeployingAnim=ROOFA
UnderRoofDoorAnim=UNDERROOF
DeployingAnim=DOORA
UnderDoorAnim=UNDERDOOR
[ROTOR]
Voxel=yes
[TRACK]
Voxel=yes
`+["ROOFA","UNDERROOF","DOORA","UNDERDOOR"].map(name=>`[${name}]
Shadow=no
Start=1
End=5
LoopStart=1
LoopEnd=6
LoopCount=-1
Rate=600`).join("\n")));
    const map=new MapFile().fromString(`[Basic]
Name=Authored helicopter factory roof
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
1=33030
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,33,30,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,WORKS,256,23,20,0,None,0,0,1,Guard,0,0,0,0,0`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,mode.startsWith("stock")?"none":"extended-169",graphics);
    const factory=local.getOwnedObjects().find(o=>o.name==="WORKS")!,
        other=game.getPlayerByName("Amber").getOwnedObjects().find(o=>o.name==="DEPOT")!;
    const queue=local.production.getQueue(QueueType.Vehicles),name=ground?"TRACK":"ROTOR";
    let unit:any;const births:any[]=[];
    game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{
        if(e.target.name!==name)return;
        unit=e.target;births.push({tick:game.currentTick,id:unit.id,paid:e.paid,owner:unit.owner.name,
            price:unit.purchaseValue,spent:queue.getFirst()?.creditsSpent,credits:local.credits});
    });
    IsoCoords.init({x:0,y:0});
    const viewport={x:0,y:0,width:176,height:128};
    const off=new BoxedVar(false),speed=new BoxedVar(1);
    const world=WorldScene.factory(viewport,off,new BoxedVar(ShadowQuality.Off));
    const {camera}=world;
    // Actual camera pan through WorldScene; choose the other real map base for
    // the away view. Convert its logical center to zoom-1 pan coordinates.
    const panFor=(p:THREE.Vector3)=>{
        const x=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion);
        const y=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion);
        return {x:p.dot(x)*viewport.width/(camera.right-camera.left),
            y:-p.dot(y)*viewport.height/(camera.top-camera.bottom)};
    };
    const offset=factory.getFoundationCenterOffset();
    const near=panFor(factory.position.worldPosition.clone().sub(new THREE.Vector3(offset.x,0,offset.y))),far=panFor(other.position.worldPosition);
    world.cameraZoom.setZoom(2);world.cameraPan.setPan(near);
    const images=new Map<string,ShpFile>(),palette=new Palette(new Uint8Array(768).fill(30));
    const getShp=(id:string)=>{
        const key=id.toUpperCase();
        if(!images.has(key)){
            const shp=new ShpFile();
            shp.filename=key+".shp";shp.width=4;shp.height=4;
            for(let i=0;i<6;i++)shp.addImage(new ShpImage(new Uint8Array(16).map((_,j)=>(j+i)%5?i+1:0),4,4));
            images.set(key,shp);
        }
        return images.get(key)!;
    };
    const finder={findByObjectArt:(a:any)=>getShp(a.imageName),find:(key:string)=>getShp(key)};
    const light={compute:()=>new THREE.Vector3(1,1,1),getAmbientIntensity:()=>1};
    const render=new RenderBuilding(factory,{isSelected:()=>false},game.rules,game.art,finder,{},new Map(),new Map(),palette,palette,palette,
        camera,light,off,speed,undefined,false,new ShpAggregator(),new Map(),undefined,undefined,AnimationType.IDLE);
    const realShape=typeof document!=="undefined";
    if(!realShape){
        // Bun lacks Canvas; only replace final image mesh construction.
        const make=()=>{
            const node=new THREE.Mesh(new THREE.PlaneGeometry(4,4),new THREE.MeshBasicMaterial());
            let frame=0;
            return {get3DObject:()=>node,getShapeMesh:()=>node,getFlat:()=>false,
                setFrame:(n:number)=>{frame=n;},builder:{getFrame:()=>frame},
                create3DObject(){},setExtraLight(){},setOpacity(){},setPalette(){},
                dispose(){node.geometry.dispose();node.material.dispose();}};
        };
        render.createMainObject=()=>make() as any;
        render.createAnimObject=(props:any,shp:any)=>{
            const sprite=make();render.animations.set(sprite,new Animation(new AnimProps(props.art,shp),speed));return sprite as any;
        };
    }
    // Shipping manager and camera container attach/update the actual building
    // and subscribe to real object births/position changes. Non-subject units
    // have position-only nodes, no external VXL/SHP/terrain art required.
    const manager=new RenderableManager(game.world,world,camera as any,{create:(object:any)=>{
        if(object===factory)return render;
        const node=new THREE.Object3D();
        return {create3DObject(){},get3DObject:()=>node,update(){},setPosition:(p:THREE.Vector3)=>node.position.copy(p)};
    }} as any);
    manager.init();world.create3DObject();
    const frames=(type:AnimationType)=>render.animObjects.get(type).map(sprite=>{
        const anim=render.animations.get(sprite);
        let meshes=0;sprite.get3DObject().traverse((o:any)=>{if(o.isMesh)meshes++;});
        return {frame:anim.getCurrentFrame(),renderFrame:sprite.builder.getFrame(),
            visible:sprite.get3DObject().visible,meshes};
    });
    const trace:any[]=[];
    const sample=()=>{
        const hash=game.getHash(),tick=game.currentTick;
        world.update(tick*100);
        const gpuFrame=draw?.(world,tick);
        const at=render.get3DObject().getWorldPosition(new THREE.Vector3()).project(camera);
        const visible=Math.abs(at.x)<1&&Math.abs(at.y)<1&&Math.abs(at.z)<1;
        trace.push({world:{tick,hash,credits:local.credits,status:factory.factoryTrait.status,
            member:factory.factoryTrait.deliveringUnit?.id??null,unit:unit?{id:unit.id,position:[unit.tile.rx,unit.tile.ry,unit.position.worldPosition.y],
                elevation:unit.position.tileElevation,zone:unit.zone,spawned:unit.isSpawned}:null},
            project:[at.x,at.y,at.z],visual:{type:render.currentAnimType,roof:frames(AnimationType.FACTORY_ROOF_DEPLOYING),
                door:frames(AnimationType.FACTORY_DEPLOYING),main:render.mainObj.get3DObject().visible},
            visible,gpuFrame});
        if(game.getHash()!==hash)throw Error("Camera/render update changed simulation");
    };
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());sample();};
    const until=(p:()=>boolean,label:string,max=500)=>{for(let i=0;i<max&&!p();i++)step();if(!p())throw Error(label+" "+JSON.stringify(trace.at(-1)));};
    try{
        for(let i=0;i<45;i++)step();
        if(mode==="return-after"||mode==="stock-return"||mode==="ground-return")world.cameraPan.setPan(far);
        actions.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,name,1);
        until(()=>factory.factoryTrait.status===FactoryStatus.Delivering,"Actual factory delivery failed");
        const delivered=game.currentTick;
        if(mode==="return-during"){
            world.cameraPan.setPan(far);
            for(let i=0;i<3;i++)step();
            if(factory.factoryTrait.status!==FactoryStatus.Delivering)throw Error("Return missed actual helicopter delivery");
            world.cameraPan.setPan(near);
        }
        until(()=>factory.factoryTrait.status===FactoryStatus.Idle,"Actual factory never cleared");
        const released=game.currentTick;
        if(mode==="return-after"||mode==="stock-return"||mode==="ground-return")world.cameraPan.setPan(near);
        for(let i=0;i<8;i++)step();
        return {trace,births,delivered,released,realShape,height:factory.art.height};
    }finally{manager.dispose();world.dispose();turns.dispose();game.dispose();}
}
