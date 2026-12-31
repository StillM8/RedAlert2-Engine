import * as THREE from "three";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {Palette} from "@/data/Palette";
import {ShpFile} from "@/data/ShpFile";
import {VirtualFile} from "@/data/vfs/VirtualFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {CanvasUtils} from "@/engine/gfx/CanvasUtils";
import {TextureUtils} from "@/engine/gfx/TextureUtils";
import {WorldScene} from "@/engine/renderable/WorldScene";
import {RenderableManager} from "@/engine/RenderableManager";
import {Infantry} from "@/engine/renderable/entity/Infantry";
import {Lighting} from "@/engine/Lighting";
import {WorldSound} from "@/engine/sound/WorldSound";
import {SoundHandler} from "@/gui/screen/game/SoundHandler";
import {EventDispatcher} from "@/util/event";
import {IsoCoords} from "@/engine/IsoCoords";
import {Coords} from "@/game/Coords";
import {MapPanningHelper} from "@/engine/util/MapPanningHelper";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {authoredResultShp} from "./AuthoredResultBanner";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export type LandSequenceProbe={tag?:string,stock?:boolean,wrongRules?:boolean,missingLandMove?:boolean};

const noop=()=>{};
/** Actual boarding, carrier water/land transitions and personal swimming.
 * Shipping RenderableManager owns the infantry renderable's lifetime and
 * actual Infantry.update dispatches through WorldSound. Only art leaves
 * unrelated to infantry and the final playback device are substituted. */
