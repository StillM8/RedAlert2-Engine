import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ShpFile} from "@/data/ShpFile";
import {ShpImage} from "@/data/ShpImage";
import {Palette} from "@/data/Palette";
import {IsoCoords} from "@/engine/IsoCoords";
import {RenderableFactory} from "@/engine/renderable/entity/RenderableFactory";
import {RenderableManager} from "@/engine/RenderableManager";
import {WorldScene} from "@/engine/renderable/WorldScene";
import {WorldSound} from "@/engine/sound/WorldSound";
import {SoundControl} from "@/engine/sound/SoundSpecs";
import {ChannelType} from "@/engine/sound/ChannelType";
import {EventDispatcher} from "@/util/event";
import {BoxedVar} from "@/util/BoxedVar";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import * as THREE from "three";

export interface PulledMoveCase {stock?:boolean;ordinary?:boolean;switchLifter?:boolean;noMoveSound?:boolean;oneShot?:boolean}
const shape=`Voxel=no
Facings=1
StandingFrames=1
StartStandFrame=0
StartWalkFrame=0
WalkFrames=1
FiringFrames=1
StartFiringFrame=0
Shadow=no`;
const noop=()=>{};

/** No playback or sample data. Normal game turns and real factory-created
 * vehicle renderables own MoveSoundFxPlugin and its WorldSound handles. */
