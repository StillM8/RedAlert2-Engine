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
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import * as THREE from "three";

export const derrickCases=["neutral","stock","owned","noncash","powered-art"] as const;
export type DerrickCase=typeof derrickCases[number];

export function neutralDerrickBattle(mode:DerrickCase){
    const cfg=rules.clone(),graphics=art.clone(),owned=mode==="owned",cash=mode!=="noncash";
    cfg.mergeWith(new IniFile(`[AudioVisual]
ConditionYellow=.5
ConditionRed=.2
[BuildingTypes]
1=PUMPSTATION
[PUMPSTATION]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Capturable=yes
NeedsEngineer=yes
ProduceCashAmount=${cash?5:0}
ProduceCashDelay=10
ProduceCashDisplay=yes
CanPassiveAquire=no
CanRetaliate=no
[VehicleTypes]
1=FIRER
[FIRER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Turret=yes
Sight=18
Primary=BenchShot
CanPassiveAquire=no
CanRetaliate=no
SpeedType=Track
MovementZone=Normal
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[BenchShot]
Damage=120
ROF=600
Range=15
Speed=100
Projectile=BenchFlash
Warhead=DAMAGE
[BenchFlash]
Inviso=yes
AG=yes
[Animations]
1=PUMP
2=PUMPD
3=LAMP
4=LAMPD
[Clear]
Track=100%
Wheel=100%`));
    // All shapes and frames are authored in the fixture. Normal primary art
    // remains on a resting frame; its damaged variant has a pumping loop.
    // The secondary lamp loops through normal/ damaged art independently.
    graphics.mergeWith(new IniFile(`[PUMPSTATION]
Foundation=1x1
ActiveAnim=PUMP
ActiveAnimDamaged=PUMPD
ActiveAnimPowered=${mode==="powered-art"?"yes":"no"}
ActiveAnimPoweredLight=${mode==="powered-art"?"yes":"no"}
ActiveAnimTwo=LAMP
ActiveAnimTwoDamaged=LAMPD
ActiveAnimTwoPowered=no
[FIRER]
Voxel=yes
[PUMP]
Image=PUMP
Shadow=no
Start=0
End=0
LoopStart=0
LoopEnd=1
LoopCount=-1
Rate=600
[PUMPD]
Image=PUMP
Shadow=no
Start=1
End=5
LoopStart=1
LoopEnd=6
LoopCount=-1
Rate=600
[LAMP]
Shadow=no
Start=0
End=5
LoopStart=0
LoopEnd=6
LoopCount=-1
Rate=600
[LAMPD]
Image=LAMP
Shadow=no
Start=0
End=5
LoopStart=0
LoopEnd=6
LoopCount=-1
Rate=600`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored neutral oil pumping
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
2=${owned?"Blue":"Civilian"},PUMPSTATION,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=${owned?"Amber":"Blue"},FIRER,256,21,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,24,21,1,Guard,0,None,0,0,0,0`);
    const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,mode==="stock"?"none":"extended-169",graphics);
    const amber=game.getPlayerByName("Amber"),factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,blue.name);
    const remote=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remote.init();
    const remoteApi=new ActionsApi(game as any,factory,queue,amber);
    const subject=game.world.getAllObjects().find(o=>o.name==="PUMPSTATION")!,
        engineer=game.world.getAllObjects().find(o=>o.name==="MECHANIC")!,
        gun=game.world.getAllObjects().find(o=>o.name==="FIRER")!;
    let actor=owned?remote:turns,shots=0;
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===gun)shots++;});
    const payouts:{amount:number;owner:string;tick:number}[]=[];
    game.events.subscribe(EventType.AresProduceCash,(e:any)=>{if(e.building===subject)payouts.push({amount:e.amount,owner:e.building.owner.name,tick:game.currentTick});});
    IsoCoords.init({x:0,y:0});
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
    const camera=new THREE.OrthographicCamera(-80,80,80,-80,1,5000);
    camera.position.set(1000,900,1000);camera.lookAt(0,0,0);camera.updateMatrixWorld();
    const light={compute:()=>new THREE.Vector3(1,1,1),getAmbientIntensity:()=>1};
    const clock={value:1},off={value:false};
    const renderer=new RenderBuilding(subject,{isSelected:()=>false},game.rules,game.art,finder,{},new Map(),new Map(),palette,palette,palette,
        camera,light,off,clock,undefined,false,new ShpAggregator(),new Map(),undefined,undefined,AnimationType.IDLE);
    const gpu=typeof document!=="undefined";
    if(!gpu){
        // No Canvas in the Bun executor: substitute only the final image
        // renderable, not the real Building lifecycle or animation classes.
        const fake=()=>{
            const node=new THREE.Mesh(new THREE.PlaneGeometry(4,4),new THREE.MeshBasicMaterial());
            let frame=0;
            return {get3DObject:()=>node,getShapeMesh:()=>node,getFlat:()=>false,
                setFrame:(n:number)=>{frame=n;},builder:{getFrame:()=>frame},
                create3DObject(){},setExtraLight(){},setOpacity(){},setPalette(){},
                dispose(){node.geometry.dispose();node.material.dispose();}};
        };
        renderer.createMainObject=()=>fake() as any;
        renderer.createAnimObject=(props:any,shp:any)=>{
            const sprite=fake();
            renderer.animations.set(sprite,new Animation(new AnimProps(props.art,shp),clock));
            return sprite as any;
        };
    }
    renderer.create3DObject();renderer.onCreate({});
    const root=renderer.get3DObject(),active=renderer.animObjects.get(AnimationType.ACTIVE)!;
    if(active.length!==2)throw Error("Authored active animation slots missing");
    const state=()=>({tick:game.currentTick,hash:game.getHash(),owner:subject.owner.name,neutral:subject.owner.isNeutral,
        hp:subject.healthTrait.getHitPoints(),powered:subject.poweredTrait?.isPoweredOn(),credits:blue.credits,shots,payouts:payouts.slice()});
    const sample=()=>{
        const before=game.getHash();
        renderer.setPosition(subject.position.worldPosition);renderer.update(game.currentTick*100);
        root.updateMatrixWorld(true);
        const frames=active.map(sprite=>{
            const animation=renderer.animations.get(sprite);
            let meshes=0;sprite.get3DObject().traverse((o:any)=>{if(o.isMesh)meshes++;});
            return {frame:animation.getCurrentFrame(),drawn:sprite.get3DObject().visible,meshes,
                art:animation.props.getArt().name,renderFrame:(sprite as any).builder?.getFrame?.()};
        });
        if(game.getHash()!==before)throw Error("Presentation changed gameplay");
        return frames;
    };
    const trace:any[]=[];
    const step=()=>{actor.doGameTurn(game.currentTick*actor.getTurnMillis());trace.push(sample());};
    const phase=(count=12)=>{const samples:any[]=[];for(let i=0;i<count;i++){step();samples.push(trace.at(-1));}return {state:state(),samples};};
    const until=(p:()=>boolean,msg:string)=>{for(let i=0;i<300&&!p();i++)step();if(!p())throw Error(msg+" "+JSON.stringify(state()));};
    try{
        const initial=phase(30);
        (owned?remoteApi:actions).orderUnits([gun.id],OrderType.ForceAttack,subject.id);
        until(()=>subject.healthTrait.getHitPoints()<200,"Actual damage did not land");
        (owned?remoteApi:actions).orderUnits([gun.id],OrderType.Stop);
        const damaged=phase();
        let captured;
        if(!owned){
            actor=turns;actions.orderUnits([engineer.id],OrderType.Capture,subject.id);
            until(()=>subject.owner===blue,"Actual engineer capture failed");
            captured=phase(22);
        }
        return {initial,damaged,captured,gpu};
    }finally{renderer.onRemove({});renderer.dispose();turns.dispose();remote.dispose();game.dispose();}
}
