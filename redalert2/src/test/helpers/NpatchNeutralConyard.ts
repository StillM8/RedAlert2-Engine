import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {ObjectType} from "@/engine/type/ObjectType";
import {FactoryType} from "@/game/rules/TechnoRules";
import {QueueStatus,QueueType} from "@/game/player/production/ProductionQueue";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import type {NpatchEdition} from "@/extensions/npatch/Edition";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {startAuthoredNpatchSkirmish} from "./AuthoredNpatchSkirmish";
export function makeNeutralConyard(edition:NpatchEdition, spare=false,target="Civilian",trace?:number[]){
 const cfg=rules.clone(),graphics=art.clone();
 cfg.mergeWith(new IniFile(`[General]
EngineerCaptureLevel=100%
BuildSpeed=1
MaximumQueuedObjects=5
[BuildingTypes]
1=HUB
2=PANEL
[HUB]
ConstructionYard=yes
Factory=BuildingType
Capturable=yes
BaseNormal=yes
Owner=Indigo,Ochre
TechLevel=-1
Strength=200
Power=100
Sight=6
[PANEL]
Owner=Indigo,Ochre
Strength=100
Cost=200
TechLevel=1
Power=30
BuildCat=Power
Prerequisite=HUB
[DEPOT]
KeepAlive=yes
Strength=200`));
 graphics.mergeWith(new IniFile("[HUB]\nFoundation=1x1\n[PANEL]\nFoundation=1x1"));
 const map=new MapFile().fromString(`[Basic]
Name=Neutral yard relay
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
0=Blue,DEPOT,256,18,21,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,27,24,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,HUB,256,22,21,0,RETURNTAG,0,0,1,Guard,0,0,0,0,0
${spare?"3=Blue,HUB,256,19,23,0,None,0,0,1,Guard,0,0,0,0,0":""}
[Infantry]
0=Blue,MECHANIC,256,22,23,1,Guard,0,None,0,0,0,0
[Tags]
RETURNTAG=0,Relay yard,TRANSFER
[Triggers]
TRANSFER=Blue,<none>,Neutral handoff,0,1,1,1,0
[Events]
TRANSFER=1,13,0,6
[Actions]
TRANSFER=2,14,0,${target},0,0,0,0,A,56,0,17,0,0,0,0,A
[VariableNames]
17=Handed over,0`);
 const {game,local:blue,actions,turns}=startAuthoredNpatchSkirmish(cfg,map,edition,graphics);
 const neutral=game.getCivilianPlayer(),amber=game.getPlayerByName("Amber");
 const hub=blue.getOwnedObjects().find(o=>o.name==="HUB"&&o.tile.rx===22) as any;
 const other=blue.getOwnedObjects().find(o=>o.name==="HUB"&&o!==hub) as any;
 const engineer=blue.getOwnedObjects().find(o=>o.name==="MECHANIC") as any;
 if(!hub||!engineer)throw Error("Missing authored conyard/engineer");
 const q=blue.production.getQueue(QueueType.Structures);
 const panel=game.rules.getObject("PANEL",ObjectType.Building);
 const events:any[]=[];
 game.events.subscribe(EventType.ObjectOwnerChange,(event:any)=>{if(event.target===hub)events.push({id:hub.id,from:event.prevOwner.playerListIndex,to:hub.owner.playerListIndex,tick:game.currentTick})});
 const owners=[blue,amber,neutral];
 const read=()=>({
    tick:game.currentTick,hash:game.getHash(),flag:game.triggers.getLocalVariable(17),events:events.slice(),
    hub:{id:hub.id,owner:hub.owner.playerListIndex,country:hub.owner.country.id,alive:hub.isSpawned&&!hub.isDestroyed,hp:hub.healthTrait.getHitPoints(),origin:hub.initialFactoryOwnerId},
    membership:owners.map(p=>p.getOwnedObjects().some(o=>o===hub)),
    production:owners.map(p=>p.production?{count:p.production.getFactoryCount(FactoryType.BuildingType),primary:p.production.getPrimaryFactory(FactoryType.BuildingType)?.id??null}:null),
    power:owners.map(p=>p.powerTrait?.power??null),credits:blue.credits,queue:q.getAll().map(i=>({cost:i.creditsEach,spent:i.creditsSpent,quantity:i.quantity})),available:blue.production.isAvailableForProduction(panel),
    panelIds:blue.getOwnedObjects().filter(o=>o.name==="PANEL").map(o=>o.id),
    engineerPresent:game.world.hasObjectId(engineer.id),spare:other?.id??null,
 });
 let tracing=false;
 const tick=()=>{turns.doGameTurn(game.currentTick*turns.getTurnMillis());if(tracing)trace!.push(game.getHash());};
 const step=(n:number)=>{for(let i=0;i<n;i++)tick();};
 const until=(p:()=>boolean,n=1000)=>{for(let i=0;i<n&&!p();i++)tick();if(!p())throw Error("Scenario did not finish");};
 return {game,hub,blue,neutral,read,step,beginTrace(){tracing=!!trace;},
  queue(){actions.queueForProduction(QueueType.Structures,ObjectType.Building,"PANEL",1);tick();},
  untilSpent(){until(()=>!!q.getFirst()?.creditsSpent);},
  waitTransfer(){
    let before=read();
    for(let i=0;i<200&&!game.triggers.getLocalVariable(17);i++){before=read();tick();}
    if(!game.triggers.getLocalVariable(17))throw Error("Scripted transfer event did not occur");
    return before;
  },
  recapture(){actions.orderUnits([engineer.id],OrderType.Capture,hub.id);until(()=>hub.owner===blue,250);},
  finish(){until(()=>q.status===QueueStatus.Ready,1500);actions.placeBuilding("PANEL",spare?19:22,spare?24:22);until(()=>blue.getOwnedObjects().some(o=>o.name==="PANEL"),100);},
  dispose(){turns.dispose();game.dispose();}};
}
export function runNeutralConyard(edition:NpatchEdition,spare=false,target="Civilian",checkpoint?:{trace:number[];bind:(session:any)=>void}){
 const s=makeNeutralConyard(edition,spare,target,checkpoint?.trace);
 try{
   s.step(5);const initial=s.read();s.queue();s.untilSpent();const paid=s.read();const beforeTransfer=s.waitTransfer();const transferred=s.read();
   s.step(20);const held=s.read();
   if(checkpoint){checkpoint.bind(s);s.beginTrace();}
   if(target!=="Civilian")return {initial,paid,beforeTransfer,transferred,held};
   if(!spare){s.recapture();s.step(4);const recaptured=s.read();s.queue();s.finish();return {initial,paid,beforeTransfer,transferred,held,recaptured,final:s.read()};}
   s.finish();return {initial,paid,beforeTransfer,transferred,held,final:s.read()};
 }finally{s.dispose();}
}

