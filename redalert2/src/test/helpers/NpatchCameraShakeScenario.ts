import * as THREE from "three";
import {IniFile} from "@/data/IniFile";
import {WorldScene} from "@/engine/renderable/WorldScene";
import {Renderer} from "@/engine/gfx/Renderer";
import {WarheadDetonateFxHandler} from "@/engine/renderable/fx/handler/WarheadDetonateFxHandler";
import {BoxedVar} from "@/util/BoxedVar";
import {startAnimationCombat} from "./NpatchAnimationCombatScenario";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
export type ShakeView="source"|"target"|"neither"|"both";
export type ShakeMode="launch"|"impact"|"localImpact"|"both"|"destruction"|"animation"|"off"|"wrongSection"|"storm"|"dominator";
export interface ShakeSettings {edition?:NpatchEdition;view?:ShakeView;mode?:ShakeMode;hp?:number;threshold?:number;reducedMotion?:boolean;superLocal?:boolean;}
export function startCameraShake(o:ShakeSettings={},present?:(world:WorldScene,engineRenderer:Renderer)=>void) {
    const {edition="extended-169",view="both",mode="both",hp=128,threshold=64,reducedMotion=false}=o;
    const g=startAnimationCombat(edition,"PROBEGLOW","named",hp,mode==="destruction"?hp+1:4,false,(rules,art)=>{
        const launch="WeaponShakeXlo=5\nWeaponShakeXhi=5\nWeaponShakeYlo=-3\nWeaponShakeYhi=-3";
        const impact="ShakeXlo=-7\nShakeXhi=-7\nShakeYlo=4\nShakeYhi=4";
        const effects=[...(["launch","both"].includes(mode)?[launch]:[]),...(["impact","localImpact","both"].includes(mode)?[impact]:[])].join("\n");
        rules.mergeWith(new IniFile(`[PaintWH]\n${effects}\nIsLocalShake=${mode==="localImpact"?"yes":"no"}\n[CustomWH]\n${mode==="animation"?impact:""}\n[AudioVisual]\nShakeScreen=${mode==="destruction"?threshold:0}\n[General]\nShakeScreen=32\n[Painter]\n${mode==="wrongSection"?[launch,impact].join("\n"):""}`));
        if(mode==="storm"||mode==="dominator"){
            rules.mergeWith(new IniFile(`[General]
LightningDeferment=0
LightningDamage=31
LightningWarhead=SuperPulse
LightningStormDuration=1
LightningHitDelay=1
LightningScatterDelay=0
LightningCellSpread=0
DominatorFireAtPercentage=0
DominatorDamage=31
DominatorWarhead=SuperPulse
DominatorFirstAnim=LocalCloud
[DEPOT]
SuperWeapon=CAMERA_SW
Power=100
[SuperWeaponTypes]
0=CAMERA_SW
[CAMERA_SW]
Type=${mode==="storm"?"LightningStorm":"PsychicDominator"}
IsPowered=no
RechargeTime=0.01
[Warheads]
7=SuperPulse
[SuperPulse]
Verses=${Array(11).fill("100%").join(",")}
CellSpread=0.5
PercentAtMax=100%
${impact}
IsLocalShake=${o.superLocal?"yes":"no"}
[AudioVisual]
WeatherConClouds=LocalCloud
WeatherConBolts=LocalBolt
[Animations]
7=LocalCloud
8=LocalBolt`));
            art.mergeWith(new IniFile("[LocalCloud]\nRate=900\nStart=0\nEnd=1"));
        }
    });
    const {game}=g;const w=176,h=128;
    const world=WorldScene.factory({x:0,y:0,width:w,height:h},new BoxedVar(false),new BoxedVar(0));
    const objects=game.world.getAllObjects() as any[];
    const source=objects.find(x=>x.name==="VAN").position.worldPosition.clone(),target=objects.find(x=>x.name==="MARKER").position.worldPosition.clone();
    const focus=view==="source"?source.clone():view==="target"?target.clone():view==="both"?source.clone().lerp(target,.5):target.clone().add(new THREE.Vector3(8192,0,8192));
    const camera=world.camera;
    const direction=new THREE.Vector3(0,0,1).applyQuaternion(camera.quaternion);camera.position.copy(focus).addScaledVector(direction,3000);camera.zoom=view==="both"?.55:2;camera.updateProjectionMatrix();camera.updateMatrixWorld();
    const matrix=camera.projectionMatrix.clone(),inv=camera.projectionMatrixInverse.clone(),basePan=world.cameraPan.getPan(),view0=[basePan.x,basePan.y];
    const engine=new Renderer(w,h),offsets:number[][]=[];let time=0;
    const ui={scene:new THREE.Scene(),camera:new THREE.OrthographicCamera(),viewport:{x:0,y:0,width:w,height:h},create3DObject(){}};
    const uiProjection=ui.camera.projectionMatrix.clone(),uiInverse=ui.camera.projectionMatrixInverse.clone();
    // In Bun the sink records the matrices delivered by the real engine renderer.
    // In Chromium the same scene is additionally drawn through a real WebGL renderer.
    (engine as any).renderer={clear(){},clearDepth(){},setViewport(){},render(_s:any,c:any){if(c===camera){offsets.push([Math.round((c.projectionMatrix.elements[12]-matrix.elements[12])*w/2),Math.round(-(c.projectionMatrix.elements[13]-matrix.elements[13])*h/2)].map(v=>v||0));}else if(!uiProjection.equals(c.projectionMatrix)||!uiInverse.equals(c.projectionMatrixInverse))throw Error("UI camera shifted");}};
    engine.addScene(world);engine.addScene(ui);present?.(world,engine);
    const handler=new (WarheadDetonateFxHandler as any)(game,{createTransientAnim:(name:string,f:any)=>{f({setPosition(){}});}},world,{now:()=>time,random:()=>.75,reduceMotion:()=>reducedMotion});handler.init();
    const inside=(pos:THREE.Vector3)=>{const p=pos.clone().project(camera);return Math.max(Math.abs(p.x),Math.abs(p.y),Math.abs(p.z))<=1;};
    const visibility={source:inside(source),target:inside(target)};
    return {game,world,engine,visibility,fire:()=>{if(mode==="storm"||mode==="dominator"){g.step(30);g.activate("CAMERA_SW");}else g.attack();},advance(n=1){for(let i=0;i<n;i++){g.step();time+=200;}},
        tickAndDraw(){time+=200;g.step();engine.render();const pan=world.cameraPan.getPan();if(!camera.projectionMatrix.equals(matrix)||!camera.projectionMatrixInverse.equals(inv)||pan.x!==view0[0]||pan.y!==view0[1])throw Error("World camera leaked presentation offset");return offsets.at(-1);},
        expire(){time+=200;engine.render();return offsets.at(-1);},read:g.read,dispose(){handler.dispose();world.dispose();g.dispose();}};
}
