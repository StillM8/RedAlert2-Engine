import { expect, test } from "bun:test";
import { goal, observeTransportMission, startTransportMission, type TransportMission, type TransportProgram, type TransportScope } from "@/test/helpers/StockTeamTransportScript";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { captureWorldState,restoreWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState } from "@/game/state/ExtensionStateSnapshot";
const by=(r:ReturnType<typeof observeTransportMission>["rows"][number],name:string)=>r.members.find(m=>m.name===name)!;

function summarize(result:ReturnType<typeof observeTransportMission>) {
    const spawned=result.rows.find(r=>r.members.length),boarding=result.rows.find(r=>r.members.some(m=>m.tasks.includes("EnterTransportTask"))),
        loaded=result.rows.find(r=>r.members.some(m=>m.hold.length)),arrival=result.rows.find(r=>by(r,"VAN")?.pos.join(",")===goal.join(",")),
        final=result.rows.at(-1)!;
    return {initial:result.initial,spawned,boarding,loaded,arrival,final,events:result.events,records:result.records};
}
test("stock 14,0 boards physically, moves the real hold, unloads and transfers same courier before scripted victory",()=>{
    const result=observeTransportMission("board");
    const report=summarize(result);
    console.log("STOCK_TEAM_BOARD_ACTUAL",JSON.stringify(report));
    const {spawned,boarding,loaded,arrival,final}=report;
    expect(spawned?.members).toHaveLength(2);
    expect(spawned?.members.every(m=>m.spawned&&m.inWorld&&!m.limbo)).toBe(true);
    expect(spawned?.members.every(m=>!m.hold.length)).toBe(true);
    expect(boarding).toBeDefined();
    expect(loaded).toBeDefined();
    expect(arrival).toBeDefined();
    const host=by(spawned!,"VAN"),rider=by(spawned!,"MECHANIC");
    const queued=result.rows.find(r=>by(r,"VAN")?.load.includes(rider.id));
    expect(queued).toBeDefined();
    expect(queued!.tick).toBeGreaterThan(boarding!.tick);
    expect(queued!.tick).toBeLessThan(loaded!.tick);
    expect(result.rows.some(r=>r.tick<loaded!.tick&&by(r,"MECHANIC")?.pos.join(",")!==rider.pos.join(","))).toBe(true);
    expect(by(loaded!,"VAN").hold).toEqual([rider.id]);
    expect(by(loaded!,"MECHANIC")).toMatchObject({id:rider.id,spawned:false,inWorld:false,limbo:true});
    expect(by(arrival!,"VAN").id).toBe(host.id);
    expect(report.events.filter((e:any)=>e.type==="enter")).toEqual([{type:"enter",tick:expect.any(Number),host:host.id}]);
    expect(report.events.filter((e:any)=>e.type==="enterObject")).toEqual([{type:"enterObject",tick:expect.any(Number),host:host.id,rider:rider.id}]);
    expect(report.events.filter((e:any)=>e.type==="leave")).toEqual([{type:"leave",tick:expect.any(Number),host:host.id}]);
    expect(result.rows.filter(r=>r.tick<arrival!.tick).every(r=>!r.objective&&!r.ended)).toBe(true);
    expect(by(final,"VAN")).toMatchObject({id:host.id,owner:host.owner,hp:host.hp,hold:[]});
    expect(by(final,"MECHANIC")).toMatchObject({id:rider.id,owner:result.local,hp:rider.hp,spawned:true,inWorld:true,limbo:false});
    expect(final.result).toEqual({victory:true,scripted:true,next:"ridge.map"});
    expect(final.objective).toBe(true);
});
test("previous implicit cargo program still launches already loaded and delivers the same passenger",()=>{
    const r=observeTransportMission("preloaded"),report=summarize(r);
    console.log("STOCK_TEAM_PRELOADED_CONTROL",JSON.stringify(report));
    const {spawned,final}=report;
    expect(spawned?.members).toHaveLength(2);
    const rider=by(spawned!,"MECHANIC");
    expect(by(spawned!,"VAN").hold).toEqual([rider.id]);
    expect(by(final,"MECHANIC")).toMatchObject({id:rider.id,owner:r.local,spawned:true,limbo:false});
    expect(final.result).toEqual({victory:true,scripted:true,next:"ridge.map"});
});
test("plain previously supported waypoint script still delivers ordinary foot member and wins",()=>{
    const r=observeTransportMission("foot"),report=summarize(r);
    console.log("STOCK_TEAM_FOOT_CONTROL",JSON.stringify(report));
    expect(report.spawned?.members).toHaveLength(1);
    expect(by(report.final,"MECHANIC")).toMatchObject({pos:goal,owner:r.local,spawned:true});
    expect(report.final.result).toEqual({victory:true,scripted:true,next:"ridge.map"});
});
const held:[TransportProgram,TransportScope,number][]=[
    ["arg","stock",2],["tail","stock",2],["repeat","stock",2],["late","stock",2],["multi","stock",3],["no-host","stock",1],
    ["no-fit","stock",2],["board","legacy",2],["board","phobos",2],["board","npatch",2],["board","multiplayer",2],
];
for(const [program,scope,count] of held)test("whole unsupported transport program stays held: "+program+"/"+scope,()=>{
    const r=observeTransportMission(program,scope,140),report=summarize(r);
    console.log("STOCK_TEAM_BOARD_HELD",JSON.stringify({program,scope,...report}));
    expect(report.spawned?.members).toHaveLength(count);
    expect(r.rows.every(row=>!row.objective&&!row.ended&&!row.team.scripts?.length&&
        row.members.every(m=>m.spawned&&!m.limbo&&!m.hold.length&&!m.load.length&&!m.tasks.length))).toBe(true);
    expect(report.final.members).toEqual(report.spawned!.members);
    expect(report.events.filter((e:any)=>["enter","enterObject","leave"].includes(e.type))).toEqual([]);
});

