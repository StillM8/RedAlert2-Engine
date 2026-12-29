import { describe, expect, test } from "bun:test";
import { TeamRuntime } from "@/game/trigger/TeamRuntime";
import { MoveTask } from "@/game/gameobject/task/move/MoveTask";
import { EvacuateTransportTask } from "@/game/gameobject/task/EvacuateTransportTask";
import { getTaskStateFactory } from "@/game/gameobject/task/TaskStateRegistry";
import { fnv32aStrings } from "@/util/math";

function rig(program = ["3,5","8,1","39,0","20,7"]) {
    const units = new Map<number, any>();
    const first = {name:"First", country:{id:"A"}, startLocation:6, getOwnedObjectById:(id:number) => units.get(id)?.owner === first ? units.get(id) : undefined};
    const next = {name:"Second", country:{id:"B"}, startLocation:7, getOwnedObjectById:(id:number) => units.get(id)?.owner === next ? units.get(id) : undefined};
    const vars: number[] = [];
    const target = {rx:17,ry:22};
    const ctx:any = {currentTick:0, map:{getTileAtWaypoint:(i:number)=> i === 5 ? target : undefined,
        mapFile:{getSection:(key:string)=> key === "Script" ? {entries:new Map(program.map((s,i)=>[String(i),s]))} : undefined}},
        getAllPlayers:()=>[first,next],world:{hasObjectId:(id:number)=> units.get(id)?.isSpawned,
            getObjectById:(id:number)=>units.get(id)}, triggers:{toggleLocalVariable:(i:number,b:boolean)=>{if (b) vars.push(i);}},
        changeObjectOwner:(u:any,p:any)=>{u.owner=p;}};
    const model = {id:"ordinary",section:{getString:(key:string)=>key==="Script"?"Script":""}};
    const unit=(id:number,carrier=false) => {
        const tasks:any[]=[];const flashes:number[]=[];
        const u:any={id, owner:first, tile:{rx:3,ry:5},isSpawned:true, tasks,flashes,
            unitOrderTrait:{isIdle:()=>tasks.length===0,addTask:(t:any)=>tasks.push(t)}, flashTrait:{flash:(n:number)=>flashes.push(n)}};
        if(carrier)u.transportTrait={units:[]};
        units.set(id,u);return u;
    };
    const clock=(r:TeamRuntime)=>{ctx.currentTick++;r.update(ctx);};
    return {ctx,unit,vars,target,next,model,clock,units};
}

describe("authored formation scripts", () => {
    test("normal tasks and real cargo govern landing; a released passenger can join the next team", () => {
        const {ctx,unit,vars,target,next,model,clock,units}=rig(), run=new TeamRuntime();
        const carrier=unit(9,true), passenger=unit(4);
        expect(run.startScript(ctx,model,[carrier,passenger])).toBe(true);
        carrier.transportTrait.units.push(passenger);passenger.isSpawned=false;
        const initial=run.getHash();
        clock(run);expect(carrier.tasks[0]).toBeInstanceOf(MoveTask);
        expect(passenger.tasks).toEqual([]);expect(vars).toEqual([]);expect(run.getHash()).not.toBe(initial);
        const saved=JSON.parse(JSON.stringify(run.captureState()));
        const restored=new TeamRuntime(); restored.restoreState(saved,{strict:true,resolveObjectById:id=>units.get(id)});
        expect(restored.getHash()).toBe(run.getHash());
        clock(restored);expect(carrier.tasks).toHaveLength(1);
        carrier.tile=target;carrier.tasks.length=0;
        clock(restored);clock(restored);
        expect(carrier.tasks[0]).toBeInstanceOf(EvacuateTransportTask);
        clock(restored);expect(vars).toEqual([]);expect(restored.getMembers("ordinary")).toEqual([4,9]);
        carrier.transportTrait.units=[];passenger.isSpawned=true;carrier.tasks.length=0;
        clock(restored);expect(restored.getMembers("ordinary")).toEqual([9]);
        expect(restored.getTeamForObject(4)).toBeUndefined();
        clock(restored);expect(vars).toEqual([0]);
        clock(restored);expect(carrier.owner).toBe(next);expect(passenger.owner).not.toBe(next);
        expect(restored.captureState()).toEqual({version:1,teams:[]});
        expect(restored.getHash()).toBe(fnv32aStrings(["TeamRuntime"]));
    });
    test("recruited formation flashes and transfers only the owned member once", () => {
        const {ctx,unit,next,model,clock}=rig(["50,70","20,7"]),run=new TeamRuntime();
        const selected=unit(4),other=unit(5);
        expect(run.startScript(ctx,model,[selected])).toBe(true);
        clock(run);expect(selected.flashes).toEqual([70]);expect(other.flashes).toEqual([]);
        expect(selected.owner).not.toBe(next);
        clock(run);expect(selected.owner).toBe(next);expect(other.owner).not.toBe(next);
        clock(run);expect(selected.flashes).toEqual([70]);
    });
    test("concurrent instances of a team do not share members or run cursors", () => {
        const {ctx,unit,model,clock}=rig(["50,3","39,9"]),run=new TeamRuntime();
        const a=unit(8),b=unit(11);
        expect(run.startScript(ctx,model,[a])).toBe(true);clock(run);
        expect(run.startScript(ctx,model,[b])).toBe(true);
        expect(run.startScript(ctx,model,[a])).toBe(false);
        expect(run.getMembers("ordinary")).toEqual([8,11]);clock(run);
        expect(run.getMembers("ordinary")).toEqual([11]);
        expect(run.destroy("ordinary")).toBe(1);expect(run.getMembers("ordinary")).toEqual([]);
    });
    test("unsupported scripts cannot skip to side effects; invalid saved membership is rejected atomically", () => {
        const bad=rig(["999,1","39,0"]),r=new TeamRuntime();
        expect(r.startScript(bad.ctx,bad.model,[bad.unit(1)])).toBe(false);bad.clock(r);expect(bad.vars).toEqual([]);
        const f=rig(["50,1","39,2"]);r.startScript(f.ctx,f.model,[f.unit(0)]);const before=r.captureState();
        expect(()=>r.restoreState({...before,teams:[{id:"conflict",memberIds:[0]}]})).toThrow();
        expect(()=>r.restoreState({...before,scripts:[{...before.scripts![0],pc:2}]})).toThrow();
        expect(()=>r.restoreState(before,{strict:true,resolveObjectById:()=>undefined})).toThrow();
        expect(r.captureState()).toEqual(before);before.scripts![0].steps[0].argument=46;
        expect(r.captureState().scripts![0].steps[0].argument).toBe(1);
    });
    test("unload state round-trips instead of hiding a closure in a checkpoint", () => {
        const world:any={};
        const task=new EvacuateTransportTask(world,true);task.forceEvac();
        task.onStart({name:"APC",transportTrait:{units:[{}]},rules:{gunner:false}} as any);
        task.onTick({zone:1} as any);
        const state=task.getDeterministicState() as any;
        expect(state.type).toBe("evacuate-transport");
        expect(state.children[0].type).toBe("wait-ticks");
        const restored=getTaskStateFactory("evacuate-transport")!(state,{game:world});
        expect(restored.getDeterministicState()).toEqual({...state,children:[]});
        expect(()=>getTaskStateFactory("evacuate-transport")!({...state,evacState:-1},{game:world})).toThrow();
    });
});
