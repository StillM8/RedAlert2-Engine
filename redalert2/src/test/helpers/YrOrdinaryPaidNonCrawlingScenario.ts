import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EngineType} from "@/engine/EngineType";
import {ObjectType} from "@/engine/type/ObjectType";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionsApi} from "@/game/api/ActionsApi";
import {OrderType} from "@/game/order/OrderType";
import {EventType} from "@/game/event/EventType";
import {StanceType} from "@/game/gameobject/infantry/StanceType";
import {ZoneType} from "@/game/gameobject/unit/ZoneType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {Replay} from "@/network/gamestate/Replay";
import {BoxedVar} from "@/util/BoxedVar";
import {rules,art,solidOverlayPack} from "./AuthoredRelayContent";
import {readOwnedWeaponDamageEvidence} from "./OwnedWeaponDamageEvidence";
import type {YrAreaArmorProfile} from "@/game/rules/YrOrdinaryAreaArmorPolicy";

export const mountedYr={id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge} as const;
export interface ProneCase {profile?:YrAreaArmorProfile|null;npatch?:"none"|"extended-169";phobos?:"none"|"0.4.0.2";fearless?:boolean;crawls?:boolean;rawCrawls?:string;imageAlias?:boolean;mapImage?:boolean;special?:"Cyborg"|"Occupier"|"NotHuman";spread?:number;moving?:boolean;priorArea?:boolean;raw?:number;verses?:number;prone?:number;}
function ensure(value:unknown,label:string):asserts value {if(!value)throw Error(label);}
export function paidNoncrawlContent(c:ProneCase){
    const cfg=rules.clone().mergeWith(new IniFile(`[Indigo]
Armor=1
Firepower=1
[Ochre]
Armor=1
Firepower=1
[General]
BuildSpeed=0.015
MaximumQueuedObjects=5
[DEPOT]
Sight=18
Power=200
[BuildingTypes]
1=ACADEMY
[ACADEMY]
Factory=InfantryType
Barracks=yes
Strength=300
Owner=Indigo,Ochre
Sight=12
[INFANTRYTYPES]
1=FOOTMAN
[FOOTMAN]
Strength=100
Cost=200
TechLevel=1
Prerequisite=ACADEMY
Owner=Indigo,Ochre
Speed=6
ROT=8
Sight=10
Armor=none
Fearless=${c.fearless?"yes":"no"}
${c.special?c.special+"=yes":""}
${c.imageAlias?"Image=FOOTART":""}
Fraidycat=no
Organic=yes
Engineer=no
Primary=TESTFOOT
MovementZone=Infantry
SpeedType=Foot
Locomotor={4A582744-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[TESTFOOT]
Damage=1
ROF=600
Range=6
Speed=100
Projectile=PROBEFLASH
Warhead=PROBEWH
[VAN]
Strength=100
Speed=6
ROT=100
Sight=18
Armor=steel
Primary=PROBE
MovementZone=Normal
SpeedType=Track
CanPassiveAquire=no
CanRetaliate=no
[PROBE]
Damage=${c.raw??13}
ROF=5
Range=12
Speed=100
Projectile=PROBEFLASH
Warhead=PROBEWH
[PROBEFLASH]
Inviso=yes
AG=yes
[Warheads]
1=PROBEWH
[PROBEWH]
Verses=${c.verses??125}%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=${c.spread??0}
AffectsOwner=yes
AffectsAllies=yes
PreventScatter=no
ProneDamage=${c.prone??.5}
${c.priorArea?`[VehicleTypes]
2=SPLASHVAN
[SPLASHVAN]
Strength=100
Speed=6
ROT=100
Sight=18
Owner=Indigo,Ochre
Armor=steel
Primary=SPLASHPROBE
MovementZone=Normal
SpeedType=Track
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
CanPassiveAquire=no
CanRetaliate=no
[SPLASHPROBE]
Damage=13
ROF=300
Range=12
Speed=100
Projectile=PROBEFLASH
Warhead=SPLASHWH
[Warheads]
2=SPLASHWH
[SPLASHWH]
Verses=125%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=1
AffectsOwner=yes
AffectsAllies=yes
PreventScatter=no
ProneDamage=.5`:""}
[CombatDamage]
MinDamage=1
MaxDamage=1000
[Clear]
Foot=100%
Track=100%`));
    const ar=art.clone().mergeWith(new IniFile(`[ACADEMY]\nFoundation=1x1\n[SPLASHVAN]\nVoxel=yes\n[${c.imageAlias||c.mapImage?"FOOTART":"FOOTMAN"}]\n${c.rawCrawls!==undefined?`Crawls=${c.rawCrawls}`:c.crawls===undefined?"":`Crawls=${c.crawls?"yes":"no"}`}\n`));
    const mapText=`[Basic]
Name=Authored ordinary paid noncrawling infantry witness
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
0=Blue,DEPOT,256,18,18,0,None,0,0,1,Guard,0,0,0,0,0
1=Amber,DEPOT,256,30,26,0,None,0,0,1,Guard,0,0,0,0,0
2=Blue,ACADEMY,256,23,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,VAN,256,21,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
${c.priorArea?"1=Blue,SPLASHVAN,256,20,23,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0":""}
${c.mapImage?"[FOOTMAN]\nImage=FOOTART":""}`;
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const opts={gameSpeed:5,gameMode:1,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,
        cratesAppear:false,superWeapons:false,humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
    return {cfg,ar,mapText,terrain,opts};
}
function setup(c:ProneCase){
    const {cfg,ar,mapText,terrain,opts}=paidNoncrawlContent(c),map=new MapFile().fromString(mapText);
    const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Prone,fixture.ini,standard,yes"),()=>cfg);
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.npatch??"none",c.phobos??"none",undefined,c.profile===null?undefined:c.profile??mountedYr);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
    return {game,opts,blue,amber,...observePaidNoncrawl(game,blue)};
}
export function observePaidNoncrawl(game:any,blue:any){
    const others=game.getCombatants().filter((p:any)=>p!==blue);ensure(others.length===1,"exact authored two participants required");const amber=others[0];
    const getFoot=()=>blue.getOwnedObjects().find(o=>o.name==="FOOTMAN") as any,actor=blue.getOwnedObjects().find(o=>o.name==="VAN") as any,shop=blue.getOwnedObjects().find(o=>o.name==="ACADEMY") as any;
    ensure(actor&&shop,"ordinary bodies missing");
    const observe=()=>{const foot=getFoot();return {tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),wallet:[blue.credits,amber.credits],
      hp:foot?.healthTrait.getHitPoints()??null,stance:foot?.stance??null,prone:foot?.stance===StanceType.Prone,suppressed:foot?.suppressionTrait?.isSuppressed()??false,suppression:foot?.suppressionTrait?.captureState()??null,
      cell:foot?[foot.tile.rx,foot.tile.ry]:null,pos:foot?[foot.position.worldPosition.x,foot.position.worldPosition.z]:null,sourceCell:[actor.tile.rx,actor.tile.ry],targetId:foot?.id??null,owner:foot?.owner.name??null,zone:foot?.zone??null,sourceOwner:actor.owner.name,artCrawls:foot?.art.crawls??null,rawCrawls:foot?.art.art.getString("Crawls")??null,visual:foot?.rules.imageName??null,price:foot?.purchaseValue??null,move:foot?.moveTrait.captureState()??null,paid:foot?.unitOrderTrait.isIdle()??null,shop:shop.factoryTrait.deliveringUnit?.id??null};};
    return {getFoot,actor,shop,observe};
}

