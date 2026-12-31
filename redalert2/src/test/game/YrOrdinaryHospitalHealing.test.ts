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
import { captureWorldState } from "@/game/state/WorldStateSnapshot";
import {ActiveOrdinaryHospitalSnapshotError} from "@/game/state/YrOrdinaryHospitalPreflight";
import { rules, art, solidOverlayPack } from "@/test/helpers/AuthoredRelayContent";
import { findOwnedTargetOrderTick, readOwnedWeaponDamageEvidence } from "@/test/helpers/OwnedWeaponDamageEvidence";
import type { YrAreaArmorProfile } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import { YR_ORDINARY_AREA_ARMOR_POLICY } from "@/game/rules/YrOrdinaryAreaArmorPolicy";
import type { MultiEngineerPolicy } from "@/game/rules/MultiEngineerPolicy";
import type { NpatchEdition } from "@/extensions/npatch/Edition";
import type { PhobosEdition } from "@/extensions/phobos/MissionVariables";

// Authored baseline gameplay witness. Only the selected capture expectation
// below changes after the fix; no unit/trait/position/wallet/time writes.
// Desired witness: configured slow free treatment cannot already be complete
// at the old 75-tick universal full-heal boundary.
const mountedYr:YrAreaArmorProfile=Object.freeze({id:"yr",engine:EngineType.YurisRevenge,activeEngine:EngineType.YurisRevenge});
const starting=1000;
interface Case {
    label:string; selected:boolean; rate?:string; step?:string; ammo?:number;
    expectEntry?:boolean; healthy?:boolean; hostile?:boolean; desired?:boolean;
    profile?:YrAreaArmorProfile|null; engineer?:MultiEngineerPolicy;
    npatch?:NpatchEdition; phobos?:PhobosEdition;
}
const selected:Case={label:"selected mounted stock YR unlimited hospital uses configured slow infantry treatment",
    selected:true,rate:".25",step:"25",ammo:-1,expectEntry:true,desired:true};
