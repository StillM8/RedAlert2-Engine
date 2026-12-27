import {test,expect} from "bun:test";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {scatterTurnCheckpointScenario as scenario} from "../helpers/ScatterTurnCheckpointScenario";
type Scenario=ReturnType<typeof scenario>;
const clone=(v:any)=>JSON.parse(JSON.stringify(v));
const context=(g:Scenario)=>({strict:true,game:g.game,gameObject:g.actor,
    resolveTile:(x:number,y:number)=>g.game.map.tiles.getByMapCoords(x,y),
    resolveObjectById:(id:number)=>g.game.world.hasObjectId(id)?g.game.world.getObjectById(id):undefined});
function turning(g:Scenario,tick:number){
    g.scatter();g.step(65);
    const first=g.read();g.scatter();g.step(tick-65);return first;
}
for(const boundary of [66,69,71]){
    test("actual repeated player Scatter turn checkpoint tick "+boundary,()=>{
        const a=scenario();let b:Scenario|undefined;
        try{
            const first=turning(a,boundary),pending=a.read();
            expect(first.cell).toEqual([20,22]);expect(first.task).toBe(null);
            expect(pending.concreteTurn).toBe(true);expect(pending.position).toEqual(first.position);
            expect(pending.task.type).toBe("player-ground-scatter");expect(pending.task.version).toBe(2);
            const turn=pending.task.children[0].children[0];
            expect(turn.type).toBe("turn");expect(turn.direction).toBe(180);expect(turn.status).toBe(boundary===66?0:1);
            expect(pending.direction).toBe(boundary===66?270:boundary===69?206.71875:180);
            expect(pending.spin).toBe(boundary===69?-21.09375:0);
            expect(pending.move.moveState).toBe(2);expect(pending.reservedIndices).toEqual([]);
            expect(pending.waypointAlias).toBe(true);expect(pending.sharedLinePath).toBe(true);
            const r=a.readReplay();b=scenario(r);b.step(125);
            const displaced=b.read();
            expect(displaced.cell).toEqual([20,23]);expect(displaced.task).toBe(null);expect(displaced.move.locomotorKind).toBe(null);
            // Instrument actual RNG APIs around the canonical restore. It
            // must not call either random selection path at all.
            const game=b.game as any,random=game.generateRandom,randomInt=game.generateRandomInt;
            let redraw=0;
            game.generateRandom=function(...args:any[]){redraw++;return random.apply(this,args);};
            game.generateRandomInt=function(...args:any[]){redraw++;return randomInt.apply(this,args);};
            try{
                b.restore(r);expect(b.read()).toEqual(pending);
                expect(captureWorldState(b.game)).toEqual(captureWorldState(a.game));
                expect(captureExtensionState(b.game)).toEqual(captureExtensionState(a.game));
                b.restore(r);expect(b.read()).toEqual(pending);expect(redraw).toBe(0);
            }finally{game.generateRandom=random;game.generateRandomInt=randomInt;}
            const continuationA=a.advance(125),continuationB=b.advance(125);
            for(const [i,row] of continuationA.entries())expect(continuationB[i]).toEqual(row);
            expect(continuationA.some(row=>row.task?.version===1&&row.task.type==="player-ground-scatter")).toBe(true);
            expect(a.read().cell).toEqual([20,23]);expect(a.read().task).toBe(null);expect(a.read().occupied).toEqual([[20,23]]);
            // Future explicit Scatter uses a third actual random destination.
            const oldIndex=a.read().rngIndex;a.scatter();b.scatter();a.step();b.step();
            const next=a.read();expect(b.read()).toEqual(next);expect(next.rngIndex).not.toBe(oldIndex);
            const target=next.task.children[0].targetTile;
            const tailA=a.advance(195),tailB=b.advance(195);
            for(const [i,row] of tailA.entries())expect(tailB[i]).toEqual(row);
            expect(a.read().cell).toEqual([target.rx,target.ry]);expect(a.read().task).toBe(null);expect(a.read().occupied).toEqual([a.read().cell]);
            console.log("TURN CHECKPOINT",boundary,{direction:pending.direction,spin:pending.spin,rngIndex:pending.rngIndex,hash:pending.hash,
                restoredAfter:displaced.tick,continuation:continuationA.length+tailA.length+1,future:a.read().cell,redraw});
        }finally{a.dispose();b?.dispose();}
    },30000);
}
test("malformed or wrong-phase nested turn refuses before replacing any live parent, movement, or PRNG state",()=>{
    const g=scenario();try{
        turning(g,69);
        const orders=g.actor.unitOrderTrait,live=orders.getCurrentTask(),saved=clone(orders.captureState()),before=g.read(),ctx=context(g);
        expect(before.task.version).toBe(2);
        const corruptions:Array<(p:any,c:any,t:any)=>void>=[
            p=>p.version=1,p=>p.version=3,p=>delete p.version,p=>p.type="unclassified-task",
            p=>p.actor=999,p=>p.toBridge=true,p=>p.status=3,
            (_p,c)=>c.children=[],(_p,c)=>c.children.push(clone(c.children[0])),
            (_p,_c,t)=>t.type="wait-ticks",(_p,_c,t)=>t.status=2,(_p,_c,t)=>t.status=0,(_p,_c,t)=>t.status=3,
            (_p,_c,t)=>t.direction=360,(_p,_c,t)=>t.direction=-1,(_p,_c,t)=>t.direction=90,(_p,_c,t)=>t.direction=null,
            (_p,_c,t)=>t.blocking=false,(_p,_c,t)=>t.cancellable=true,(_p,_c,t)=>t.waitingForChildrenToFinish=true,
            (_p,_c,t)=>t.preventOpportunityFire=false,(_p,_c,t)=>t.preventLanding=false,(_p,_c,t)=>t.isAttackMove=true,
            (_p,_c,t)=>t.children=[{type:"wait-ticks",status:0,children:[],ticks:1}],
            (_p,c)=>c.currentWaypointLeptons.x+=1,(_p,c)=>c.destinationLeptons.y+=1,
            (_p,c)=>c.targetOffset.x+=1,(_p,c)=>c.pathOnBridge[0]=true,(_p,c)=>c.path.push(clone(c.path[0])),
            (_p,c)=>c.plainMoveState.binding.waypointIndex=-1,(_p,c)=>c.plainMoveState.binding.reservedIndices=[0],
            (_p,c)=>c.plainMoveState.binding.hasPreviewPlan=true,(_p,c)=>c.options.ignoredBlockerIds=[g.actor.id],
            (_p,c)=>c.targetChangeRequested=true,(_p,c)=>c.options.closeEnoughTiles=1,
        ];
        for(const change of corruptions){
            const bad=clone(saved),parent=bad.tasks[0],child=parent.children[0],turn=child.children[0];change(parent,child,turn);
            expect(()=>orders.restoreState(bad,ctx)).toThrow();
            expect(orders.getCurrentTask()).toBe(live);expect(g.read()).toEqual(before);
        }
        orders.restoreState(saved,ctx);expect(g.read()).toEqual(before);
        // A valid turning descriptor cannot be attached to the same actor's
        // post-turn moving or fully-rested state; strict failure keeps live task.
        for(const tick of [72,125]){
            g.advance(tick);const state=g.read(),existing=orders.getCurrentTask();
            expect(()=>orders.restoreState(saved,ctx)).toThrow();expect(orders.getCurrentTask()).toBe(existing);expect(g.read()).toEqual(state);
        }
        console.log("TURN malformed controls",corruptions.length,"wrong-phase controls",2);
    }finally{g.dispose();}
});
