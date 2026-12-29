import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {Palette} from "@/data/Palette";
import {EventType} from "@/game/event/EventType";
import {OrderType} from "@/game/order/OrderType";
import {Projectile as RenderProjectile} from "@/engine/renderable/entity/Projectile";
import {LaserFx} from "@/engine/renderable/fx/LaserFx";
import {RadBeamFx} from "@/engine/renderable/fx/RadBeamFx";
import {TeslaFx} from "@/engine/renderable/fx/TeslaFx";
import {setMeshLineViewportResolution} from "@/engine/renderable/fx/MeshLineResolution";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {beamFlh,beamPixelOffsets,visualOrigin,type BeamCase,type BeamStyle} from "./NpatchBeamMetadataCases";
import * as THREE from "three";

const palette=new Palette(new Uint8Array(768).fill(100));
const nextStyle=(style:BeamStyle):BeamStyle=>style==="laser"?"bolt":style==="bolt"?"radbeam":"laser";
const visualTags=(style:BeamStyle)=>style==="laser"?
    "IsLaser=yes\nLaserThickness=8\nLaserDuration=15":style==="radbeam"?
    "IsRadBeam=yes\nBeam.Color=0,255,0\nBeam.Amplitude=0\nBeam.Duration=15":
    "IsElectricBolt=yes\nBolt.Color1=0,0,255\nBolt.Color2=0,0,255\nBolt.Color3=0,0,255";
