import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import * as linkPlugins from "@/engine/renderable/entity/plugin/MindControlLinkPlugin";
import type {MindControlLinkPlugin} from "@/engine/renderable/entity/plugin/MindControlLinkPlugin";
import {MindControlLinkFx} from "@/engine/renderable/fx/MindControlLinkFx";
import {Coords} from "@/game/Coords";
import {OrderType} from "@/game/order/OrderType";
import {EnterTransportOrder} from "@/game/order/EnterTransportOrder";
import {PointerType} from "@/engine/type/PointerType";
import {EventType} from "@/game/event/EventType";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";

export function runNestedControllerLinks(edition:NpatchEdition="extended-169",acquire=true,killNested=false,cloak=false,victimDeath=false, checkpoint?:{atNested:(game:any,controller:any,subject:any,host:any,craft:any)=>void; hashes:number[];moving?:(game:any,controller:any)=>void}){
 const cfg=rules.clone(),graphics=art.clone();
 cfg.mergeWith(new IniFile(`[VAN]
Strength=150
Armor=steel
Speed=6
ROT=15
Sight=8
Passengers=2
SizeLimit=2
OpenTopped=no
Survivor.PassengerChance=0%
CanPassiveAquire=no
CanRetaliate=no
[InfantryTypes]
1=BEAMER
2=SUBJECT
[BEAMER]
Strength=50
Armor=none
Sight=10
Speed=6
Size=1
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
Primary=ControlPulse
CanPassiveAquire=no
CanRetaliate=no
[SUBJECT]
Cloakable=${cloak?"yes":"no"}
Strength=60
Armor=none
Sight=3
Speed=6
Size=1
Owner=Indigo,Ochre
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
MovementZone=Infantry
CanPassiveAquire=no
[ControlPulse]
Range=10
ROF=20
Damage=1
Speed=100
Projectile=Instant
Warhead=ControlWH
[ControlWH]
MindControl=yes
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[Instant]
Inviso=yes
AG=yes
[VehicleTypes]
1=SHOOTER
2=CRAFT
[General]
CloakDelay=0.03
HoverHeight=64
HoverBob=0.1
HoverAcceleration=0.1
HoverBrake=0.1
[CRAFT]
Strength=300
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=8
Passengers=4
SizeLimit=4
MovementZone=Amphibious
SpeedType=Hover
Locomotor={4A582742-9839-11d1-B709-00A024DDAFD1}
Survivor.PassengerChance=0%
CanPassiveAquire=no
CanRetaliate=no
[SHOOTER]
Strength=150
Armor=steel
Owner=Indigo,Ochre
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
MovementZone=Normal
SpeedType=Track
ROT=15
Turret=yes
Sight=14
Primary=BenchShot
CanPassiveAquire=no
CanRetaliate=no
[BenchShot]
Range=12
ROF=20
Damage=500
Speed=100
Projectile=Instant
Warhead=DAMAGE
[Clear]
Track=100%
Wheel=100%
Hover=100%`));
 graphics.mergeWith(new IniFile("[BEAMER]\n[SUBJECT]\n[SHOOTER]\nVoxel=yes\n[CRAFT]\nVoxel=yes"));
 const map=new MapFile().fromString(`[Basic]
Name=Authored mind controller transport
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
[Structures]
0=Blue,DEPOT,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0
[Infantry]
0=Blue,BEAMER,256,22,23,1,Guard,0,None,0,0,0,0,0
1=Amber,SUBJECT,256,25,22,1,Guard,0,None,0,0,0,0,0
[Units]
0=Blue,VAN,256,22,21,0,Guard,None,0,0,0,0,0,0
1=Amber,SHOOTER,256,27,22,0,Guard,None,0,0,0,0,0,0
2=Blue,CRAFT,256,19,24,0,Guard,None,0,0,0,0,0,0`);
 const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
 const amber=game.getPlayerByName("Amber");
 const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
 const remoteTurns=new SoloPlayTurnManager(game,amber,queue,undefined,{recordActions(){}});remoteTurns.init();
 const remoteApi=new ActionsApi(game as any,factory,queue,amber);
 let active=turns;
 const objects=game.world.getAllObjects() as any[],controller=objects.find(o=>o.name==="BEAMER"),
 subject=objects.find(o=>o.name==="SUBJECT"),gun=objects.find(o=>o.name==="SHOOTER"),
 host=objects.find(o=>o.name==="VAN"&&o.owner===blue&&o.tile.rx===22);
 const craft=objects.find(o=>o.name==="CRAFT");
 if(!controller||!subject||!gun||!host||!craft)throw Error("Missing authored boarding graph");
 const events:any[]=[],shots:any[]=[];
 game.events.subscribe(EventType.ObjectOwnerChange,(e:any)=>{if(e.target===subject)events.push({kind:"owner",id:subject.id,from:e.prevOwner.playerListIndex,to:subject.owner.playerListIndex,tick:game.currentTick});});
 game.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.target===host||e.target===craft)events.push({kind:"enter",id:e.source.id,target:e.target.id,tick:game.currentTick});});
 game.events.subscribe(EventType.LeaveTransport,(e:any)=>{if(e.target===host)events.push({kind:"leave",tick:game.currentTick});});
 game.events.subscribe(EventType.ObjectDestroy,(e:any)=>{if(e.target===host||e.target===controller||e.target===subject)events.push({kind:"destroy",id:e.target.id,killer:e.attackerInfo?.obj?.id??null,tick:game.currentTick});});
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===controller||e.gameObject===gun||e.gameObject===host)shots.push({id:e.gameObject.id,weapon:e.weapon.name,tick:game.currentTick});});
 const unit=(u:any)=>({id:u.id,cloaked:u.cloakableTrait?.isCloaked()??false,owner:u.owner.playerListIndex,hp:u.healthTrait.getHitPoints(),spawned:u.isSpawned,dead:u.isDestroyed,
  limbo:!!u.limboData?.inTransport,linked:u.mindControllableTrait?.getController()?.id??null,original:u.mindControllableTrait?.getOriginalOwner()?.playerListIndex??null});
 const read=()=>({tick:game.currentTick,hash:game.getHash(),controller:unit(controller),subject:unit(subject),host:unit(host),
    roster:controller.mindControllerTrait?.getTargets().map(o=>o.id)??[],cargo:host.transportTrait?.units.map(o=>o.id)??[],
    queue:host.transportTrait?.captureState().loadQueueUnitIds??[],hostWeapon:host.primaryWeapon?.name??null,armedPassengers:host.openToppedTrait?.getArmedPassengerCount()??0,gun:gun.id,events:events.slice(),shots:shots.slice()});
 const pointer=(u:any)=>new EnterTransportOrder(game).set(u,game.createTarget(host,host.tile)).getPointerType(false)===PointerType.Occupy;

 let trace=false,movingChecked=false;
 const tick=()=>{active.doGameTurn(game.currentTick*active.getTurnMillis());if(trace){checkpoint!.hashes.push(game.getHash());
   if(!movingChecked&&craft.isSpawned&&craft.transportTrait.units.includes(host)&&craft.moveTrait.isMoving()){movingChecked=true;checkpoint!.moving?.(game,controller);}}};
 const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
 const until=(p:()=>boolean,label:string,n=250)=>{for(let i=0;i<n&&!p();i++)tick();if(!p())throw Error(label+" "+JSON.stringify(read()));};
 const selection=game.getUnitSelection(), viewer={value:blue}, effects=new Set<MindControlLinkFx>();
 const renderables=new Map<any,MindControlLinkPlugin>();
 let created=0;
 const manager={addEffect(fx:MindControlLinkFx){created++;effects.add(fx);fx.setContainer({remove:(fx:MindControlLinkFx)=>effects.delete(fx)});fx.create3DObject();}};
 const render=(selected:any,enemy=false)=>{
    selection.deselectAll();if(selected?.isSpawned)selection.addToSelection(selected);
    viewer.value=enemy?amber:blue;
    for(const object of [controller,host,craft]){
      // Match the production renderable factory (the fallback is its exact B44
      // condition for running this same fixture against the unchanged source).
      const eligible=linkPlugins.needsMindControlLinkPlugin?.(object,edition)??!!object.mindControllerTrait;
      if(object.isSpawned&&!object.isDestroyed&&eligible){
        if(!renderables.has(object)){
          const plugin=new linkPlugins.MindControlLinkPlugin(object,selection.getOrCreateSelectionModel(object),game.alliances,viewer,edition);
          plugin.onCreate(manager);renderables.set(object,plugin);
        }
        renderables.get(object)!.update();
      }else if(renderables.has(object)){renderables.get(object)!.onRemove();renderables.delete(object);}
    }
    const xyz=(o:any)=>{const p=o.position.worldPosition;return [p.x,p.y+Coords.LEPTONS_PER_TILE/4,p.z].map(Math.fround);};
    const links=Array.from(effects,fx=>{const p=fx.get3DObject()!.geometry.getAttribute("position");const point=(i:number)=>[p.getX(i),p.getY(i),p.getZ(i)];return {source:point(0),target:point(p.count-1)};});
    return {links,created,expected:selected?{source:xyz(selected),target:xyz(subject)}:null,selected:selection.getSelectedUnits().map(o=>o.id)};
 };
 const state=()=>({...read(),craft:unit(craft),outer:craft.transportTrait.units.map((o:any)=>o.id)});
 try{
   step(5);
   if(acquire){
     actions.orderUnits([controller.id],OrderType.Attack,subject.id);until(()=>subject.owner===blue,"Actual control shot failed");
     actions.orderUnits([controller.id],OrderType.Stop);step(5);
   }
   const foot={state:state(),render:render(controller)};
   actions.orderUnits([controller.id],OrderType.EnterTransport,host.id);
   for(let i=0;i<160&&!host.transportTrait.units.includes(controller);i++)tick();
   step(5);
   const direct={state:state(),render:render(host),deselected:render(undefined),enemy:render(host,true),wrongHost:render(craft)};
   if(!host.transportTrait.units.includes(controller))return {foot,direct};
   const canNest=new EnterTransportOrder(game).set(host,game.createTarget(craft,craft.tile)).getPointerType(false)===PointerType.Occupy;
   actions.orderUnits([host.id],OrderType.EnterTransport,craft.id);
   until(()=>craft.transportTrait.units.includes(host),"Actual nested entry failed");step(8);
   const nested={state:state(),render:render(craft),deselected:render(undefined),enemy:render(craft,true),wrongHost:render(host),canNest};
   const nestedLive=render(craft);
   if(checkpoint){until(()=>game.triggers.captureState().pendingEventCount===0,"settled nested turn",90);checkpoint.atNested(game,controller,subject,host,craft);trace=true;}
   if(victimDeath){
     active=remoteTurns;remoteApi.orderUnits([gun.id],OrderType.Attack,subject.id);until(()=>subject.isDestroyed,"Subject not killed");step(10);
     return {foot,direct,nested,final:{state:state(),render:render(craft)}};
   }
   if(killNested){
     active=remoteTurns;remoteApi.orderUnits([gun.id],OrderType.Attack,craft.id);until(()=>craft.isDestroyed,"Craft not killed");step(10);
     return {foot,direct,nested,final:{state:state(),render:render(craft)}};
   }
   actions.orderUnits([craft.id],OrderType.Move,20,26);
   until(()=>craft.tile.rx===20&&craft.tile.ry===26,"Landing craft did not move");step(5);
   const moved={state:state(),render:render(craft),previous:nestedLive};
   actions.orderUnits([craft.id],OrderType.DeploySelected);until(()=>host.isSpawned,"Nested carrier did not unload");step(10);
   const egress={state:state(),render:render(host),emptyOuter:render(craft)};
   actions.orderUnits([host.id],OrderType.DeploySelected);until(()=>controller.isSpawned,"Controller did not unload");step(10);
   const released={state:state(),render:render(controller),emptyInner:render(host)};
   active=remoteTurns;remoteApi.orderUnits([gun.id],OrderType.Attack,controller.id);until(()=>controller.isDestroyed,"Controller not killed");step(10);
   return {foot,direct,nested,moved,egress,released,final:{state:state(),render:render(controller)}};
 }finally{renderables.forEach(p=>p.onRemove());turns.dispose();remoteTurns.dispose();game.dispose();}
}