function setup(c:Case) {
    const cfg=rules.clone().mergeWith(new IniFile(`[General]
${c.rate===undefined?"":"IRepairRate="+c.rate}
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
    const observe=()=>{const task=foot.unitOrderTrait.getCurrentTask();return {tick:game.currentTick,hash:game.getHash(),rng:game.prng.getHash(),
        wallet:[blue.credits,amber.credits],actor:{id:foot.id,hp:foot.healthTrait.getHitPoints(),owner:foot.owner.name,
            spawned:foot.isSpawned,world:game.world.hasObjectId(foot.id),owned:blue.getOwnedObjects(true).includes(foot),
            limbo:!!foot.limboData,containerEntry:foot.limboData?.containerEntry===true,inTransport:foot.limboData?.inTransport===true,
            alive:!foot.isDestroyed&&!foot.isDisposed,cell:foot.isSpawned?[foot.tile.rx,foot.tile.ry]:null,
            suppressed:foot.suppressionTrait?.isSuppressed()??false,stance:foot.stance,zone:foot.zone,
            approach:task instanceof EnterHospitalTask,inside:task instanceof EnterHospitalTask&&task.children.some((t:unknown)=>t instanceof MoveInsideTask)},
        host:{id:host.id,owner:host.owner.name,ready:host.buildStatus===BuildStatus.Ready,
            powered:host.poweredTrait?.isPoweredOn?.()===true,spawned:host.isSpawned,
            ammo:host.ammoTrait?.ammo??null,healing:host.hospitalTrait.unit?.id??null,
            queue:host.hospitalTrait.healQueue.map((u:any)=>u.id)}};};
    return {game,opts,blue,amber,host,foot,prep,observe};
}
function actual(c:Case){
    const {game,opts,blue,amber,host,foot,prep,observe}=setup(c);
    const replay=new Replay();replay.gameOpts=opts;replay.gameTimestamp=game.startTimestamp;replay.name="Authored ordinary manual infantry hospital";
    const recorder=new ReplayRecorder(game,replay),f=new ActionFactory(),q=new ActionQueue(),ef=new ActionFactory(),eq=new ActionQueue();
    new ActionFactoryReg().register(f,game,blue.name);new ActionFactoryReg().register(ef,game,amber.name);
    const local=new SoloPlayTurnManager(game,blue,q,undefined,recorder),remote=new SoloPlayTurnManager(game,amber,eq,undefined,recorder);
    local.init();remote.init();
    const api=new ActionsApi(game as any,f,q,blue),enemy=new ActionsApi(game as any,ef,eq,amber);
    const trace:ReturnType<typeof observe>[]=[],damage:any[]=[],fires:any[]=[],health:any[]=[],entries:any[]=[],finishes:any[]=[],exits:any[]=[],unspawns:any[]=[];
    const weapon=prep.primaryWeapon;
    game.events.subscribe(EventType.WeaponFire,(e:any)=>{if(e.gameObject===prep&&e.weapon===weapon)fires.push({tick:game.currentTick,weapon:e.weapon.rules.name});});
    game.events.subscribe(EventType.InflictDamage,(e:any)=>{if(e.target===foot){const hit=readOwnedWeaponDamageEvidence(e,prep,foot,weapon,weapon.rules.name);
        if(!hit)throw Error("Wrong actual ordinary infantry damage provenance");
        damage.push({tick:game.currentTick,...hit});}});
    game.events.subscribe(EventType.HealthChange,(e:any)=>{if(e.target===foot)health.push({tick:game.currentTick,
        id:foot.id,previous:e.prevHealth,hp:foot.healthTrait.getHitPoints(),current:e.currentHealth,
        limbo:!!foot.limboData,spawned:foot.isSpawned,wallet:[blue.credits,amber.credits]});});
    game.events.subscribe(EventType.EnterObject,(e:any)=>{if(e.source===foot){if(e.target!==host)throw Error("Wrong actual container");
        entries.push(observe());}});
    game.events.subscribe(EventType.UnitRepairFinish,(e:any)=>{if(e.target===foot){if(e.from!==host)throw Error("Wrong actual treatment source");
        finishes.push(observe());}});
    game.events.subscribe(EventType.ObjectSpawn,(e:any)=>{if(e.gameObject===foot)exits.push(observe());});
    game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>{if(e.gameObject===foot)unspawns.push(observe());});
    function step(manager=local){expect(manager.doGameTurn(game.currentTick*manager.getTurnMillis())).toBe(true);trace.push(observe());}
    function until(p:()=>boolean,label:string,manager=local,max=600){for(let i=0;i<max&&!p();i++)step(manager);
        if(!p())throw Error(label+" "+JSON.stringify({state:observe(),damage,fires,entries,finishes,health,unspawns,exits}));}
    function wire(at:number,actor:any,target:any,order:OrderType,owner=blue){
        const t=findOwnedTargetOrderTick(replay.actionRecords,{playerId:game.getPlayerNumber(owner),minimumTick:at,actorId:actor.id,targetId:target.id,
            selectionAction:ActionType.SelectUnits,orderAction:ActionType.OrderUnits,order});expect(t).toBeDefined();return t!;}
    try{
        expect(game.rules.yrOrdinaryAreaArmorPolicy).toBe(c.selected?YR_ORDINARY_AREA_ARMOR_POLICY:"legacy");
        expect(blue.isAi).toBe(false);expect(amber.isAi).toBe(false);
        expect(game.alliances.areAllied(blue,amber)).toBe(false);
        expect(host.owner).toBe(c.hostile?amber:blue);expect(host.rules.hospital).toBe(true);
        expect(host.rules.unitRepair).toBe(false);expect(host.rules.unitReload).toBe(false);
        expect(host.rules.ammo).toBe(c.ammo??-1);
        expect(host.ammoTrait?.ammo??null).toBe((c.ammo??-1)<0?null:c.ammo);
        expect(game.rules.getIni().getSection("AudioVisual")?.getNumber("ConditionGreen")).toBe(1);
        // Parsed rule evidence only; no private clock writes.
        const parsedRepair=game.rules.general.repair as any;
        expect(parsedRepair.iRepairRate).toBe(c.rate===undefined?0:Number(c.rate));
        expect(parsedRepair.iRepairStep).toBe(c.step===undefined?0:Number(c.step));
        expect(foot.owner).toBe(blue);expect(foot.isInfantry()).toBe(true);expect(foot.rules.engineer).toBe(false);
        expect(foot.rules.locomotor).toBe(LocomotorType.Infantry);expect(foot.rules.movementZone).toBe(MovementZone.Infantry);
        expect(foot.zone).toBe(ZoneType.Ground);expect(foot.veteranLevel).toBe(VeteranLevel.None);
        expect(foot.healthTrait.getHitPoints()).toBe(100);expect(foot.healthTrait.getMaxHitPoints()).toBe(100);
        expect(foot.limboData).toBeUndefined();
        // Let ordinary preplaced construction and any initial orders settle.
        until(()=>host.buildStatus===BuildStatus.Ready&&host.poweredTrait?.isPoweredOn?.()===true&&
            foot.unitOrderTrait.isIdle()&&foot.moveTrait.isIdle(),"Real ordinary hospital readiness/power/infantry idle missing");
        const readyAt=game.currentTick;
        expect(observe().wallet).toEqual([starting,starting]);expect(damage).toHaveLength(0);expect(fires).toHaveLength(0);
        expect(observe().host).toMatchObject({healing:null,queue:[]});
        if(!c.healthy){
            const attack=new AttackOrder(game).set(prep,game.createTarget(foot,foot.tile));
            expect(attack.isValid()&&attack.isAllowed()).toBe(true);
            const attackAt=game.currentTick;enemy.orderUnits([prep.id],OrderType.Attack,foot.id);
            until(()=>damage.length===1,"Actual attributed hostile injury missing",remote);
            const attackWire=wire(attackAt,prep,foot,OrderType.Attack,amber);
            expect(attackWire).toBeGreaterThanOrEqual(attackAt);expect(damage[0]).toMatchObject({hpBefore:100,hpAfter:50,hpLost:50});
            expect(fires).toHaveLength(1);expect(foot.healthTrait.getHitPoints()).toBe(50);
            // Ordinary non-fraidycat ground infantry receives the real prone
            // suppression response. No test may clear it directly.
            expect(foot.suppressionTrait?.isSuppressed()).toBe(true);expect(foot.stance).toBe(StanceType.Prone);
            const stopAt=game.currentTick;enemy.orderUnits([prep.id],OrderType.Stop);step(remote);
            const stops=replay.actionRecords.filter(a=>a.tick>=stopAt&&a.playerId===game.getPlayerNumber(amber)&&a.actionType===ActionType.OrderUnits);
            expect(stops).toHaveLength(1);expect([...stops[0].data]).toEqual([OrderType.Stop,0]);
            const stopSelection=replay.actionRecords.find(a=>a.tick===stops[0].tick&&a.playerId===game.getPlayerNumber(amber)&&a.actionType===ActionType.SelectUnits);
            expect(stopSelection?.data.length).toBe(4);const stopActor=stopSelection!.data;
            expect(new DataView(stopActor.buffer,stopActor.byteOffset,stopActor.byteLength).getUint32(0,true)).toBe(prep.id);
            until(()=>!foot.suppressionTrait?.isSuppressed()&&foot.moveTrait.isIdle()&&foot.unitOrderTrait.isIdle()&&
                prep.moveTrait.isIdle()&&prep.unitOrderTrait.isIdle(),"Ordinary Stop and real suppression expiration missing",local,100);
            expect(foot.healthTrait.getHitPoints()).toBe(50);
        }
        const before=observe();
        const order=new OccupyOrder(game).set(foot,game.createTarget(host,host.tile));
        const admission={valid:order.isValid(),allowed:order.isAllowed()};
        expect(admission.valid).toBe(!c.hostile);
        if(!c.hostile)expect(admission.allowed).toBe(!c.healthy);
        expect(host.poweredTrait?.isPoweredOn()).toBe(true);expect(host.buildStatus).toBe(BuildStatus.Ready);
        expect(before.actor.suppressed).toBe(false);expect(before.actor.limbo).toBe(false);
        const occupyAt=game.currentTick;api.orderUnits([foot.id],OrderType.Occupy,host.id);
        // A wire attempt is not evidence of admission; only the actual map
        // entry/limbo/evacuation events below establish service.
        let checkpointObservation:unknown,early:ReturnType<typeof observe>|undefined;
        const bank=before.wallet;
        if(c.expectEntry){
            until(()=>entries.length===1,"Actual ordinary Occupy/MoveInside/EnterObject never occurred");
            const at=entries[0].tick;
            expect(entries[0].actor).toMatchObject({id:foot.id,hp:50,owner:blue.name,world:false,spawned:false,owned:true,
                alive:true,limbo:true,containerEntry:true,inTransport:false});
            expect(unspawns).toHaveLength(1);expect(unspawns[0].tick).toBe(at);
            expect(entries[0].host).toMatchObject({id:host.id,owner:blue.name,ready:true,powered:true,spawned:true,healing:foot.id,queue:[foot.id]});
            expect(trace.some(t=>t.tick>occupyAt&&t.tick<=at&&t.actor.approach&&t.actor.inside&&t.actor.spawned)).toBe(true);
            expect(exits).toHaveLength(0);expect(finishes).toHaveLength(0);expect(health.filter(h=>h.current>h.previous)).toHaveLength(0);
            if(c.desired){
                // The original RED fixture's selected capture was descriptive.
                // The fixed graph must explicitly refuse this exact real
                // active state, never silently emit an incomplete snapshot.
                expect(()=>captureWorldState(game)).toThrow(ActiveOrdinaryHospitalSnapshotError);
                checkpointObservation={captured:false,selectedActiveRefused:true,tick:game.currentTick};
            }else{
                // Read-only descriptive observation of existing snapshot shape;
                // no restore, no codec change and no claim of support if capture
                // happens to succeed. A future candidate may refuse this phase.
                try{
                    const snapshot=captureWorldState(game);
                    const a=snapshot.limboObjects.find(row=>row.id===foot.id);
                    const h=snapshot.objects.find(row=>row.id===host.id);
                    checkpointObservation={captured:true,tick:snapshot.tick,actorLimbo:a?.limbo,actorTraits:a?.traits.map(t=>t.key),
                        hostTraits:h?.traits.map(t=>t.key)};
                }catch(error){checkpointObservation={captured:false,message:String(error)};}
            }
            // Observe beyond the entire old nominal 75-tick treatment
            // window even if host and infantry tick on the same frame.
            until(()=>game.currentTick>=at+77,"Legacy-window observation failed",local,80);
            early=observe();expect(early.wallet).toEqual(bank);expect(early.actor.id).toBe(foot.id);
            until(()=>finishes.length===1,"Actual eventual service/ordinary exit missing",local,600);
            expect(exits).toHaveLength(1);expect(finishes[0].tick).toBe(exits[0].tick);
            expect(finishes[0].host).toMatchObject({healing:null,queue:[]});
            expect(finishes[0].actor).toMatchObject({id:foot.id,hp:100,owner:blue.name,alive:true,
                spawned:true,world:true,owned:true,limbo:false,containerEntry:false});
            expect(game.world.hasObjectId(foot.id)).toBe(true);expect(game.world.getObjectById(foot.id)).toBe(foot);
            expect(game.map.isWithinBounds(foot.tile)).toBe(true);
            expect(game.map.tileOccupation.isTileOccupiedBy(foot.tile,host)).toBe(false);
            expect(foot.owner).toBe(blue);expect(foot.limboData).toBeUndefined();
            expect(foot.healthTrait.getHitPoints()).toBe(100);
            expect(host.ammoTrait?.ammo??null).toBe((c.ammo??-1)<0?null:(c.ammo??0)-1);
            // Allow the ordinary egress scatter task to settle naturally.
            until(()=>foot.moveTrait.isIdle()&&foot.unitOrderTrait.isIdle(),"Real ordinary evacuation did not settle",local,240);
        }else{
            for(let i=0;i<160;i++)step();
            expect(entries).toHaveLength(0);expect(unspawns).toHaveLength(0);expect(finishes).toHaveLength(0);expect(exits).toHaveLength(0);
            expect(foot.isSpawned).toBe(true);expect(game.world.hasObjectId(foot.id)).toBe(true);
            expect(observe().host).toMatchObject({healing:null,queue:[]});
            expect(foot.healthTrait.getHitPoints()).toBe(c.healthy?100:50);
            expect(host.ammoTrait?.ammo??null).toBe((c.ammo??-1)<0?null:c.ammo);
        }
        const occupyWire=wire(occupyAt,foot,host,OrderType.Occupy);
        expect(observe().wallet).toEqual(bank);expect(observe().wallet).toEqual([starting,starting]);
        expect(damage).toHaveLength(c.healthy?0:1);expect(fires).toHaveLength(c.healthy?0:1);
        const heals=health.filter(h=>h.current>h.previous);
        if(c.expectEntry)expect(heals.reduce((sum,h)=>sum+h.current-h.previous,0)).toBe(50);else expect(heals).toHaveLength(0);
        replay.finish(game.currentTick);
        return {readyAt,before,admission,occupyWire,entries,early,finishes,exits,unspawns,health,heals,damage,fires,
            checkpointObservation,trace,after:observe(),wireReplay:replay.serialize()};
    }finally{remote.dispose();local.dispose();game.dispose();}
}
function viewReplay(c:Case,serial:string){
    const {game,blue,observe}=setup(c),r=new Replay();r.unserialize(serial);
    const f=new ActionFactory();new ActionFactoryReg().register(f,game,blue.name);
    const viewer=new ReplayTurnManager(game,r,f),trace:ReturnType<typeof observe>[]=[];
    viewer.init();try{
        for(let i=0;i<r.finishedTick;i++){expect(viewer.doGameTurn(game.currentTick*viewer.getTurnMillis())).toBe(true);trace.push(observe());}
        viewer.doGameTurn(game.currentTick*viewer.getTurnMillis());expect(viewer.isFinished()).toBe(true);return trace;
    }finally{viewer.dispose();game.dispose();}
}
function qualified(c:Case){
    const a=actual(c);
    const receipt={case:c,readyAt:a.readyAt,before:a.before,admission:a.admission,occupyWire:a.occupyWire,
        entries:a.entries,early:a.early,finishes:a.finishes,exits:a.exits,unspawns:a.unspawns,health:a.health,
        damage:a.damage,fires:a.fires,checkpointObservation:a.checkpointObservation,after:a.after,
        serviceTicks:a.entries.length?a.trace.filter(t=>t.tick>a.entries[0].tick&&t.tick<=a.finishes[0]?.tick+1):[]};
    if(process.env.RA2_HOSPITAL_BASELINE_TRACE==="yes")console.log("Actual ordinary hospital observation",JSON.stringify(receipt));
    expect(a.trace).toEqual(viewReplay(c,a.wireReplay));
    if(c.desired){
        // The pinned retail source uses IRepairRate minutes (225 frames at
        // .25) before a first incremental repair; the entry event is NOT
        // asserted to equal native Repair INITIAL scheduling. This robust
        // observation is solely after the legacy 75-tick treatment window.
        // RED must arise here, after genuine entry, full observed natural
        // exit, exact attributed damage and record-only replay, not setup.
        expect(a.early?.actor).toMatchObject({hp:50,limbo:true,spawned:false,world:false});
        expect(a.heals.map(h=>h.current-h.previous)).toEqual([25,25]);
        // Exact first-pulse entry-relative timing held for later analysis.
    }else if(c.expectEntry){
        expect(a.early?.actor).toMatchObject({hp:100,limbo:false,spawned:true,world:true});
        expect(a.heals.map(h=>h.current-h.previous)).toEqual([50]);
        expect(a.finishes[0].tick-a.entries[0].tick).toBeGreaterThanOrEqual(74);
        expect(a.finishes[0].tick-a.entries[0].tick).toBeLessThanOrEqual(75);
    }
    return a;
}
test(selected.label,()=>{const a=qualified(selected);expect(a.trace).toEqual(actual(selected).trace);},60_000);
const held:Case[]=[
    {...selected,label:"absent explicit infantry repair cadence",rate:undefined,step:undefined,desired:false},
    {...selected,label:"zero infantry repair rate",rate:"0",desired:false},
    {...selected,label:"fractional frame cadence",rate:".2501",desired:false},
    {...selected,label:"nonpositive infantry repair step",step:"0",desired:false},
    {...selected,label:"fractional infantry repair step",step:"25.5",desired:false},
    {...selected,label:"finite two-charge authored hospital keeps legacy use",ammo:2,desired:false},
    {...selected,label:"zero charge hospital actual admission refused",ammo:0,expectEntry:false,desired:false},
    {...selected,label:"healthy ordinary infantry does not enter",healthy:true,expectEntry:false,desired:false},
    {...selected,label:"hostile ordinary hospital does not admit wounded infantry",hostile:true,expectEntry:false,desired:false},
    {...selected,label:"unmarked legacy",selected:false,profile:null,desired:false},
    {...selected,label:"mounted RA2",selected:false,profile:{...GAME_PROFILES.ra2,activeEngine:EngineType.RedAlert2},desired:false},
    {...selected,label:"named YR",selected:false,profile:{...mountedYr,activeMod:"named"},desired:false},
    {...selected,label:"mounted Mental Omega profile (authored rules only)",selected:false,
        profile:{...GAME_PROFILES["mental-omega"],activeEngine:EngineType.YurisRevenge},desired:false},
    {...selected,label:"alternate engineer profile",selected:false,engineer:"ares-skirmish-choice",desired:false},
    {...selected,label:"selected NPatch edition",selected:false,npatch:"extended-169",desired:false},
    {...selected,label:"selected Phobos edition",selected:false,phobos:"0.4.0.2",desired:false},
];
for(const c of held)test(c.label,()=>{qualified(c);},60_000);