function recordedCheckpoint(run:TransportMission):Replay{
    const record=new Replay();
    record.unserialize(run.checkpoint(true));
    return record;
}
function historyOnly(run:TransportMission):Replay{
    const record=new Replay();
    Object.assign(record,{gameOpts:run.replay.gameOpts,name:run.replay.name,
        actionRecords:[...run.replay.actionRecords],eventRecords:[...run.replay.eventRecords],
        hashCheckpoints:[...run.replay.hashCheckpoints]});
    record.finish(run.game.currentTick);
    const bytes=record.serialize(),fresh=new Replay();fresh.unserialize(bytes);return fresh;
}
test("real recorded campaign selection plus timer/team task replay reproduces every world and PRNG row through victory",()=>{
    const live=startTransportMission("board"),repeat=startTransportMission("board");
    let viewer:TransportMission|undefined,turns:ReplayTurnManager|undefined;
    try{
        const rows=[live.read()];
        live.select("primary");repeat.select("primary");
        while(!live.read().ended&&live.game.currentTick<430){
            live.step();repeat.step();
            expect(repeat.read()).toEqual(live.read());rows.push(live.read());
        }
        const final=live.read(),record=historyOnly(live);
        expect(final.result).toEqual({victory:true,scripted:true,next:"ridge.map"});
        expect(record.gameOpts.stockTeamObjectiveScripts).toBe(true);
        expect(record.worldState).toBeUndefined();expect(record.extensionState).toBeUndefined();
        expect(record.actionRecords.map(r=>[r.tick,r.actionType])).toEqual([[0,16]]);
        expect(record.finishedTick).toBe(final.tick);
        const repeatBytes=historyOnly(repeat).serialize();
        expect(Array.from(repeatBytes)).toEqual(Array.from(record.serialize()));
        viewer=startTransportMission("board","stock",undefined,true);
        expect(viewer.game.localPlayer).toBeUndefined();
        const factory=new ActionFactory();new ActionFactoryReg().register(factory,viewer.game,undefined);
        turns=new ReplayTurnManager(viewer.game,record,factory);turns.init();
        expect(viewer.read()).toEqual(rows[0]);
        for(let tick=1;tick<rows.length;tick++){
            turns.doGameTurn(0);expect(viewer.read()).toEqual(rows[tick]);
        }
        turns.doGameTurn(0);
        expect(turns.isFinished()).toBe(true);
        expect(viewer.read()).toEqual(final);
        console.log("STOCK_TEAM_BOARD_REPLAY",JSON.stringify({ticks:final.tick,final,actions:record.actionRecords.map(r=>({tick:r.tick,type:r.actionType,bytes:Array.from(r.data)})),hashes:record.hashCheckpoints}));
    }finally{turns?.dispose();viewer?.dispose();repeat.dispose();live.dispose();}
});

for(const tick of [10,45]) test("strict cold recorded continuation at actual boundary "+tick,()=>{
    const live=startTransportMission("board");
    let cold:TransportMission|undefined;
    try{
        live.select("primary");live.step(tick);
        const boundary=live.read(),record=recordedCheckpoint(live);
        cold=startTransportMission("board","stock",record);
        cold.step(tick);
        expect(cold.read()).toEqual(boundary);
        expect(captureWorldState(cold.game)).toEqual(captureWorldState(live.game));
        expect(captureExtensionState(cold.game)).toEqual(captureExtensionState(live.game));
        let continued=0;
        while(!live.read().ended&&live.game.currentTick<430){
            live.step();cold.step();continued++;
            expect(cold.read()).toEqual(live.read());
        }
        expect(live.read().result).toEqual({victory:true,scripted:true,next:"ridge.map"});
        console.log("STOCK_TEAM_BOARD_SETTLED_SAVE",JSON.stringify({boundary,continued,final:live.read()}));
    }finally{cold?.dispose();live.dispose();}
});

