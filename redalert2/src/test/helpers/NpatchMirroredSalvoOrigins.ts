import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {Palette} from "@/data/Palette";
import {ShpFile} from "@/data/ShpFile";
import {ShpImage} from "@/data/ShpImage";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {IsoCoords} from "@/engine/IsoCoords";
import {RenderableFactory} from "@/engine/renderable/entity/RenderableFactory";
import {RenderableManager} from "@/engine/RenderableManager";
import {WorldScene} from "@/engine/renderable/WorldScene";
import {CanvasUtils} from "@/engine/gfx/CanvasUtils";
import {TextureUtils} from "@/engine/gfx/TextureUtils";
import {Projectile as RenderProjectile} from "@/engine/renderable/entity/Projectile";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import * as THREE from "three";

export interface MirroredSalvoCase {stock?:boolean;facing:"east"|"west"|"north"|"south";land?:boolean;burst?:number;zero?:boolean;negative?:boolean}
export type SalvoDraw=(world:WorldScene,mesh:THREE.Object3D)=>number;
const noop=()=>{};

/** Fictional game art/origin proof only. Every visible projectile is created
 * by the real game factory, actual queued normal order and real renderer. */
export function runMirroredSalvoOrigins(cfg:MirroredSalvoCase,present=true,draw?:SalvoDraw){
    const burst=cfg.burst??4,naval=!cfg.land, lateral=cfg.zero?0:cfg.negative?-40:40,sourceName=naval?"DISPLAYSHIP":"DISPLAYLAND";
    const defs=rules.clone().mergeWith(new IniFile(`[General]
FlightLevel=400
[VehicleTypes]
1=${sourceName}
2=DISPLAYGROUND
[${sourceName}]
Strength=500
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=25
Sight=16
Primary=ProbeDisplay
Turret=yes
Naval=${naval?"yes":"no"}
${naval?"MovementZone=Water\nSpeedType=Float\nLocomotor={2BEA74E1-7CCA-11d3-BE14-00104B62A16C}":"MovementZone=Normal\nSpeedType=Track\nLocomotor={4A582741-9839-11d1-B709-00A024DDAFD1}"}
CanPassiveAquire=no
CanRetaliate=no
[DISPLAYGROUND]
Strength=1000
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=8
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[AircraftTypes]
0=DISPLAYFLYER
[DISPLAYFLYER]
Strength=1000
Armor=steel
Owner=Indigo,Ochre
Speed=12
ROT=15
Sight=10
Landable=yes
MovementZone=Fly
SpeedType=Winged
AirportBound=no
IsSelectableCombatant=yes
MoveToShroud=yes
Primary=ProbeFlight
FlightLevel=400
CanPassiveAquire=no
CanRetaliate=no
Locomotor={4A582746-9839-11d1-B709-00A024DDAFD1}
[ProbeDisplay]
Damage=1
ROF=30
Burst=${burst}
Range=15
Speed=35
Projectile=ProbePiece
Warhead=DAMAGE
[ProbeFlight]
Damage=1
ROF=600
Range=1
Speed=100
Projectile=ProbeFlightDot
Warhead=DAMAGE
[ProbeFlightDot]
Inviso=yes
AG=yes
[ProbePiece]
Image=ProbePiece
Inviso=no
ROT=4
AA=${naval?"yes":"no"}
AG=${naval?"no":"yes"}
Shadow=no
[Clear]
Float=0%
Track=100%
Foot=100%
Winged=100%
Amphibious=100%
[Water]
Float=100%
Track=0%
Winged=100%
Amphibious=100%
`));
    const graphics=art.clone().mergeWith(new IniFile(`[${sourceName}]
Voxel=yes
PrimaryFireFLH=56,${lateral},32
[DISPLAYGROUND]
Voxel=yes
[DISPLAYFLYER]
Voxel=yes
[ProbePiece]
Voxel=no
Rotates=yes
Shadow=no`));
    const vectors={east:[1,0],west:[-1,0],north:[0,-1],south:[0,1]},[dx,dy]=vectors[cfg.facing];
    const sx=23,sy=22,tx=sx+4*dx,ty=sy+4*dy,endX=sx+5*dx,endY=sy+5*dy;
    const authoredFacing={east:64,west:192,north:0,south:128}[cfg.facing];
    const map=new MapFile().fromString(`[Basic]
Name=Authored mirrored sprite salvo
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
1=30027
[Structures]
0=Blue,DEPOT,256,19,19,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,27,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,${sourceName},256,${sx},${sy},${authoredFacing},Guard,None,0,0,0,0,0,0
${naval?"":`1=Amber,DISPLAYGROUND,256,${endX},${endY},0,Guard,None,0,0,0,0,0,0`}
[Aircraft]
${naval?`0=Amber,DISPLAYFLYER,256,${tx},${ty},0,Guard,None,0,0,0,0,0,0,0`:""}
`);
    if(naval)for(const t of map.tiles)if(t&&((Math.abs(t.rx-sx)<=1&&Math.abs(t.ry-sy)<=1)||(t.rx===endX&&t.ry===endY)))t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Salvo,fixture.ini,standard,yes"),()=>defs);
    const humanPlayers=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const game=GameFactory.create(map as any,terrain,defs,graphics,new IniFile(),new IniFile(),[],71,1,
        {gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]} as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",cfg.stock?"none":"extended-169");
    const local=game.getPlayerByName("Blue"),enemy=game.getPlayerByName("Amber");game.init(local);game.start();
    const objects=game.world.getAllObjects(),source=objects.find(o=>o.name===sourceName)!,target=objects.find(o=>o.name===(naval?"DISPLAYFLYER":"DISPLAYGROUND"))!;
    if(!source||!target)throw Error("Missing actual authored game display subjects");
    const makeActor=(player:any)=>{
        const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,player.name);
        const turns=new SoloPlayTurnManager(game,player,queue,undefined,{recordActions(){}});turns.init();
        return {turns,actions:new ActionsApi(game as any,factory,queue,player)};
    };
    const blue=makeActor(local),amber=makeActor(enemy);
    const viewport={x:0,y:0,width:640,height:480},off=new BoxedVar(false),isBrowser=typeof document!=="undefined";
    const oldIso=(IsoCoords as any).worldOrigin,oldCanvas=CanvasUtils.canvasFromRgbaImageData,oldTextures=new Set(TextureUtils.cache.keys());
    let world:WorldScene|undefined,manager:RenderableManager|undefined;
    const origins:any[]=[],shots:any[]=[],removals:any[]=[],visuals:any[]=[],trace:any[]=[],rendered=new Map<number,any>();
    const state=()=>({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),hp:target.healthTrait.getHitPoints(),
        target:target.position.worldPosition.toArray(),zone:target.zone,source:source.position.worldPosition.toArray(),sourceZone:source.zone,
        facing:source.turretTrait.facing,weapon:source.primaryWeapon.captureState(),shots:shots.length,origins:origins.length,removals:removals.length});
    const step=(actor=blue)=>{actor.turns.doGameTurn(game.currentTick*actor.turns.getTurnMillis());const s=state();
        if(present)world!.update(game.currentTick*100);
        if(game.getHash()!==s.hash)throw Error("Sprite presentation changed authoritative game state");
        trace.push(s);};
    const until=(p:()=>boolean,label:string,actor=blue,max=300)=>{for(let i=0;i<max&&!p();i++)step(actor);if(!p())throw Error(label+" "+JSON.stringify(state()));};
    try{
        if(present){
            if(!isBrowser)CanvasUtils.canvasFromRgbaImageData=(_data,w,h)=>({width:w,height:h} as HTMLCanvasElement);
            world=WorldScene.factory(viewport,off,new BoxedVar(0));IsoCoords.init({x:0,y:0});
            const camera=world.camera,center=source.position.worldPosition;
            const x=new THREE.Vector3(1,0,0).applyQuaternion(camera.quaternion),y=new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion);
            world.cameraPan.setPan({x:center.dot(x)*viewport.width/(camera.right-camera.left),y:-center.dot(y)*viewport.height/(camera.top-camera.bottom)});
            const palette=new Palette(Uint8Array.from({length:768},(_,i)=>i%3===1?32:1));
            const image=new ShpFile();image.filename="probepiece.shp";image.width=image.height=12;
            for(let i=0;i<32;i++)image.addImage(new ShpImage(Uint8Array.from({length:144},(_,j)=>j%13===0?0:1+i%8),12,12));
            const finder={findByObjectArt:(a:any)=>{
                if(a.imageName.toLowerCase()!=="probepiece")throw Error("Unexpected authored sprite selection: "+a.imageName);
                return image;
            },find:(name:string)=>{throw Error("Unexpected secondary sprite lookup: "+name);}},theater={getPalette:()=>palette,unitPalette:palette,animPalette:palette,isoPalette:palette};
            const light={compute:()=>new THREE.Vector3(1,1,1),getAmbientIntensity:()=>1};
            const f=new RenderableFactory(local,game.getUnitSelection(),game.alliances,game.rules,game.art,null,
                finder,new Map(),new Map(),new Map(),theater,camera,light,{},off,off,new BoxedVar(1),null,new Map(),off,off,{},new Map(),false,false);
            manager=new RenderableManager(game.world,world,camera as any,{
                create(obj:any){
                    if(obj.isProjectile()&&obj.fromObject===source){
                        const r=f.create(obj);rendered.set(obj.id,r);return r;
                    }
                    const node=new THREE.Object3D();
                    return {create3DObject:noop,get3DObject:()=>node,update:noop,dispose:noop,setPosition:(p:THREE.Vector3)=>node.position.copy(p)};
                },
                createTransientAnim:(...args:any[])=>{throw Error("Unexpected authored transient "+args[0]);}
            } as any);
            manager.init();world.create3DObject();
        }
        game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
            const o=e.gameObject;if(!o.isProjectile()||o.fromObject!==source)return;
            const sample={id:o.id,tick:game.currentTick,origin:o.position.worldPosition.toArray(),source:source.position.worldPosition.toArray(),
                facing:o.direction,turret:source.turretTrait.facing,ownerFacing:source.direction,targetId:o.target.obj?.id??null,targetZone:target.zone,
                targetHeight:target.position.worldPosition.y,weapon:o.fromWeapon.name,air:o.rules.isAntiAir,ground:o.rules.isAntiGround};
            origins.push(sample);
            if(present){
                const r=rendered.get(o.id);
                if(!(r instanceof RenderProjectile))throw Error("Actual factory-produced projectile renderable missing");
                // Process the renderer's ordinary pending creation queue at this
                // exact observed spawn, before any later simulated movement.
                manager!.getRenderableContainer().processRenderQueue();
                const root=r.get3DObject()!,shape=r.shpRenderable!.getShapeMesh();
                root.updateWorldMatrix(true,true);
                const meshes:THREE.Mesh[]=[];root.traverse(n=>{if((n as any).isMesh)meshes.push(n as THREE.Mesh);});
                if(!shape||!meshes.includes(shape as THREE.Mesh))throw Error("Actual authored SHP mesh missing");
                const hash=game.getHash(),pixels=isBrowser?draw?.(world!,root):undefined;
                if(game.getHash()!==hash)throw Error("Draw changed world hash");
                visuals.push({id:o.id,tick:game.currentTick,root:root.getWorldPosition(new THREE.Vector3()).toArray(),position:r.getPosition().toArray(),
                    label:root.name,art:r.objectArt.imageName.toLowerCase(),meshCount:meshes.length,frames:r.shpRenderable!.frameCount,vertices:(shape as THREE.Mesh).geometry.getAttribute("position").count,pixels});
            }
        });
        game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===source)shots.push({tick:game.currentTick,weapon:e.weapon.name});});
        game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(e.gameObject.isProjectile?.()&&e.gameObject.fromObject===source)removals.push({tick:game.currentTick,id:e.gameObject.id});});
        for(let i=0;i<5;i++)step();
        if(naval){
            amber.actions.orderUnits([target.id],OrderType.Move,endX,endY);
            until(()=>target.zone===ZoneType.Air&&target.position.worldPosition.y>=400&&target.tile.rx===endX&&target.tile.ry===endY&&target.moveTrait.isIdle(),
                "Actual aircraft movement/settled altitude missing",amber,450);
        }
        const ready=state();
        blue.actions.orderUnits([source.id],OrderType.Attack,target.id);
        until(()=>shots.length===2*burst,"Two actual completed display salvos missing",blue,400);
        blue.actions.orderUnits([source.id],OrderType.Stop);step();
        until(()=>origins.every(o=>!game.world.hasObjectId(o.id)),"Authored projectile cleanup missing",blue,450);
        for(let i=0;i<5;i++)step();
        const retired=present?[...rendered].filter(([,r])=>!r.get3DObject()?.parent).map(([id])=>id):[];
        return {cfg,present,isBrowser,source:source.id,target:target.id,ready,origins,shots,removals,visuals,retired,trace,burst,lateral,
            airZone:ZoneType.Air,waterZone:ZoneType.Water,groundZone:ZoneType.Ground};
    }finally{
        manager?.dispose();world?.dispose();blue.turns.dispose();amber.turns.dispose();game.dispose();
        if(present){(IsoCoords as any).worldOrigin=oldIso;CanvasUtils.canvasFromRgbaImageData=oldCanvas;
            if(!isBrowser)for(const [key,texture] of TextureUtils.cache)if(!oldTextures.has(key)){texture.dispose();TextureUtils.cache.delete(key);}}
    }
}
