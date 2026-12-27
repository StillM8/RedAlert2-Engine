import {test,expect} from "bun:test";
import {ActionType} from "@/game/action/ActionType";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayRecorder} from "@/network/gamestate/ReplayRecorder";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState,restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {IniFile} from "@/data/IniFile";
import {MapFile} from "@/data/MapFile";
import {TerrainType} from "@/engine/type/TerrainType";
import {GameFactory} from "@/game/GameFactory";
import {GameModes} from "@/game/ini/GameModes";
import {BoxedVar} from "@/util/BoxedVar";
import {ActionsApi} from "@/game/api/ActionsApi";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ActionQueue} from "@/game/action/ActionQueue";
import {MoveState} from "@/game/gameobject/trait/MoveTrait";
import {OrderType} from "@/game/order/OrderType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "../helpers/AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

function start(edition:NpatchEdition,paralyze=true,resume?:Replay,longShore=false,shoreTrap=false) {
    const defs=rules.clone().mergeWith(new IniFile(`[General]
HoverHeight=64
HoverBob=0.1
HoverAcceleration=0.1
HoverBrake=0.1
[VAN]
Strength=1000
Armor=steel
ROT=15
Sight=8
Parasiteable=yes
CanPassiveAquire=no
Passengers=3
SizeLimit=2
MovementZone=Amphibious
SpeedType=Hover
Locomotor={4A582742-9839-11d1-B709-00A024DDAFD1}
[VehicleTypes]
1=TRAP
2=CLEANER
[CLEANER]
Strength=100
Armor=steel
Owner=Indigo,Ochre
Speed=6
ROT=15
Sight=8
Primary=Heal
CanPassiveAquire=no
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
[Heal]
Range=9
Damage=-30
ROF=600
Speed=100
Projectile=Flash
Warhead=CleanWH
[CleanWH]
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[TRAP]
Strength=100
Armor=light
Speed=6
ROT=15
Sight=9
Owner=Indigo,Ochre
MovementZone=Amphibious
SpeedType=Amphibious
Locomotor={4A582741-9839-11d1-B709-00A024DDAFD1}
Primary=Bind
CanPassiveAquire=no
Organic=yes
[Bind]
Range=8
Damage=1
ROF=120
Speed=100
Projectile=Flash
Warhead=BindWH
LimboLaunch=yes
[Flash]
Inviso=yes
AG=yes
AA=yes
[Warheads]
70=BindWH
71=CleanWH
[BindWH]
Parasite=yes
Paralyzes=${paralyze?1:0}
Verses=100%,100%,100%,100%,100%,100%,100%,100%,100%,100%,100%
[MECHANIC]
Engineer=no
Size=1
[Clear]
Foot=100%
Track=100%
Amphibious=100%
Hover=100%
[Water]
Foot=0%
Track=0%
Amphibious=100%
Hover=100%`));
    const map=new MapFile().fromString(`[Basic]
Name=Authored queued offshore embark capture race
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
1=Amber,DEPOT,256,26,26,0,None,0,0,1,Guard,0,0,0,0,0
[Units]
0=Blue,TRAP,256,${shoreTrap?24:19},${shoreTrap?23:22},64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
1=Amber,VAN,256,22,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
2=Amber,CLEANER,256,${longShore?30:26},22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
[Infantry]
0=Amber,MECHANIC,256,${longShore?29:25},22,1,Guard,0,None,0,0,0,0,0
${longShore?"1=Amber,MECHANIC,256,30,23,1,Guard,0,None,0,0,0,0,0":""}
`);
    for(const t of map.tiles) if(t && t.rx>=20&&t.rx<=(longShore?27:23)&&t.ry>=20&&t.ry<=24) t.tileNum=1;
    const terrain={getTileImage:(n:number)=>({terrainType:n===1?TerrainType.Water:TerrainType.Clear,rampType:0,height:0}),isCliffTile:()=>false,isHighBridgeBoundaryTile:()=>false};
    const modes=new GameModes(new IniFile("[Battle]\n0=Battle,Shore,fixture.ini,standard,yes"),()=>defs);
    const humans=["Blue","Amber"].map((name,i)=>({name,countryId:i,colorId:i,startPos:i,teamId:i}));
    const options={gameSpeed:5,gameMode:0,credits:1000,unitCount:0,maxSlots:2,shortGame:false,multiEngineer:true,cratesAppear:false,superWeapons:false,humanPlayers:humans,aiPlayers:[]};
    const game=GameFactory.create(map as any,terrain,defs,art.clone().mergeWith(new IniFile("[TRAP]\nVoxel=yes\n[CLEANER]\nVoxel=yes")),new IniFile(),new IniFile(),[],71,1,
        options as any,
        modes,true,{},undefined,new BoxedVar(false),new BoxedVar(-1),undefined,"legacy",edition);
    const blue=game.getPlayerByName("Blue"),amber=game.getPlayerByName("Amber");game.init(blue);game.start();
    const trap=blue.getOwnedObjects().find(o=>o.name==="TRAP")!,host=amber.getOwnedObjects().find(o=>o.name==="VAN")!,rider=amber.getOwnedObjects().find(o=>o.name==="MECHANIC")!;
    const cleaner=amber.getOwnedObjects().find(o=>o.name==="CLEANER")!;
    const otherRider=amber.getOwnedObjects().find(o=>o.name==="MECHANIC"&&o!==rider);
    const factory=new ActionFactory(),one=new ActionQueue(),two=new ActionQueue();new ActionFactoryReg().register(factory,game,blue.name);
    const replay=new Replay();replay.name="Queued trapped transport";replay.gameOpts=options;if(resume)replay.actionRecords=resume.actionRecords.map(r=>({...r}));
    const recorder=new ReplayRecorder(game,replay);
    const restore=(world:unknown,extension?:unknown)=>{
        restoreWorldState(game,world,{strict:true,createObject:(t,n)=>game.createObject(t,n),spawnObject:(o,t)=>game.restoreSpawnedObject(o,t),unspawnObject:o=>game.restoreUnspawnedObject(o)});
        if(extension)restoreExtensionState(game,extension,{strict:true,superWeaponWorld:game});
    };
    const b=new SoloPlayTurnManager(game,blue,one,undefined,recorder,resume?{records:resume.actionRecords,untilTick:resume.finishedTick,actionFactory:factory,worldState:resume.worldState,extensionState:resume.extensionState,
        restoreWorldState:s=>restore(s),restoreExtensionState:s=>restoreExtensionState(game,s,{strict:true,superWeaponWorld:game})}:undefined);
    const a=new SoloPlayTurnManager(game,amber,two,undefined,recorder);
    b.init();a.init();let active=b;const ba=new ActionsApi(game as any,factory,one,blue),aa=new ActionsApi(game as any,factory,two,amber);
    const step=(n=1)=>{while(n-->0)active.doGameTurn(game.currentTick*active.getTurnMillis());};
    const wait=(predicate:()=>boolean,label:string,max=300)=>{for(let i=0;i<max&&!predicate();i++)step();if(!predicate())throw Error(label+" "+JSON.stringify(read()));};
    const read=()=>({moveState:host.moveTrait.moveState,waypoint:host.moveTrait.captureState().currentWaypoint,position:[host.position.worldPosition.x,host.position.worldPosition.y,host.position.worldPosition.z],tick:game.currentTick,hash:game.getHash(),tile:[host.tile.rx,host.tile.ry],zone:host.zone,hp:host.healthTrait.getHitPoints(),
        disabled:host.moveTrait.isDisabled(),infected:host.parasiteableTrait.isInfested(),parasite:host.parasiteableTrait.getParasite()?.id??null,trap:trap.id,
        trapSpawned:trap.isSpawned,stationary:host.moveTrait.isIdle(),riderTasks:rider.unitOrderTrait.getTasks().map(t=>t.constructor.name),tasks:host.unitOrderTrait.getTasks().map(t=>t.constructor.name),rider:rider.id,
        hold:host.transportTrait.units.map(u=>u.id),queue:host.transportTrait.captureState().loadQueueUnitIds,shorePass:game.map.terrain.getPassableSpeed(host.tile,rider.rules.speedType,true,false)});
    const queuedBoard=()=>{
        active=a;
        const select=factory.create(ActionType.SelectUnits);select.unitIds=[rider.id];
        const receivedSelect=factory.create(ActionType.SelectUnits);receivedSelect.unserialize(select.serialize());two.push(receivedSelect);
        const order=factory.create(ActionType.OrderUnits);order.orderType=OrderType.EnterTransport;order.target=game.createTarget(host,host.tile);order.queue=true;
        const received=factory.create(ActionType.OrderUnits);received.unserialize(order.serialize());
        expect(received.queue).toBe(true);expect(received.target.obj).toBe(host);two.push(received);
        step();
    };
    const attack=()=>{active=b;ba.orderUnits([trap.id],OrderType.Attack,host.id);};
    const clean=()=>{active=a;aa.orderUnits([cleaner.id],OrderType.Attack,host.id);wait(()=>!host.parasiteableTrait.isInfested(),"Actual repair evicts parasite");
        if(trap.isSpawned&&!trap.isDestroyed){active=b;ba.orderUnits([trap.id],OrderType.Move,18,20);step();active=a;}};
    const ownMove=()=>{active=a;aa.orderUnits([host.id],OrderType.Move,29,22);};
    const additionalBoard=()=>{if(!otherRider)throw Error("No second rider");active=a;aa.orderUnits([otherRider.id],OrderType.EnterTransport,host.id);};
    const fresh=()=>{active=a;aa.orderUnits([rider.id],OrderType.EnterTransport,host.id);};
    const save=()=>{const r=new Replay();Object.assign(r,{name:replay.name,gameOpts:options,actionRecords:replay.actionRecords.map(x=>({...x})),worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();};
    return {game,host,trap,rider,otherRider,additionalBoard,read,step,wait,queuedBoard,attack,clean,fresh,ownMove,save,restore,dispose(){a.dispose();b.dispose();game.dispose();}};
}
function race(edition:NpatchEdition,paralyze=true){
    const g=start(edition,paralyze);try{
        g.step(20);const before=g.read();
        expect(before.infected).toBe(false);expect(before.stationary).toBe(true);expect(before.shorePass).toBe(0);
        g.queuedBoard();const queued=g.read();
        expect(queued.riderTasks).toContain("WaitTicksTask");expect(queued.riderTasks.filter(x=>x==="CallbackTask").length).toBeGreaterThanOrEqual(1);
        expect(queued.tasks).toEqual([]);expect(queued.infected).toBe(false);
        g.attack();g.wait(()=>g.read().parasite===g.trap.id,"Actual late capture",40);
        const trapped=g.read();expect(trapped.riderTasks).toContain("WaitTicksTask");expect(trapped.tasks).toEqual([]);expect(trapped.trapSpawned).toBe(false);
        g.step(120);const serviced=g.read();
        if(!paralyze)return {before,queued,trapped,serviced};
        g.clean();g.step(150);const cleaned=g.read();
        g.fresh();g.wait(()=>g.host.transportTrait.units.includes(g.rider),"Fresh or already serviced boarding",300);const done=g.read();
        return {before,queued,trapped,serviced,cleaned,done};
    }finally{g.dispose();}
}
test("already accepted queued embark becomes due during genuine parasite capture; #169 pending shore callback refuses",()=>{
    const r=race("extended-169");console.log(JSON.stringify(r));
    expect(r.trapped.disabled).toBe(true);expect(r.serviced.infected).toBe(true);expect(r.serviced.stationary).toBe(true);
    expect(r.serviced.riderTasks).toEqual([]);expect(r.serviced.tasks).toEqual([]);expect(r.serviced.hold).toEqual([]);expect(r.serviced.queue).toEqual([]);
    expect(r.serviced.tile).toEqual(r.before.tile);
    expect(r.cleaned?.tile).toEqual(r.before.tile);expect(r.cleaned?.tasks).toEqual([]);expect(r.cleaned?.hold).toEqual([]);
    expect(r.done?.hold).toEqual([r.before.rider]);expect(r.done?.tile).not.toEqual(r.before.tile);
});
test("unchanged profile queued callback and nonparalyzing infestation preserve actual legacy behavior",()=>{
    const stock=race("none");console.log(JSON.stringify(stock));
    expect(stock.serviced.tasks).toContain("MoveTask");expect(stock.serviced.tile).toEqual(stock.before.tile);
    expect(stock.cleaned?.hold).toEqual([stock.before.rider]);expect(stock.cleaned?.tile).not.toEqual(stock.before.tile);
    const mild=race("extended-169",false);console.log(JSON.stringify(mild));
    expect(mild.trapped.infected).toBe(true);expect(mild.trapped.disabled).toBe(false);expect(mild.serviced.hold).toEqual([mild.before.rider]);
});
test("same seeded real late-capture sequence repeats all state and phase hashes",()=>{
    expect(race("extended-169")).toEqual(race("extended-169"));
});

// This is intentionally a replay-only comparison of the actual queued
// callback boundary; it does not make that opaque task checkpoint-restorable.
test("queued real embark action replay catches up identically before late capture, then pairs later actual ticks",()=>{
    const a=start("extended-169");let b:typeof a|undefined;
    try{
        a.step(20);a.queuedBoard();const pending=a.read(),world=captureWorldState(a.game),extension=captureExtensionState(a.game);
        const replay=new Replay();replay.unserialize(a.save());
        expect(replay.actionRecords.length).toBeGreaterThanOrEqual(2);
        // Preserve actual queued order bytes, but test record-only replay
        // separately from the strict snapshot that must refuse the callback.
        replay.worldState=undefined;replay.extensionState=undefined;
        b=start("extended-169",true,replay);b.step(pending.tick);
        expect(b.read()).toEqual(pending);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(extension);
        const compare=(n:number)=>{for(let i=0;i<n;i++){a.step();b!.step();expect(a.read()).toEqual(b!.read());}};
        a.attack();b.attack();compare(125);const held=a.read();
        expect(held.disabled).toBe(true);expect(held.infected).toBe(true);expect(held.riderTasks).toEqual([]);expect(held.tasks).toEqual([]);expect(held.hold).toEqual([]);
        a.clean();b.clean();expect(a.read()).toEqual(b.read());compare(150);
        expect(a.read().hold).toEqual([]);expect(a.read().tasks).toEqual([]);
        a.fresh();b.fresh();compare(100);expect(a.read().hold).toEqual([a.read().rider]);expect(b.host.transportTrait.units[0]).toBe(b.rider);expect(b.rider).not.toBe(a.rider);
        expect(captureWorldState(b.game)).toEqual(captureWorldState(a.game));expect(captureExtensionState(b.game)).toEqual(captureExtensionState(a.game));
        console.log("paired queued action replay",pending.tick,a.read().tick);
    }finally{a.dispose();b?.dispose();}
},60000);

test("strict cold save still refuses the actual pending opaque queued callback, not a fake injected task",()=>{
    const a=start("extended-169");let b:typeof a|undefined;
    try{
        a.step(20);a.queuedBoard();const pending=a.read(),world=captureWorldState(a.game),extension=captureExtensionState(a.game);
        const order=world.objects.find(o=>o.id===a.rider.id)!.traits.find(t=>t.key==="UnitOrderTrait")!.state as any;
        expect(order.tasks.some(t=>t.type==="unclassified-task")).toBe(true);
        const replay=new Replay();replay.unserialize(a.save());b=start("extended-169",true,replay);
        expect(()=>b!.step(pending.tick)).toThrow(/Cannot restore unit order task unclassified-task/);
        expect(a.read()).toEqual(pending);expect(captureWorldState(a.game)).toEqual(world);expect(captureExtensionState(a.game)).toEqual(extension);
    }finally{a.dispose();b?.dispose();}
},60000);

// The B21 source prohibits a new embark order while already grabbed. It
// does not specify cancellation of a previously legitimate running route.
function runningApproach(g:ReturnType<typeof start>,direct=false){
    g.step(20);const before=g.read();
    expect(before.tile).toEqual([22,22]);expect(before.shorePass).toBe(0);expect(before.infected).toBe(false);
    if(direct)g.ownMove();else g.fresh();
    g.wait(()=>(g.read().waypoint?.rx??0)>=24&&g.read().moveState===MoveState.Moving,"second actual offshore waypoint",150);
    const approach=g.read();
    expect(approach.tile).toEqual([23,22]);expect(approach.waypoint).toMatchObject({rx:24,ry:22});
    expect(approach.position[0]).toBeGreaterThan(before.position[0]);
    expect(approach.shorePass).toBe(0);expect(approach.infected).toBe(false);
    expect(approach.tasks).toEqual(direct?["MoveTask"]:["MoveTask","CallbackTask"]);
    return approach;
}
function trapRunning(g:ReturnType<typeof start>){
    g.attack();g.wait(()=>g.read().parasite===g.trap.id,"actual capture on second active waypoint",40);
    const trapped=g.read();
    expect(trapped.infected).toBe(true);expect(trapped.trapSpawned).toBe(false);
    expect(trapped.moveState).toBe(MoveState.Moving);expect(trapped.shorePass).toBe(0);
    return trapped;
}
function heldRunning(g:ReturnType<typeof start>,existing:unknown[]){
    g.wait(()=>g.read().moveState===MoveState.ReachedNextWaypoint,"reach held offshore waypoint",60);
    const held=g.read();
    expect(held.tile).toEqual([24,22]);expect(held.shorePass).toBe(0);expect(held.disabled).toBe(true);
    expect(held.hold).toEqual([]);expect(held.queue).toEqual([]);
    expect(g.host.unitOrderTrait.getTasks()).toHaveLength(existing.length);
    existing.forEach((t,i)=>expect(g.host.unitOrderTrait.getTasks()[i]).toBe(t));
    return held;
}
function horizontal(r:ReturnType<ReturnType<typeof start>["read"]>){return [r.position[0],r.position[2]];}
test("#169 already running legitimate embark stops on offshore waypoint; a new rider order cannot alter it",()=>{
    const g=start("extended-169",true,undefined,true);
    try{
        expect(g.otherRider).toBeDefined();const approach=runningApproach(g),original=g.host.unitOrderTrait.getTasks().slice();
        const trapped=trapRunning(g);const held=heldRunning(g,original);
        expect(horizontal(held)).not.toEqual(horizontal(trapped));
        g.additionalBoard();
        for(let i=0;i<120;i++){
            g.step();const r=g.read();
            expect(horizontal(r)).toEqual(horizontal(held));expect(r.shorePass).toBe(0);
            expect(r.parasite).toBe(g.trap.id);expect(r.hold).toEqual([]);expect(r.queue).toEqual([]);
            expect(g.otherRider!.unitOrderTrait.getTasks()).toEqual([]);
            original.forEach((t,j)=>expect(g.host.unitOrderTrait.getTasks()[j]).toBe(t));
        }
        g.clean();g.wait(()=>g.host.transportTrait.units.includes(g.rider),"legitimate prior shore task resumes after repair",300);
        g.step(10);const resumed=g.read();
        expect(resumed.hold).toEqual([g.rider.id]);expect(resumed.queue).toEqual([]);
        expect(resumed.tasks).toEqual([]);expect(resumed.shorePass).toBeGreaterThan(0);
        expect(g.otherRider!.isSpawned).toBe(true);
        // That second rider can legitimately board, but only after a fresh request.
        g.additionalBoard();g.wait(()=>g.host.transportTrait.units.includes(g.otherRider),"new legal boarding after release",300);
        expect(g.read().hold).toEqual([g.rider.id,g.otherRider!.id]);
        console.log("running approach",JSON.stringify({approach,trapped,held,resumed,final:g.read()}));
    }finally{g.dispose();}
},60000);

test("stock prior accepted approach, ordinary own move and nonparalyzing capture retain existing behavior",()=>{
    for(const [edition,paralyzes,direct] of [["none",true,false],["extended-169",true,true],["extended-169",false,false]] as const){
        const g=start(edition,paralyzes,undefined,true);
        try{
            const approach=runningApproach(g,direct),original=g.host.unitOrderTrait.getTasks().slice();
            const trapped=trapRunning(g);expect(trapped.disabled).toBe(paralyzes);
            if(paralyzes){
                const held=heldRunning(g,original);
                g.step(100);expect(horizontal(g.read())).toEqual(horizontal(held));expect(g.read().parasite).toBe(g.trap.id);
                g.clean();
            }
            g.wait(()=>direct?g.read().tasks.length===0&&g.read().shorePass>0:g.host.transportTrait.units.includes(g.rider),"prior accepted route reaches land",300);
            g.step(10);
            expect(g.read().hold).toEqual(direct?[]:[g.rider.id]);
            expect(g.read().infected).toBe(!paralyzes);expect(g.read().shorePass).toBeGreaterThan(0);
            console.log("running control",JSON.stringify({edition,paralyzes,direct,approach,trapped,done:g.read()}));
        }finally{g.dispose();}
    }
},60000);

test("record-only replay catches genuine active shore approach; strict cold save still refuses unsupported movement/callback",()=>{
    const a=start("extended-169",true,undefined,true);let strict:typeof a|undefined,b:typeof a|undefined;
    try{
        const approach=runningApproach(a),world=captureWorldState(a.game),extension=captureExtensionState(a.game);
        const order=world.objects.find(o=>o.id===a.host.id)!.traits.find(t=>t.key==="UnitOrderTrait")!.state as any;
        expect(order.tasks.map(t=>t.type)).toEqual(["unclassified-plain-move","unclassified-task"]);
        const saved=new Replay();saved.unserialize(a.save());expect(saved.actionRecords.length).toBeGreaterThanOrEqual(2);
        strict=start("extended-169",true,saved,true);
        let rejected="";try{strict.step(approach.tick);}catch(e){rejected=String(e);}
        console.log("strict active approach refusal",rejected);
        expect(rejected).toBe("Error: Cannot restore unit order task unclassified-plain-move");
        expect(a.read()).toEqual(approach);expect(captureWorldState(a.game)).toEqual(world);expect(captureExtensionState(a.game)).toEqual(extension);
        strict.dispose();strict=undefined;
        saved.worldState=undefined;saved.extensionState=undefined;
        b=start("extended-169",true,saved,true);b.step(approach.tick);
        expect(b.read()).toEqual(approach);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(extension);
        const compare=(n:number)=>{for(let i=0;i<n;i++){a.step();b!.step();expect(a.read()).toEqual(b!.read());}};
        a.attack();b.attack();compare(65);
        expect(a.read().tile).toEqual([24,22]);expect(a.read().disabled).toBe(true);
        a.additionalBoard();b.additionalBoard();compare(120);
        expect(a.read().hold).toEqual([]);expect(a.read().tasks).toEqual(["MoveTask","CallbackTask"]);
        a.clean();b.clean();expect(a.read()).toEqual(b.read());compare(220);
        expect(a.read().hold).toEqual([a.rider.id]);expect(b.host.transportTrait.units[0]).toBe(b.rider);expect(b.rider).not.toBe(a.rider);
        a.additionalBoard();b.additionalBoard();compare(150);
        expect(a.read().hold).toEqual([a.rider.id,a.otherRider!.id]);
        expect(b.host.transportTrait.units[1]).toBe(b.otherRider);
        expect(captureWorldState(b.game)).toEqual(captureWorldState(a.game));expect(captureExtensionState(b.game)).toEqual(captureExtensionState(a.game));
        console.log("paired active approach replay",approach.tick,a.read().tick);
    }finally{a.dispose();strict?.dispose();b?.dispose();}
},60000);

function landBound(g:ReturnType<typeof start>,direct=false){
    g.step(20);
    if(direct)g.ownMove();else g.fresh();
    g.wait(()=>(g.read().waypoint?.rx??0)>=28&&g.read().moveState===MoveState.Moving,"first reserved land waypoint",220);
    const approaching=g.read();
    expect(approaching.tile).toEqual([27,22]);expect(approaching.waypoint).toMatchObject({rx:28,ry:22});
    expect(approaching.shorePass).toBe(0);expect(approaching.infected).toBe(false);
    expect(approaching.tasks).toEqual(direct?["MoveTask"]:["MoveTask","CallbackTask"]);
    return approaching;
}
function captureLandBound(g:ReturnType<typeof start>,paralyzes=true){
    g.attack();g.wait(()=>g.read().parasite===g.trap.id,"actual parasite capture before land",40);
    const trapped=g.read();
    expect(trapped.tile).toEqual([27,22]);expect(trapped.shorePass).toBe(0);
    expect(trapped.moveState).toBe(MoveState.Moving);expect(trapped.disabled).toBe(paralyzes);
    expect(trapped.trapSpawned).toBe(false);expect(trapped.infected).toBe(true);
    return trapped;
}
function reachHeldLand(g:ReturnType<typeof start>){
    g.wait(()=>g.read().moveState===MoveState.ReachedNextWaypoint,"reserve completes onto land while still held",60);
    const held=g.read();
    expect(held.tile).toEqual([28,22]);expect(held.shorePass).toBeGreaterThan(0);
    expect(held.disabled).toBe(true);expect(held.parasite).toBe(g.trap.id);
    expect(held.trapSpawned).toBe(false);expect(held.hold).toEqual([]);expect(held.queue).toEqual([]);
    return held;
}
test("#169 capture on reserved land-bound segment keeps original route held and rejects both new boarding orders",()=>{
    const g=start("extended-169",true,undefined,true,true);
    try{
        const approach=landBound(g),original=g.host.unitOrderTrait.getTasks().slice(),trapped=captureLandBound(g);
        // New passenger command during capture, before the reserved segment reaches land.
        g.additionalBoard();
        const held=reachHeldLand(g);
        expect(horizontal(held)).not.toEqual(horizontal(trapped));
        expect(g.otherRider!.unitOrderTrait.getTasks()).toEqual([]);
        // Another actual command while held on already-passable land.
        g.additionalBoard();
        for(let i=0;i<120;i++){
            g.step();const r=g.read();
            expect(horizontal(r)).toEqual(horizontal(held));expect(r.disabled).toBe(true);
            expect(r.parasite).toBe(g.trap.id);expect(r.trapSpawned).toBe(false);
            expect(r.hold).toEqual([]);expect(r.queue).toEqual([]);
            expect(g.otherRider!.unitOrderTrait.getTasks()).toEqual([]);
            expect(g.host.unitOrderTrait.getTasks()).toHaveLength(original.length);
            original.forEach((t,j)=>expect(g.host.unitOrderTrait.getTasks()[j]).toBe(t));
        }
        g.clean();g.wait(()=>g.host.transportTrait.units.includes(g.rider),"valid previous approach completes after actual repair",250);
        g.step(10);const resumed=g.read();
        expect(resumed.hold).toEqual([g.rider.id]);expect(resumed.tasks).toEqual([]);expect(resumed.queue).toEqual([]);
        expect(resumed.infected).toBe(false);expect(resumed.disabled).toBe(false);expect(g.otherRider!.isSpawned).toBe(true);
        g.additionalBoard();g.wait(()=>g.host.transportTrait.units.includes(g.otherRider),"fresh valid second rider command",250);
        expect(g.read().hold).toEqual([g.rider.id,g.otherRider!.id]);
        console.log("land-bound approach",JSON.stringify({approach,trapped,held,resumed,final:g.read()}));
    }finally{g.dispose();}
},60000);

test("land-bound previous route keeps shared movement behavior in stock, direct-ordered move and mild capture controls",()=>{
    for(const [edition,paralyzes,direct] of [["none",true,false],["extended-169",true,true],["extended-169",false,false]] as const){
        const g=start(edition,paralyzes,undefined,true,true);
        try{
            const approach=landBound(g,direct),trapped=captureLandBound(g,paralyzes);
            if(paralyzes){
                const held=reachHeldLand(g);g.step(100);
                expect(horizontal(g.read())).toEqual(horizontal(held));expect(g.read().parasite).toBe(g.trap.id);
                expect(g.read().tasks).toEqual(direct?["MoveTask"]:["MoveTask","CallbackTask"]);
                g.clean();
            }
            g.wait(()=>direct?g.read().tasks.length===0&&g.read().shorePass>0:g.host.transportTrait.units.includes(g.rider),"valid original route ends",300);g.step(10);
            expect(g.read().hold).toEqual(direct?[]:[g.rider.id]);expect(g.read().infected).toBe(!paralyzes);
            expect(g.read().shorePass).toBeGreaterThan(0);
            console.log("late land-bound control",JSON.stringify({edition,paralyzes,direct,approach,trapped,done:g.read()}));
        }finally{g.dispose();}
    }
},60000);

test("actual land-bound capture checkpoint refuses unsupported active move and replay-only input catches up before future release",()=>{
    const a=start("extended-169",true,undefined,true,true);let b:typeof a|undefined,strict:typeof a|undefined;
    try{
        landBound(a);captureLandBound(a);a.additionalBoard();const held=reachHeldLand(a);
        const world=captureWorldState(a.game),extension=captureExtensionState(a.game);
        const task=world.objects.find(o=>o.id===a.host.id)!.traits.find(t=>t.key==="UnitOrderTrait")!.state as any;
        expect(task.tasks.map(t=>t.type)).toEqual(["unclassified-plain-move","unclassified-task"]);
        const replay=new Replay();replay.unserialize(a.save());expect(replay.actionRecords.length).toBeGreaterThanOrEqual(6);
        strict=start("extended-169",true,replay,true,true);
        let rejected="";try{strict.step(held.tick);}catch(e){rejected=String(e);}
        const infestation=world.objects.find(o=>o.id===a.host.id)!.traits.find(t=>t.key==="ParasiteableTrait")!.state as any;
        console.log("strict held land-bound refusal",rejected,JSON.stringify(infestation));
        // Current organic rocking cooldown serializes to null; if that independent
        // cadence defect is repaired, the opaque active movement still must refuse.
        expect(rejected).toBe(Number.isSafeInteger(infestation.damageTickCooldown) && infestation.damageTickCooldown>=0
            ?"Error: Cannot restore unit order task unclassified-plain-move":"Error: Invalid parasiteable state");
        expect(a.read()).toEqual(held);expect(captureWorldState(a.game)).toEqual(world);expect(captureExtensionState(a.game)).toEqual(extension);
        strict.dispose();strict=undefined;
        replay.worldState=undefined;replay.extensionState=undefined;
        b=start("extended-169",true,replay,true,true);b.step(held.tick);
        expect(b.read()).toEqual(held);expect(captureWorldState(b.game)).toEqual(world);expect(captureExtensionState(b.game)).toEqual(extension);
        expect(b.host.parasiteableTrait.getParasite()).toBe(b.trap);expect(b.trap).not.toBe(a.trap);
        const compare=(n:number)=>{for(let i=0;i<n;i++){a.step();b!.step();expect(a.read()).toEqual(b!.read());}};
        a.additionalBoard();b.additionalBoard();compare(120);
        expect(a.read().hold).toEqual([]);expect(a.read().parasite).toBe(a.trap.id);
        a.clean();b.clean();expect(a.read()).toEqual(b.read());compare(150);
        expect(a.read().hold).toEqual([a.rider.id]);expect(b.host.transportTrait.units[0]).toBe(b.rider);expect(b.rider).not.toBe(a.rider);
        a.additionalBoard();b.additionalBoard();compare(100);
        expect(a.read().hold).toEqual([a.rider.id,a.otherRider!.id]);expect(b.host.transportTrait.units[1]).toBe(b.otherRider);
        expect(captureWorldState(b.game)).toEqual(captureWorldState(a.game));expect(captureExtensionState(b.game)).toEqual(captureExtensionState(a.game));
        console.log("paired held land-bound replay",held.tick,a.read().tick);
    }finally{a.dispose();strict?.dispose();b?.dispose();}
},60000);
