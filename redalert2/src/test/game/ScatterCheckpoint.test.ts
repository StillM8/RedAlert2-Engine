import {test,expect} from "bun:test";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {scatterCheckpointScenario as scenario,type ScatterCheckpointKind} from "../helpers/ScatterCheckpointScenario";
type Scenario=ReturnType<typeof scenario>;
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
const context=(g:Scenario)=>({strict:true,game:g.game,gameObject:g.actor,
    resolveTile:(x:number,y:number)=>g.game.map.tiles.getByMapCoords(x,y),
    resolveObjectById:(id:number)=>g.game.world.hasObjectId(id)?g.game.world.getObjectById(id):undefined});

for(const kind of ["drive","foot"] as ScatterCheckpointKind[])for(const tick of [1,5])test("actual player Scatter cold checkpoint "+kind+" tick "+tick,()=>{
    const a=scenario(kind);let b:Scenario|undefined;
    try{
        const start=a.read();
        a.scatter();a.step(tick);
        const pending=a.read();
        expect(pending.concrete).toBe(true);expect(pending.position).not.toEqual(start.position);
        expect(pending.task.type).toBe("player-ground-scatter");expect(pending.task.actor).toBe(pending.actor);
        expect(pending.task.targetTile).toEqual(pending.task.children[0].targetTile);
        expect(pending.task.version).toBe(1);expect(pending.waypointIndex).toBeGreaterThanOrEqual(0);
        expect(pending.reservedIndices.length).toBeGreaterThan(0);expect(pending.sharedLinePath).toBe(true);
        const r=a.readReplay();b=scenario(kind,r);b.step(pending.tick+50);
        const displaced=b.read();
        expect(displaced.task).toBe(null);expect(displaced.position).not.toEqual(pending.position);
        expect(displaced.move.locomotorKind).toBe(null);
        b.restore(r);expect(b.read()).toEqual(pending);
        expect(captureWorldState(b.game)).toEqual(captureWorldState(a.game));
        expect(captureExtensionState(b.game)).toEqual(captureExtensionState(a.game));
        // Repeated restore cannot reroll, leak a duplicate occupied position or
        // replace the movement child's waypoint/reservation alias.
        b.restore(r);expect(b.read()).toEqual(pending);
        expect(b.actor.moveTrait.currentWaypoint).toBe(b.actor.moveTrait.reservedPathNodes[pending.move.pathIdentity.waypointReservationIndex]);
        const firstA=a.advance(65),firstB=b.advance(65);
        for(const [i,row] of firstA.entries())expect(firstB[i]).toEqual(row);
        expect(a.read().task).toBe(null);
        expect(a.read().occupied).toEqual([a.read().cell]);
        expect(a.read().cell).toEqual([pending.task.targetTile.rx,pending.task.targetTile.ry]);
        // Actual second Scatter selects a new destination through the normal
        // RNG use in OrderUnitsAction, so equality checks future RNG state too.
        const beforeNext=a.read();a.scatter();b.scatter();a.step();b.step();
        expect(b.read()).toEqual(a.read());expect(a.read().rngIndex).not.toBe(beforeNext.rngIndex);
        expect(a.read().concrete).toBe(true);
        const nextTarget=a.read().task.children[0].targetTile;
        // The independently qualified v2 stationary Drive turn uses the
        // same real child graph; after turning, the straight route is v1.
        if(kind==="drive"){
            const turning=a.read();
            expect(turning.task.children[0].children[0]?.type).toBe("turn");
            expect(turning.task.type).toBe("player-ground-scatter");
            expect(turning.task.version).toBe(2);
        }
        const secondA=a.advance(125),secondB=b.advance(125);
        for(const [i,row] of secondA.entries())expect(secondB[i]).toEqual(row);
        expect(secondA.some(row=>row.task?.type==="player-ground-scatter"&&row.task.version===1)).toBe(true);
        expect(a.read().cell).toEqual([nextTarget.rx,nextTarget.ry]);
        expect(a.read().task).toBe(null);expect(a.read().occupied).toEqual([a.read().cell]);
        expect(a.read().cell).not.toEqual(beforeNext.cell);
        console.log("SCATTER",kind,tick,{from:start.cell,to:firstA.at(-1)?.cell,future:a.read().cell,hash:pending.hash,rngIndex:pending.rngIndex,initialTicks:firstA.length,futureTicks:secondA.length+1});
    }finally{a.dispose();b?.dispose();}
},30000);

test("malformed Scatter parent and ordinary child reject before replacing live task, state, or RNG",()=>{
    const g=scenario("drive");try{
        g.scatter();g.step(5);
        const t=g.actor.unitOrderTrait,saved=clone(t.captureState()),live=t.getCurrentTask(),before=g.read(),ctx=context(g);
        const corruptions:Array<(p:any)=>void>=[
            p=>p.version=2,p=>delete p.version,p=>p.actor=999,p=>p.actor=g.game.world.getAllObjects().find((o:any)=>o.id!==g.actor.id)!.id,
            p=>delete p.targetTile,p=>p.targetTile={rx:21,ry:22},p=>{p.targetTile={rx:999,ry:999};p.children[0].targetTile=p.targetTile;},
            p=>p.toBridge=true,p=>p.blocking=false,p=>p.status=3,p=>p.type="unclassified-task",
            p=>p.children=[],p=>p.children.push(clone(p.children[0])),p=>p.children[0].type="attack-move",
            p=>p.children[0].targetTile={rx:21,ry:22},p=>p.children[0].plainMoveState.actor=999,
            p=>delete p.children[0].plainMoveState,p=>p.children[0].plainMoveState.binding.waypointIndex=999,
            p=>p.children[0].pathOnBridge[0]=true,p=>p.children[0].options.ignoredBlockerIds=[g.actor.id],
            p=>p.children[0].status=0,p=>p.children[0].children=[{type:"wait-ticks",status:1,children:[],ticks:5}],
            p=>p.children[0].targetChangeRequested=true,p=>p.children[0].options.closeEnoughTiles=1,
        ];
        for(const mutate of corruptions){
            const bad=clone(saved);mutate(bad.tasks[0]);expect(()=>t.restoreState(bad,ctx)).toThrow();
            expect(t.getCurrentTask()).toBe(live);expect(g.read()).toEqual(before);
        }
        t.restoreState(saved,ctx);expect(t.getCurrentTask()).not.toBe(live);expect(g.read()).toEqual(before);
        console.log("SCATTER malformed controls",corruptions.length);
    }finally{g.dispose();}
});

test("genuine autonomous Fraidycat scatter remains explicitly unsupported and strict restore refuses",()=>{
    const g=scenario("foot",undefined,true);try{
        let state=g.read();
        for(let i=0;i<400&&!(state.concrete&&state.task?.status===1);i++){g.step();state=g.read();}
        expect(state.concrete).toBe(true);expect(state.task.type).toBe("unclassified-task");
        const t=g.actor.unitOrderTrait,live=t.getCurrentTask(),saved=clone(t.captureState());
        expect(()=>t.restoreState(saved,context(g))).toThrow("unclassified-task");
        expect(t.getCurrentTask()).toBe(live);expect(g.read()).toEqual(state);
        console.log("AUTONOMOUS refuses",state.tick,state.cell);
    }finally{g.dispose();}
});
