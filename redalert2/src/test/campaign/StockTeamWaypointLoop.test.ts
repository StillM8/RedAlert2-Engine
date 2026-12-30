import {expect,test} from "bun:test";
import {A,B,C,samePoint,observeLoopMission,startLoopMission,type LoopMission,type LoopProgram,type LoopScope} from "@/test/helpers/StockTeamWaypointLoop";
import {ActionType} from "@/game/action/ActionType";
import {OrderType} from "@/game/order/OrderType";
import {Replay} from "@/network/gamestate/Replay";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {captureWorldState,restoreWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
const summary=(r:ReturnType<typeof observeLoopMission>)=>({initial:r.initial,spawn:r.rows.find(row=>row.actors.length),firstMove:r.rows.find(row=>row.actors.some(a=>a.tasks.includes("MoveTask"))),
    arrivals:r.events.filter(e=>e.type==="tile"&&[A,B,C].some(p=>samePoint(e.point,p))),turned:r.rows.find(row=>row.turnaround),returned:r.rows.find(row=>row.returned),final:r.rows.at(-1)!,manualTick:r.manualTick,records:r.records});
function actualSuccess(program:"loop"|"manual"){
    const r=observeLoopMission(program),s=summary(r);console.log("STOCK_TEAM_LOOP_ACTUAL",JSON.stringify({program,...s}));
    expect(s.spawn?.actors).toHaveLength(1);const actor=s.spawn!.actors[0];
    expect(s.firstMove).toBeDefined();expect(s.arrivals.map(e=>e.point)).toEqual([A,B,C,B]);
    expect(s.arrivals.every(e=>e.id===actor.id&&e.own===r.local)).toBe(true);
    expect(s.turned).toBeDefined();expect(s.returned).toBeDefined();
    expect(s.returned!.tick).toBeGreaterThan(s.turned!.tick);expect(s.arrivals[3].tick).toBeGreaterThan(s.arrivals[2].tick);
    expect(r.rows.filter(row=>row.tick<s.returned!.tick).every(row=>!row.returned&&!row.ended&&!row.forbidden)).toBe(true);
    expect(s.final.actors).toHaveLength(1);expect(s.final.actors[0]).toMatchObject({id:actor.id,hp:actor.hp,point:B,owner:r.local});
    expect(s.final.result).toEqual({victory:true,scripted:true,next:"ridge.map"});expect(s.final.turnaround&&s.final.returned).toBe(true);
    if(program==="loop"){
        expect(s.manualTick).toBeNull();expect(s.records).toEqual([]);
        const beforeJump=r.rows.find(row=>row.turnaround&&row.team.scripts?.[0]?.pc===3&&row.team.scripts[0].lastOrderTick===null&&row.actors[0]?.idle);
        expect(beforeJump).toBeDefined();const afterJump=r.rows[beforeJump!.tick+1],dispatch=r.rows[beforeJump!.tick+2];
        expect(afterJump.team.scripts?.[0]).toMatchObject({pc:1,lastOrderTick:null});
        expect(afterJump.actors[0]).toMatchObject({id:actor.id,point:C,idle:true,tasks:[]});
        expect(dispatch.team.scripts?.[0]).toMatchObject({pc:1,lastOrderTick:afterJump.tick});
        expect(dispatch.actors[0]).toMatchObject({id:actor.id,point:C,tasks:["MoveTask"]});
    }else{
        expect(s.manualTick).toBeGreaterThan(s.arrivals[2].tick);expect(s.records.filter(r=>r.type===ActionType.OrderUnits).map(r=>r.bytes[0])).toEqual([OrderType.Move]);
    }
}
test("authored stock ScriptType6 one-based backward jump makes actual route A→B→C→B and only real return wins",()=>actualSuccess("loop"));
test("existing plain moves and ordinary recorded player return after C gives actual same A→B→C→B victory",()=>actualSuccess("manual"));
test("same existing plain route reaches C but never repeats or wins",()=>{
    const r=observeLoopMission("plain", "stock",300),s=summary(r);console.log("STOCK_TEAM_LOOP_PLAIN",JSON.stringify(s));
    expect(s.arrivals.map(e=>e.point)).toEqual([A,B,C]);expect(s.final.actors[0].point).toEqual(C);expect(s.final.turnaround).toBe(true);expect(s.final.returned||s.final.ended).toBe(false);expect(s.final.team.scripts).toBeUndefined();
});
for(const [program,scope,count] of [["zero","stock",1],["negative","stock",1],["self","stock",1],["forward","stock",1],["outside","stock",1],["sparse","stock",1],["alias","stock",1],["unknown","stock",1],["flags","stock",1],["multi","stock",2],["vehicle","stock",1],["cell","stock",1],["duplicate-waypoint","stock",1],["missing-waypoint","stock",1],["single-leg","stock",1],["loop","legacy",1],["loop","phobos",1],["loop","npatch",1],["loop","multiplayer",1]] as [LoopProgram,LoopScope,number][])test("whole unsupported/malformed waypoint loop held "+program+"/"+scope,()=>{
    const r=observeLoopMission(program,scope,140),s=summary(r);console.log("STOCK_TEAM_LOOP_HELD",JSON.stringify({program,scope,...s}));
    expect(s.spawn?.actors).toHaveLength(count);expect(r.rows.every(row=>!row.team.scripts?.length&&!row.turnaround&&!row.returned&&!row.ended&&!row.forbidden&&row.actors.every(a=>!a.tasks.length))).toBe(true);
    expect(s.final.actors).toEqual(s.spawn!.actors);expect(r.events).toEqual([]);expect(s.records).toEqual([]);
});

function active(run:LoopMission){const s=run.read().team.scripts?.[0];return !!s&&s.steps[s.pc].action===3&&s.lastOrderTick!==null;}
function settled(run:LoopMission,pc:number){const row=run.read(),s=row.team.scripts?.[0];return !!s&&s.pc===pc&&s.lastOrderTick===null&&!!row.actors[0]?.idle&&samePoint(row.actors[0].point,C)&&row.turnaround&&!row.returned;}
function advanceUntil(run:LoopMission,predicate:()=>boolean,limit=380){while(!predicate()&&run.game.currentTick<limit&&!run.read().ended)run.step();expect(predicate()).toBe(true);}
function saved(run:LoopMission){const replay=new Replay();replay.unserialize(run.checkpoint(true));return replay;}
function history(run:LoopMission){const replay=new Replay();Object.assign(replay,{gameOpts:run.replay.gameOpts,name:run.replay.name,actionRecords:[...run.replay.actionRecords],eventRecords:[...run.replay.eventRecords],hashCheckpoints:[...run.replay.hashCheckpoints]});replay.finish(run.game.currentTick);const fresh=new Replay();fresh.unserialize(replay.serialize());return fresh;}
test("a genuine one-based jump to first line revisits A rather than the second line",()=>{
    const r=observeLoopMission("first","stock",430),s=summary(r);console.log("STOCK_TEAM_LOOP_FIRST",JSON.stringify(s));
    expect(s.arrivals.map(e=>e.point)).toEqual([A,B,C,A,B]);
    const jump=r.rows.find(row=>row.turnaround&&row.team.scripts?.[0]?.pc===0&&row.team.scripts[0].lastOrderTick===null);
    expect(jump).toBeDefined();expect(jump!.actors[0].point).toEqual(C);
    expect(s.final.result).toEqual({victory:true,scripted:true,next:"ridge.map"});expect(s.records).toEqual([]);
});
test("without an authored victory trigger the same actual loop repeats multiple B/C legs",()=>{
    const r=observeLoopMission("cycle","stock",390),s=summary(r);console.log("STOCK_TEAM_LOOP_CYCLE",JSON.stringify(s));
    expect(s.arrivals.map(e=>e.point)).toEqual([A,B,C,B,C,B]);
    const actor=s.spawn!.actors[0];expect(s.arrivals.every(e=>e.id===actor.id)).toBe(true);
    expect(s.final.actors[0]).toMatchObject({id:actor.id,hp:actor.hp});expect(s.final.team.scripts).toHaveLength(1);
    expect(s.final.ended).toBe(false);expect(s.records).toEqual([]);
    expect(r.triggerProof.retiredTags.filter(tag=>tag==="TAGC")).toHaveLength(1);
    expect(r.triggerProof.retiredTags.filter(tag=>tag==="TAGB")).toHaveLength(1);
    expect(r.triggerProof.pendingEvents).toBe(0);
    console.log("STOCK_TEAM_LOOP_CYCLE_TRIGGER_PROOF",JSON.stringify(r.triggerProof));
});
test("actual natural loop live repeat and record-only viewer reproduce every committed row without fabricated order",()=>{
    const live=startLoopMission("loop"),repeat=startLoopMission("loop");let viewer:LoopMission|undefined,turns:ReplayTurnManager|undefined;
    try{
        const rows=[live.read()];while(!live.read().ended&&live.game.currentTick<380){live.step();repeat.step();expect(repeat.read()).toEqual(live.read());rows.push(live.read());}
        const final=live.read(),record=history(live);expect(final.result).toEqual({victory:true,scripted:true,next:"ridge.map"});
        expect(record.gameOpts.stockTeamObjectiveScripts).toBe(true);expect(record.actionRecords).toEqual([]);expect(record.worldState).toBeUndefined();expect(record.extensionState).toBeUndefined();
        expect(Array.from(history(repeat).serialize())).toEqual(Array.from(record.serialize()));
        viewer=startLoopMission("loop","stock",undefined,true);expect(viewer.game.localPlayer).toBeUndefined();
        const factory=new ActionFactory();new ActionFactoryReg().register(factory,viewer.game,undefined);
        turns=new ReplayTurnManager(viewer.game,record,factory);turns.init();expect(viewer.read()).toEqual(rows[0]);
        for(let tick=1;tick<rows.length;tick++){turns.doGameTurn(0);expect(viewer.read()).toEqual(rows[tick]);}turns.doGameTurn(0);expect(turns.isFinished()).toBe(true);expect(viewer.read()).toEqual(final);
        console.log("STOCK_TEAM_LOOP_REPLAY",JSON.stringify({ticks:final.tick,final,hashes:record.hashCheckpoints}));
    }finally{turns?.dispose();viewer?.dispose();repeat.dispose();live.dispose();}
});
for(const phase of ["before-team","before-jump","after-jump"] as const)test("actual strict settled cold continuation "+phase,()=>{
    const live=startLoopMission("loop");let cold:LoopMission|undefined;try{
        if(phase==="before-team")live.step(10);else advanceUntil(live,()=>settled(live,phase==="before-jump"?3:1));
        const boundary=live.read(),record=saved(live);cold=startLoopMission("loop","stock",record);cold.step(boundary.tick);
        expect(cold.read()).toEqual(boundary);expect(captureWorldState(cold.game)).toEqual(captureWorldState(live.game));expect(captureExtensionState(cold.game)).toEqual(captureExtensionState(live.game));
        let continued=0;while(!live.read().ended&&live.game.currentTick<380){live.step();cold.step();continued++;expect(cold.read()).toEqual(live.read());}
        expect(live.read().result).toEqual({victory:true,scripted:true,next:"ridge.map"});console.log("STOCK_TEAM_LOOP_SETTLED",JSON.stringify({phase,boundary,continued,final:live.read()}));
    }finally{cold?.dispose();live.dispose();}
});
test("actual in-flight loop MoveTask checkpoint remains fail-closed before mutation even if script/order omitted",()=>{
    const live=startLoopMission("loop");try{
        advanceUntil(live,()=>active(live));live.step(8);const row=live.read(),id=row.actors[0].id;
        expect(active(live)).toBe(true);expect(row.actors[0].tasks).toEqual(["MoveTask"]);expect(row.actors[0].idle).toBe(false);
        const world=captureWorldState(live.game),ext=captureExtensionState(live.game),record=saved(live),strict=(s:typeof world)=>restoreWorldState(live.game,s,{strict:true});
        expect(()=>strict(world)).toThrow(/active stock team waypoint loop/);
        const missing=structuredClone(world);delete (missing as any).teamState.scripts;
        expect(()=>strict(missing)).toThrow(/stock team cell script/);
        const cursor=structuredClone(world);(cursor as any).teamState.scripts[0].pc=1;
        expect(()=>strict(cursor)).toThrow(/stock team cell script/);
        const missingMove=structuredClone(world),actor=(missingMove as any).objects.find((x:any)=>x.id===id);
        const find=(o:any):any=>!o||typeof o!=="object"?undefined:Array.isArray(o.tasks)&&o.tasks.some((t:any)=>t.type==="move")?o:Object.values(o).map(find).find(Boolean);
        const order=find(actor);expect(order).toBeDefined();const actual=structuredClone(order.tasks);order.tasks=[];
        expect(()=>strict(missingMove)).toThrow(/active stock team waypoint loop/);
        expect(captureWorldState(live.game)).toEqual(world);expect(captureExtensionState(live.game)).toEqual(ext);expect(live.read()).toEqual(row);
        let cold:LoopMission|undefined;try{expect(()=>{cold=startLoopMission("loop","stock",record);cold.step(row.tick);}).toThrow(/active stock team waypoint loop/);}finally{cold?.dispose();}
        console.log("STOCK_TEAM_LOOP_ACTIVE_HELD",JSON.stringify({row,actual:actual.map((t:any)=>({type:t.type,targetTile:t.targetTile,status:t.status}))}));
    }finally{live.dispose();}
});
for(const kind of ["stop","replace"] as const)test("actual ordinary player "+kind+" during the loop aborts autonomous script without false return",()=>{
    const run=startLoopMission("loop");try{
        advanceUntil(run,()=>active(run));run.step(8);const pending=run.read(),id=pending.actors[0].id;
        if(kind==="stop")run.actions.orderUnits([id],OrderType.Stop);else run.actions.orderUnits([id],OrderType.Move,B[0],B[1]);
        run.step(200);const final=run.read(),orders=run.replay.actionRecords.filter(r=>r.actionType===ActionType.OrderUnits);
        expect(orders.map(r=>r.data[0])).toEqual([kind==="stop"?OrderType.Stop:OrderType.Move]);expect(final.actors[0]).toMatchObject({id,hp:pending.actors[0].hp});
        expect(final.team.scripts).toBeUndefined();expect(final.turnaround||final.returned||final.ended).toBe(false);
        if(kind==="replace")expect(final.actors[0].point).toEqual(B);else expect(samePoint(final.actors[0].point,C)).toBe(false);
        console.log("STOCK_TEAM_LOOP_INTERRUPTED",JSON.stringify({kind,pending,final,records:orders.map(r=>({tick:r.tick,bytes:Array.from(r.data)}))}));
    }finally{run.dispose();}
});
test("actual authored tagged death of recruited actor while moving prevents loop and false return",()=>{
    const run=startLoopMission("destroy");try{
        const initial=run.read(),rows=[initial];while(run.game.currentTick<150){run.step();rows.push(run.read());}
        const moved=rows.find(r=>r.actors.some(a=>a.tasks.includes("MoveTask"))),dead=run.events.find(e=>e.type==="destroy"&&e.id===initial.actors[0]?.id),final=run.read();
        expect(initial.actors).toHaveLength(1);expect(moved).toBeDefined();expect(dead).toBeDefined();expect(dead!.tick).toBeGreaterThan(moved!.tick);
        expect(final.actors).toEqual([]);expect(final.team.scripts).toBeUndefined();expect(rows.every(r=>!r.turnaround&&!r.returned&&!r.ended)).toBe(true);
        console.log("STOCK_TEAM_LOOP_ACTOR_LOST",JSON.stringify({initial,moved,dead,final}));
    }finally{run.dispose();}
});

test("actual Stop of the returning B leg after the C cell armed its objective cannot falsely win",()=>{
    const run=startLoopMission("loop");try{
        advanceUntil(run,()=>settled(run,1));run.step();run.step(8);const pending=run.read(),id=pending.actors[0].id;
        expect(active(run)).toBe(true);expect(pending.turnaround).toBe(true);expect(pending.returned).toBe(false);
        run.actions.orderUnits([id],OrderType.Stop);run.step(120);const final=run.read(),orders=run.replay.actionRecords.filter(r=>r.actionType===ActionType.OrderUnits);
        expect(orders.map(r=>r.data[0])).toEqual([OrderType.Stop]);expect(final.actors[0]).toMatchObject({id,hp:pending.actors[0].hp});
        expect(final.team.scripts).toBeUndefined();expect(final.turnaround).toBe(true);expect(final.returned||final.ended).toBe(false);
        expect(run.events.filter(e=>e.type==="tile"&&samePoint(e.point,B))).toHaveLength(1);
        console.log("STOCK_TEAM_LOOP_RETURN_INTERRUPTED",JSON.stringify({pending,final,records:orders.map(r=>({tick:r.tick,bytes:Array.from(r.data)}))}));
    }finally{run.dispose();}
});