test("actual active scripted boarding remains fail-closed; omitted task or script cannot authorize it",()=>{
    const live=startTransportMission("board");
    try{
        live.select("primary");
        for(let i=0;i<100&&!live.read().members.some(m=>m.load.length);i++)live.step();
        const row=live.read();
        expect(row.team.scripts?.[0]?.pc).toBe(0);
        expect(typeof row.team.scripts?.[0]?.lastOrderTick).toBe("number");
        expect(row.members.some(m=>m.tasks.includes("EnterTransportTask"))).toBe(true);
        const world=captureWorldState(live.game),ext=captureExtensionState(live.game);
        const record=recordedCheckpoint(live);
        const rider=by(row,"MECHANIC");
        const strictRestore=(s:typeof world)=>restoreWorldState(live.game,s,{strict:true});
        expect(()=>strictRestore(world)).toThrow(/active stock team boarding|unclassified-task/);
        const omittedScript=structuredClone(world);delete (omittedScript as any).teamState.scripts;
        expect(()=>strictRestore(omittedScript)).toThrow(/stock team cell script/);
        const omittedTask=structuredClone(world);
        const saved=(omittedTask as any).objects.find((o:any)=>o.id===rider.id);
        // Locate the uniquely captured order trait's actual task descriptor.
        const contained=(obj:any):any=>!obj||typeof obj!=="object"?undefined:
            Array.isArray(obj.tasks)&&obj.tasks.some((task:any)=>task?.type==="unclassified-task")?obj:
            Object.values(obj).map(contained).find(Boolean);
        const order=contained(saved);expect(order).toBeDefined();order.tasks=[];
        expect(()=>strictRestore(omittedTask)).toThrow(/active stock team boarding|stock team cell script/);
        expect(captureWorldState(live.game)).toEqual(world);
        expect(captureExtensionState(live.game)).toEqual(ext);
        expect(live.read()).toEqual(row);
        let cold:TransportMission|undefined;
        try{expect(()=>{cold=startTransportMission("board","stock",record);cold.step(row.tick);}).toThrow(/active stock team boarding|unclassified-task/);}
        finally{cold?.dispose();}
        console.log("STOCK_TEAM_BOARD_ACTIVE_HELD",JSON.stringify({row,actualTask:contained((world as any).objects.find((o:any)=>o.id===rider.id))}));
    }finally{live.dispose();}
});

test("stock action4 recruits the exact existing carrier and rider, with no respawn or replacement",()=>{
    const r=observeTransportMission("recruit"),report=summarize(r);
    console.log("STOCK_TEAM_BOARD_RECRUIT",JSON.stringify(report));
    expect(report.initial.members).toHaveLength(2);
    const host=by(report.initial,"VAN"),rider=by(report.initial,"MECHANIC");
    expect(report.boarding).toBeDefined();
    expect(by(report.loaded!,"VAN").hold).toEqual([rider.id]);
    expect(by(report.final,"VAN")).toMatchObject({id:host.id,hp:host.hp,owner:host.owner});
    expect(by(report.final,"MECHANIC")).toMatchObject({id:rider.id,hp:rider.hp,owner:r.local,spawned:true,limbo:false});
    expect(report.final.result).toEqual({victory:true,scripted:true,next:"ridge.map"});
    expect(r.rows.every(row=>row.members.length===2)).toBe(true);
});
test("actual authored destruction of the recruited carrier during approach aborts the delivery, not its objective",()=>{
    const r=observeTransportMission("recruit-lost","stock",240),report=summarize(r);
    console.log("STOCK_TEAM_BOARD_CARRIER_LOST",JSON.stringify(report));
    const host=by(report.initial,"VAN"),rider=by(report.initial,"MECHANIC");
    expect(report.boarding).toBeDefined();
    const lost=r.events.find((e:any)=>e.type==="destroy"&&e.id===host.id) as any;
    expect(lost).toBeDefined();expect(lost.tick).toBeGreaterThan(report.boarding!.tick);
    expect(report.loaded).toBeUndefined();
    expect(report.final.members).toHaveLength(1);
    expect(by(report.final,"MECHANIC")).toMatchObject({id:rider.id,hp:rider.hp,owner:host.owner,spawned:true,limbo:false});
    expect(report.final.team.scripts).toBeUndefined();
    expect(r.rows.every(row=>!row.objective&&!row.ended)).toBe(true);
});
