import { expect, test } from "bun:test";
import { IniFile } from "@/data/IniFile";
import { MapFile } from "@/data/MapFile";
import { EngineType } from "@/engine/EngineType";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { TerrainType } from "@/engine/type/TerrainType";
import { GameFactory } from "@/game/GameFactory";
import { GameModes } from "@/game/ini/GameModes";
import { GameModeType } from "@/game/ini/GameModeType";
import { ActionType } from "@/game/action/ActionType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionsApi } from "@/game/api/ActionsApi";
import { AttackOrder } from "@/game/order/AttackOrder";
import { OccupyOrder } from "@/game/order/OccupyOrder";
import { OrderType } from "@/game/order/OrderType";
import { EventType } from "@/game/event/EventType";
import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { ZoneType } from "@/game/gameobject/unit/ZoneType";
import { VeteranLevel } from "@/game/gameobject/unit/VeteranLevel";
import { StanceType } from "@/game/gameobject/infantry/StanceType";
import { EnterHospitalTask } from "@/game/gameobject/task/EnterHospitalTask";
import { MoveInsideTask } from "@/game/gameobject/task/move/MoveInsideTask";
import { LocomotorType } from "@/game/type/LocomotorType";
import { MovementZone } from "@/game/type/MovementZone";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { ReplayRecorder } from "@/network/gamestate/ReplayRecorder";
import { Replay } from "@/network/gamestate/Replay";
import { BoxedVar } from "@/util/BoxedVar";
import { captureWorldState,restoreWorldState } from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {ActiveOrdinaryHospitalSnapshotError} from "@/game/state/YrOrdinaryHospitalPreflight";
import {YR_ORDINARY_HOSPITAL_TREATMENT_POLICY} from "@/game/rules/YrOrdinaryHospitalTreatmentPolicy";
import {ScatterTask} from "@/game/gameobject/task/ScatterTask";
import { rules, art, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { findOwnedTargetOrderTick, readOwnedWeaponDamageEvidence } from "@/test/helpers/OwnedWeaponDamageEvidence";
import type { YrAreaArmorProfile } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import { YR_ORDINARY_AREA_ARMOR_POLICY } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import type { MultiEngineerPolicy } from "@/game/rules/MultiEngineerPolicy";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";

// Companion genuine fixture: same authored map/rules as the frozen baseline
// without importing or modifying that test. Exact project cadence and
// selected persistence holds, no original content/native timing claim.
// No unit/trait/position/wallet/time writes.
const mountedYr:YrAreaArmorProfile=Object.freeze({id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge});
const starting=1000;
interface Case {
    label:string; selected:boolean; rate?:string; step?:string; ammo?:number;
    expectEntry?:boolean; healthy?:boolean; hostile?:boolean; desired?:boolean;
    profile?:YrAreaArmorProfile|null; engineer?:MultiEngineerPolicy;
    npatch?:NpatchEdition; phobos?:PhobosEdition; saleRefundPercent?:string;
}
const selected:Case={label:"selected mounted stock YR unlimited hospital uses configured slow infantry treatment",
    selected:true,rate:".25",step:"25",ammo:-1,expectEntry:true,desired:true};
function setup(c:Case) {
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
${c.saleRefundPercent===undefined?"":"RefundPercent="+c.saleRefundPercent+"\n"}${c.rate===undefined?"":"IRepairRate="+c.rate}
${c.step===undefined?"":"IRepairStep="+c.step}
[AudioVisual]
ConditionGreen=1
ConditionYellow=.5
ConditionRed=.25
[DEPOT]
Power=100
Strength=400
Sight=12
[BuildingTypes]
1=CLINIC
[CLINIC]
Cost=500
Strength=400
Armor=wood
Owner=Indigo,Ochre
Sight=10
Hospital=yes
Ammo=${c.ammo??-1}
Powered=yes
Power=-10
CanPassiveAquire=no
[InfantryTypes]
1=FOOTMAN
[FOOTMAN]
Strength=100
Cost=200
TechLevel=1
Owner=Indigo,Ochre
Speed=6
ROT=8
Sight=10
Armor=none
Fearless=no
Fraidycat=no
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
Projectile=HOSPFLASH
Warhead=HOSPWH
[VAN]
Strength=100
Speed=6
ROT=15
Sight=16
Armor=steel
Primary=HOSPPREP
MovementZone=Normal
SpeedType=Track
CanPassiveAquire=no
CanRetaliate=no
[HOSPPREP]
Damage=50
ROF=600
Range=12
Speed=100
Projectile=HOSPFLASH
Warhead=HOSPWH
[HOSPFLASH]
Inviso=yes
AG=yes
[Warheads]
1=HOSPWH
[HOSPWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
CellSpread=0
AffectsOwner=no
AffectsAllies=no
PreventScatter=no
ProneDamage=1
[Clear]
Foot=100%
Track=100%`));
    const ar=art.clone().mergeWith(new IniFile("[CLINIC]\nFoundation=2x2\n[FOOTMAN]\n"));
    const map=new MapFile().fromString(`[Basic]
Name=Authored ordinary manual infantry hospital witness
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
2=${c.hostile?"Amber":"Blue"},CLINIC,256,24,22,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Amber,VAN,256,21,20,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
[Infantry]
0=Blue,FOOTMAN,256,23,18,1,Guard,0,None,0,0,0,0,0`);
    const terrain={getTileImage:()=>({terrainType:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n1=Battle,Hospital,fixture.ini,standard,yes"),()=>cfg);
    expect(modes.getById(1).type).toBe(GameModeType.Battle);
    const opts={gameSpeed:5,gameMode:1,credits:starting,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:false,
        cratesAppear:false,superWeapons:false,humanPlayers:["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i})),aiPlayers:[]};
    const game=GameFactory.create(map as any,terrain,cfg,ar,new IniFile(),new IniFile(),[],71,1,opts as any,modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,
        c.engineer??"legacy",c.npatch??"none",c.phobos??"none",undefined,c.profile===null?undefined:c.profile??mountedYr);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
    const host=game.world.getAllObjects().find(o=>o.name==="CLINIC") as any;
    const foot=blue.getOwnedObjects().find(o=>o.name==="FOOTMAN") as any;
    const prep=amber.getOwnedObjects().find(o=>o.name==="VAN") as any;
    if(!host||!foot||!prep)throw Error("Authored ordinary host/infantry/attacker missing");
    const observe=()=>{const task=foot.unitOrderTrait.getCurrentTask();
        const currentHost=game.world.hasObjectId(host.id)&&game.world.getObjectById(host.id)===host&&!host.isDisposed?host:undefined;
        return {tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),
        serviceHash:game.ordinaryHospitalTreatments.getHashParts(game),serviceHold:game.ordinaryHospitalTreatments.hasPersistenceHold(),
        wallet:[blue.credits,amber.credits],actor:{id:foot.id,hp:foot.healthTrait.getHitPoints(),owner:foot.owner.name,
            spawned:foot.isSpawned,world:game.world.hasObjectId(foot.id),owned:blue.getOwnedObjects(true).includes(foot),
            limbo:!!foot.limboData,containerEntry:foot.limboData?.containerEntry===true,inTransport:foot.limboData?.inTransport===true,
            alive:!foot.isDestroyed&&!foot.isDisposed,cell:foot.isSpawned?[foot.tile.rx,foot.tile.ry]:null,
            suppressed:foot.suppressionTrait?.isSuppressed()??false,stance:foot.stance,zone:foot.zone,
            approach:task instanceof EnterHospitalTask,inside:task instanceof EnterHospitalTask&&task.children.some((t:unknown)=>t instanceof MoveInsideTask)},
        host:{id:host.id,owner:currentHost?.owner?.name??null,disposed:host.isDisposed,present:!!currentHost,ready:currentHost?.buildStatus===BuildStatus.Ready,
            powered:currentHost?.poweredTrait?.isPoweredOn?.()===true,spawned:host.isSpawned,
            ammo:currentHost?.ammoTrait?.ammo??null,healing:currentHost?.hospitalTrait?.unit?.id??null,
            queue:currentHost?.hospitalTrait?.getQueueIds()??[]}};};
    return {game,opts,blue,amber,host,foot,prep,observe};
}
type Setup=ReturnType<typeof setup>;
function actualRun(c:Case=selected){
    const b=setup(c),{game,opts,blue,amber,host,foot,prep,observe}=b;
    const replay=new Replay();replay.gameOpts=opts;replay.gameTimestamp=game.startTimestamp;replay.name="Authored ordinary hospital cadence and persistence";
    const recorder=new ReplayRecorder(game,replay),f=new ActionFactory(),q=new ActionQueue(),ef=new ActionFactory(),eq=new ActionQueue();
    new ActionFactoryReg().register(f,game,blue.name);new ActionFactoryReg().register(ef,game,amber.name);
    const local=new SoloPlayTurnManager(game,blue,q,undefined,recorder),remote=new SoloPlayTurnManager(game,amber,eq,undefined,recorder);
    local.init();remote.init();const api=new ActionsApi(game as any,f,q,blue),enemy=new ActionsApi(game as any,ef,eq,amber);
    const trace:ReturnType<typeof observe>[]=[],damage:any[]=[],fires:any[]=[],enters:any[]=[],heals:any[]=[],finishes:any[]=[],exits:any[]=[],transitionGuards:any[]=[];
    const weapon=prep.primaryWeapon;
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===prep&&e.weapon===weapon)fires.push(game.currentTick);});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===foot){const hit=readOwnedWeaponDamageEvidence(e,prep,foot,weapon,weapon.rules.name);
        if(!hit)throw Error("Wrong actual injury provenance");damage.push({tick:game.currentTick,...hit});}});
    game.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.source===foot&&e.target===host)enters.push(observe());});
    game.events.subscribe(EventType.HealthChange,(e:any)=>{if(e.target===foot&&e.currentHealth>e.prevHealth)
        heals.push({tick:game.currentTick,id:foot.id,hp:foot.healthTrait.getHitPoints(),delta:e.currentHealth-e.prevHealth,
            limbo:!!foot.limboData,spawned:foot.isSpawned,wallet:[blue.credits,amber.credits]});});
    function transitionGuard(phase:string){
        if(!c.desired)return;
        const refusal=(fn:()=>unknown)=>{try{fn();return false;}catch(err){if(!(err instanceof ActiveOrdinaryHospitalSnapshotError))throw err;return true;}};
        transitionGuards.push({phase,tick:game.currentTick,world:refusal(()=>captureWorldState(game)),extension:refusal(()=>captureExtensionState(game))});
    }
    game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(e.gameObject===foot)transitionGuard("actual unspawn before holder binds");});
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(e.gameObject===foot){exits.push(observe());transitionGuard("actual spawn before exit task binds");}});
    game.events.subscribe(EventType.UnitRepairFinish,(e:any)=>{if(e.target===foot&&e.from===host)finishes.push(observe());});
    const step=(manager=local)=>{expect(manager.doGameTurn(game.currentTick*manager.getTurnMillis())).toBe(true);trace.push(observe());};
    const until=(predicate:()=>boolean,label:string,manager=local,max=800)=>{
        for(let i=0;i<max&&!predicate();i++)step(manager);
        if(!predicate())throw Error(label+" "+JSON.stringify({row:observe(),damage,enters,heals,finishes,exits}));
    };
    const wire=(at:number,owner:any,actor:any,target:any,order:OrderType)=>expect(findOwnedTargetOrderTick(replay.actionRecords,
        {playerId:game.getPlayerNumber(owner),minimumTick:at,actorId:actor.id,targetId:target.id,
            selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order})).toBeDefined();
    function prepareAndOccupy(){
        until(()=>host.buildStatus===BuildStatus.Ready&&host.poweredTrait?.isPoweredOn()===true&&
            foot.moveTrait.isIdle()&&foot.unitOrderTrait.isIdle(),"Ordinary natural readiness missing");
        expect(foot.healthTrait.getHitPoints()).toBe(100);expect(blue.credits).toBe(starting);expect(amber.credits).toBe(starting);
        const attack=new AttackOrder(game).set(prep,game.createTarget(foot,foot.tile));expect(attack.isValid()&&attack.isAllowed()).toBe(true);
        const at=game.currentTick;enemy.orderUnits([prep.id],OrderType.Attack,foot.id);
        until(()=>damage.length===1,"Ordinary real hostile injury missing",remote);
        wire(at,amber,prep,foot,OrderType.Attack);expect(damage[0]).toMatchObject({hpBefore:100,hpAfter:50,hpLost:50});expect(fires).toHaveLength(1);
        expect(foot.suppressionTrait.isSuppressed()).toBe(true);
        const stopAt=game.currentTick;enemy.orderUnits([prep.id],OrderType.Stop);step(remote);
        const stop=replay.actionRecords.filter(a=>a.tick>=stopAt&&a.playerId===game.getPlayerNumber(amber)&&a.actionType===ActionType.OrderUnits);
        expect(stop).toHaveLength(1);expect([...stop[0].data]).toEqual([OrderType.Stop,0]);
        const selection=replay.actionRecords.find(a=>a.tick===stop[0].tick&&a.playerId===game.getPlayerNumber(amber)&&a.actionType===ActionType.SelectUnits);
        expect(selection?.data.length).toBe(4);const data=selection!.data;
        expect(new DataView(data.buffer,data.byteOffset,data.byteLength).getUint32(0,true)).toBe(prep.id);
        until(()=>!foot.suppressionTrait.isSuppressed()&&foot.unitOrderTrait.isIdle()&&foot.moveTrait.isIdle()&&
            prep.unitOrderTrait.isIdle()&&prep.moveTrait.isIdle(),"Ordinary Stop and prone expiry missing",local,100);
        expect(foot.healthTrait.getHitPoints()).toBe(50);
        const order=new OccupyOrder(game).set(foot,game.createTarget(host,host.tile));expect(order.isValid()&&order.isAllowed()).toBe(true);
        const occupiedAt=game.currentTick;api.orderUnits([foot.id],OrderType.Occupy,host.id);
        until(()=>foot.unitOrderTrait.getCurrentTask() instanceof EnterHospitalTask&&host.hospitalTrait.healQueue.includes(foot)&&foot.isSpawned,
            "Actual selected ordinary pending hospital approach missing");
        wire(occupiedAt,blue,foot,host,OrderType.Occupy);
    }
    const disposed=()=>{remote.dispose();local.dispose();game.dispose();};
    return {...b,trace,damage,fires,enters,heals,finishes,exits,transitionGuards,replay,local,api,step,until,prepareAndOccupy,disposed};
}
function copyReplay(replay:Replay,tick:number,worldState?:unknown,extensionState?:unknown):Replay{
    const r=new Replay();
    Object.assign(r,{gameTimestamp:replay.gameTimestamp,gameOpts:replay.gameOpts,name:replay.name,
        actionRecords:replay.actionRecords.filter(a=>a.tick<tick).map(a=>({...a})),
        hashCheckpoints:replay.hashCheckpoints.filter(cp=>cp.tick<=tick).map(cp=>({...cp})),
        ...(worldState!==undefined?{worldState}:{}),...(extensionState!==undefined?{extensionState}:{})});
    r.finish(tick);const decoded=new Replay();decoded.unserialize(r.serialize());
    expect(decoded.worldState===undefined).toBe(worldState===undefined);
    expect(decoded.extensionState===undefined).toBe(extensionState===undefined);return decoded;
}
function restoreWorld(b:Setup,state:unknown){
    restoreWorldState(b.game,state,{strict:true,createObject:(type,name)=>b.game.createObject(type,name),
        spawnObject:(o,t)=>b.game.restoreSpawnedObject(o,t),unspawnObject:o=>b.game.restoreUnspawnedObject(o)});
}
function restoreExt(b:Setup,state:unknown){
    restoreExtensionState(b.game,state,{strict:true,superWeaponWorld:b.game});
}
// Snapshot state at an actual old unmarked hospital frontier. This is not an
// authorized cross-build save, and it is NOT restored into a fresh unrelated
// world. Offer the real incomplete envelopes only after current history has
// independently reconstructed the exact selected pending/active service.
function actualLegacyEnvelopes(){
    const old=actualRun({...selected,profile:null,selected:false,desired:false});
    try{
        const snapshot=()=>({tick:old.game.currentTick,
            world:JSON.parse(JSON.stringify(captureWorldState(old.game))) as ReturnType<typeof captureWorldState>,
            extension:JSON.parse(JSON.stringify(captureExtensionState(old.game))) as ReturnType<typeof captureExtensionState>});
        old.prepareAndOccupy();
        const pending=snapshot();
        old.until(()=>old.enters.length===1,"Actual legacy container entry missing");
        const active=snapshot();
        const row=active.world.limboObjects.find(a=>a.id===old.foot.id);
        expect(row?.limbo).toEqual({selected:false,inTransport:false});
        expect(active.world.objects.find(h=>h.id===old.host.id)?.traits.some(t=>t.key==="HospitalTrait")).toBe(false);
        expect(old.foot.limboData.containerEntry).toBe(true);expect(old.host.hospitalTrait.unit).toBe(old.foot);
        expect(old.game.ordinaryHospitalTreatments.getHashParts(old.game)).toEqual([]);
        return {pending,active};
    }finally{old.disposed();}
}
function liveGuard(b:Setup,legacy:{world:unknown;extension:unknown}){
    const before=b.observe(),runtime=b.game.ordinaryHospitalTreatments,h=runtime.getHashParts(b.game);
    expect(h).toHaveLength(1);expect(runtime.hasPersistenceHold()).toBe(true);
    expect(()=>captureWorldState(b.game)).toThrow(ActiveOrdinaryHospitalSnapshotError);
    expect(()=>captureExtensionState(b.game)).toThrow(ActiveOrdinaryHospitalSnapshotError);
    expect(()=>restoreWorld(b,legacy.world)).toThrow(ActiveOrdinaryHospitalSnapshotError);
    expect(()=>restoreExt(b,legacy.extension)).toThrow(ActiveOrdinaryHospitalSnapshotError);
    expect(b.observe()).toEqual(before);expect(runtime.getHashParts(b.game)).toEqual(h);
}
function catchup(r:Replay,mode:"solo"|"viewer",offeredGuard=false,configuration:Case=selected){
    const b=setup(configuration),{game,blue,observe}=b,f=new ActionFactory();
    new ActionFactoryReg().register(f,game,blue.name);
    let worldCalls=0,extensionCalls=0;
    const world=(state:unknown)=>{worldCalls++;restoreWorld(b,state);};
    const ext=(state:unknown)=>{extensionCalls++;restoreExt(b,state);};
    const manager=mode==="solo"?new SoloPlayTurnManager(game,blue,new ActionQueue(),undefined,undefined,{
        records:r.actionRecords,hashCheckpoints:r.hashCheckpoints,untilTick:r.finishedTick,actionFactory:f,
        worldState:r.worldState,extensionState:r.extensionState,restoreWorldState:world,restoreExtensionState:ext,
    }):new ReplayTurnManager(game,r,f,undefined,ext,world);
    manager.init();
    const traces:ReturnType<typeof observe>[]=[],tick=()=>manager.doGameTurn(game.currentTick*manager.getTurnMillis());
    try{
        if(offeredGuard){
            // Solo applies offered envelopes when the final catch-up tick
            // finishes; viewer on its terminal step. Neither custom restorer
            // may be called. The test uses actual legacy snapshots, not
            // fabricated state, and compares independently replayed state.
            if(mode==="solo"){
                while(game.currentTick<r.finishedTick-1){expect(tick()).toBe(true);traces.push(observe());}
                expect(()=>tick()).toThrow(ActiveOrdinaryHospitalSnapshotError);
            }else{
                while(game.currentTick<r.finishedTick){expect(tick()).toBe(true);traces.push(observe());}
                const before=observe();expect(()=>tick()).toThrow(ActiveOrdinaryHospitalSnapshotError);expect(observe()).toEqual(before);
            }
            expect(manager.getErrorState()).toBe(true);
        }else{
            while(game.currentTick<r.finishedTick){expect(tick()).toBe(true);traces.push(observe());}
            if(manager instanceof ReplayTurnManager){expect(tick()).toBe(false);expect(manager.isFinished()).toBe(true);}
            else expect(manager.isResuming()).toBe(false);
        }
        return {...b,traces,manager,tick,worldCalls,extensionCalls,dispose(){manager.dispose();game.dispose();}};
    }catch(error){manager.dispose();game.dispose();throw error;}
}
type ActualRun=ReturnType<typeof actualRun>;

/** Issue exactly one ordinary player action, never call unspawn/dispose or
 * assign HP, queue, task, bank, unit position or tick in the harness. */
function sellReadyHost(b:ActualRun):number{
    const {game,host,blue,amber}=b;
    expect(host.owner).toBe(blue);expect(host.isSpawned).toBe(true);
    expect(game.world.getObjectById(host.id)).toBe(host);
    expect(host.buildStatus).toBe(BuildStatus.Ready);expect(!!host.rules.unsellable).toBe(false);
    expect(host.warpedOutTrait.isActive()).toBe(false);
    expect(game.sellTrait.computeRefundValue(host)).toBe(250);
    const at=game.currentTick,before=[blue.credits,amber.credits],packed:number[]=[],unspawn:number[]=[],sold:number[]=[];
    game.events.subscribe(EventType.BuildStatusChange,(e:any)=>{if(e.target===host&&e.status===BuildStatus.BuildDown)packed.push(game.currentTick);});
    game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(e.gameObject===host)unspawn.push(game.currentTick);});
    game.events.subscribe(EventType.ObjectSell,(e:any)=>{if(e.target===host)sold.push(game.currentTick);});
    b.api.sellObject(host.id);b.step();
    const wires=b.replay.actionRecords.filter(a=>a.tick>=at&&a.actionType===ActionType.SellObject);
    expect(wires).toHaveLength(1);
    expect(wires[0]).toMatchObject({tick:at,playerId:game.getPlayerNumber(blue)});
    const bytes=wires[0].data;expect(bytes.byteLength).toBe(4);
    expect(new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0,true)).toBe(host.id);
    expect(packed).toEqual([at]);expect(unspawn).toEqual([at]);expect(sold).toEqual([at]);
    expect(host.isDisposed).toBe(true);expect(host.isDestroyed).toBe(false);
    expect(game.world.hasObjectId(host.id)).toBe(false);expect(blue.getOwnedObjects(true).includes(host)).toBe(false);
    expect([blue.credits,amber.credits]).toEqual([before[0]+250,before[1]]);
    return at;
}

/** Actual old unmarked envelopes at the same PROJECT frontier. If the tape
 * sells the host, replay the same normal action at the same prior turn. A
 * legacy actor's HP/egress can legitimately differ; never manufacture a
 * raw incoming orphan or transplant a native frame into project time. */
function legacyAt(configuration:Case,frontier:number,saleTick?:number){
    const b=actualRun({...configuration,profile:null,selected:false,desired:false});
    try{
        b.prepareAndOccupy();
        if(saleTick!==undefined){
            b.until(()=>b.game.currentTick===saleTick,"Legacy sale turn not naturally reached");
            expect(sellReadyHost(b)).toBe(saleTick);
        }
        b.until(()=>b.game.currentTick===frontier,"Legacy offered-envelope frontier not naturally reached");
        const world=captureWorldState(b.game),extension=captureExtensionState(b.game);
        expect(world.tick).toBe(frontier);
        expect(b.game.ordinaryHospitalTreatments.hasPersistenceHold()).toBe(false);
        expect(b.game.ordinaryHospitalTreatments.getHashParts(b.game)).toEqual([]);
        return {world,extension};
    }finally{b.disposed();}
}
/** Reconstruct the real selected phase in each manager before it sees an
 * offered envelope, including independent World-only and Extension-only
 * cases. Failed intake may perform the actual final gameplay step in Solo;
 * the resulting state must equal the ordinary live frontier byte for byte.
 * Neither custom restorer can run. No-envelope history remains playable. */
function assertFrontier(b:ActualRun,configuration:Case,offer:{world:unknown;extension:unknown}){
    const frontier=b.observe();expect(frontier.serviceHash).toHaveLength(1);expect(frontier.serviceHold).toBe(true);
    const t=b.game.currentTick;
    for(const mode of ["solo","viewer"] as const){
        for(const [w,e] of [[offer.world,offer.extension],[offer.world,undefined],[undefined,offer.extension]]){
            const c=catchup(copyReplay(b.replay,t,w,e),mode,true,configuration);
            try{expect(c.observe()).toEqual(frontier);expect(c.worldCalls).toBe(0);expect(c.extensionCalls).toBe(0);}
            finally{c.dispose();}
        }
        const c=catchup(copyReplay(b.replay,t),mode,false,configuration);
        try{expect(c.observe()).toEqual(frontier);expect(c.worldCalls).toBe(0);expect(c.extensionCalls).toBe(0);}
        finally{c.dispose();}
    }
}
test("qualified actual ordinary hospital cadence, held-state fail-closed envelopes and action-only/settled continuation",()=>{
    const legacy=actualLegacyEnvelopes(),b=actualRun(),{game,host,foot,blue,amber}=b;
    try{
        expect(game.rules.yrOrdinaryHospitalTreatmentPolicy).toBe(YR_ORDINARY_HOSPITAL_TREATMENT_POLICY);
        expect(game.ordinaryHospitalTreatments.getHashParts(game)).toEqual([]);
        b.prepareAndOccupy();expect(game.currentTick).toBe(legacy.pending.tick);
        const pending=b.observe(),pendingHash=game.ordinaryHospitalTreatments.getHashParts(game);liveGuard(b,legacy.pending);
        assertFrontier(b,selected,legacy.pending);
        b.until(()=>b.enters.length===1,"Actual selected entry missing");
        const at=b.enters[0].tick,active=b.observe(),activeHash=game.ordinaryHospitalTreatments.getHashParts(game);
        expect(game.currentTick).toBe(legacy.active.tick);expect(activeHash).not.toEqual(pendingHash);
        expect(active.actor).toMatchObject({id:foot.id,hp:50,owned:true,limbo:true,spawned:false,world:false,containerEntry:true});
        expect(active.host).toMatchObject({id:host.id,healing:foot.id,queue:[foot.id],powered:true,ammo:null});
        liveGuard(b,legacy.active);
        const activeRecordOnly=copyReplay(b.replay,game.currentTick);
        assertFrontier(b,selected,legacy.active);
        b.until(()=>game.currentTick===at+225,"Natural first project cadence boundary missing");
        expect(b.heals).toHaveLength(0);expect(foot.healthTrait.getHitPoints()).toBe(50);expect(foot.isSpawned).toBe(false);
        b.step();
        expect(b.heals).toEqual([{tick:at+225,id:foot.id,hp:75,delta:25,limbo:true,spawned:false,wallet:[1000,1000]}]);
        expect(b.finishes).toHaveLength(0);expect(b.exits).toHaveLength(0);expect(foot.limboData.containerEntry).toBe(true);
        expect(game.ordinaryHospitalTreatments.getHashParts(game)).not.toEqual(activeHash);
        liveGuard(b,legacy.active);
        b.until(()=>game.currentTick===at+450,"Natural second project cadence boundary missing");
        expect(foot.healthTrait.getHitPoints()).toBe(75);expect(b.heals).toHaveLength(1);expect(foot.isSpawned).toBe(false);
        b.step();
        expect(b.heals).toEqual([
            {tick:at+225,id:foot.id,hp:75,delta:25,limbo:true,spawned:false,wallet:[1000,1000]},
            {tick:at+450,id:foot.id,hp:100,delta:25,limbo:true,spawned:false,wallet:[1000,1000]}]);
        expect(b.finishes).toHaveLength(1);expect(b.exits).toHaveLength(1);expect(b.finishes[0].tick).toBe(at+450);
        expect(b.exits[0].tick).toBe(at+450);expect(game.world.getObjectById(foot.id)).toBe(foot);
        expect(b.transitionGuards).toEqual([
            {phase:"actual unspawn before holder binds",tick:at,world:true,extension:true},
            {phase:"actual spawn before exit task binds",tick:at+450,world:true,extension:true}]);
        expect(foot.isSpawned).toBe(true);expect(foot.limboData).toBeUndefined();expect(foot.owner).toBe(blue);
        expect(foot.unitOrderTrait.getTasks().some((task:unknown)=>task instanceof ScatterTask)).toBe(true);
        const oldAtEgress=legacyAt(selected,game.currentTick);
        liveGuard(b,oldAtEgress); // exact existing outgoing task, not arbitrary ScatterTask membership
        assertFrontier(b,selected,oldAtEgress);
        b.until(()=>foot.moveTrait.isIdle()&&foot.unitOrderTrait.isIdle(),"Natural selected egress settle missing");
        expect(game.ordinaryHospitalTreatments.hasPersistenceHold()).toBe(false);expect(game.ordinaryHospitalTreatments.getHashParts(game)).toEqual([]);
        const settled=b.observe(),world=captureWorldState(game),extension=captureExtensionState(game);
        expect([blue.credits,amber.credits]).toEqual([1000,1000]);
        expect(b.damage).toHaveLength(1);expect(b.fires).toHaveLength(1);expect(game.map.isWithinBounds(foot.tile)).toBe(true);
        const saved=copyReplay(b.replay,game.currentTick,world,extension);
        expect(saved.worldState).toBeDefined();expect(saved.extensionState).toBeDefined();
        for(const mode of ["solo","viewer"] as const){
            const c=catchup(saved,mode);
            try{expect(c.observe()).toEqual(settled);expect(c.worldCalls).toBe(1);expect(c.extensionCalls).toBe(1);
                expect(captureWorldState(c.game)).toEqual(world);expect(captureExtensionState(c.game)).toEqual(extension);}
            finally{c.dispose();}
        }
        const resumed=catchup(activeRecordOnly,"solo");
        try{
            expect(resumed.observe()).toEqual(active);const frontier=active.tick;
            for(const row of b.trace.filter(t=>t.tick>frontier)){
                expect(resumed.tick()).toBe(true);expect(resumed.observe()).toEqual(row);
            }
            expect(resumed.observe()).toEqual(settled);
            expect(captureWorldState(resumed.game)).toEqual(world);expect(captureExtensionState(resumed.game)).toEqual(extension);
        }finally{resumed.dispose();}
        if(process.env.RA2_HOSPITAL_BASELINE_TRACE==="yes")console.log("Actual selected hospital cadence and strict envelope observation",
            JSON.stringify({pending,active,first:b.heals[0],second:b.heals[1],finish:b.finishes[0],settled,pendingHash,activeHash,
                legacyPendingTick:legacy.pending.tick,legacyActiveTick:legacy.active.tick,transitionGuards:b.transitionGuards,selectedFirstPulseOffset:b.heals[0].tick-at,
                selectedLastPulseOffset:b.heals[1].tick-at}));
    }finally{b.disposed();}
},60_000);

test("positive non-dividing infantry repair step holds the ordinary legacy treatment",()=>{
    const b=actualRun({...selected,label:"genuine positive nondividing step",step:"30",desired:false});
    try{
        expect(b.game.rules.yrOrdinaryHospitalTreatmentPolicy).toBe(YR_ORDINARY_HOSPITAL_TREATMENT_POLICY);
        b.prepareAndOccupy();
        expect(b.game.ordinaryHospitalTreatments.hasPersistenceHold()).toBe(false);
        expect(b.game.ordinaryHospitalTreatments.getHashParts(b.game)).toEqual([]);
        b.until(()=>b.enters.length===1,"Actual nondividing held ordinary hospital entry missing");
        const at=b.enters[0].tick;
        expect(b.game.ordinaryHospitalTreatments.hasPersistenceHold()).toBe(false);
        expect(b.game.ordinaryHospitalTreatments.getHashParts(b.game)).toEqual([]);
        expect(captureWorldState(b.game).limboObjects.find(o=>o.id===b.foot.id)?.limbo).toEqual({selected:false,inTransport:false});
        b.until(()=>b.finishes.length===1,"Actual held legacy completion missing");
        expect(b.heals).toEqual([{tick:at+75,id:b.foot.id,hp:100,delta:50,limbo:true,spawned:false,wallet:[1000,1000]}]);
        expect(b.finishes[0].tick).toBe(at+75);expect(b.exits[0].tick).toBe(at+75);
        expect(b.game.ordinaryHospitalTreatments.hasPersistenceHold()).toBe(false);
        b.until(()=>b.foot.moveTrait.isIdle()&&b.foot.unitOrderTrait.isIdle(),"Real held egress did not settle");
        expect(b.foot.healthTrait.getHitPoints()).toBe(100);expect(b.foot.isSpawned).toBe(true);
        expect([b.blue.credits,b.amber.credits]).toEqual([1000,1000]);
    }finally{b.disposed();}
},60_000);

test("real ordinary player Stop retires the exact selected pending hospital task without a persistent hold",()=>{
    const b=actualRun();try{
        b.prepareAndOccupy();expect(b.game.ordinaryHospitalTreatments.hasPersistenceHold()).toBe(true);
        const at=b.game.currentTick;b.api.orderUnits([b.foot.id],OrderType.Stop);b.step();
        const rows=b.replay.actionRecords.filter(r=>r.tick>=at&&r.playerId===b.game.getPlayerNumber(b.blue)&&r.actionType===ActionType.OrderUnits);
        expect(rows).toHaveLength(1);expect([...rows[0].data]).toEqual([OrderType.Stop,0]);
        const selection=b.replay.actionRecords.find(r=>r.tick===rows[0].tick&&r.playerId===b.game.getPlayerNumber(b.blue)&&r.actionType===ActionType.SelectUnits);
        expect(selection?.data.length).toBe(4);const bytes=selection!.data;
        expect(new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength).getUint32(0,true)).toBe(b.foot.id);
        b.until(()=>b.foot.unitOrderTrait.isIdle()&&b.foot.moveTrait.isIdle()&&b.host.hospitalTrait.healQueue.length===0,
            "Actual ordinary approach cancellation did not settle");
        expect(b.enters).toHaveLength(0);expect(b.heals).toHaveLength(0);expect(b.finishes).toHaveLength(0);
        expect(b.foot.healthTrait.getHitPoints()).toBe(50);expect(b.foot.isSpawned).toBe(true);
        expect(b.game.ordinaryHospitalTreatments.hasPersistenceHold()).toBe(false);expect(b.game.ordinaryHospitalTreatments.getHashParts(b.game)).toEqual([]);
        expect(captureWorldState(b.game).objects.find(o=>o.id===b.foot.id)?.spawned).toBe(true);
        expect(captureExtensionState(b.game)).toBeDefined();
        expect([b.blue.credits,b.amber.credits]).toEqual([1000,1000]);
    }finally{b.disposed();}
},60_000);

const saleCase:Case={...selected,saleRefundPercent:".5"};
test("ordinary sale while the patient is held keeps exact known limbo provenance and rejects both envelope types without reviving the host",()=>{
    const b=actualRun(saleCase),{game,foot,host}=b;
    try{
        b.prepareAndOccupy();b.until(()=>b.enters.length===1,"Actual selected held entry missing");
        const entry=b.enters[0].tick,held=b.observe();
        expect(held.actor).toMatchObject({hp:50,limbo:true,containerEntry:true,owned:true,alive:true});
        expect(held.host).toMatchObject({id:host.id,healing:foot.id,queue:[foot.id]});
        expect(held.serviceHash).toHaveLength(1);
        const sale=sellReadyHost(b),after=b.observe(),offer=legacyAt(saleCase,game.currentTick,sale);
        expect(after.actor).toMatchObject({id:foot.id,hp:50,limbo:true,containerEntry:true,owned:true,alive:true,world:false});
        expect(after.host).toMatchObject({disposed:true,present:false,spawned:false,healing:null,queue:[]});
        expect(after.wallet).toEqual([1250,1000]);expect(after.serviceHash).not.toEqual(held.serviceHash);
        expect(offer.world.objects.some(o=>o.id===host.id)).toBe(false);
        expect(offer.world.limboObjects.find(o=>o.id===foot.id)?.limbo).toEqual({selected:false,inTransport:false});
        liveGuard(b,offer);assertFrontier(b,saleCase,offer);
        b.until(()=>game.currentTick===entry+226,"Unresolved actor did not reach original scheduled service boundary");
        const unresolved=b.observe();
        expect(unresolved.actor).toEqual(after.actor);expect(unresolved.host).toEqual(after.host);
        expect(unresolved.wallet).toEqual(after.wallet);expect(unresolved.serviceHash).toEqual(after.serviceHash);
        expect(b.heals).toHaveLength(0);expect(b.exits).toHaveLength(0);expect(b.finishes).toHaveLength(0);
        liveGuard(b,legacyAt(saleCase,game.currentTick,sale));
    }finally{b.disposed();}
},60_000);
test("ordinary host sale cannot drop the exact active outgoing task guard; natural exit retirement re-enables a settled save",()=>{
    const b=actualRun(saleCase),{game,foot}=b;
    try{
        b.prepareAndOccupy();b.until(()=>b.finishes.length===1,"Normal final healing and exit missing");
        const entry=b.enters[0].tick;expect(b.heals.map(({tick,hp})=>[tick,hp])).toEqual([[entry+225,75],[entry+450,100]]);
        expect(b.exits).toHaveLength(1);const outgoing=foot.unitOrderTrait.getTasks().filter((t:unknown)=>t instanceof ScatterTask);
        expect(outgoing).toHaveLength(1);expect(b.observe().serviceHold).toBe(true);
        const sale=sellReadyHost(b);
        // This is required actual legal overlap, NOT a retained reference
        // alone or a later unrelated task of the same class.
        expect(foot.unitOrderTrait.getTasks().includes(outgoing[0])).toBe(true);
        const after=b.observe();expect(after.actor).toMatchObject({hp:100,spawned:true,world:true,alive:true,limbo:false});
        expect(after.host).toMatchObject({disposed:true,present:false});expect(after.wallet).toEqual([1250,1000]);
        const offer=legacyAt(saleCase,game.currentTick,sale);
        liveGuard(b,offer);assertFrontier(b,saleCase,offer);
        b.until(()=>!foot.unitOrderTrait.getTasks().includes(outgoing[0])&&foot.unitOrderTrait.isIdle()&&foot.moveTrait.isIdle(),
            "The exact post-sale outgoing task did not naturally retire");
        const settled=b.observe();expect(settled.serviceHash).toEqual([]);expect(settled.serviceHold).toBe(false);
        const w=captureWorldState(game),e=captureExtensionState(game),r=copyReplay(b.replay,game.currentTick,w,e);
        for(const mode of ["solo","viewer"] as const){
            const c=catchup(r,mode,false,saleCase);
            try{expect(c.worldCalls).toBe(1);expect(c.extensionCalls).toBe(1);expect(c.observe()).toEqual(settled);
                expect(captureWorldState(c.game)).toEqual(w);expect(captureExtensionState(c.game)).toEqual(e);}
            finally{c.dispose();}
        }
    }finally{b.disposed();}
},60_000);