export function replayProneCase(c:ProneCase,serial:string){
    const {game,blue,observe}=setup(c),r=new Replay();r.unserialize(serial);
    const factory=new ActionFactory();new ActionFactoryReg().register(factory,game,blue.name);
    const viewer=new ReplayTurnManager(game,r,factory);viewer.init();const rows:ReturnType<typeof observe>[]=[];
    try{while(game.currentTick<r.finishedTick){
        ensure(viewer.doGameTurn(game.currentTick*viewer.getTurnMillis()),"recorded turn refused");rows.push(observe());}
        viewer.doGameTurn(game.currentTick*viewer.getTurnMillis());ensure(viewer.isFinished(),"viewer did not finish");return rows;
    }finally{viewer.dispose();game.dispose();}
}
export function playProneCase(c:ProneCase={}){
 const {game,opts,blue,getFoot,actor,shop,observe}=setup(c),areaActor=blue.getOwnedObjects().find(o=>o.name==="SPLASHVAN") as any,weapon=actor.primaryWeapon,recording=new Replay();recording.gameOpts=opts;recording.gameTimestamp=game.startTimestamp;recording.name="Authored paid infantry noncrawling";
 const recorder=new ReplayRecorder(game,recording),f=new ActionFactory(),q=new ActionQueue();new ActionFactoryReg().register(f,game,blue.name);
 const turns=new SoloPlayTurnManager(game,blue,q,undefined,recorder);turns.init();const api=new ActionsApi(game as any,f,q,blue),rows:ReturnType<typeof observe>[]=[],hits:any[]=[],births:any[]=[],fires:any[]=[],attacks:any[]=[],priorHits:any[]=[];

 game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(e.gameObject?.name==="FOOTMAN")births.push({tick:game.currentTick,id:e.gameObject.id,price:e.gameObject.purchaseValue});});
 game.events.subscribe(EventType.FactoryProduceUnit,(e:any)=>{if(e.target?.name==="FOOTMAN")births.push({tick:game.currentTick,factoryPaid:e.paid,id:e.target.id,price:e.target.purchaseValue});});
 game.events.subscribe(EventType.ObjectAttacked,(e:any)=>{const foot=getFoot();if(e.target===foot)attacks.push({tick:game.currentTick,incidental:e.incidental,ordinary:e.attacker?.ordinaryProjectileImpact,unmodified:e.attacker?.yrOrdinaryUnmodifiedProjectile,source:e.attacker?.obj?.id,owner:e.attacker?.player?.name,body:foot.art.art.name,sameArt:game.art.getObject(foot.name,foot.type)===foot.art,sameSection:game.art.getIni().getSection(foot.rules.imageName)===foot.art.art,own:foot.art.art.sourceSectionFor("Crawls")===foot.art.art,zone:foot.zone,bridge:foot.onBridge,locomotor:foot.rules.locomotor,speedType:foot.rules.speedType,movementZone:foot.rules.movementZone});});
 game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor){ensure(e.weapon===weapon,"unrelated shot");fires.push({tick:game.currentTick,prone:getFoot()?.stance===StanceType.Prone});}});
 game.events.subscribe(EventType.InflictDamage,(e:any)=>{const foot=getFoot();if(e.target===foot){const prior=!!areaActor&&e.attacker?.obj===areaActor;const source=prior?areaActor:actor,w=source.primaryWeapon;const hit=readOwnedWeaponDamageEvidence(e,source,foot,w,w.rules.name);ensure(hit,"unattributed hit");(prior?priorHits:hits).push({tick:game.currentTick,prone:foot.stance===StanceType.Prone,...hit});}});
 const step=()=>{ensure(turns.doGameTurn(game.currentTick*turns.getTurnMillis()),"actual turn refused");rows.push(observe());};
 const until=(p:()=>boolean,label:string,max=500)=>{for(let i=0;i<max&&!p();i++)step();ensure(p(),label+" "+JSON.stringify(observe()));};
 try{for(let i=0;i<10;i++)step();api.queueForProduction(QueueType.Infantry,ObjectType.Infantry,"FOOTMAN",1);until(()=>!!getFoot(),"paid infantry not born");const foot=getFoot();until(()=>foot.unitOrderTrait.isIdle()&&!shop.factoryTrait.deliveringUnit,"paid infantry exit not settled");const bought=observe();ensure(blue.credits===800&&foot.purchaseValue===200,"wrong paid cost");
  if(c.priorArea){ensure(areaActor,"missing real area donor");api.orderUnits([areaActor.id],OrderType.ForceAttack,foot.id);until(()=>priorHits.length===1,"actual area-hit suppression");api.orderUnits([areaActor.id],OrderType.Stop);step();ensure(foot.suppressionTrait.isSuppressed(),"actual area hit did not establish prior suppression");}
  if(c.moving){api.orderUnits([foot.id],OrderType.Move,foot.tile.rx+3,foot.tile.ry);until(()=>foot.moveTrait.isMoving(),"initial legal moving body");}
  const at=game.currentTick;api.orderUnits([actor.id],OrderType.ForceAttack,foot.id);until(()=>hits.length>=2,"two actual hits");api.orderUnits([actor.id],OrderType.Stop);step();if(c.moving)until(()=>foot.unitOrderTrait.isIdle()&&!foot.moveTrait.isMoving(),"initial move did not settle");const beforeMove=observe();
  const moveAt=game.currentTick;api.orderUnits([foot.id],OrderType.Move,foot.tile.rx+3,foot.tile.ry);until(()=>foot.moveTrait.isMoving(),"paid foot never moved");const moving=observe();until(()=>foot.unitOrderTrait.isIdle()&&!foot.moveTrait.isMoving(),"paid foot movement not settled");const afterMove=observe();
  for(let i=0;i<35;i++)step();ensure(hits.length===2,"extra hits");recording.finish(game.currentTick);
  return {rows,hits,priorHits,fires,births,attacks,bought,beforeMove,moving,afterMove,at,moveAt,serial:recording.serialize(),actions:recording.actionRecords.map(r=>({tick:r.tick,type:r.actionType,player:r.playerId,data:Array.from(r.data)}))};
 }finally{turns.dispose();game.dispose();}
}
