// Genuine authored baseline controls and narrow ordinary timed-guard tests.
import {expect,test} from "bun:test";
import {A,B,C,samePoint,observeGuardMission,startGuardMission,type GuardMission,type GuardVariant,type GuardScope} from "@/test/helpers/StockTeamTimedGuard";
import {GameSpeed} from "@/game/GameSpeed";
import {ActionType} from "@/game/action/ActionType";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";

type Observation=ReturnType<typeof observeGuardMission>;
const stage=(r:Observation["rows"][number])=>r.team.scripts?.[0];
const timing=(r:Observation)=>r.rows.find(row=>stage(row)?.steps[stage(row)!.pc]?.action===5&&stage(row)!.lastOrderTick!==null);
function summary(r:Observation){return {spawn:r.rows.find(row=>row.actors.length),firstMove:r.rows.find(row=>row.actors.some(a=>a.tasks.includes("MoveTask"))),
    arrivals:r.events.filter(e=>e.type==="tile"&&[A,B].some(p=>samePoint(e.point,p))),guard:timing(r),armed:r.rows.find(row=>row.armed),
    finish:r.rows.at(-1)!,fires:r.events.filter(e=>e.type==="fire"),records:r.records};}
for(const seconds of [1,2,3,10,120])test("desired actual ordinary ScriptType5 "+seconds+" raw seconds uses native-rate frame countdown",()=>{
    const r=observeGuardMission(seconds,"timed","stock",Math.max(350,seconds*15+200)),s=summary(r);console.log("STOCK_TEAM_TIMED_GUARD_ACTUAL",JSON.stringify({seconds,...s}));
    expect(s.spawn?.actors).toHaveLength(1);const actor=s.spawn!.actors[0];
    // Baseline should genuinely spawn but hold this entire unsupported script.
    expect(s.guard).toBeDefined();
    const first=s.guard!,start=stage(first)!.lastOrderTick!,duration=seconds*GameSpeed.BASE_TICKS_PER_SECOND;
    expect(GameSpeed.BASE_TICKS_PER_SECOND).toBe(15);expect(first.tick).toBe(start+1);
    const interval=r.rows.filter(row=>row.tick>=start+1&&row.tick<=start+duration);
    expect(interval).toHaveLength(duration);
    for(const row of interval){
        expect(stage(row)).toMatchObject({pc:1,lastOrderTick:start,members:[actor.id]});
        expect(row.actors).toEqual([{...actor,point:A,idle:true,tasks:[],ordinaryGuard:true,weapon:"HoldProbe"}]);
        expect(row.armed).toBe(true);expect(row.arrived||row.ended).toBe(false);
    }
    // Committed row T+D+1 follows expiration pass T+D; the actual B order
    // first appears in row T+D+2, issued on pass T+D+1.
    const expired=r.rows[start+duration+1],dispatched=r.rows[start+duration+2];
    expect(stage(expired)).toMatchObject({pc:2,lastOrderTick:null});
    expect(expired.actors[0]).toMatchObject({id:actor.id,point:A,idle:true,tasks:[],ordinaryGuard:true});
    expect(stage(dispatched)).toMatchObject({pc:2,lastOrderTick:start+duration+1});
    expect(dispatched.actors[0]).toMatchObject({id:actor.id,point:A,idle:false,tasks:["MoveTask"]});
    expect(s.arrivals.map(e=>e.point)).toEqual([A,B]);expect(s.arrivals.every(e=>e.id===actor.id&&e.owner===r.local)).toBe(true);
    expect(s.arrivals[1].tick).toBeGreaterThan(start+duration+1);expect(s.fires).toEqual([]);
    expect(s.finish.actors[0]).toMatchObject({id:actor.id,hp:actor.hp,point:B,owner:r.local,ordinaryGuard:true});
    expect(s.finish.result).toEqual({victory:true,scripted:true,next:"ridge.map"});
    expect(r.rows.some(row=>row.arrived&&row.tick<s.arrivals[1].tick)).toBe(false);expect(s.records).toEqual([]);
});
test("independent existing two-waypoint no-guard program reaches real A then B and wins without a guard instruction",()=>{
    const r=observeGuardMission(2,"plain"),s=summary(r);console.log("STOCK_TEAM_TIMED_GUARD_PLAIN",JSON.stringify(s));
    expect(s.guard).toBeUndefined();expect(s.spawn?.actors).toHaveLength(1);expect(s.arrivals.map(e=>e.point)).toEqual([A,B]);
    expect(s.arrivals.every(e=>e.id===s.spawn!.actors[0].id)).toBe(true);expect(s.finish.result).toEqual({victory:true,scripted:true,next:"ridge.map"});expect(s.records).toEqual([]);
    expect(r.rows.every(row=>!stage(row)?.steps.some(step=>step.action===5))).toBe(true);
    expect(s.finish.actors[0].ordinaryGuard).toBe(true);expect(s.fires).toEqual([]);
});
for(const [variant,scope,count] of [["zero","stock",1],["negative","stock",1],["too-long","stock",1],["huge","stock",1],["repeat","stock",1],["tail","stock",1],
    ["sparse","stock",1],["alias","stock",1],["multi","stock",2],["vehicle","stock",1],["area","stock",1],["unarmed","stock",1],
    ["same-waypoint","stock",1],["missing-waypoint","stock",1],["timed","legacy",1],["timed","phobos",1],
    ["timed","npatch",1],["timed","multiplayer",1]] as [GuardVariant,GuardScope,number][])test("held timed guard scope "+variant+"/"+scope,()=>{
    const r=observeGuardMission(2,variant,scope,150),s=summary(r);console.log("STOCK_TEAM_TIMED_GUARD_HELD",JSON.stringify({variant,scope,...s}));
    expect(s.spawn?.actors).toHaveLength(count);expect(r.rows.every(row=>!stage(row)&&!row.armed&&!row.arrived&&!row.ended)).toBe(true);
    expect(s.arrivals).toEqual([]);expect(s.records).toEqual([]);
});
test("independent existing ordinary idle Guard with nearby real hostile target can actually fire",()=>{
    const r=observeGuardMission(2,"plain-threat"),s=summary(r);console.log("STOCK_TEAM_TIMED_GUARD_REAL_THREAT_CONTROL",JSON.stringify(s));
    expect(s.spawn?.actors).toHaveLength(1);expect(s.arrivals.map(e=>e.point)).toEqual([A]);
    expect(s.fires.some(e=>e.id===s.spawn!.actors[0].id&&e.weapon==="HoldProbe")).toBe(true);
    expect(s.finish.actors[0].ordinaryGuard).toBe(true);expect(s.finish.arrived||s.finish.ended).toBe(false);
});
test("nearby actual hostile threat is not qualified as quiet stationary ScriptType5",()=>{
    const r=observeGuardMission(2,"near-threat"),s=summary(r);console.log("STOCK_TEAM_TIMED_GUARD_NEAR_THREAT",JSON.stringify(s));
    const independent=summary(observeGuardMission(2,"plain-threat"));
    expect(s.spawn?.actors).toHaveLength(1);expect(s.arrivals.map(e=>e.point)).toEqual([A]);
    expect(s.firstMove).toBeDefined();expect(s.guard).toBeUndefined();expect(s.finish.team.scripts).toBeUndefined();
    expect(s.finish.actors[0]).toMatchObject({id:s.spawn!.actors[0].id,point:A,ordinaryGuard:true});
    expect(s.fires.length).toBeGreaterThan(0);expect(s.fires).toEqual(independent.fires);
    expect(s.finish.arrived||s.finish.ended).toBe(false);expect(s.records).toEqual([]);
});
test("actual action7 ordinary human reinforcement retains its genuine spawn AreaGuard and no timed script starts",()=>{
    const r=observeGuardMission(2,"reinforcement","stock",150),s=summary(r);console.log("STOCK_TEAM_TIMED_GUARD_REINFORCEMENT_HELD",JSON.stringify(s));
    expect(s.spawn?.actors).toHaveLength(1);expect(s.spawn!.tick).toBeGreaterThan(0);
    expect(s.spawn!.actors[0]).toMatchObject({defaultArea:false,guardMode:true,guardAnchor:[19,19],ordinaryGuard:false,point:[19,19]});
    expect(r.rows.every(row=>!stage(row)&&!row.armed&&!row.arrived&&!row.ended)).toBe(true);
    expect(s.arrivals).toEqual([]);expect(s.records).toEqual([]);
});
function advance(run:GuardMission,predicate:()=>boolean,limit=350){
    while(!predicate()&&run.game.currentTick<limit&&!run.read().ended)run.step();expect(predicate()).toBe(true);
}
function guardActive(run:GuardMission){const s=stage(run.read());return !!s&&s.steps[s.pc]?.action===5&&s.lastOrderTick!==null;}
function settled(run:GuardMission,pc:number){const row=run.read(),s=stage(row);return !!s&&s.pc===pc&&s.lastOrderTick===null&&!!row.actors[0]?.idle&&samePoint(row.actors[0].point,A);}
test("candidate actual recorded Move during guard retires script rather than reaching B",()=>{
    const run=startGuardMission(3);try{
        advance(run,()=>guardActive(run));run.step(5);const interrupted=run.read(),actor=interrupted.actors[0];run.moveElsewhere();run.step(200);
        const final=run.read(),orders=run.replay.actionRecords.filter(r=>r.actionType===ActionType.OrderUnits);
        expect(orders.map(r=>r.data[0])).toEqual([OrderType.Move]);expect(final.actors[0]).toMatchObject({id:actor.id,hp:actor.hp,point:C});
        expect(final.team.scripts).toBeUndefined();expect(final.armed).toBe(true);expect(final.arrived||final.ended).toBe(false);
        expect(run.events.some(e=>e.type==="tile"&&samePoint(e.point,B))).toBe(false);
        console.log("STOCK_TEAM_TIMED_GUARD_INTERRUPTED",JSON.stringify({interrupted,final,orders:orders.map(r=>({tick:r.tick,bytes:Array.from(r.data)}))}));
    }finally{run.dispose();}
});
for(const leg of [0,2])test("actual Stop during timed guard program's moving leg "+leg+" terminates the script",()=>{
    const run=startGuardMission();try{
        advance(run,()=>{const row=run.read(),s=stage(row);return !!s&&s.pc===leg&&s.lastOrderTick!==null&&row.actors[0]?.tasks.includes("MoveTask");});
        run.step(8);const pending=run.read(),actor=pending.actors[0];
        run.actions.orderUnits([actor.id],OrderType.Stop);run.step(180);
        const final=run.read(),orders=run.replay.actionRecords.filter(r=>r.actionType===ActionType.OrderUnits);
        expect(orders.map(r=>r.data[0])).toEqual([OrderType.Stop]);expect(final.actors[0]).toMatchObject({id:actor.id,hp:actor.hp,ordinaryGuard:true});
        expect(final.team.scripts).toBeUndefined();expect(final.arrived||final.ended).toBe(false);
        expect(run.events.some(e=>e.type==="tile"&&samePoint(e.point,B))).toBe(false);
        console.log("STOCK_TEAM_TIMED_GUARD_LEG_STOP",JSON.stringify({leg,pending,final,orders:orders.map(r=>({tick:r.tick,bytes:Array.from(r.data)}))}));
    }finally{run.dispose();}
});
test("candidate tagged actual actor death during timed guard cannot produce exit objective",()=>{
    const r=observeGuardMission(3,"destroy"),s=summary(r),death=r.events.find(e=>e.type==="destroy");console.log("STOCK_TEAM_TIMED_GUARD_DEATH",JSON.stringify({death,...s}));
    expect(s.guard).toBeDefined();expect(death).toBeDefined();const start=stage(s.guard!)!.lastOrderTick!;
    expect(death!.tick).toBeGreaterThan(start);expect(death!.tick).toBeLessThan(start+45);
    expect(death!.id).toBe(s.spawn!.actors[0].id);expect(s.finish.actors).toEqual([]);expect(s.finish.team.scripts).toBeUndefined();expect(s.finish.arrived||s.finish.ended).toBe(false);
});
function recorded(run:GuardMission){
    const replay=new Replay();Object.assign(replay,{gameOpts:run.replay.gameOpts,name:run.replay.name,actionRecords:[...run.replay.actionRecords],eventRecords:[...run.replay.eventRecords],hashCheckpoints:[...run.replay.hashCheckpoints]});
    replay.finish(run.game.currentTick);const copy=new Replay();copy.unserialize(replay.serialize());return copy;
}
test("candidate actual repeat and record-only viewer reproduce every guard frame with no invented player orders",()=>{
    const live=startGuardMission(),repeat=startGuardMission();let viewer:GuardMission|undefined,turns:ReplayTurnManager|undefined;
    try{
        const rows=[live.read()];while(!live.read().ended&&live.game.currentTick<350){live.step();repeat.step();expect(repeat.read()).toEqual(live.read());rows.push(live.read());}
        const final=live.read(),record=recorded(live);expect(final.result).toEqual({victory:true,scripted:true,next:"ridge.map"});
        expect(record.gameOpts.stockTeamObjectiveScripts).toBe(true);expect(record.actionRecords).toEqual([]);
        expect(Array.from(recorded(repeat).serialize())).toEqual(Array.from(record.serialize()));
        viewer=startGuardMission(2,"timed","stock",undefined,true);expect(viewer.game.localPlayer).toBeUndefined();
        const factory=new ActionFactory();new ActionFactoryReg().register(factory,viewer.game,undefined);
        turns=new ReplayTurnManager(viewer.game,record,factory);turns.init();expect(viewer.read()).toEqual(rows[0]);
        for(let tick=1;tick<rows.length;tick++){turns.doGameTurn(0);expect(viewer.read()).toEqual(rows[tick]);}
        turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);expect(viewer.read()).toEqual(final);
    }finally{turns?.dispose();viewer?.dispose();repeat.dispose();live.dispose();}
});
for(const phase of ["before-team","before-guard","after-expiration"] as const)test("candidate strict cold continuation only settled "+phase,()=>{
    const live=startGuardMission();let cold:GuardMission|undefined;try{
        if(phase==="before-team")live.step(10);else advance(live,()=>settled(live,phase==="before-guard"?1:2));
        const boundary=live.read(),record=new Replay();record.unserialize(live.checkpoint(true));cold=startGuardMission(2,"timed","stock",record);cold.step(boundary.tick);
        expect(cold.read()).toEqual(boundary);expect(captureWorldState(cold.game)).toEqual(captureWorldState(live.game));expect(captureExtensionState(cold.game)).toEqual(captureExtensionState(live.game));
        while(!live.read().ended&&live.game.currentTick<350){live.step();cold.step();expect(cold.read()).toEqual(live.read());}
        expect(live.read().result).toEqual({victory:true,scripted:true,next:"ridge.map"});
    }finally{cold?.dispose();live.dispose();}
});
test("candidate active timed guard strict restore and omitted witness fail closed before world mutation",()=>{
    const live=startGuardMission();try{
        advance(live,()=>guardActive(live));live.step(8);const row=live.read(),world=captureWorldState(live.game),ext=captureExtensionState(live.game);
        const record=new Replay();record.unserialize(live.checkpoint(true));
        const strict=(state:typeof world)=>restoreWorldState(live.game,state,{strict:true});
        expect(()=>strict(world)).toThrow(/active stock team timed guard/);
        const missing=structuredClone(world);delete (missing as any).teamState.scripts;expect(()=>strict(missing)).toThrow(/stock team cell script/);
        const changed=structuredClone(world);(changed as any).teamState.scripts[0].lastOrderTick--;expect(()=>strict(changed)).toThrow(/stock team cell script/);
        expect(captureWorldState(live.game)).toEqual(world);expect(captureExtensionState(live.game)).toEqual(ext);expect(live.read()).toEqual(row);
        let cold:GuardMission|undefined;try{expect(()=>{cold=startGuardMission(2,"timed","stock",record);cold.step(row.tick);}).toThrow(/active stock team timed guard/);}finally{cold?.dispose();}
    }finally{live.dispose();}
});

for(const leg of [0,2])test("candidate in-flight ordinary waypoint leg "+leg+" remains strict snapshot held",()=>{
    const live=startGuardMission();try{
        advance(live,()=>{const row=live.read(),s=stage(row);return !!s&&s.pc===leg&&s.lastOrderTick!==null&&row.actors[0]?.tasks.includes("MoveTask");});
        const row=live.read(),world=captureWorldState(live.game),ext=captureExtensionState(live.game);
        expect(()=>restoreWorldState(live.game,world,{strict:true})).toThrow(/active stock team timed guard/);
        expect(captureWorldState(live.game)).toEqual(world);expect(captureExtensionState(live.game)).toEqual(ext);expect(live.read()).toEqual(row);
    }finally{live.dispose();}
});
