import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ShpFile} from "@/data/ShpFile";
import {ShpImage} from "@/data/ShpImage";
import {Palette} from "@/data/Palette";
import {IsoCoords} from "@/engine/IsoCoords";
import {RenderableFactory} from "@/engine/renderable/entity/RenderableFactory";
import {RenderableManager} from "@/engine/RenderableManager";
import {WorldScene} from "@/engine/renderable/WorldScene";
import {ShadowQuality} from "@/engine/renderable/entity/unit/ShadowQuality";
import {BoxedVar} from "@/util/BoxedVar";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionType} from "@/game/action/ActionType";
import {CombatantUi} from "@/gui/screen/game/CombatantUi";
import {UnitSelectionHandler} from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import {KeyBinds} from "@/gui/screen/game/worldInteraction/keyboard/KeyBinds";
import {KeyboardHandler} from "@/gui/screen/game/worldInteraction/keyboard/KeyboardHandler";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import type {TractionCase} from "./NpatchTractionCases";
import * as THREE from "three";

const shape=`Voxel=no
Facings=1
StandingFrames=1
StartStandFrame=0
StartWalkFrame=0
WalkFrames=1
FiringFrames=1
StartFiringFrame=0
Shadow=no`;
type Draw=(world:WorldScene)=>{cyan:number};
export interface TractionStopOptions {
    route:"key"|"wire"|"move"|"other"|"idle"|"queued";
    complex?:boolean;
    passive:boolean;
    acquisition:"manual"|"passive";
}
export function tractionBattle(mode:TractionCase,draw?:Draw,render=true,stopOptions?:TractionStopOptions){
    const hidden=mode.startsWith("hidden"),death=mode.endsWith("death");
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[General]
CloakDelay=${mode==="cloak-target"?0.035:0.015}
[BuildingTypes]
1=LOOKOUT
[LOOKOUT]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Sight=1
[VehicleTypes]
1=LIFTER
2=CARGO
3=FIRER
[LIFTER]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=25
Sight=12
Primary=DrawWave
${stopOptions?.complex?"Secondary=BenchHit":""}
Turret=yes
Cloakable=${mode==="cloak"?"yes":"no"}
CanPassiveAquire=${stopOptions?.passive?"yes":"no"}
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[CARGO]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=25
Sight=5
Cloakable=${mode==="cloak-target"?"yes":"no"}
Primary=BenchHit
${stopOptions?.acquisition==="passive"?"ThreatPosed=10":""}
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[FIRER]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=25
Sight=12
Primary=BenchHit
Turret=yes
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[DrawWave]
Damage=1
ROF=600
Range=15
Speed=100
IsMagBeam=${mode==="nonmag"?"no":"yes"}
Projectile=InvisibleWave
Warhead=HoldWH
[InvisibleWave]
Inviso=yes
AG=yes
[Warheads]
1=HoldWH
[HoldWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
IsLocomotor=${mode==="ordinary"?"no":"yes"}
[BenchHit]
Damage=500
ROF=600
Range=15
Speed=100
Projectile=InvisibleHit
Warhead=DAMAGE
[InvisibleHit]
Inviso=yes
AG=yes
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile(`[LOOKOUT]
Foundation=1x1
[LIFTER]
${shape}
[CARGO]
${shape}
[FIRER]
${shape}`));
    const look=mode==="hidden-source"?"28,22":"21,22";
    const map=new MapFile().fromString(`[Basic]
Name=Authored suspended traction presentation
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
${hidden?"2="+(mode==="hidden-source"?"22028":"22021"):""}
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,33,30,0,None,0,0,1,Guard,0,0,0,0,0
${hidden?"2=Azure,LOOKOUT,256,"+look+",0,None,0,0,1,Guard,0,0,0,0,0":""}
[Units]
0=Blue,LIFTER,256,22,22,0,Guard,None,0,0,0,0,0,0
1=Amber,CARGO,256,27,22,0,Guard,None,0,0,0,0,0,0
${death||stopOptions?.route==="other"?"2="+(mode==="source-death"?"Amber":"Blue")+",FIRER,256,24,24,0,Guard,None,0,0,0,0,0,0":""}`);
    const {game,local,actions,turns,factory,queue}=startAuthoredNpatchSkirmish(cfg,map,mode==="stock"?"none":"extended-169",graphics,hidden);
    const enemy=game.getPlayerByName("Amber"),farObject=enemy.getOwnedObjects().find(o=>o.name==="DEPOT")!;
    const source=local.getOwnedObjects().find(o=>o.name==="LIFTER")!,target=enemy.getOwnedObjects().find(o=>o.name==="CARGO")!;
    const firer=(mode==="source-death"?enemy:local).getOwnedObjects().find(o=>o.name==="FIRER");
    const viewer=mode==="observer"?undefined:hidden?game.getPlayerByName("Azure"):local;
    const shroud=viewer?game.mapShroudTrait.getPlayerShroud(viewer):undefined;
    const remoteFactory=new ActionFactory(),remoteQueue=new ActionQueue();
    new ActionFactoryReg().register(remoteFactory,game,local.name);
    const remote=new SoloPlayTurnManager(game,enemy,remoteQueue,undefined,{recordActions(){}});remote.init();
    const enemyActions=new ActionsApi(game as any,remoteFactory,remoteQueue,enemy);
    let actor=turns;
    const shots:any[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===source||e.gameObject===firer)shots.push({tick:game.currentTick,source:e.gameObject.id,name:e.weapon.name});});
    const viewport={x:0,y:0,width:320,height:240},off=new BoxedVar(false),speed=new BoxedVar(1);
    const world=WorldScene.factory(viewport,off,new BoxedVar(ShadowQuality.Off)),camera=world.camera;
    IsoCoords.init({x:0,y:0});
    function panFor(p:THREE.Vector3){
        const x=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion),y=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion);
        return {x:p.dot(x)*viewport.width/(camera.right-camera.left),
            y:-p.dot(y)*viewport.height/(camera.top-camera.bottom)};
    }
    const center=()=>source.position.worldPosition.clone().lerp(target.position.worldPosition,.5);
    const near=()=>world.cameraPan.setPan(panFor(center())),far=()=>world.cameraPan.setPan(panFor(farObject.position.worldPosition));
    near();
    const palette=new Palette(new Uint8Array(768).fill(32)),images=new Map<string,ShpFile>();
    const getShp=(id:string)=>{
        const key=id.toUpperCase();
        if(!images.has(key)){
            const shp=new ShpFile();shp.filename=key+".shp";shp.width=8;shp.height=8;
            shp.addImage(new ShpImage(new Uint8Array(64).map((_,i)=>i%9===0?0:1),8,8));
            images.set(key,shp);
        }return images.get(key)!;
    };
    const finder={findByObjectArt:(a:any)=>getShp(a.imageName),find:(key:string)=>getShp(key)};
    const theater={unitPalette:palette,animPalette:palette,isoPalette:palette,getPalette:()=>palette};
    const light={compute:()=>new THREE.Vector3(1,1,1),getAmbientIntensity:()=>1};
    const realShape=typeof document!=="undefined";
    // Use the normal factory registration path for both live vehicle
    // renderables; substitute only non-subject entities and the Bun sprite
    // adapter. The shroud is the real viewer's MapShroud.
    const renderingFactory=new RenderableFactory(viewer as any,game.getUnitSelection(),game.alliances,game.rules,game.art,
        {getShroud:()=>shroud} as any,finder,new Map(),new Map(),new Map(),theater,camera,light,{},off,off,speed,
        null,new Map(),off,off,{}, {},false,false);
    let subjectRenderable:any;
    const manager=new RenderableManager(game.world,world,camera as any,{create:(obj:any)=>{
        if(obj===source||obj===target){
            const v=renderingFactory.create(obj) as any;
            if(obj===target)subjectRenderable=v;
            v.pipOverlay=undefined;
            if(!realShape)v.createMainObject=()=>new THREE.Group();
            return v;
        }
        const node=new THREE.Object3D();
        return {create3DObject(){},get3DObject:()=>node,update(){},setPosition:(p:THREE.Vector3)=>node.position.copy(p)};
    }} as any);
    if(render){manager.init();world.create3DObject();}
    const trace:any[]=[],seen=new Set<THREE.Line>();
    const metrics={created:0,geometryDisposed:0,materialDisposed:0};
    const state=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),trait:target.magnetizedTrait.captureState(),
        disabled:[target.moveTrait.isDisabled(),target.attackTrait.isDisabled()],hp:target.healthTrait.getHitPoints(),
        sourceAlive:source.isSpawned&&!source.isDestroyed,targetAlive:target.isSpawned&&!target.isDestroyed,
        sourcePos:source.position.worldPosition.toArray(),targetPos:target.position.worldPosition.toArray(),
        cloaked:[source.cloakableTrait?.isCloaked()??false,target.cloakableTrait?.isCloaked()??false],
        hidden:[source,target].map(o=>shroud?.isShrouded(o.tile,o.tileElevation)??false),
        projectiles:game.world.getAllObjects().filter((o:any)=>o.isProjectile?.()&&o.fromObject===source).length,
        shots:shots.slice()});
    const sample=()=>{
        const logical=state();
        let visual:any=null;
        if(render){
            world.update(game.currentTick*100);
            const root=subjectRenderable?.get3DObject(),nodes:THREE.Line[]=[];
            root?.traverse((o:any)=>{if(o.name==="fx_npatch_traction")nodes.push(o);});
            for(const node of nodes)if(!seen.has(node)){
                seen.add(node);metrics.created++;
                node.geometry.addEventListener("dispose",()=>metrics.geometryDisposed++);
                (node.material as THREE.Material).addEventListener("dispose",()=>metrics.materialDisposed++);
            }
            const endpoints=nodes.map(n=>Array.from(n.geometry.getAttribute("position").array));
            const projected=center().project(camera),onCamera=Math.abs(projected.x)<1&&Math.abs(projected.y)<1&&Math.abs(projected.z)<1;
            // Read actual WebGL frames only around real hold/release, with
            // one frame per sampled tick during the relevant interval.
            const pixels=(logical.trait.active&&logical.trait.holdTicks===40||shots.length&&logical.tick%3===0)?draw?.(world):undefined;
            visual={count:nodes.length,endpoints,onCamera,pixels};
            if(game.getHash()!==logical.hash)throw Error("Traction rendering changed game hash");
        }
        trace.push({logical,visual});
    };
    const step=()=>{actor.doGameTurn(game.currentTick*actor.getTurnMillis());sample();};
    const until=(p:()=>boolean,msg:string,limit=250)=>{for(let i=0;i<limit&&!p();i++)step();if(!p())throw Error(msg+" "+JSON.stringify(state()));};
    try{
        if(stopOptions){
            if(stopOptions.acquisition==="manual"){for(let i=0;i<25;i++)step();actions.orderUnits([source.id],OrderType.Attack,target.id);}
        }else{
            for(let i=0;i<25;i++)step();
            actions.orderUnits([source.id],OrderType.Attack,target.id);
        }
        if(mode==="ordinary")until(()=>target.healthTrait.getHitPoints()<200,"Actual wave damage did not arrive");
        else until(()=>target.magnetizedTrait.isActive(),"Actual suspension did not occur");
        const acquired=game.currentTick;
        let stopMeta:any;
        if(stopOptions){
            const selector=new UnitSelectionHandler(undefined,undefined,local,game.getUnitSelection(),undefined,2,game.rules.npatchEdition,game);
            const selected=stopOptions.route==="other"?firer:source;
            if(!selected)throw Error("Missing actual Stop selection");
            selector.selectSingleUnit(selected);
            const route=stopOptions.route;
            const commandBefore=state(),sourceTask=source.unitOrderTrait.getCurrentTask()?.constructor.name??null;
            if(route==="key"||route==="other"){
                const keyboard=new KeyboardHandler(new KeyBinds(undefined,"",new IniFile("[Hotkey]"))
                    .loadHotKeys(new IniFile("[Hotkey]\nStopObject=83")),false);
                const nop=()=>undefined;
                const interaction={unitSelectionHandler:selector,targetLines:{forceShow:nop},pausePanning:nop,unpausePanning:nop,
                    registerKeyCommand(type:string,command:any){keyboard.registerCommand(type,command);return this;},
                    unregisterKeyCommand(type:string){keyboard.unregisterCommand(type);return this;}};
                const ui=new CombatantUi(game,local,true,queue,factory,{}, {},world,{handleOrderPushed:nop},{},{play:nop},{play:nop},
                    {},{},{},{cheatsEnabled:new BoxedVar(false),fps:new BoxedVar(false)},new BoxedVar(false),{},{},manager,{},{},{});
                (ui as any).worldInteraction=interaction;
                (ui as any).initKeyboardCommands(interaction);
                try{
                    const key={key:"s",keyCode:83,altKey:false,ctrlKey:false,shiftKey:false,metaKey:false};
                    if(realShape){
                        const down=(e:KeyboardEvent)=>keyboard.handleKeyDown(e),up=(e:KeyboardEvent)=>keyboard.handleKeyUp(e);
                        document.addEventListener("keydown",down);document.addEventListener("keyup",up);
                        try{document.dispatchEvent(new KeyboardEvent("keydown",{...key,bubbles:true,cancelable:true}));
                            document.dispatchEvent(new KeyboardEvent("keyup",{...key,bubbles:true,cancelable:true}));}
                        finally{document.removeEventListener("keydown",down);document.removeEventListener("keyup",up);}
                    }else{keyboard.handleKeyDown({...key,preventDefault:nop,stopPropagation:nop} as any);keyboard.handleKeyUp(key as any);}
                }finally{ui.dispose();keyboard.dispose();}
            }else if(route==="wire"||route==="queued"){
                actions.orderUnits([source.id],OrderType.Stop);
                // The targetless Stop wire format cannot encode queue=true.
                // Exercise the already-present local queued Action object.
                if(route==="queued")(queue.getLast() as any).queue=true;
            }
            else if(route==="move")actions.orderUnits([source.id],OrderType.Move,21,22);
            const wire=queue.peekAll().map(a=>({type:(a as any).actionType,print:a.print(),bytes:Array.from(a.serialize())}));
            if(route==="wire"){
                for(const out of queue.dequeueAll()){
                    const input=factory.create((out as any).actionType);input.unserialize(out.serialize());queue.push(input);
                }
            }
            stopMeta={...stopOptions,selected:selected.id,wire,commandBefore,sourceTask,sourcePassive:source.rules.canPassiveAquire,
                sourcePrimary:source.primaryWeapon.rules.isMagBeam,sourceSecondary:!!source.secondaryWeapon,
                localQueueFlag:!!(queue.getLast() as any)?.queue,warheadLocomotor:source.primaryWeapon.warhead.rules.isLocomotor,
                hasStopRecord:wire.some(a=>a.type===ActionType.OrderUnits&&a.bytes[0]===OrderType.Stop)};
        }else actions.orderUnits([source.id],OrderType.Stop);
        for(let i=0;i<3;i++)step();
        if(mode==="normal"&&!stopOptions){
            far();for(let i=0;i<3;i++)step();near();for(let i=0;i<3;i++)step();
            actions.orderUnits([source.id],OrderType.Move,21,22);
        }
        if(death){
            if(!firer)throw Error("Missing authored firer");
            if(mode==="source-death"){actor=remote;enemyActions.orderUnits([firer.id],OrderType.Attack,source.id);}
            else actions.orderUnits([firer.id],OrderType.Attack,target.id);
            until(()=>mode==="source-death"?source.isDestroyed:target.isDestroyed,"Actual endpoint destruction failed");
        }
        until(()=>!target.magnetizedTrait.isActive(),"Actual release failed");
        const released=stopOptions?trace.find(t=>t.logical.tick>acquired&&!t.logical.trait.active)!.logical.tick:game.currentTick;
        if(stopOptions){
            // After actual release the victim must be able to move via its
            // owner's genuine command. This is not a manual trait mutation.
            actor=remote;enemyActions.orderUnits([target.id],OrderType.Move,28,23);
            until(()=>target.tile.rx===28&&target.tile.ry===23,"Released victim could not move",150);
            stopMeta.movedAt=game.currentTick;stopMeta.movedCell=[target.tile.rx,target.tile.ry];
        }
        for(let i=0;i<8;i++)step();
        return {trace,acquired,released,realShape,source:source.id,target:target.id,mode,metrics,stopMeta};
    }finally{if(render){manager.dispose();world.dispose();}else world.dispose();turns.dispose();remote.dispose();game.dispose();}
}