export function runPassengerShoreline(edition:NpatchEdition="extended-169",open=true,headless=false,sequenceProbe?:LandSequenceProbe){
    const defs=rules.clone().mergeWith(new IniFile(`[General]
HoverHeight=64
HoverBob=0.1
HoverAcceleration=0.1
HoverBrake=0.1
[VAN]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Speed=8
ROT=15
Sight=12
Passengers=4
SizeLimit=4
OpenTopped=${open?"yes":"no"}
MovementZone=Amphibious
SpeedType=Hover
Locomotor={4A582742-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[InfantryTypes]
1=SWIMMER
[SWIMMER]
Strength=300
Armor=none
Owner=Indigo,Ochre
MovementZone=Amphibious
SpeedType=Amphibious
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Speed=8
Sight=10
Size=1
EnterWaterSound=ProbeEnter
LeaveWaterSound=ProbeLeave
${sequenceProbe?.wrongRules?"OnlyUseLandSequences=yes":""}
Primary=ProbeRiderShot
CanPassiveAquire=no
CanRetaliate=no
[ProbeRiderShot]
Damage=1
ROF=${sequenceProbe?5:300}
Range=${sequenceProbe?12:5}
Speed=100
Projectile=ProbeProjectile
Warhead=DAMAGE
[ProbeProjectile]
Inviso=yes
AG=yes
[Clear]
Amphibious=100%
Hover=100%
Foot=100%
[Water]
Amphibious=100%
Hover=100%
Foot=0%`));
    const graphics=art.clone().mergeWith(new IniFile(`[SWIMMER]
Sequence=ProbeSeq
${sequenceProbe&&!sequenceProbe.wrongRules&&sequenceProbe.tag!==undefined?"OnlyUseLandSequences="+sequenceProbe.tag:""}
${sequenceProbe?"FireUp=3":""}
[ProbeSeq]
Ready=0,1,0
Guard=${sequenceProbe?1:0},1,0
${sequenceProbe?.missingLandMove?"":"Walk="+(sequenceProbe?2:0)+",1,0"}
Swim=${sequenceProbe?3:0},1,0
Tread=${sequenceProbe?4:0},1,0
Idle1=${sequenceProbe?5:0},1,0
Idle2=${sequenceProbe?6:0},1,0
WetIdle1=${sequenceProbe?7:0},1,0
WetIdle2=${sequenceProbe?8:0},1,0
${sequenceProbe?"FireUp=9,1,0\nWetAttack=10,1,0":""}`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored open-topped shoreline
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
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0,0
[Units]
0=Blue,VAN,256,21,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,SWIMMER,256,20,22,1,Guard,0,None,0,0,0,0,0
1=Blue,SWIMMER,256,21,24,1,Guard,0,None,0,0,0,0,0`);
    for(const t of map.tiles)if(t&&t.rx>=23&&t.rx<=27&&t.ry>=20&&t.ry<=26)t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Shoreline,fixture.ini,standard,yes"),()=>defs);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,defs,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition,sequenceProbe&&!sequenceProbe.stock?"0.4.0.2":"none");
    const local=game.getPlayerByName("Blue");game.init(local);game.start();
    const objects=game.world.getAllObjects() as any[],carrier=objects.find(o=>o.name==="VAN"),rider=objects.find(o=>o.name==="SWIMMER"&&o.tile.ry===22),
        walker=objects.find(o=>o.name==="SWIMMER"&&o.tile.ry===24);
    if(!carrier||!rider||!walker)throw Error("Authored boarding graph missing");
    if(!!carrier.openToppedTrait!==open)throw Error("Open-topped trait did not reach carrier");
    const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
    const turns=new SoloPlayTurnManager(game,local,queue,undefined,{recordActions(){}});turns.init();
    const actions=new ActionsApi(game as any,factory,queue,local);
    const events:any[]=[],calls:any[]=[],rows:any[]=[],lifetimes:any[]=[];
    const specs=new Map<any,any>();let soundObject:any,soundOwner:any;
    const sink={
        getSoundSpec(id:any){if(!specs.has(id))specs.set(id,{name:String(id),type:[],control:new Set(),volume:100,limit:0});return specs.get(id);},
        playWithOptions(spec:any,channel:any,volume:number,_pan:number,_limit:number,loops:number){
            if(spec.name==="ProbeEnter"||spec.name==="ProbeLeave")
                calls.push({tick:game.currentTick,object:soundObject?.id??null,owner:soundOwner?.name??null,name:spec.name,channel,volume,loops,spawned:soundObject?.isSpawned,limbo:!!soundObject?.limboData?.inTransport,zone:soundObject?.zone});
            // Symbolic recording only: no playback backend or data.
            return undefined;
        },play:noop
    };
    const viewport={x:0,y:0,width:960,height:720};
    const world=WorldScene.factory(viewport,new BoxedVar(false),new BoxedVar(0));
    const beforeIso=(IsoCoords as any).worldOrigin;
    IsoCoords.init({x:0,y:game.map.mapBounds.getFullSize().width*Coords.getWorldTileSize()/2});
    world.cameraPan.setPan(new MapPanningHelper(game.map).computeCameraPanFromWorld(carrier.position.worldPosition));
    world.updateCamera(world.cameraPan.getPan(),world.cameraZoom.getZoom());
    const lighting=new Lighting(game.mapLightingTrait);
    const frame=new EventDispatcher();
    const worldSound=new WorldSound(sink as any,local,undefined as any,undefined as any,undefined as any,game.world as any,world as any,{onFrame:frame.asEvent()} as any);
    worldSound.init();
    const observed={playEffect(key:any,target:any,player:any,gain?:number,loopGain?:number){
        soundObject=target;soundOwner=player;try{return worldSound.playEffect(key,target,player,gain,loopGain);}finally{soundObject=soundOwner=undefined;}
    }};
    const handler=new SoundHandler(game,observed,{play:noop},sink,game.events,{addSystemMessage:noop},{get:(key:string)=>key},local);
    handler.init();
    const palette=new Palette(Uint8Array.from({length:768},(_,i)=>i%64));
    // Infantry SHP art has paired shadow frames. Preserve all eleven authored
    // drawable sequence IDs, followed by eleven matching palette-1 shadows.
    // The existing shoreline-only fixture retains its original one-frame SHP.
    const frameIndices=sequenceProbe?[...Array.from({length:11},(_,i)=>3+i),...Array<number>(11).fill(1)]:[3];
    const image=ShpFile.fromVirtualFile(VirtualFile.fromBytes(authoredResultShp(4,4,frameIndices),"probe-swimmer.shp"));
    const imageFinder={findByObjectArt:()=>image};
    const adapter={create(entity:any){
        if(entity.isInfantry()){
            const renderable=new Infantry(entity,game.rules,game.art,imageFinder,{unitPalette:palette},palette.clone(),world.camera,lighting,
                new BoxedVar(false),game.speed,game.getUnitSelection().getOrCreateSelectionModel(entity),false,false,undefined,observed);
            lifetimes.push({tick:game.currentTick,id:entity.id,action:"created"});
            return renderable;
        }
        // Non-infantry visual leaves do not own shoreline cues.
        const obj=new THREE.Object3D();
        return {create3DObject:noop,get3DObject:()=>obj,setPosition:(p:THREE.Vector3)=>{obj.position.copy(p);obj.updateMatrix();},update:noop,dispose:noop};
    }};
    const manager=new RenderableManager(game.world,world,world.camera as any,adapter as any);
    manager.init();
    game.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.source===rider)events.push({tick:game.currentTick,event:"enter",source:e.source.id,target:e.target.id});});
    game.events.subscribe(EventType.LeaveTransport,(e:any)=>{if(e.target===carrier)events.push({tick:game.currentTick,event:"leave",target:e.target.id});});
    const snapshot=(unit:any)=>({id:unit.id,tile:[unit.tile.rx,unit.tile.ry],zone:unit.zone,spawned:unit.isSpawned,limbo:!!unit.limboData?.inTransport,
        rendered:!!manager.getRenderableByGameObject(unit)});
    const capture=()=>({tick:game.currentTick,hash:game.getHash(),carrier:snapshot(carrier),rider:snapshot(rider),walker:snapshot(walker),cargo:carrier.transportTrait.units.map((u:any)=>u.id),armed:carrier.openToppedTrait?.getArmedPassengerCount()??0});
    const draw=()=>world.update(game.currentTick*turns.getTurnMillis());
    const sequences:{tick:number,phase:string,zone:number,moving:boolean,firing:boolean,sequence:number|undefined,startFrame:number|undefined,frame:number|undefined}[]=[];
    let phase="", shots=0;
    const probeTarget=sequenceProbe?objects.find(o=>o.isBuilding()&&o.owner.name==="Amber"):undefined;
    if(sequenceProbe)game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===walker)shots++;});
    const visual=()=>manager.getRenderableByGameObject(walker) as Infantry;
    const sample=()=>{const renderer=visual() as any,params=renderer?.currentSequenceParams;
        return {tick:game.currentTick,phase,zone:walker.zone,moving:walker.isMoving,firing:walker.isFiring,
            sequence:params?.type,startFrame:params?.startFrame,frame:renderer?.shpRenderable?.builder?.getFrame?.()};};
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());draw();rows.push(capture());if(sequenceProbe)sequences.push(sample());};
    const until=(predicate:()=>boolean,label:string,limit=350)=>{for(let i=0;i<limit&&!predicate();i++)step();if(!predicate())throw Error(label+" "+JSON.stringify(capture()));};
    const move=(unit:any,x:number,y:number)=>{actions.orderUnits([unit.id],OrderType.Move,x,y);until(()=>unit.tile.rx===x&&unit.tile.ry===y&&unit.moveTrait.isIdle(),"Move failed");};
    const originalCanvas=CanvasUtils.canvasFromRgbaImageData,originalTextures=new Set(TextureUtils.cache.keys());
    // The Bun adapter substitutes only the canvas backing object for Three
    // texture creation. Chromium uses real canvas decoding of this authored SHP.
    if(headless)CanvasUtils.canvasFromRgbaImageData=(_data,width,height)=>({width,height} as HTMLCanvasElement);
    try{
        world.create3DObject();draw();const initial=capture();
        actions.orderUnits([rider.id],OrderType.EnterTransport,carrier.id);
        until(()=>carrier.transportTrait.units.includes(rider)&&!rider.isSpawned&&(!open||carrier.openToppedTrait.getArmedPassengerCount()===1),"Actual boarding/open-topped weapon proxy missing");
        const boarded=capture(),boardCallCount=calls.length;
        move(carrier,25,22);const wet=capture();
        // Independent positive cue control while the cargo is still held.
        const settled:any[]=[],idle:any[]=[],fire:any[]=[];
        function probeAt(label:string){
            if(!sequenceProbe)return;
            phase=label+"-settled";settled.push(sample());
            const renderable=visual();
            // Directly exercise the same living idle choice used by update;
            // both authored alternatives have distinct frame IDs. No world
            // RNG or forced idle/stance/camera state is injected.
            const idleSequence=renderable.findIdleSequence(walker.zone,walker.stance,walker.art);
            idle.push({zone:walker.zone,sequence:idleSequence,startFrame:walker.art.sequences.get(idleSequence)?.startFrame});
            if(!probeTarget)throw Error("Authored firing target missing");
            const before=shots;
            phase=label+"-fire";
            actions.orderUnits([walker.id],OrderType.Attack,probeTarget.id);
            until(()=>shots>before,"Actual swimmer shot missing",200);
            fire.push({zone:walker.zone,shots:shots-before,rows:sequences.filter(r=>r.phase===phase&&r.firing)});
            actions.orderUnits([walker.id],OrderType.Stop);
            until(()=>!walker.isFiring&&walker.moveTrait.isIdle()&&!walker.unitOrderTrait.hasTasks(),"Swimmer stop missing",200);
        }
        phase="into-water";move(walker,25,24);const swimmerWet=capture();probeAt("water");
        phase="onto-land";move(walker,21,24);const swimmerDry=capture();probeAt("land");
        move(carrier,29,22);const dry=capture(),carriedCalls=calls.slice(boardCallCount);
        actions.orderUnits([carrier.id],OrderType.DeploySelected);
        until(()=>rider.isSpawned&&!carrier.transportTrait.units.length,"Actual evacuation missing");
        const unloaded=capture();
        until(()=>rider.moveTrait.isIdle(),"Disembarked rider did not settle");
        move(rider,25,22);const riderWet=capture();
        move(rider,29,22);const riderDry=capture();
        const shape=sequenceProbe?(visual() as any)?.shpRenderable:undefined;
        const artwork=sequenceProbe?{rawFrameCount:image.numImages,drawableFrameCount:shape?.frameCount,
            shadowPresent:!!shape?.getShadowMesh(),shadowBuilderFrameCount:shape?.shadowRenderable?.builder?.frameCount,
            pairedShadows:image.images.slice(11).every(frame=>frame.imageData.length===16&&frame.imageData.every(index=>index===1))}:undefined;
        return {edition,open,initial,boarded,wet,swimmerWet,swimmerDry,dry,unloaded,riderWet,riderDry,
            carriedCalls,events,calls,rows,lifetimes,water:ZoneType.Water,ground:ZoneType.Ground,
            sequenceReport:sequenceProbe?{sequences,settled,idle,fire,shots,artwork,flag:walker.art.phobosOnlyUseLandSequences,edition:game.rules.phobosEdition}:undefined};
    }finally{handler.dispose();worldSound.dispose();manager.dispose();world.dispose();lighting.dispose();turns.dispose();game.dispose();(IsoCoords as any).worldOrigin=beforeIso;CanvasUtils.canvasFromRgbaImageData=originalCanvas;
        if(headless)for(const [key,texture] of TextureUtils.cache)if(!originalTextures.has(key)){texture.dispose();TextureUtils.cache.delete(key);}}
}