/** Independent GameFactory instances replay identical actual order and map
 * trigger inputs to establish the neutral-owned roster before strict rebind.
 * Tests settled checkpoint state, not arbitrary ownership rollback. */
export function rebindNeutralConyard(spare=false){
 const capture=(g:any)=>JSON.parse(JSON.stringify({world:captureWorldState(g),extension:captureExtensionState(g)}));
 let save:any,hash=0,displaced=false,restored=false,snapshotExact=false;
 const left:number[]=[],right:number[]=[];
 const source=runNeutralConyard("extended-169",spare,"Civilian",{trace:left,bind:s=>{
    save=capture(s.game);hash=s.game.getHash();
 }});
 const rebound=runNeutralConyard("extended-169",spare,"Civilian",{trace:right,bind:s=>{
    // A different wallet changes the canonical hash; after rebind the
    // neutral owner, production ledger and paid progress come from snapshot.
    s.blue.credits+=19;displaced=s.game.getHash()!==hash;
    restoreWorldState(s.game,save.world,{strict:true,unspawnObject:o=>s.game.restoreUnspawnedObject(o),spawnObject:(o,t)=>s.game.restoreSpawnedObject(o,t)});
    restoreExtensionState(s.game,save.extension,{strict:true,superWeaponWorld:s.game});
    restored=s.game.getHash()===hash;snapshotExact=JSON.stringify(capture(s.game))===JSON.stringify(save);
 }});
 return {source,rebound,displaced,restored,snapshotExact,left,right};
}
