import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {EngineType} from "@/engine/EngineType";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {ActionType} from "@/game/action/ActionType";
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
import {findOwnedTargetOrderTick,readOwnedWeaponDamageEvidence} from "./OwnedWeaponDamageEvidence";
import type {YrAreaArmorProfile} from "@/game/rules/YrOrdinaryAreaArmorPolicy";

export const mountedYr={id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge} as const;
export interface ProneCase {profile?:YrAreaArmorProfile|null;npatch?:"none"|"extended-169";phobos?:"none"|"0.4.0.2";fearless?:boolean;crawls?:boolean;rawCrawls?:string;imageAlias?:boolean;mapImage?:boolean;special?:"Cyborg"|"Occupier"|"NotHuman";spread?:number;moving?:boolean;raw?:number;verses?:number;prone?:number;}
function ensure(value:unknown,label:string):asserts value {if(!value)throw Error(label);}
function setup(c:ProneCase){
    const cfg=rules.clone().mergeWith(new IniFile(`[Indigo]
Armor=1
Firepower=1
[Ochre]
Armor=1
Firepower=1
[DEPOT]
Sight=18
[INFANTRYTYPES]
1=FOOTMAN
[FOOTMAN]
Strength=100
Cost=200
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
AffectsOwner=no
AffectsAllies=no
PreventScatter=no
ProneDamage=${c.prone??.5}
[CombatDamage]
MinDamage=1
MaxDamage=1000
[Clear]
Foot=100%
Track=100%`));
    const ar=art.clone().mergeWith(new IniFile(`[${c.imageAlias||c.mapImage?"FOOTART":"FOOTMAN"}]\n${c.rawCrawls!==undefined?`Crawls=${c.rawCrawls}`:c.crawls===undefined?"":`Crawls=${c.crawls?"yes":"no"}`}\n`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary noncrawling infantry witness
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
[Units]
0=Amber,VAN,256,21,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
[Infantry]
0=Blue,FOOTMAN,256,23,18,1,Guard,0,None,0,0,0,0,0
${c.mapImage?"[FOOTMAN]\nImage=FOOTART":""}`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Prone,fixture.ini,standard,yes"),()=>cfg);
    const opts={gameSpeed:5,gameMode:1,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,
        cratesAppear:false,superWeapons:false,humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",c.npatch??"none",c.phobos??"none",undefined,c.profile===null?undefined:c.profile??mountedYr);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
    const foot=blue.getOwnedObjects().find(o=>o.name==="FOOTMAN") as any,actor=amber.getOwnedObjects().find(o=>o.name==="VAN") as any;
    ensure(foot&&actor,"authored infantry/vehicle missing");
    const observe=()=>({tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),wallet:[blue.credits,amber.credits],
        hp:foot.healthTrait.getHitPoints(),stance:foot.stance,prone:foot.stance===StanceType.Prone,
        suppressed:foot.suppressionTrait?.isSuppressed()??false,cell:[foot.tile.rx,foot.tile.ry],sourceCell:[actor.tile.rx,actor.tile.ry],
        targetId:foot.id,owner:foot.owner.name,zone:foot.zone,sourceOwner:actor.owner.name,artCrawls:foot.art.crawls});
    return {game,opts,blue,amber,foot,actor,observe};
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
    const {game,opts,blue,amber,foot,actor,observe}=setup(c);
    const weapon=actor.primaryWeapon,recording=new Replay();recording.gameOpts=opts;recording.gameTimestamp=game.startTimestamp;recording.name="Authored infantry prone";
    const recorder=new ReplayRecorder(game,recording),f=new ActionFactory(),q=new ActionQueue();
    new ActionFactoryReg().register(f,game,amber.name);
    const turns=new SoloPlayTurnManager(game,amber,q,undefined,recorder);turns.init();
    const api=new ActionsApi(game as any,f,q,amber),rows:ReturnType<typeof observe>[]=[],hits:any[]=[],fires:any[]=[],projectiles:any[]=[],attacks:any[]=[];
    game.events.subscribe(EventType.ObjectAttacked,(e:any)=>{if(e.target===foot)attacks.push({tick:game.currentTick,incidental:e.incidental,ordinary:e.attacker?.ordinaryProjectileImpact,unmodified:e.attacker?.yrOrdinaryUnmodifiedProjectile,source:e.attacker?.obj?.id,owner:e.attacker?.player?.name,body:foot.art.art.name,sameArt:game.art.getObject(foot.name,foot.type)===foot.art,sameSection:game.art.getIni().getSection(foot.rules.imageName)===foot.art.art,own:foot.art.art.sourceSectionFor("Crawls")===foot.art.art,zone:foot.zone,bridge:foot.onBridge,locomotor:foot.rules.locomotor,speedType:foot.rules.speedType,movementZone:foot.rules.movementZone});});
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===actor) {
        ensure(e.weapon===weapon,"unrelated shot");fires.push({tick:game.currentTick,prone:foot.stance===StanceType.Prone,zone:foot.zone,targetId:actor.attackTrait.currentTarget?.obj?.id});
    }});
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{const p=e.gameObject;if(p.isProjectile?.()&&p.fromObject===actor){
        ensure(p.fromWeapon===weapon,"unrelated projectile");projectiles.push({tick:game.currentTick,raw:weapon.rules.damage,
            target:p.target.obj?.id,damageMultiplier:p.baseDamageMultiplier,damageBonus:p.baseDamageBonus,rankMultiplier:p.veteranDamageMult});
    }});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===foot){
        const hit=readOwnedWeaponDamageEvidence(e,actor,foot,weapon,weapon.rules.name);
        ensure(hit,"unattributed hit");hits.push({tick:game.currentTick,prone:foot.stance===StanceType.Prone,...hit});
    }});
    const step=()=>{ensure(turns.doGameTurn(game.currentTick*turns.getTurnMillis()),"actual turn refused");rows.push(observe());};
    const until=(p:()=>boolean,max=200)=>{for(let i=0;i<max&&!p();i++)step();ensure(p(),"authored fixture did not reach required state");};
    const order=()=>{const at=game.currentTick;api.orderUnits([actor.id],OrderType.Attack,foot.id);return at;};
    const witness=(at:number)=>findOwnedTargetOrderTick(recording.actionRecords,{playerId:game.getPlayerNumber(amber),minimumTick:at,actorId:actor.id,targetId:foot.id,
        selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order:OrderType.Attack});
    try{
        ensure(foot.zone===ZoneType.Ground&&actor.zone===ZoneType.Ground,"wrong zones");
        ensure(game.rules.isYrAreaArmorNeutralHouse?.(amber.country.id,amber.houseName)||c.profile!==undefined||c.npatch!==undefined||c.phobos!==undefined,"nonneutral source");
        const first=order();until(()=>hits.length>=2);ensure(hits.length===2,"extra shots");
        ensure(witness(first)!==undefined,"missing original player order");
        api.orderUnits([actor.id],OrderType.Stop);step();for(let i=0;i<40;i++)step();
        ensure(hits.length===2&&foot.stance===StanceType.None,"stop or prone expiry failed");
        const second=order();until(()=>hits.length>=3);ensure(witness(second)!==undefined,"missing second recorded attack");
        api.orderUnits([actor.id],OrderType.Stop);step();for(let i=0;i<35;i++)step();
        ensure(hits.length===3&&fires.length===3&&projectiles.length===3,"extra/missing real shot or impact");
        recording.finish(game.currentTick);
        return {rows,hits,fires,projectiles,attacks,serial:recording.serialize(),actions:recording.actionRecords.map(r=>({tick:r.tick,type:r.actionType,player:r.playerId,data:Array.from(r.data)}))};
    }finally{turns.dispose();game.dispose();}
}
