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
import * as THREE from "three";

import type {LaserStyleCase} from "./NpatchLaserStyleCases";
const palette=new Palette(new Uint8Array(768).fill(100));
const tags:Record<LaserStyleCase,string>={
    green:"IsLaser=yes\nLaserInnerColor=0,255,0",
    blue:"IsLaser=yes\nIsHouseColor=no\nLaserInnerColor=0,0,255",
    house:"IsLaser=yes\nIsHouseColor=yes\nLaserInnerColor=0,255,0",
    omitted:"IsLaser=yes",
    invalid:"IsLaser=yes\nLaserInnerColor=not-an-rgb",
    stock:"IsLaser=yes\nLaserInnerColor=0,255,0",
    "outer-only":"IsLaser=yes\nLaserOuterColor=0,255,0\nLaserOuterSpread=1",
    layered:"IsLaser=yes\nLaserInnerColor=0,255,0\nLaserOuterColor=0,0,255\nLaserOuterSpread=1",
    plain:"IsLaser=no\nLaserInnerColor=0,255,0",
    radbeam:"IsLaser=no\nIsRadBeam=yes\nBeam.Color=0,0,255\nBeam.Amplitude=0\nLaserInnerColor=0,255,0",
    bolt:"IsLaser=no\nIsElectricBolt=yes\nBolt.Color1=0,0,255\nBolt.Color2=0,0,255\nBolt.Color3=0,0,255\nLaserInnerColor=0,255,0",
};
type Draw=(scene:THREE.Scene,camera:THREE.OrthographicCamera,midpoint:THREE.Vector3)=>{rgb:number[],count:number,near:number};
export function laserStyleBattle(mode:LaserStyleCase,draw?:Draw,render=true){
    const cfg=rules.clone(),graphics=art.clone();
    cfg.mergeWith(new IniFile(`[VAN]
Strength=200
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=25
Sight=15
Primary=ColorProbe
Turret=yes
CanPassiveAquire=no
CanRetaliate=no
MovementZone=Normal
SpeedType=Track
[DEPOT]
Strength=200
[ColorProbe]
Damage=4
ROF=600
Range=15
Speed=100
Projectile=ColorInstant
Warhead=DAMAGE
LaserDuration=15
LaserThickness=8
${tags[mode]}
[ColorInstant]
Inviso=yes
AG=yes
[Clear]
Track=100%
Wheel=100%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored visual color dispatch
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
0=Blue,VAN,256,22,22,0,Guard,None,0,0,0,0,0,0`);
    const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,mode==="stock"?"none":"extended-169",graphics);
    const source=local.getOwnedObjects().find(o=>o.name==="VAN")!,target=game.getPlayerByName("Amber").getOwnedObjects().find(o=>o.name==="DEPOT")!;
    const emissions:any[]=[],presentation:any[]=[],trace:any[]=[];
    let fires=0;
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===source)fires++;});
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{
        const obj=e.gameObject;
        if(!obj.isProjectile?.()||obj.fromObject!==source)return;
        const start=obj.position.worldPosition.clone(),end=obj.target.getWorldCoords().clone(),hash=game.getHash();
        const weapon=obj.fromWeapon.rules;
        emissions.push({id:obj.id,tick:game.currentTick,start:start.toArray(),end:end.toArray(),
            owner:obj.fromPlayer.name,houseRGB:new THREE.Color(obj.fromPlayer.color.asHex()).toArray(),
            inner:weapon.laserInnerColor??null,outer:weapon.laserOuterColor??null,spread:weapon.laserOuterSpread});
        if(render){
            const midpoint=start.clone().lerp(end,.5),camera=new THREE.OrthographicCamera(-900,900,590,-590,1,8000);
            setMeshLineViewportResolution(camera,640,420);camera.position.copy(midpoint).add(new THREE.Vector3(0,1900,1400));
            camera.lookAt(midpoint);
            // A half screen-pixel offset avoids a thin horizontal line
            // exactly straddling two pixel centers in the test viewport.
            camera.position.addScaledVector(new THREE.Vector3(0,1,0).applyQuaternion(camera.quaternion),590/420);
            camera.updateMatrixWorld();camera.updateProjectionMatrix();
            const scene=new THREE.Scene(),effects:(LaserFx|RadBeamFx|TeslaFx)[]=[];
            const view=new RenderProjectile(obj,game.rules,undefined,undefined,undefined,undefined,undefined,palette,
                camera,{value:1},{compute:()=>new THREE.Vector3(1,1,1)},undefined,undefined,false,false);
            const removals:string[]=[];
            try{
                view.setPosition(obj.position.worldPosition);view.create3DObject();
                view.onCreate({addEffect(fx:LaserFx|RadBeamFx|TeslaFx){
                    effects.push(fx);fx.create3DObject();
                    const node=fx.get3DObject()!;scene.add(node);
                    fx.setContainer({remove(item:any){removals.push(node.name);scene.remove(item.get3DObject());}} as any);
                }});
                const visual=effects.map(fx=>{
                    const node=fx.get3DObject()!;
                    if(fx instanceof TeslaFx){
                        return {name:node.name,colors:node.children.map(o=>(o as THREE.Line<THREE.BufferGeometry,THREE.LineBasicMaterial>).material.color.toArray())};
                    }
                    const mesh=node as THREE.Mesh<any,any>,positions=mesh.geometry.getAttribute("position"),m=mesh.material;
                    const at=(i:number)=>[positions.getX(i),positions.getY(i),positions.getZ(i)];
                    return {name:node.name,colors:[m.uniforms.color.value.toArray()],width:m.uniforms.lineWidth.value,
                        start:at(0),end:at(positions.count-1),points:positions.count};
                });
                const pixels=draw?.(scene,camera,midpoint);
                // Ordinary short-lived line FX still fade/remove on their
                // own presentation clock; do not alter the gameplay clock.
                const fade:any[]=[];
                for(const fx of effects)if(fx instanceof LaserFx){
                    const m=(fx.get3DObject() as THREE.Mesh<any,any>).material;
                    fx.update(0);fade.push(m.uniforms.opacity.value);
                    fx.update(250);fade.push(m.uniforms.opacity.value);
                    fx.update(1000);fade.push(removals.length);
                }
                presentation.push({visual,pixels,fade});
            }finally{
                for(const fx of effects)if(!removals.includes(fx.get3DObject()!.name)){scene.remove(fx.get3DObject()!);fx.dispose();}
                view.dispose();
            }
            if(game.getHash()!==hash)throw Error("Visual dispatch mutated the actual world");
        }
    });
    const step=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());trace.push({tick:game.currentTick,hash:game.getHash(),
        prng:game.prng.getHash(),hp:target.healthTrait.getHitPoints(),fires});};
    try{
        for(let i=0;i<25;i++)step();
        actions.orderUnits([source.id],OrderType.Attack,target.id);
        for(let i=0;i<80&&!fires;i++)step();
        if(!fires)throw Error("No actual attack emission");
        actions.orderUnits([source.id],OrderType.Stop);
        while(game.currentTick<80)step();
        return {emissions,presentation,trace,finalHP:target.healthTrait.getHitPoints(),fires};
    }finally{turns.dispose();game.dispose();}
}
