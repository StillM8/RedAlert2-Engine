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
import {OrderType} from "@/game/order/OrderType";
import {SoloPlayTurnManager} from "@/network/gamestate/SoloPlayTurnManager";
import {rules,art,solidOverlayPack} from "../helpers/AuthoredRelayContent";
import type {NpatchEdition} from "@/extensions/npatch/Edition";

function start(edition:NpatchEdition,paralyze=true,resume?:Replay) {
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
0=Blue,TRAP,256,19,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
1=Amber,VAN,256,22,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
2=Amber,CLEANER,256,26,22,64,Guard,None,0,-1,0,0,0,-1,None,None,None,0
[Infantry]
0=Amber,MECHANIC,256,25,22,1,Guard,0,None,0,0,0,0,0
`);
    for(const t of map.tiles) if(t && t.rx>=20&&t.rx<=23&&t.ry>=20&&t.ry<=24) t.tileNum=1;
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
    const read=()=>({tick:game.currentTick,hash:game.getHash(),tile:[host.tile.rx,host.tile.ry],zone:host.zone,hp:host.healthTrait.getHitPoints(),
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
    const fresh=()=>{active=a;aa.orderUnits([rider.id],OrderType.EnterTransport,host.id);};
    const save=()=>{const r=new Replay();Object.assign(r,{name:replay.name,gameOpts:options,actionRecords:replay.actionRecords.map(x=>({...x})),worldState:captureWorldState(game),extensionState:captureExtensionState(game)});r.finish(game.currentTick);return r.serialize();};
    return {game,host,trap,rider,read,step,wait,queuedBoard,attack,clean,fresh,save,restore,dispose(){a.dispose();b.dispose();game.dispose();}};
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
