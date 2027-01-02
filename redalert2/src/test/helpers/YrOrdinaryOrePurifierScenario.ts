import {EngineType} from "@/engine/EngineType";
import {BuildStatus} from "@/game/gameobject/BuildStatus";
import {QueueStatus} from "@/game/player/production/ProductionQueue";
// Authored offline fixture; no retail assets or live services.
import {IniFile} from '@/data/IniFile';
import {MapFile} from '@/data/MapFile';
import {TerrainType} from '@/engine/type/TerrainType';
import {ObjectType} from '@/engine/type/ObjectType';
import {GameFactory} from '@/game/GameFactory';
import {GameModes} from '@/game/ini/GameModes';
import {BoxedVar} from '@/util/BoxedVar';
import {ActionsApi} from '@/game/api/ActionsApi';
import {ActionFactory} from '@/game/action/ActionFactory';
import {ActionFactoryReg} from '@/game/action/ActionFactoryReg';
import {ActionQueue} from '@/game/action/ActionQueue';
import {OrderType} from '@/game/order/OrderType';
import {QueueType} from '@/game/player/production/ProductionQueue';
import {EventType} from '@/game/event/EventType';
import {SoloPlayTurnManager} from '@/network/gamestate/SoloPlayTurnManager';
import {ReplayTurnManager} from '@/network/gamestate/ReplayTurnManager';
import {Replay} from '@/network/gamestate/Replay';
import {ReplayRecorder} from '@/network/gamestate/ReplayRecorder';
import {captureWorldState,restoreWorldState} from '@/game/state/WorldStateSnapshot';
import {captureExtensionState,restoreExtensionState} from '@/game/state/ExtensionStateSnapshot';
import {TiberiumTrait} from '@/game/gameobject/trait/TiberiumTrait';
import {uint8ArrayToBase64String} from '@/util/string';
import {rules,art} from '@/test/helpers/AuthoredRelayContent';
const orePos=[31,25] as const;
function oneOverlayPack(base:number,value:number){
    const index=orePos[0]+512*orePos[1],bytes:number[]=[];
    for(let i=0;i<32;i++){
        const packet:number[]=[];
        const fill=(count:number)=>{if(count)packet.push(0xfe,count&255,count>>8,base);};
        const local=index-i*8192;
        if(local>=0&&local<8192){fill(local);packet.push(0x81,value);fill(8191-local);}
        else fill(8192);
        packet.push(0x80);bytes.push(packet.length&255,packet.length>>8,0,32,...packet);
    }
    return uint8ArrayToBase64String(Uint8Array.from(bytes));
}
export interface OrePurifierScenarioOptions {
 special?:boolean; supply?:number; purifier?:boolean; restorePower?:boolean; profile?:any; lifecycle?:string; bonus?:string; income?:string; unpowered?:boolean; npatch?:any; phobos?:any;
 viewer?:boolean;
 onEarlyRejection?:(receipt:{before:unknown;after:unknown;calls:{world:number;extension:number}})=>void;
}
export function orePurifierContent(mode:'ordinary'|'gem'|'no-refinery'|'chrono'|'partial'|'storage'|'purifier'|'multidock'|'multiple-miners'='ordinary',limit?:number,options:OrePurifierScenarioOptions={}){
 const ov=Array.from({length:26},(_,i)=>'TileOverlay'+(102+i)),gv=Array.from({length:12},(_,i)=>'TileOverlay'+(27+i));
 const cfg=rules.clone(),ar=art.clone(),chrono=mode==='chrono';
 cfg.mergeWith(new IniFile(`[General]
BuildSpeed=0.01
MaximumQueuedObjects=5
HarvesterUnit=MINER
PurifierBonus=${options.bonus??"0.25"}
${options.lifecycle==="late"?"BuildupTime=0.08":""}
${mode==='purifier'?"PurifierBonus=0.25":""}
HarvesterTooFarDistance=20
ChronoHarvTooFarDistance=20
[Indigo]
IncomeMult=${options.income??"1"}
[Ochre]
IncomeMult=1
[DEPOT]
Power=${options.supply??75}
BaseNormal=yes
Sight=16
[BuildingTypes]
1=SHOP
2=REF
3=YARD
4=PURIFIER
5=PLANT
6=LOAD
[LOAD]
Strength=200
Power=-100
Owner=Indigo,Ochre
BaseNormal=yes
[YARD]
Strength=1000
Cost=1000
Owner=Indigo,Ochre
Factory=BuildingType
ConstructionYard=yes
BaseNormal=yes
Power=0
Sight=15
[PURIFIER]
Strength=300
Cost=200
TechLevel=1
Prerequisite=YARD
Owner=Indigo,Ochre
BaseNormal=yes
BuildCat=Resource
Power=-100
Powered=${options.unpowered?"no":"yes"}
OrePurifier=yes
${options.special?"NeedsEngineer=yes":""}
Capturable=yes
Armor=steel
Adjacent=6
[PLANT]
Strength=200
Cost=100
TechLevel=1
Prerequisite=YARD
Owner=Indigo,Ochre
BaseNormal=yes
BuildCat=Power
Power=25
Adjacent=6
[SHOP]
Strength=200
Cost=100
Owner=Indigo,Ochre
Factory=UnitType
Power=0
[REF]
Strength=1000
Cost=1000
Owner=Indigo,Ochre
Refinery=yes
Capturable=yes
NumberOfDocks=${mode==='multidock'?2:1}
${mode==='storage'?"Refinery.UseStorage=yes":""}
NumberImpassableRows=3
Sight=16
Image=REFIMAGE
[VehicleTypes]
1=MINER
[MINER]
Strength=300
Cost=125
TechLevel=1
Owner=Indigo,Ochre
Prerequisite=SHOP
Sight=12
Speed=6
ROT=12
SpeedType=Track
MovementZone=Normal
Harvester=yes
Teleporter=${chrono?'yes':'no'}
Locomotor={${chrono?'4A582747':'4A582741'}-9839-11d1-B709-00A024DDAFD1}
Storage=4
${limit!==undefined?`BuildLimit=${limit}`:""}
Dock=REF
CanPassiveAquire=no
[VAN]
Strength=200
Armor=steel
ROT=12
Sight=12
Primary=PurifierProbe
CanPassiveAquire=no
CanRetaliate=no
[PurifierProbe]
Damage=400
Range=8
ROF=600
Speed=100
Projectile=PurifierFlash
Warhead=PurifierWH
FireOnce=yes
[PurifierFlash]
Inviso=yes
AG=yes
[Warheads]
60=PurifierWH
[PurifierWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
AffectsOwner=no
AffectsAllies=no
PreventScatter=yes
[AI]
TiberiumNearScan=5
TiberiumFarScan=18
[Tiberiums]
0=AuthoredOre
1=AuthoredGems
[AuthoredOre]
Value=25
[AuthoredGems]
Value=50
[Clear]
Track=100%
Wheel=100%
[Tiberium]
Track=100%
Wheel=100%
Foot=100%
[OverlayTypes]
${ov.map((name,i)=>`${102+i}=${name}`).join('\n')}
${gv.map((name,i)=>`${27+i}=${name}`).join('\n')}
${[...ov,...gv].map(name=>`[${name}]\nTiberium=yes\nLand=Tiberium`).join('\n')}`));
 ar.mergeWith(new IniFile(`[SHOP]\nFoundation=1x1\n[REFIMAGE]\nFoundation=4x3\nDockingOffset0=256,0,0\n${mode==='multidock'?"DockingOffset1=0,0,0":""}\n[MINER]\nVoxel=yes\n${[...ov,...gv].map(name=>`[${name}]`).join('\n')}`));
 const mapText=`[Basic]
Name=Authored paid harvester checkpoint
MultiplayerOnly=yes
[Map]
Size=0,0,32,32
LocalSize=2,3,27,26
Theater=SNOW
[IsoMapPack5]
[OverlayPack]
1=${oneOverlayPack(255,mode==='gem'?27:102)}
[OverlayDataPack]
1=${oneOverlayPack(0,mode==='partial'?1:8)}
[Waypoints]
0=25025
1=37037
[Structures]
0=${mode==='no-refinery'?'Civilian':'Blue'},REF,256,25,28,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,36,35,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,DEPOT,256,25,25,0,None,0,0,1,Guard,0,0,0,0,0
3=Blue,SHOP,256,30,23,0,None,0,0,1,Guard,0,0,0,0,0
4=Blue,YARD,256,22,25,0,None,0,0,1,Guard,0,0,0,0,0
${options.lifecycle==="late"?"5=Blue,LOAD,256,22,24,0,None,0,0,1,Guard,0,0,0,0,0":options.lifecycle==="capture-in"?"5=Amber,PURIFIER,256,24,25,0,None,0,0,1,Guard,0,0,0,0,0":options.lifecycle==="multiple"?"5=Blue,PURIFIER,256,23,24,0,None,0,0,1,Guard,0,0,0,0,0":""}
${options.lifecycle==="capture-in"?"[Infantry]\n0=Blue,MECHANIC,256,23,26,1,Guard,0,None,0,0,0,0":options.lifecycle==="capture"?"[Infantry]\n0=Amber,MECHANIC,256,23,26,1,Guard,0,None,0,0,0,0":options.lifecycle==="destroy"?"[Units]\n0=Amber,VAN,256,23,26,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":""}
${mode==='multiple-miners'?"[Units]\n0=Blue,MINER,256,31,30,0,Guard,None,0,0,0,0,0":""}`;
 const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
 const humanPlayers=['Blue','Amber'].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
 const opts={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,cratesAppear:false,superWeapons:false,humanPlayers,aiPlayers:[]};
 return {cfg,ar,mapText,terrain,opts};
}
export function orePurifierScenario(resume?:Replay,mode:Parameters<typeof orePurifierContent>[0]="ordinary",limit=-1,options:OrePurifierScenarioOptions={}){
 const {cfg,ar,mapText,terrain,opts}=orePurifierContent(mode,limit,options);
 const map=new MapFile().fromString(mapText);
 const modes=new GameModes(new IniFile('[Battle]\n0=Battle,Harvest,fixture.ini,standard,yes'),()=>cfg);
 const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",options.npatch??"none",options.phobos??"none",undefined,options.profile===null?undefined:options.profile??{id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge});
 const local=game.getPlayerByName('Blue');game.init(options.viewer?undefined:local);game.start();
 const replay=new Replay();replay.gameOpts=opts;replay.name='Authored paid harvest';
 const recorder=new ReplayRecorder(game,replay);
 const factory=new ActionFactory(),queue=new ActionQueue();new ActionFactoryReg().register(factory,game,options.viewer?undefined:local.name);
 const restoreCalls={world:0,extension:0};
 const restore=(state:unknown)=>restoreWorldState(game,state,{strict:true,createObject:(type,name)=>game.createObject(type,name),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),unspawnObject:o=>game.restoreUnspawnedObject(o)});
 const restoreExtension=(state:unknown)=>restoreExtensionState(game,state,{strict:true,superWeaponWorld:game,...(options.viewer?{pendingSelectionPolicy:"viewer" as const}:{})});
 const onWorld=(state:unknown)=>{restoreCalls.world++;restore(state);};
 const onExtension=(state:unknown)=>{restoreCalls.extension++;restoreExtension(state);};
 const earlySnapshot=()=>JSON.parse(JSON.stringify({tick:game.currentTick,world:captureWorldState(game),extension:captureExtensionState(game),hash:game.getHash()}));
 const before=options.onEarlyRejection?earlySnapshot():undefined;
 let turns:SoloPlayTurnManager|ReplayTurnManager;
 try{
  if(options.viewer){
   if(!resume)throw Error("Actual replay viewer requires replay");
   turns=new ReplayTurnManager(game,resume,factory,undefined,onExtension,onWorld);
  }else turns=new SoloPlayTurnManager(game,local,queue,undefined,recorder,resume?{
   records:resume.actionRecords,untilTick:resume.finishedTick!,actionFactory:factory,extensionState:resume.extensionState,worldState:resume.worldState,
   restoreExtensionState:onExtension,restoreWorldState:onWorld}:undefined);
  turns.init();
 }catch(e){
  try{options.onEarlyRejection?.({before,after:earlySnapshot(),calls:{...restoreCalls}});}finally{game.dispose();}
  throw e;
 }
 if(resume)replay.actionRecords=resume.actionRecords.map(r=>({...r}));
 const api=new ActionsApi(game as any,factory,queue,local);
 const observer=observeOrePurifier(game,local),{shop,ref,prod,ore,births,units,view}=observer;
 const step=(n=1)=>{for(let i=0;i<n;i++)turns.doGameTurn(game.currentTick*turns.getTurnMillis());};
 const save=()=>{const r=new Replay();Object.assign(r,{gameOpts:opts,actionRecords:replay.actionRecords.map(a=>({...a})),worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();};
 return {game,local,api,shop,ref,ore,units,step,save,view,births,restore,restoreExtension,restoreCalls,turns,replay,recorder,order:()=>api.queueForProduction(QueueType.Vehicles,ObjectType.Vehicle,'MINER',1),stop:(id:number)=>api.orderUnits([id],OrderType.Stop),gather:(id:number)=>api.orderUnits([id],OrderType.Gather,...orePos),until:(fn:()=>boolean,n=1200)=>{for(let i=0;i<n&&!fn();i++)step();if(!fn())throw Error('Harvest timeout');},dispose(){observer.dispose();turns.dispose();game.dispose();}};
}
export function observeOrePurifier(game:any,local:any) {
 const shop=local.getOwnedObjects().find((o:any)=>o.name==='SHOP') as any,
   ref=game.world.getAllObjects().find((o:any)=>o.name==='REF') as any,prod=local.production.getQueue(QueueType.Vehicles);
 const ore=game.world.getAllObjects().find((o:any)=>o.isOverlay()&&(o as any).isTiberium()) as any;
 const births:any[]=[];const recordBirth=(e:any)=>{if(e.target.owner===local&&e.target.name==='MINER')births.push({tick:game.currentTick,id:e.target.id,value:e.target.purchaseValue,paid:e.paid});};game.events.subscribe(EventType.FactoryProduceUnit,recordBirth);
 const units=()=>local.getOwnedObjects().filter((o:any)=>o.name==='MINER') as any[];
 const node=(t:any)=>t?[t.rx,t.ry]:null;
 const view=()=>{const u=units().at(-1),t=u?.unitOrderTrait.getCurrentTask() as any,ft=shop.factoryTrait;
 return {tick:game.currentTick,credits:local.credits,power:local.powerTrait.power,drain:local.powerTrait.drain,low:local.powerTrait.isLowPower(),purifiers:local.getOwnedObjects().filter((o:any)=>o.name==="PURIFIER").map((o:any)=>({id:o.id,ready:o.buildStatus,owner:o.owner.name,paid:o.purchaseValue,online:o.poweredTrait?.isPoweredOn(),hp:o.healthTrait.getHitPoints(),spawned:o.isSpawned})),structures:local.production.getQueue(QueueType.Structures).captureState(),built:local.getUnitsBuilt(ObjectType.Vehicle),births:births.slice(),queue:prod.captureState(),all:units().map(x=>({id:x.id,value:x.purchaseValue,at:node(x.tile)})),ore:{id:ore.id,present:game.world.hasObjectId(ore.id),cell:node(ore.tile),bails:game.world.hasObjectId(ore.id)?ore.traits.get(TiberiumTrait).getBailCount():0,value:ore.value},rng:game.prng.getHash(),rngIndex:game.prng.captureState().index,
  unit:u&&{id:u.id,value:u.purchaseValue,hp:u.healthTrait.getHitPoints(),tile:node(u.tile),direction:u.direction,harvest:u.harvesterTrait.captureState(),task:t?.constructor.name??null,descriptor:t?.getDeterministicState(),children:t?.children?.map((c:any)=>c.constructor.name),taskState:t&&{initialTarget:node(t.initialTarget),explicitOrder:t.explicitOrder,forceMoveTried:t.forceMoveTried,target:t.target?.id??node(t.target),forceTarget:t.forceTarget?.id,reservedDockNumber:t.reservedDockNumber,resetLastOreSite:t.resetLastOreSite,scanNearRadius:t.scanNearRadius,scanFarRadius:t.scanFarRadius,useChildTargetLines:t.useChildTargetLines},move:u.moveTrait.captureState(),allTasks:u.unitOrderTrait.getTasks().map((x:any)=>x.constructor.name),docked:ref.dockTrait.isDocked(u),reserved:ref.dockTrait.hasReservedDockForUnit(u)},
  factory:{id:shop.id,status:ft.status,member:ft.deliveringUnit?.id},ref:{id:ref.id,owner:ref.owner.name,docks:ref.dockTrait.captureState()},hash:game.getHash()};};
 return {shop,ref,prod,ore,births,units,view,dispose:()=>game.events.unsubscribe(EventType.FactoryProduceUnit,recordBirth)};
}
