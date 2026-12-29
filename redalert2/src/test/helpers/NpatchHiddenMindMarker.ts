import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {DominatorControlAnimationPlugin} from "@/engine/renderable/entity/plugin/MindControlLinkPlugin";
import {ObjectCloakPlugin} from "@/engine/renderable/entity/plugin/ObjectCloakPlugin";
import {Anim} from "@/engine/renderable/entity/Anim";
import {IsoCoords} from "@/engine/IsoCoords";
import {Palette} from "@/data/Palette";
import {ShpFile} from "@/data/ShpFile";
import {ShpImage} from "@/data/ShpImage";
import * as THREE from "three";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

export function runHiddenMindMarker(edition:NpatchEdition="extended-169",ring="BenchRing",cloak=true,permanent=false){
 const cfg=rules.clone().mergeWith(new IniFile(`[General]
CloakDelay=0.06
[CombatDamage]
ControlledAnimationType=${ring}
[Animations]
1=BenchRing
[MECHANIC]
Engineer=no
Sight=10
Primary=ControlPulse
CanPassiveAquire=no
CanRetaliate=no
[VAN]
Strength=120
Armor=steel
Turret=yes
ROT=15
Sight=10
Cloakable=${cloak?"yes":"no"}
Primary=BenchGun
CanPassiveAquire=no
CanRetaliate=no
[DEPOT]
Strength=1000
[ControlPulse]
Range=9
ROF=600
Damage=1
Speed=100
Projectile=Instant
Warhead=ControlWH
[ControlWH]
MindControl=yes
MindControl.Permanent=${permanent?"yes":"no"}
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[Instant]
Inviso=yes
AG=yes
[BenchGun]
Range=9
ROF=600
Damage=25
Speed=100
Projectile=Instant
Warhead=DAMAGE
DecloakToFire=yes
[VehicleTypes]
1=SHOOTER
[SHOOTER]
Strength=120
Armor=steel
Owner=Indigo,Ochre
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
SpeedType=Track
MovementZone=Normal
Speed=6
ROT=15
Turret=yes
Sight=14
Primary=KillGun
CanPassiveAquire=no
CanRetaliate=no
[KillGun]
Range=12
ROF=600
Damage=500
Speed=100
Projectile=Instant
Warhead=DAMAGE
[Clear]
Track=100%
Wheel=100%`));
 const graphics=art.clone().mergeWith(new IniFile("[BenchRing]\nStart=0\nEnd=1\nRate=900\nLoopStart=0\nLoopEnd=2\n[SHOOTER]\nVoxel=yes"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored hidden mind marker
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
1=27024
2=19025
[Structures]
0=Blue,DEPOT,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0
2=Azure,DEPOT,256,19,25,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,VAN,256,23,22,0,Guard,None,0,0,0,0,0,0
1=Amber,SHOOTER,256,27,22,0,Guard,None,0,0,0,0,0,0
[Infantry]
0=Blue,MECHANIC,256,21,22,1,Guard,0,None,0,0,0,0,0`);
 const {game,local,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics,true);
 const enemy=game.getPlayerByName("Amber"),ally=game.getPlayerByName("Azure");
 // Initial authored diplomacy: Azure is the controller's ally, Amber hostile.
 game.alliances.forceAlliance(local,ally);
 const objects=game.world.getAllObjects() as any[],controller=objects.find(o=>o.name==="MECHANIC"),subject=objects.find(o=>o.name==="VAN"),
    shooter=objects.find(o=>o.name==="SHOOTER"),target=objects.find(o=>o.name==="DEPOT"&&o.owner===enemy);
 const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,local.name);
 const remote=new SoloPlayTurnManager(game,enemy,queue,undefined,{recordActions(){}});remote.init();
 const enemyActions=new ActionsApi(game as any,factory,queue,enemy);
 let active=turns;
 const events:any[]=[];
 game.events.subscribe(EventType.ObjectCloakChange,(e:any)=>{if(e.target===subject)events.push({tick:game.currentTick,cloak:subject.cloakableTrait.isCloaked()});});
 game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(e.target===subject)events.push({tick:game.currentTick,owner:subject.owner.name});});
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===subject)events.push({tick:game.currentTick,shot:e.weapon.name});});
 const root=new THREE.Group(),renderable={get3DObject:()=>root};
 const viewer={value:enemy};
 const cloakPlugin=new ObjectCloakPlugin(subject,viewer,game.alliances,renderable);
 const marker=new DominatorControlAnimationPlugin(subject,renderable,game.rules.npatchEdition,game.rules.combatDamage.controlledAnimationType);
 const gpu=typeof document!=="undefined",metrics={created:0,disposed:0,realMeshes:0};
 const shp=new ShpFile();shp.width=4;shp.height=4;shp.numImages=2;
 shp.images=[new ShpImage(new Uint8Array([0,1,1,0,1,0,0,1,1,0,0,1,0,1,1,0]),4,4),new ShpImage(new Uint8Array([0,2,2,0,2,0,0,2,2,0,0,2,0,2,2,0]),4,4)];
 const palette=new Palette(new Uint8Array(768).fill(32));
 IsoCoords.init({x:0,y:0});
 const camera=new THREE.OrthographicCamera(-30,30,30,-30,.01,1000);camera.position.z=50;camera.updateMatrixWorld();
 // Real production plugin and Three scene lifecycle in both runtimes. In
 // Chromium use the ordinary Anim + generated SHP and palette; headless Bun
 // replaces only the final animation image creation (no Canvas available).
 const manager={createAnim(name:string,_callback:any,skipAdd:boolean){
    if(!skipAdd||name!=="BenchRing")throw Error("Unexpected marker "+name);
    metrics.created++;
    if(gpu){
      const anim=new Anim(name,game.art.getAnimation(name),{x:0,y:0},{findByObjectArt:()=>shp} as any,
        {getPalette:()=>palette},camera,{value:false},game.speed as any,false);
      const dispose=anim.dispose.bind(anim);anim.dispose=()=>{metrics.disposed++;dispose();};
      return anim;
    }
    const node=new THREE.Group();node.name="anim_"+name;
    node.add(new THREE.Mesh(new THREE.PlaneGeometry(4,4),new THREE.MeshBasicMaterial({color:0xff00ff})));
    const props={loopCount:1};
    return {create3DObject(){},get3DObject:()=>node,getAnimProps:()=>props,update(){},dispose(){metrics.disposed++;node.traverse(o=>{if(o instanceof THREE.Mesh){o.geometry.dispose();o.material.dispose();}});}};
 }};
 marker.onCreate(manager);cloakPlugin.onCreate();
 const state=()=>({tick:game.currentTick,owner:subject.owner.name,controller:subject.mindControllableTrait?.getController()?.id??null,permanent:subject.mindControllableTrait?.isPermanent()??false,
  roster:controller.mindControllerTrait.getTargets().map((o:any)=>o.id),cloaked:subject.cloakableTrait?.isCloaked()??false,dead:subject.isDestroyed,
  controllerDead:controller.isDestroyed,hp:subject.healthTrait.getHitPoints(),hash:game.getHash(),events:events.slice()});
 const view=(p:any)=>{viewer.value=p;marker.update(game.currentTick*16);cloakPlugin.update(game.currentTick*16);
   const child=root.getObjectByName("anim_BenchRing");let meshes=0;child?.traverse(o=>{if(o instanceof THREE.Mesh)meshes++;});
   if(gpu&&meshes)metrics.realMeshes++;
   return {unitVisible:root.visible,marker:!!child,drawn:root.visible&&!!child&&meshes>0,meshes};};
 const sample=()=>{const before=state(),views={enemy:view(enemy),owner:view(local),ally:view(ally),unbound:view(undefined),enemyAgain:view(enemy)};
   return {state:before,views,metrics:{...metrics},presentationOnly:before.hash===game.getHash()};};
 const tick=()=>active.doGameTurn(game.currentTick*active.getTurnMillis());
 const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
 const until=(p:()=>boolean,label:string,n=300)=>{for(let i=0;i<n&&!p();i++)tick();if(!p())throw Error(label+" "+JSON.stringify(state()));};
 try{
   step(5);const initial=sample();
   actions.orderUnits([controller.id],OrderType.Attack,subject.id);
   until(()=>permanent?subject.mindControllableTrait.isPermanent():subject.mindControllableTrait?.getController()===controller,"Control not acquired");
   const captured=sample();
   actions.orderUnits([controller.id],OrderType.Stop);
   if(cloak)until(()=>subject.cloakableTrait.isCloaked(),"Subject did not cloak");else step(70);
   const hidden=sample();
   actions.orderUnits([subject.id],OrderType.Attack,target.id);
   until(()=>events.some(e=>e.shot==="BenchGun"),"Subject did not fire");
   const fired=sample();
   actions.orderUnits([subject.id],OrderType.Stop);
   if(cloak)until(()=>subject.cloakableTrait.isCloaked(),"Subject did not recloak");else step(70);
   const rehidden=sample();
   active=remote;enemyActions.orderUnits([shooter.id],OrderType.Attack,controller.id);
   until(()=>controller.isDestroyed,"Controller not killed");step(5);
   const released=sample();
   marker.onRemove();const removed=root.children.length===0;
   return {initial,captured,hidden,fired,rehidden,released,removed,gpu,controllerId:controller.id,subjectId:subject.id,metrics};
 }finally{marker.dispose();turns.dispose();remote.dispose();game.dispose();}
}