type Draw=(scene:THREE.Scene,camera:THREE.OrthographicCamera,origin:number[],midpoint:number[])=>{rgb:number[],count:number,nearStart:number,nearMid:number};
export function beamMetadataBattle(c:BeamCase,draw?:Draw,render=true){
    const cfg=rules.clone(),graphics=art.clone(),primary=c.slot==="primary",elite=c.slot==="elite-secondary";
    // Every slot has a separately authored style, warhead/armor table and
    // damage value. The real targeting/order chooses the eligible slot;
    // no game-side field is assigned by the rendering harness.
    cfg.mergeWith(new IniFile(`[General]
VeteranCombat=1
VeteranRatio=100
[VehicleTypes]
1=BEAMHOST
[BEAMHOST]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=25
Sight=15
Trainable=yes
Primary=FirstVisual
Secondary=SecondVisual
EliteSecondary=EliteVisual
CanPassiveAquire=no
CanRetaliate=no
Turret=yes
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[DEPOT]
Strength=200
Armor=${primary?"light":"steel"}
[Warheads]
1=FirstWH
2=SecondWH
3=EliteWH
[FirstWH]
Verses=0%,0%,0%,100%,0%,0%,0%,0%,0%,0%,0%
[SecondWH]
Verses=0%,0%,0%,0%,0%,0%,0%,50%,0%,0%,0%
[EliteWH]
Verses=0%,0%,0%,0%,0%,0%,0%,75%,0%,0%,0%
[FirstVisual]
Damage=9
ROF=600
Range=15
Speed=100
Projectile=FirstInviso
Warhead=FirstWH
${visualTags(primary?c.style:nextStyle(c.style))}
[SecondVisual]
Damage=20
ROF=600
Range=15
Speed=100
Projectile=SecondInviso
Warhead=SecondWH
${visualTags(c.slot==="secondary"?c.style:nextStyle(c.style))}
[EliteVisual]
Damage=24
ROF=600
Range=15
Speed=100
Projectile=EliteInviso
Warhead=EliteWH
${visualTags(elite?c.style:nextStyle(c.style))}
[FirstInviso]
Inviso=yes
AG=yes
[SecondInviso]
Inviso=yes
AG=yes
[EliteInviso]
Inviso=yes
AG=yes
[Clear]
Track=100%
Wheel=100%`));
    graphics.mergeWith(new IniFile(`[BEAMHOST]
Voxel=yes
PrimaryFireFLH=${beamFlh.primary}
SecondaryFireFLH=${beamFlh.secondary}
EliteSecondaryFireFLH=${beamFlh["elite-secondary"]}
${c.pixels?"PrimaryFirePixelOffset="+beamPixelOffsets.primary+"\nSecondaryFirePixelOffset="+beamPixelOffsets.secondary:""}`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored selected visual emitter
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
0=Blue,DEPOT,256,20,20,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,BEAMHOST,256,22,22,0,Guard,None,${elite?2:0},0,0,0,0,0`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,c.stock?"none":"extended-169",graphics);
    const source=local.getOwnedObjects().find(o=>o.name==="BEAMHOST")!,target=game.getPlayerByName("Amber").getOwnedObjects().find(o=>o.name==="DEPOT")!;
    const fires:any[]=[],hits:any[]=[],detonations:any[]=[],emissions:any[]=[],presentation:any[]=[],trace:any[]=[];
    let actualWeapon:any;
    const weaponMeta=(w:any)=>({weapon:w.name,slot:w.type,warhead:w.warhead.rules.name,damage:w.rules.damage,
        verses:w.warhead.rules.verses?.get(target.rules.armor),projectile:w.projectileRules?.name??w.rules.projectile,
        style:w.rules.isLaser?"laser":w.rules.isRadBeam?"radbeam":w.rules.isElectricBolt?"bolt":"none"});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===source)fires.push({tick:game.currentTick,source:source.id,sameEmittedWeapon:e.weapon===actualWeapon,...weaponMeta(e.weapon)});});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===target)hits.push({tick:game.currentTick,attacker:e.attacker?.obj?.id,
        owner:e.attacker?.player?.name,sameEmittedWeapon:e.attacker?.weapon===actualWeapon,
        applied:e.damageHitPoints,prev:e.prevHealth,health:e.currentHealth,...weaponMeta(e.attacker.weapon)});});
    game.events.subscribe(EventType.WarheadDetonate,(e:any)=>{if(e.sourceObject===source)detonations.push({tick:game.currentTick,
        source:e.sourceObject.id,owner:e.sourcePlayer.name,warhead:e.target.rules.name,sameEmittedWarhead:e.target===actualWeapon?.warhead});});
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
        const obj=e.gameObject;if(!obj.isProjectile?.()||obj.fromObject!==source)return;
        const start=obj.position.worldPosition.clone(),end=obj.target.getWorldCoords().clone(),hash=game.getHash();
        actualWeapon=obj.fromWeapon;
        const emitted={tick:game.currentTick,id:obj.id,source:source.id,sourcePos:source.position.worldPosition.toArray(),
            target:obj.target.obj?.id,origin:start.toArray(),destination:end.toArray(),facing:obj.direction,rank:source.veteranLevel,
            actualProjectile:obj.rules.name,sameSlot:obj.fromWeapon===(c.slot==="primary"?source.primaryWeapon:source.secondaryWeapon),
            ...weaponMeta(obj.fromWeapon)};
        emissions.push(emitted);
        if(render){
            const expectedStart=visualOrigin(emitted.origin,c),mid=expectedStart.map((v,i)=>(v+emitted.destination[i])*.5);
            const midpoint=new THREE.Vector3(...mid as [number,number,number]),camera=new THREE.OrthographicCamera(-900,900,590,-590,1,8000);
            setMeshLineViewportResolution(camera,640,420);
            camera.position.copy(midpoint).add(new THREE.Vector3(0,1900,1400));camera.lookAt(midpoint);
            // Quarter-pixel camera phase prevents a one-pixel line from
            // straddling sample centers. No game/visual-source changes.
            camera.position.addScaledVector(new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion),590/840);
            camera.updateMatrixWorld();camera.updateProjectionMatrix();
            const scene=new THREE.Scene(),effects:(LaserFx|RadBeamFx|TeslaFx)[]=[];
            const view=new RenderProjectile(obj,game.rules,undefined,undefined,undefined,undefined,undefined,palette,
                camera,{value:1},{compute:()=>new THREE.Vector3(1,1,1)},undefined,undefined,false,false);
            try{
                view.setPosition(obj.position.worldPosition);view.create3DObject();
                view.onCreate({addEffect(fx:LaserFx|RadBeamFx|TeslaFx){
                    effects.push(fx);fx.create3DObject();scene.add(fx.get3DObject()!);
                }});
                const geom=(node:THREE.Mesh<any,any>|THREE.Line<any,any>)=>{
                    const points=node.geometry.getAttribute("position"),at=(i:number)=>[points.getX(i),points.getY(i),points.getZ(i)];
                    return {start:at(0),end:at(points.count-1),points:points.count};
                };
                const visual=effects.map(fx=>{
                    const node=fx.get3DObject()!;
                    return {name:node.name,geometry:fx instanceof TeslaFx?
                        node.children.map(child=>geom(child as THREE.Line<any,any>)): [geom(node as THREE.Mesh<any,any>)]};
                });
                presentation.push({visual,pixels:draw?.(scene,camera,expectedStart,mid)});
            }finally{
                for(const fx of effects){scene.remove(fx.get3DObject()!);fx.dispose();}
                view.dispose();
            }
            if(game.getHash()!==hash)throw Error("Visual emitter changed the game");
        }
    });
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());trace.push({tick:game.currentTick,hash:game.getHash(),prng:game.prng.getHash(),
        hp:target.healthTrait.getHitPoints(),fires:fires.length,hits:hits.length});};
    try{
        for(let i=0;i<25;i++)step();
        actions.orderUnits([source.id],OrderType.Attack,target.id);
        for(let i=0;i<100&&!fires.length;i++)step();
        if(!fires.length)throw Error("Actual order did not emit");
        actions.orderUnits([source.id],OrderType.Stop);
        while(game.currentTick<80)step();
        return {trace,fires,hits,detonations,emissions,presentation,hp:target.healthTrait.getHitPoints(),source:source.id,target:target.id};
    }finally{turns.dispose();game.dispose();}
}
