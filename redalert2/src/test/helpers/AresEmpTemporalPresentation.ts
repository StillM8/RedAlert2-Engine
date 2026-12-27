import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {Palette} from "@/data/Palette";
import {ShpFile} from "@/data/ShpFile";
import {ShpImage} from "@/data/ShpImage";
import {IsoCoords} from "@/engine/IsoCoords";
import {CanvasUtils} from "@/engine/gfx/CanvasUtils";
import {TextureUtils} from "@/engine/gfx/TextureUtils";
import {RenderableManager} from "@/engine/RenderableManager";
import {RenderableFactory} from "@/engine/renderable/entity/RenderableFactory";
import {WorldScene} from "@/engine/renderable/WorldScene";
import {ChronoFxHandler} from "@/engine/renderable/fx/handler/ChronoFxHandler";
import {BoxedVar} from "@/util/BoxedVar";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType,QueueStatus} from "@/game/player/production/ProductionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {DeathType} from "@/game/gameobject/common/DeathType";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {art,rules,solidOverlayPack} from "./AuthoredRelayContent";
import * as THREE from "three";

export type EmpTemporalCase="temporal"|"stock-temporal"|"legacy-global"|"ares-type"|"ares-global"|
    "ares-none"|"global-none"|"no-art"|"legacy-hardened"|"stock-legacy"|"ordinary"|"ares-queued"|"ares-queued-expire";