export function runPulledMoveSound(cfg:PulledMoveCase={},present=true){
    const defs=rules.clone().mergeWith(new IniFile(`[VehicleTypes]
1=LIFTER
2=CARGO
3=ROVER
[LIFTER]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=9
ROT=25
Sight=15
Primary=ProbeHold
Turret=yes
MoveSound=ProbeSourceMove
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[CARGO]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=9
ROT=25
Sight=10
${cfg.noMoveSound?"":"MoveSound=ProbeCargoMove"}
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[ROVER]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=9
ROT=25
Sight=10
MoveSound=ProbeOtherMove
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[ProbeHold]
Damage=1
ROF=600
Range=15
Speed=100
IsMagBeam=yes
Projectile=ProbeWave
Warhead=PROBEHOLD
[ProbeWave]
Inviso=yes
AG=yes
[Warheads]
1=PROBEHOLD
[PROBEHOLD]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
IsLocomotor=${cfg.ordinary?"no":"yes"}
[Clear]
Track=100%
Wheel=100%`));
    const graphics=art.clone().mergeWith(new IniFile(`[LIFTER]
${shape}
[CARGO]
${shape}
[ROVER]
${shape}`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored logical hold move cue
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
0=Blue,LIFTER,256,22,22,0,Guard,None,0,0,0,0,0,0
1=Amber,CARGO,256,26,22,0,Guard,None,0,0,0,0,0,0
2=Amber,ROVER,256,26,24,0,Guard,None,0,0,0,0,0,0
${cfg.switchLifter?"3=Blue,LIFTER,256,22,24,0,Guard,None,0,0,0,0,0,0":""}`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(defs,map,cfg.stock?"none":"extended-169",graphics);
    const enemy=game.getPlayerByName("Amber");
    const objects=game.world.getAllObjects(),lifters=objects.filter(o=>o.name==="LIFTER").sort((a,b)=>a.id-b.id);
    const [source,second]=lifters,target=objects.find(o=>o.name==="CARGO")!,other=objects.find(o=>o.name==="ROVER")!;
    if(!source||!target||!other||!!second!==!!cfg.switchLifter)throw Error("Missing actual authored vehicles");
    const participants=[...lifters,target,other],ids=participants.map(o=>o.id);
    const factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,local.name);
    const remote=new SoloPlayTurnManager(game,enemy,queue,undefined,{recordActions(){}});remote.init();
    const enemyActions=new ActionsApi(game as any,factory,queue,enemy);
    const frame=new EventDispatcher();
    const soundEvents:Array<any>=[],shots:Array<any>=[],trace:Array<any>=[];
    const handles=new Map<number,{object:number;owner:string;name:string;playing:boolean;loop:boolean}>();
    let observedObject:any,observedOwner:any,serial=0;
    const specs=new Map<any,any>();
    const sink={
        getSoundSpec(key:any){
            if(!specs.has(key))specs.set(key,{name:String(key),type:[],volume:100,limit:0,
                control:new Set(cfg.oneShot&&key==="ProbeCargoMove"?[]:[SoundControl.Loop])});
            return specs.get(key);
        },
        playWithOptions(spec:any,channel:any,volume:number,_pan:number,_limit:number,loops:number){
            const id=++serial,entry={object:observedObject.id,owner:observedOwner.name,name:spec.name,playing:loops>0,loop:loops>0};
            handles.set(id,entry);
            soundEvents.push({kind:"start",id,tick:game.currentTick,object:entry.object,owner:entry.owner,name:entry.name,channel:ChannelType[channel],volume,loop:entry.loop,held:observedObject.magnetizedTrait.isActive()});
            return {isLoop:entry.loop,isPlaying:()=>entry.playing,stop(){if(entry.playing){entry.playing=false;soundEvents.push({kind:"stop",id,tick:game.currentTick,object:entry.object,owner:entry.owner,name:entry.name});}},setVolume:noop,setPan:noop};
        }
    };
    const viewport={x:0,y:0,width:960,height:720},off=new BoxedVar(false);
    let world:WorldScene|undefined,manager:RenderableManager|undefined,worldSound:WorldSound|undefined;
    const oldIso=(IsoCoords as any).worldOrigin;
    const isBrowser=typeof document!=="undefined";
    if(present){
        world=WorldScene.factory(viewport,off,new BoxedVar(0));
        IsoCoords.init({x:0,y:0});
        const camera=world.camera,center=source.position.worldPosition.clone().lerp(target.position.worldPosition,.5);
        const x=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion),y=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion);
        world.cameraPan.setPan({x:center.dot(x)*viewport.width/(camera.right-camera.left),y:-center.dot(y)*viewport.height/(camera.top-camera.bottom)});
        const shroud=game.mapShroudTrait.getPlayerShroud(local);
        worldSound=new WorldSound(sink as any,local,shroud as any,undefined as any,
            {getTileAtScreenPoint:()=>({rx:24,ry:22})},game.world as any,world as any,{onFrame:frame.asEvent()} as any);
        worldSound.init();
        const observed={playEffect(key:any,obj:any,owner:any,gain?:number,loopGain?:number){
            observedObject=obj;observedOwner=owner;
            try{return worldSound!.playEffect(key,obj,owner,gain,loopGain);}finally{observedObject=observedOwner=undefined;}
        }};
        const palette=new Palette(new Uint8Array(768).fill(32)),images=new Map<string,ShpFile>();
        const getShp=(id:string)=>{
            if(!images.has(id)){
                const shp=new ShpFile();shp.filename=id+".shp";shp.width=8;shp.height=8;
                shp.addImage(new ShpImage(new Uint8Array(64).map((_,i)=>i%9===0?0:1),8,8));images.set(id,shp);
            }return images.get(id)!;
        };
        const finder={findByObjectArt:(a:any)=>getShp(a.imageName),find:(key:string)=>getShp(key)};
        const theater={unitPalette:palette,animPalette:palette,isoPalette:palette,getPalette:()=>palette};
        const light={compute:()=>new THREE.Vector3(1,1,1),getAmbientIntensity:()=>1};
        const renderingFactory=new RenderableFactory(local,game.getUnitSelection(),game.alliances,game.rules,game.art,
            {getShroud:()=>shroud} as any,finder,new Map(),new Map(),new Map(),theater,camera,light,{},off,off,new BoxedVar(1),
            observed as any,new Map(),off,off,{}, {},false,false);
        manager=new RenderableManager(game.world,world,camera as any,{create:(obj:any)=>{
            if(participants.includes(obj)){
                const v=renderingFactory.create(obj) as any;
                v.pipOverlay=undefined;
                if(!isBrowser)v.createMainObject=()=>new THREE.Group();
                return v;
            }
            const node=new THREE.Object3D();
            return {create3DObject:noop,get3DObject:()=>node,update:noop,setPosition:(p:THREE.Vector3)=>node.position.copy(p),dispose:noop};
        }} as any);
        manager.init();world.create3DObject();
    }
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(lifters.includes(e.gameObject))shots.push({tick:game.currentTick,source:e.gameObject.id,weapon:e.weapon.rules.name});});
    const unit=(o:any)=>({id:o.id,cell:[o.tile.rx,o.tile.ry],position:o.position.worldPosition.toArray(),velocity:o.moveTrait.velocity.toArray(),idle:o.moveTrait.isIdle(),
        waiting:o.moveTrait.isWaiting(),spin:o.spinVelocity,disabled:o.moveTrait.isDisabled(),attackDisabled:o.attackTrait?.isDisabled()??false,hp:o.healthTrait.getHitPoints(),
        hold:o.magnetizedTrait.captureState(),zone:o.zone,elevation:o.tileElevation});
    const logical=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),units:participants.map(unit),shots:shots.slice()});
    const active=(obj:any)=>[...handles].filter(([,h])=>h.object===obj.id&&h.playing).map(([id])=>id);
    const sample=()=>{
        const state=logical();
        if(present){world!.update(game.currentTick*100);frame.dispatch("frame",game.currentTick*100);if(game.getHash()!==state.hash)throw Error("MoveSound modified world hash");}
        trace.push({state,active:present?participants.map(active):null});
    };
    const step=(actor=turns)=>{actor.doGameTurn(game.currentTick*actor.getTurnMillis());sample();};
    const until=(p:()=>boolean,label:string,actor=turns,limit=200)=>{for(let i=0;i<limit&&!p();i++)step(actor);if(!p())throw Error(label+" "+JSON.stringify(logical()));};
    const settle=(n:number,actor=turns)=>{for(let i=0;i<n;i++)step(actor);};
    try{
        settle(5);
        enemyActions.orderUnits([target.id],OrderType.Move,30,22);
        until(()=>!target.moveTrait.isIdle()&&target.moveTrait.velocity.length()>0,"Target did not move",remote);
        const moving=game.currentTick;
        actions.orderUnits([source.id],OrderType.Attack,target.id);
        until(()=>cfg.ordinary?target.healthTrait.getHitPoints()<200:target.magnetizedTrait.isActive(),"Beam did not acquire");
        const acquired=game.currentTick;
        // Move source, ask the target to move, and keep an unrelated unit
        // moving. For the switch case the other lifter refreshes the hold.
        actions.orderUnits([source.id],OrderType.Move,21,22);step();
        enemyActions.orderUnits([target.id],OrderType.Move,30,23);
        enemyActions.orderUnits([other.id],OrderType.Move,30,24);step(remote);
        let switched:number|undefined;
        if(second&&!cfg.ordinary){
            actions.orderUnits([second.id],OrderType.Attack,target.id);
            until(()=>target.magnetizedTrait.getLifter()===second,"Actual second lifter did not acquire");
            switched=game.currentTick;
        }
        settle(8);
        until(()=>!target.magnetizedTrait.isActive(),"Hold did not release");
        const released=game.currentTick;
        enemyActions.orderUnits([target.id],OrderType.Move,29,23);
        until(()=>target.tile.rx===29&&target.tile.ry===23&&target.moveTrait.isIdle(),"Released target could not move",remote);
        until(()=>other.tile.rx===30&&other.tile.ry===24&&other.moveTrait.isIdle(),"Other mover did not settle",remote);
        settle(8,remote);
        return {cfg,present,ids,source:source.id,second:second?.id,target:target.id,other:other.id,moving,acquired,switched,released,trace,shots,soundEvents:soundEvents.slice(),isBrowser};
    }finally{manager?.dispose();worldSound?.dispose();world?.dispose();turns.dispose();remote.dispose();game.dispose();if(present)(IsoCoords as any).worldOrigin=oldIso;}
}
