import {expect,test} from "bun:test";
import {ordinaryMoveCheckpointScenario,type MoveCheckpointKind} from "@/test/helpers/OrdinaryMoveCheckpointScenario";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {MoveTask} from "@/game/gameobject/task/move/MoveTask";
import {getTaskStateFactory} from "@/game/gameobject/task/TaskStateRegistry";
type Scenario=ReturnType<typeof ordinaryMoveCheckpointScenario>;
const clone=(o:any)=>JSON.parse(JSON.stringify(o));
function context(g:Scenario){return {strict:true,game:g.game,gameObject:g.actor,resolveTile:(x:number,y:number)=>g.game.map.tiles.getByMapCoords(x,y),resolveObjectById:(id:number)=>g.game.world.getObjectById(id)};}
function prefix(g:Scenario,kind:MoveCheckpointKind){if(kind!=="original")g.step(5);g.near();g.step((kind==="foot"?14:20)-g.game.currentTick);}
for(const kind of ["original","drive","foot","mech"] as MoveCheckpointKind[])test(`actual ordinary ${kind} move restores a displaced active route, exact offset, reservations and continuation`,()=>{
    const g=ordinaryMoveCheckpointScenario(kind);const copies:Scenario[]=[];
    try{
        prefix(g,kind);const b=g.state(),r=g.readReplay();
        expect(b.ordinary).toBe(true);expect(b.task.plainMoveState.version).toBe(1);expect(b.task.plainMoveState.actor).toBe(b.id);
        expect(b.waypointIndex).toBeGreaterThanOrEqual(0);expect(b.sharedLinePath).toBe(true);
        expect(b.move.locomotorKind).toBe(kind==="original"?"drive":kind);
        if(kind!=="original"){
            expect(b.reservedIndices.length).toBeGreaterThan(0);expect(b.reservedIndices.every((v:number)=>v>=0)).toBe(true);
            expect(b.move.pathIdentity.waypointReservationIndex).toBeGreaterThanOrEqual(0);
        }
        if(kind==="foot"){expect(b.desiredSubCell).not.toBe(0);expect(b.position[2]%256).not.toBe(128);}
        for(const displacedTick of [b.tick+5,...(kind!=="original"?[100]:[])]){
            const h=ordinaryMoveCheckpointScenario(kind,r);copies.push(h);h.step(displacedTick);const d=h.state();
            expect(d.position).not.toEqual(b.position);
            if(displacedTick===100){expect(d.task).toBeNull();expect(d.move.locomotorKind).toBeNull();}
            h.restore(r);expect(h.state()).toEqual(b);
            expect(captureWorldState(h.game)).toEqual(captureWorldState(g.game));expect(captureExtensionState(h.game)).toEqual(captureExtensionState(g.game));
            // Exact same restore again after the extension state was applied;
            // no duplicate occupation registration or lost node aliases.
            h.restore(r);expect(h.state()).toEqual(b);
            if(b.reservedIndices.length)expect(h.actor.moveTrait.currentWaypoint).toBe(h.actor.moveTrait.reservedPathNodes[b.move.pathIdentity.waypointReservationIndex]);
        }
        for(let i=b.tick;i<100;i++){g.step();for(const h of copies){h.step();expect(h.state()).toEqual(g.state());}}
        expect(g.state().cell).toEqual([21,22]);expect(g.state().task).toBeNull();expect(g.state().reservations).toEqual([]);
        expect(g.state().occupied).toEqual([[21,22]]);
        g.far();for(const h of copies)h.far();
        for(let i=100;i<190;i++){g.step();for(const h of copies){h.step();expect(h.state()).toEqual(g.state());}}
        expect(g.state().cell).toEqual([19,22]);expect(g.state().task).toBeNull();expect(g.state().occupied).toEqual([[19,22]]);
    }finally{g.dispose();copies.forEach(h=>h.dispose());}
},45000);

test("malformed ordinary move actor, layer, path and reservation references do not replace the live order; old active descriptors refuse",()=>{
    const g=ordinaryMoveCheckpointScenario("drive");try{prefix(g,"drive");const a=g.actor,t=a.unitOrderTrait,ctx=context(g),before=g.state(),saved=clone(t.captureState()),live=t.getCurrentTask();
        const corruptions:Array<(p:any)=>void>=[p=>delete p.plainMoveState,p=>p.plainMoveState.version=2,p=>p.plainMoveState.actor=999,
            p=>p.plainMoveState.binding.waypointIndex=999,p=>p.plainMoveState.binding.reservedIndices=[-1],
            p=>p.plainMoveState.binding.layers[1]="absent",p=>p.plainMoveState.binding.layers[1]={id:999},
            p=>p.plainMoveState.binding.layers[1]=true,p=>p.path[1]={rx:999,ry:999},p=>p.pathOnBridge[1]=true,
            p=>p.plainMoveState.lineLayers[0]="absent",p=>p.plainMoveState.binding.hasPreviewPlan=true,
            p=>p.destinationLeptons.x=null,p=>p.options.ignoredBlockerIds=[999],p=>p.toBridge="false"];
        for(const change of corruptions){const bad=clone(saved);change(bad.tasks[0]);expect(()=>t.restoreState(bad,ctx)).toThrow();expect(t.getCurrentTask()).toBe(live);expect(g.state()).toEqual(before);}
    }finally{g.dispose();}
});

test("malformed exact movement trait path or ground locomotor data reject before touching live reservations/phase",()=>{
    const g=ordinaryMoveCheckpointScenario("drive");try{prefix(g,"drive");const m=g.actor.moveTrait,before=g.state(),saved=clone(m.captureState());
        const corruptions:Array<(p:any)=>void>=[p=>p.pathIdentity.reservationLayers=[],p=>p.pathIdentity.reservationLayers[0]={id:999},
            p=>p.pathIdentity.waypointReservationIndex=999,p=>p.pathIdentity.waypointLayer="absent",
            p=>p.reservedPathNodes[0].rx=999,p=>p.reservedPathNodes.push({...p.reservedPathNodes[0]}),
            p=>p.locomotorKind="foot",p=>p.locomotorState.currentSpeed=-1,p=>p.locomotorState.initialPosition.x=null,
            p=>p.locomotorState.steerCurve={},p=>p.lastTileSpeed=-1];
        for(const change of corruptions){const bad=clone(saved);change(bad);expect(()=>m.restoreState(bad,context(g))).toThrow();expect(g.state()).toEqual(before);}
    }finally{g.dispose();}
});

test("an old never-started ordinary move with no calculated path remains readable",()=>{
    const g=ordinaryMoveCheckpointScenario("drive");try{
        const ctx=context(g),target=g.game.map.tiles.getByMapCoords(21,22),source=new MoveTask(g.game,target,false);
        const saved=clone(source.getDeterministicState());expect(saved.plainMoveState).toBeUndefined();
        const restored=getTaskStateFactory("move")!(saved,ctx);expect(restored.constructor).toBe(MoveTask);expect(clone(restored.getDeterministicState())).toEqual(saved);
    }finally{g.dispose();}
});