const names=["ProbeChrono","ProbeAway","ProbeGlobal","ProbeType","ProbeWork","ProbeBuild"] as const;
const noop=()=>{};
export function runEmpTemporalPresentation(mode:EmpTemporalCase,present=true){
    const queued=mode.startsWith("ares-queued"),temporal=mode.endsWith("temporal"),legacy=mode.includes("legacy"),
        canonical=mode.startsWith("ares-")||mode==="global-none"||mode==="no-art",hardened=mode==="legacy-hardened";
    const typeSparkle=mode==="ares-type"||queued||temporal?"ProbeType":mode==="ares-none"?"nOnE":undefined;
    const globalSparkle=mode==="no-art"?undefined:mode==="global-none"?"none":"ProbeGlobal";
    const edition=mode==="temporal"||mode==="legacy-global"||hardened?"extended-169":"none";
    const defs=rules.clone().mergeWith(new IniFile(`[General]
${queued?"BuildSpeed=0.08\nBuildupTime=0.12":""}
${globalSparkle?"EMPulseSparkles="+globalSparkle:""}
[AudioVisual]
ChronoSparkle1=ProbeChrono
WarpAway=ProbeAway
ConditionYellow=.5
ConditionRed=.2
[DEPOT]
Power=100
ConstructionYard=yes
Factory=BuildingType
BaseNormal=yes
Sight=12
[BuildingTypes]
1=PROBETARGET
[PROBETARGET]
Strength=200
Armor=steel
Cost=100
TechLevel=1
BuildCat=Combat
Prerequisite=DEPOT
Adjacent=12
Owner=Indigo,Ochre
Power=${legacy?0:-10}
Powered=${legacy?"no":"yes"}
Warpable=yes
ImmuneToEMP=no
EMPHardened=${hardened?"yes":"no"}
${typeSparkle?"EMP.Sparkles="+typeSparkle:""}
CanPassiveAquire=no
CanRetaliate=no
[InfantryTypes]
1=PHASER
[PHASER]
Strength=200
Cost=100
Trainable=yes
Owner=Indigo,Ochre
Sight=15
Speed=6
SpeedType=Foot
MovementZone=Infantry
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
Primary=ProbeShot
CanPassiveAquire=no
CanRetaliate=no
[ProbeShot]
Damage=${temporal?100:legacy?28:canonical?1:7}
ROF=${temporal?5:600}
Range=15
Speed=100
Projectile=ProbeBolt
Warhead=PROBEWH
[ProbeBolt]
Inviso=yes
AG=yes
[Warheads]
1=PROBEWH
[PROBEWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
Temporal=${temporal?"yes":"no"}
EMEffect=${legacy?"yes":"no"}
${canonical?"EMP.Duration="+(mode==="ares-queued"?250:mode==="ares-queued-expire"?5:28):""}
[Animations]
${names.map((n,i)=>i+"="+n).join("\n")}
[Clear]
Foot=100%
Track=100%`));
    const graphics=art.clone().mergeWith(new IniFile(`[PROBETARGET]
Foundation=1x1
${queued?"Buildup=ProbeBuild":""}
ActiveAnim=ProbeWork
ActiveAnimPowered=yes
ActiveAnimPoweredLight=yes
[PHASER]
${names.map(n=>`[${n}]
Image=${n}
Shadow=no
Start=0
End=5
LoopStart=1
LoopEnd=4
LoopCount=${n==="ProbeWork"?-1:1}
Rate=600`).join("\n")}`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored temporal and EMP animation display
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
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
${queued?"":"2=Amber,PROBETARGET,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0"}
[Infantry]
0=Blue,PHASER,256,20,22,1,Guard,0,None,0,0,0,0`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(defs,map,edition,graphics);
    const source=game.world.getAllObjects().find(o=>o.name==="PHASER")!;
    let target=game.world.getAllObjects().find(o=>o.name==="PROBETARGET");
    if(!source||!queued&&!target)throw Error("Actual source and target missing");
    const amber=game.getPlayerByName("Amber"),factory=new ActionFactory(),queue=new ActionQueue();
    new ActionFactoryReg().register(factory,game,amber.name);
    const remote=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remote.init();
    const amberActions=new ActionsApi(game as any,factory,queue,amber);
    let placement:any;
    game.events.subscribe(EventType.BuildingPlace,(e:any)=>{if(e.target.name==="PROBETARGET"){
        target=e.target;placement={tick:game.currentTick,id:target.id,status:target.buildStatus,owner:target.owner.name,paid:target.purchaseValue,credits:amber.credits};
    }});
    const shots:any[]=[],empEvents:any[]=[],deaths:any[]=[],unspawns:any[]=[],rows:any[]=[];
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===source)shots.push({tick:game.currentTick,source:e.gameObject.id,weapon:e.weapon.rules.name});});
    game.events.subscribe(EventType.AresEmpStateChange,(e:any)=>{if(e.target===target)empEvents.push({tick:game.currentTick,active:e.underEMP,frames:target.empTrait.getRemainingFrames(),owner:e.sourcePlayer?.name??null});});
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===target)deaths.push({tick:game.currentTick,target:target.id,source:e.attackerInfo?.obj?.id,
        player:e.attackerInfo?.player?.name,weapon:e.attackerInfo?.weapon?.rules?.name,hp:target.healthTrait.getHitPoints(),temporal:target.deathType===DeathType.Temporal});});
    game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(e.gameObject===target)unspawns.push({tick:game.currentTick,target:target.id});});
    const viewport={x:0,y:0,width:640,height:480},off=new BoxedVar(false);
    let world:WorldScene|undefined,manager:RenderableManager|undefined,chrono:ChronoFxHandler|undefined;
    const transients:Array<{name:string;created:number;anim:any;ended:number[];finished?:number}>=[];
    let renderable:any;
    const isBrowser=typeof document!=="undefined",oldIso=(IsoCoords as any).worldOrigin,oldCanvas=CanvasUtils.canvasFromRgbaImageData,
        oldTextures=new Set(TextureUtils.cache.keys());
    const snapshot=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),hp:!target?null:target.isDestroyed?0:target.healthTrait.getHitPoints(),
        warped:!!target&&!target.isDestroyed&&target.warpedOutTrait.isActive(),temporal:!target||target.isDestroyed?null:target.temporalTrait.captureState(),
        emp:target?.empTrait.getRemainingFrames()??0,deactivated:target?.empTrait.isDeactivated()??false,powered:!target||target.isDestroyed?null:target.poweredTrait?.isPoweredOn()??null,
        status:target?.buildStatus??null,credits:amber.credits,spawned:target?.isSpawned??false,destroyed:target?.isDestroyed??false,shots:shots.slice(),empEvents:empEvents.slice(),deaths:deaths.slice(),unspawns:unspawns.slice()});
    const sample=()=>{
        const state=snapshot();
        if(present)world!.update(game.currentTick*100);
        if(game.getHash()!==state.hash)throw Error("Presentation changed authoritative game state");
        const visible=present?transients.filter(t=>!!t.anim.get3DObject()?.parent).map(t=>{
            let meshes=0;t.anim.get3DObject().traverse((o:any)=>{if(o.isMesh&&o.visible)meshes++;});
            return {name:t.name,created:t.created,position:t.anim.getPosition().toArray(),loop:t.anim.getAnimProps()?.loopCount,
                frame:t.anim.animation?.getCurrentFrame(),meshes,finished:t.anim.isAnimFinished()};
        }):[];
        rows.push({state,visible,buildingVisible:present&&target?!!manager!.getRenderableByGameObject(target):false,
            buildingPowered:present&&renderable?renderable.powered:null});
    };
    const step=(actor=turns)=>{actor.doGameTurn(game.currentTick*actor.getTurnMillis());sample();};
    const settle=(n:number)=>{for(let i=0;i<n;i++)step();};
    const until=(p:()=>boolean,label:string,max=150,actor=turns)=>{for(let i=0;i<max&&!p();i++)step(actor);if(!p())throw Error(label+" "+JSON.stringify(snapshot()));};
    try{
        if(present){
            if(!isBrowser)CanvasUtils.canvasFromRgbaImageData=(_data,w,h)=>({width:w,height:h} as HTMLCanvasElement);
            world=WorldScene.factory(viewport,off,new BoxedVar(0));IsoCoords.init({x:0,y:0});
            const camera=world.camera,center=target?.position.worldPosition??source.position.worldPosition;
            const x=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion),y=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion);
            world.cameraPan.setPan({x:center.dot(x)*viewport.width/(camera.right-camera.left),y:-center.dot(y)*viewport.height/(camera.top-camera.bottom)});
            const shroud=game.mapShroudTrait.getPlayerShroud(local);
            const palette=new Palette(Uint8Array.from({length:768},(_,i)=>i%64)),images=new Map<string,ShpFile>();
            const getShp=(id:string)=>{
                const key=id.toLowerCase();if(!images.has(key)){
                    const s=new ShpFile();s.filename=key+".shp";s.width=8;s.height=8;
                    const seed=Math.max(0,names.findIndex(n=>n.toLowerCase()===key));
                    for(let i=0;i<6;i++)s.addImage(new ShpImage(Uint8Array.from({length:64},(_,j)=>(j+i)%9===0?0:1+seed*8+i),8,8));
                    images.set(key,s);
                }return images.get(key)!;
            };
            const finder={findByObjectArt:(a:any)=>getShp(a.imageName),find:(key:string)=>getShp(key)};
            const theater={getPalette:()=>palette,unitPalette:palette,animPalette:palette,isoPalette:palette};
            const light={compute:()=>new THREE.Vector3(1,1,1),getAmbientIntensity:()=>1};
            const f=new RenderableFactory(local,game.getUnitSelection(),game.alliances,game.rules,game.art,{getShroud:()=>shroud} as any,
                finder,new Map(),new Map(),new Map(),theater,camera,light,{},off,off,new BoxedVar(1),
                null,new Map(),off,off,{},new Map(),false,false);
            manager=new RenderableManager(game.world,world,camera as any,{
                create(obj:any){
                    if(obj.name==="PROBETARGET"){renderable=f.create(obj);renderable.pipOverlay=undefined;return renderable;}
                    const node=new THREE.Object3D();
                    return {create3DObject:noop,get3DObject:()=>node,update:noop,dispose:noop,setPosition:(p:THREE.Vector3)=>node.position.copy(p)};
                },
                createTransientAnim(name:string,container:any,finished?:()=>void){
                    // Observe the actual factory-created transient and its
                    // normal natural completion, without replacing animation.
                    const record:{name:string;created:number;anim:any;ended:number[];finished?:number}={name,created:game.currentTick,anim:undefined,ended:[]};
                    const anim=f.createTransientAnim(name,container,()=>{record.finished=game.currentTick;finished?.();});
                    record.anim=anim;transients.push(record);
                    const end=anim.endAnimationLoop.bind(anim);
                    anim.endAnimationLoop=()=>{record.ended.push(game.currentTick);end();};
                    return anim;
                }
            } as any);
            manager.init();world.create3DObject();
            chrono=new ChronoFxHandler(game as any,manager as any);chrono.init();
        }
        settle(5);
        if(queued){
            const q=amber.production.getQueue(QueueType.Armory);
            amberActions.queueForProduction(QueueType.Armory,ObjectType.Building,"PROBETARGET",1);
            until(()=>q.status===QueueStatus.Ready,"Paid building not ready",1000,remote);
            amberActions.placeBuilding("PROBETARGET",24,22);
            until(()=>!!target,"Actual paid placement failed",30,remote);
            if(target.buildStatus!==BuildStatus.BuildUp)throw Error("Paid target did not enter actual buildup");
        }
        actions.orderUnits([source.id],OrderType.Attack,target.id);
        let first:number,release:number|undefined,reacquire:number|undefined;
        if(temporal){
            until(()=>target.warpedOutTrait.isActive(),"Temporal attach failed");
            first=game.currentTick;
            settle(3);
            actions.orderUnits([source.id],OrderType.Stop);
            until(()=>!target.warpedOutTrait.isActive(),"Temporal release failed");
            release=game.currentTick;
            settle(8);
            actions.orderUnits([source.id],OrderType.Attack,target.id);
            until(()=>target.warpedOutTrait.isActive(),"Temporal reattach failed");
            reacquire=game.currentTick;
            until(()=>target.isDestroyed,"Temporal erase failed");
            settle(12);
        }else{
            until(()=>shots.length>0,"No actual projectile launch");
            until(()=>target.empTrait.isUnderEMP()||target.healthTrait.getHitPoints()<200||game.currentTick>=shots[0].tick+6,"No effect");
            first=game.currentTick;
            actions.orderUnits([source.id],OrderType.Stop);step();
            if(target.empTrait.isUnderEMP()){
                until(()=>!target.empTrait.isUnderEMP(),"EMP expiry failed",350);
                release=game.currentTick;
                if(queued)until(()=>target.buildStatus===BuildStatus.Ready,"Paid target did not complete actual buildup",200);
            }
            settle(12);
        }
        return {mode,edition,present,isBrowser,source:source.id,target:target.id,first,release,reacquire,placement,rows,shots,empEvents,deaths,unspawns,
            animations:transients.map(({name,created,ended,finished,anim})=>({name,created,ended,finished,loop:anim.getAnimProps()?.loopCount,position:anim.getPosition().toArray()}))};
    }finally{
        chrono?.dispose();manager?.dispose();world?.dispose();turns.dispose();remote.dispose();game.dispose();
        if(present){(IsoCoords as any).worldOrigin=oldIso;CanvasUtils.canvasFromRgbaImageData=oldCanvas;
            if(!isBrowser)for(const [key,texture] of TextureUtils.cache)if(!oldTextures.has(key)){texture.dispose();TextureUtils.cache.delete(key);}}
    }
}
