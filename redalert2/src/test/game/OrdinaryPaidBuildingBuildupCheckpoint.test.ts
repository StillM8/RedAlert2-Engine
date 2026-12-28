import { expect, test } from "bun:test";
import { ObjectType } from "@/engine/type/ObjectType";
import { BuildStatus } from "@/game/gameobject/Building";
import { WaitForBuildUpTask } from "@/game/gameobject/task/WaitForBuildUpTask";
import { TaskStatus } from "@/game/gameobject/task/system/TaskStatus";
import { WaitMinutesTask } from "@/game/gameobject/task/system/WaitMinutesTask";
import { WaitTicksTask } from "@/game/gameobject/task/system/WaitTicksTask";
import { ORDINARY_PAID_BUILDUP_TASK, ORDINARY_PAID_BUILDUP_READY } from "@/game/gameobject/task/OrdinaryPaidBuildingBuildup";
import { getTaskStateFactory, restoreRegisteredTask } from "@/game/gameobject/task/TaskStateRegistry";
import { captureWorldState, type WorldStateSnapshot } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { authoredUnclassifiedTasks, makeOrdinaryPaidBuildingBuildupCheckpoint as make,
    BUILDUP_PRICE, type BuildupFixtureOptions } from "@/test/helpers/OrdinaryPaidBuildingBuildupCheckpoint";

type World=ReturnType<typeof make>;
const clone=<T>(value:T):T=>JSON.parse(JSON.stringify(value));
const task=(w:World)=>w.hall()?.unitOrderTrait.getCurrentTask() as WaitForBuildUpTask;
const descriptor=(w:World)=>task(w).getDeterministicState() as any;
function compareTicks(a:World,b:World,n:number) {
    for(let i=0;i<n;i++){a.step();b.step();expect(b.state()).toEqual(a.state());}
}
function continueBuildTogether(a:World,b:World,expectedReadyTick:number) {
    let n=0;
    while(a.hall()?.buildStatus!==BuildStatus.Ready&&n++<200){a.step();b.step();expect(b.state()).toEqual(a.state());}
    const aa=a.finishBuildup(),bb=b.finishBuildup();
    expect(bb).toEqual(aa);expect(aa.tick).toBe(expectedReadyTick);
    expect(a.state().hall?.status).toBe(BuildStatus.Ready);
    expect(a.game.currentTick).toBe(expectedReadyTick+1);expect(b.state()).toEqual(a.state());
    expect(a.state().credits).toBe(1000-BUILDUP_PRICE);expect(a.state().unitsBuilt).toBe(1);
    expect(a.hall().unitOrderTrait.getTasks()).toEqual([]);expect(b.hall().unitOrderTrait.getTasks()).toEqual([]);
    compareTicks(a,b,100);
    expect(a.readyEvents.filter(x=>x.id===aa.id)).toHaveLength(1);
    expect(b.readyEvents.filter(x=>x.id===bb.id)).toHaveLength(1);
    expect(b.replay.hashCheckpoints).toEqual(a.replay.hashCheckpoints);
}
function witness(w:World,save:Replay,placed:{id:number;orderTick:number;rx:number;ry:number},total:number,remaining:number) {
    const result=w.activeBuildupWitness(save), d=result.descriptor as any;
    expect(result.id).toBe(placed.id);expect(result.tick).toBe(save.finishedTick);
    expect(w.hall().buildStatus).toBe(BuildStatus.BuildUp);expect(w.hall().lastBuildStatus).toBe(BuildStatus.BuildUp);
    expect(d.type).toBe(ORDINARY_PAID_BUILDUP_TASK);expect(d.version).toBe(1);
    expect(d.origin).toEqual({version:1,actor:placed.id,owner:result.owner,ruleName:"HALL",objectType:ObjectType.Building,
        paidPrice:BUILDUP_PRICE,tile:{rx:placed.rx,ry:placed.ry},placedTick:placed.orderTick});
    expect(d.startedTick).toBe(placed.orderTick);expect(d.totalTicks).toBe(total);
    expect(result.tick).toBe(placed.orderTick+total-remaining);
    expect(d.status).toBe(TaskStatus.Running);expect(d.cancellable).toBe(false);
    expect(d.children).toHaveLength(2);expect(d.children[0].type).toBe("wait-ticks");
    expect(d.children[0].ticks).toBe(remaining);expect(d.children[0].status).toBe(TaskStatus.Running);
    expect(d.children[1]).toEqual({type:ORDINARY_PAID_BUILDUP_READY,status:TaskStatus.NotStarted,cancellable:true,blocking:true,
        waitingForChildrenToFinish:false,preventOpportunityFire:true,preventLanding:true,isAttackMove:false,children:[],version:1,
        actor:placed.id,owner:result.owner,placedTick:placed.orderTick,startedTick:placed.orderTick});
    expect(result.markers).toEqual([]);expect(w.state().credits).toBe(1000-BUILDUP_PRICE);
    expect(w.state().unitsBuilt).toBe(1);expect(w.state().queue.size).toBe(0);
    expect(w.readyEvents).toHaveLength(0);return d;
}
function row(s:WorldStateSnapshot,w:World){return s.objects.find(x=>x.id===w.hall().id)!;}
function order(s:WorldStateSnapshot,w:World){return row(s,w).traits.find(t=>t.key==="UnitOrderTrait")!.state as any;}
function parent(s:WorldStateSnapshot,w:World){return order(s,w).tasks[0];}
function unchanged(w:World,before:ReturnType<World["state"]>,world:WorldStateSnapshot,ext:unknown) {
    expect(w.state()).toEqual(before);expect(clone(captureWorldState(w.game))).toEqual(world);
    expect(clone(captureExtensionState(w.game))).toEqual(ext);expect(w.readyEvents).toHaveLength(0);
}

test("CONTROL ordinary fully paid unplaced structure strict cold restores then real paid placement and Ready",()=>{
    const live=make();let cold:World|undefined;
    try{
        live.preparePaid();const expected=live.state(),save=live.snapshot();
        expect(expected.credits).toBe(1000-BUILDUP_PRICE);expect(expected.hall).toBeNull();
        expect(authoredUnclassifiedTasks(save.worldState as WorldStateSnapshot)).toEqual([]);
        cold=make(save);cold.resumeToFrontier();expect(cold.state()).toEqual(expected);
        const a=live.placePaid(),b=cold.placePaid();expect(b).toEqual(a);expect(cold.state()).toEqual(live.state());
        continueBuildTogether(live,cold,a.orderTick+45);
    }finally{cold?.dispose();live.dispose();}
},45000);

test("CONTROL actual paid placed structure after genuine Ready strict cold restores ownership, charge and continuation",()=>{
    const live=make();let cold:World|undefined;
    try{
        live.preparePaid();const placement=live.placePaid(),ready=live.finishBuildup();expect(ready.id).toBe(placement.id);
        expect(ready.tick).toBe(placement.orderTick+45);expect(live.state().credits).toBe(1000-BUILDUP_PRICE);
        const expected=live.state(),save=live.snapshot();
        expect(authoredUnclassifiedTasks(save.worldState as WorldStateSnapshot)).toEqual([]);
        cold=make(save);cold.resumeToFrontier();expect(cold.state()).toEqual(expected);compareTicks(live,cold,100);
        expect(cold.readyEvents).toEqual(live.readyEvents);
    }finally{cold?.dispose();live.dispose();}
},45000);

const matrix:{name:string;settings:BuildupFixtureOptions;total:number;remaining:number}[]=[
    {name:"stock first active",settings:{},total:45,remaining:44},
    {name:"stock midpoint",settings:{},total:45,remaining:22},
    {name:"stock late zero still BuildUp",settings:{},total:45,remaining:0},
    {name:"Ares per-type floor first",settings:{overrideMinutes:.025},total:22,remaining:21},
    {name:"Ares per-type midpoint",settings:{overrideMinutes:.025},total:22,remaining:11},
    {name:"Ares per-type late zero",settings:{overrideMinutes:.025},total:22,remaining:0},
    {name:"selected #169 + Phobos ordinary armory/actual negative build-limit ledger",settings:{mixed:true,armory:true,limited:true},total:45,remaining:22},
    {name:"selected #169 + Phobos late per-type zero",settings:{mixed:true,overrideMinutes:.025,limited:true},total:22,remaining:0},
];
for(const x of matrix)test(`real paid buildup cold continuation: ${x.name}`,()=>{
    const live=make(undefined,x.settings);let cold:World|undefined,second:World|undefined;
    try{
        live.preparePaid();const placed=live.placePaid();
        live.step(x.total-1-x.remaining);
        const expected=live.state(),save=live.snapshot(),d=witness(live,save,placed,x.total,x.remaining);
        expect(task(live).children[0]).toBeInstanceOf(WaitMinutesTask);
        if(x.settings.limited)expect(live.local.getLimitedUnitsBuilt("HALL")).toBe(1);
        cold=make(save,x.settings);cold.resumeToFrontier();
        expect(cold.restoreCalls).toEqual({world:1,extension:1});
        expect(cold.state()).toEqual(expected);expect(task(cold)).toBeInstanceOf(WaitForBuildUpTask);
        expect(task(cold).children[0].constructor).toBe(WaitTicksTask);
        expect(descriptor(cold)).toEqual(d);expect(cold.readyEvents).toHaveLength(0);
        // Re-save actual restored parent/child state, then independently cold
        // replay again. This proves the reconstructed task remains serializable.
        const resaved=cold.snapshot();expect(parent(resaved.worldState as WorldStateSnapshot,cold)).toEqual(d);
        second=make(resaved,x.settings);second.resumeToFrontier();expect(second.state()).toEqual(expected);
        expect(descriptor(second)).toEqual(d);
        const readyTick=placed.orderTick+x.total;
        continueBuildTogether(live,cold,readyTick);
        const event=second.finishBuildup();expect(event.tick).toBe(readyTick);expect(event.id).toBe(placed.id);
        second.step(100);expect(second.state()).toEqual(live.state());expect(second.readyEvents).toHaveLength(1);
        console.log("ORDINARY PAID BUILDUP",JSON.stringify({case:x.name,actor:placed.id,placedTick:placed.orderTick,
            savedTick:save.finishedTick,total:x.total,remaining:x.remaining,readyTick,finalHash:live.state().hash}));
    }finally{second?.dispose();cold?.dispose();live.dispose();}
},45000);

test("actual saved-frontier viewer checks an active recorded replay hash and restores exact paid task",()=>{
    const live=make();let viewer:World|undefined,playback:ReplayTurnManager|undefined;
    try{
        live.preparePaid();live.step(290-live.game.currentTick);const placed=live.placePaid();
        expect(placed.orderTick).toBe(290);
        live.step(300-live.game.currentTick);const activeHash=live.game.getHash();
        expect(descriptor(live).type).toBe(ORDINARY_PAID_BUILDUP_TASK);
        live.step(15);
        const save=live.snapshot(),d=witness(live,save,placed,45,20);
        expect(save.hashCheckpoints).toContainEqual({tick:300,hash:activeHash});
        viewer=make();playback=new ReplayTurnManager(viewer.game,save,viewer.factory);playback.init();
        while(!playback.isFinished())playback.doGameTurn(0);
        expect(playback.getErrorState()).toBe(false);expect(viewer.state()).toEqual(live.state());
        expect(descriptor(viewer)).toEqual(d);expect(task(viewer)).toBeInstanceOf(WaitForBuildUpTask);
        expect(viewer.readyEvents).toHaveLength(0);
    }finally{playback?.dispose();viewer?.dispose();live.dispose();}
},45000);

test("typed world corruption, orphan/duplicate/limbo/attached/opportunity markers reject before mutation",()=>{
    const live=make(undefined,{limited:true});
    try{
        live.preparePaid();live.placePaid();live.step(8);
        const save=live.snapshot(),before=live.state(),world=clone(save.worldState as WorldStateSnapshot),extension=clone(save.extensionState);
        const id=live.hall().id, foreign=world.objects.find(x=>x.id!==id&&x.ownerIndex!==live.local.playerListIndex&&x.ownerIndex!==null)!;
        expect(foreign).toBeDefined();const child=clone(parent(world,live).children[1]);
        const mutations:{name:string;mutate:(s:WorldStateSnapshot)=>void;error?:RegExp}[]=[
            {name:"actor",mutate:s=>parent(s,live).origin.actor++},
            {name:"owner",mutate:s=>parent(s,live).origin.owner++},
            {name:"rule",mutate:s=>parent(s,live).origin.ruleName="DEPOT"},
            {name:"price",mutate:s=>parent(s,live).origin.paidPrice++},
            {name:"tile",mutate:s=>parent(s,live).origin.tile.rx++},
            {name:"placement tick",mutate:s=>parent(s,live).origin.placedTick++},
            {name:"start tick",mutate:s=>parent(s,live).startedTick++},
            {name:"duration",mutate:s=>parent(s,live).totalTicks++},
            {name:"world tick",mutate:s=>s.tick++},
            {name:"negative remaining",mutate:s=>parent(s,live).children[0].ticks=-1},
            {name:"clock drift",mutate:s=>parent(s,live).children[0].ticks++},
            {name:"wrong child ordinal",mutate:s=>parent(s,live).children.reverse()},
            {name:"wrong child status",mutate:s=>parent(s,live).children[1].status=TaskStatus.Running},
            {name:"wrong child flags",mutate:s=>parent(s,live).children[1].blocking=false},
            {name:"wrong parent flags",mutate:s=>parent(s,live).cancellable=true},
            {name:"wrong parent version",mutate:s=>parent(s,live).version=0},
            {name:"wrong completion version",mutate:s=>parent(s,live).children[1].version=0},
            {name:"extra child",mutate:s=>parent(s,live).children.push(clone(child))},
            {name:"child missing",mutate:s=>parent(s,live).children.pop()},
            {name:"standalone child",mutate:s=>order(s,live).tasks=[clone(child)]},
            {name:"duplicate task",mutate:s=>order(s,live).tasks.push(clone(parent(s,live)))},
            {name:"missing task",mutate:s=>order(s,live).tasks=[]},
            {name:"old unknown parent and callback markers",mutate:s=>{parent(s,live).type="unclassified-task";parent(s,live).children[1].type="unclassified-task";}},
            {name:"extra order shape",mutate:s=>order(s,live).orders.push({orderType:"Move"})},
            {name:"waypoint",mutate:s=>order(s,live).waypointPath={waypointCount:1,unitIds:[id]}},
            {name:"body health",mutate:s=>row(s,live).core.healthHitPoints=1},
            {name:"body owner",mutate:s=>row(s,live).ownerIndex=foreign.ownerIndex},
            {name:"missing active body",mutate:s=>s.objects=s.objects.filter(x=>x.id!==id)},
            {name:"foreign regular graph",mutate:s=>s.objects.find(x=>x.id===foreign.id)!.traits.push({key:"forged-order",state:{tasks:[clone(child)]}})},
            {name:"foreign attached graph",mutate:s=>s.objects.find(x=>x.id===foreign.id)!.attachedTraits=[{key:"forged-attached",context:{},state:{tasks:[{type:"unclassified-task",children:[clone(child)]}]}}]},
            {name:"foreign recursive opportunity graph",mutate:s=>s.objects.find(x=>x.id===foreign.id)!.traits.push({key:"AttackTrait",state:{opportunity:{type:"attack",children:[{type:"wait-ticks",children:[clone(child)]}]}}})},
            {name:"limbo attached opportunity graph",mutate:s=>{const f=s.objects.find(x=>x.id===foreign.id)!;s.objects=s.objects.filter(x=>x!==f);f.spawned=false;delete f.position;
                f.limbo={selected:false,inTransport:true};f.core.isSpawned=false;f.attachedTraits=[{key:"forged-limbo",context:{},state:{opportunity:{type:"attack",children:[clone(child)]}}}];s.limboObjects.push(f);}},
            {name:"world owner credits",mutate:s=>s.players.find(p=>p.index===live.local.playerListIndex)!.credits++},
            {name:"world owner unitsBuilt",mutate:s=>s.players.find(p=>p.index===live.local.playerListIndex)!.unitsBuilt[String(ObjectType.Building)]++},
            {name:"world owner numeric alias",mutate:s=>s.players.find(p=>p.index===live.local.playerListIndex)!.unitsBuilt["0"+String(ObjectType.Building)]=99},
            {name:"world owner defeated",mutate:s=>s.players.find(p=>p.index===live.local.playerListIndex)!.defeated=true},
            {name:"world owner defeated omitted",mutate:s=>delete (s.players.find(p=>p.index===live.local.playerListIndex)! as any).defeated},
            {name:"world owner build limit",mutate:s=>(s.players.find(p=>p.index===live.local.playerListIndex)!.buildLimitState as any).limitedUnitsBuiltByFamily["hall"]++},
        ];
        for(const x of mutations){
            const bad=clone(world);
            // A valid but changed unrelated player's credits would be
            // observable if any world writes happened before this rejection.
            bad.players.find(p=>p.index===foreign.ownerIndex)!.credits++;
            x.mutate(bad);
            expect(()=>live.restoreWorld(bad),x.name).toThrow(x.error??/Invalid ordinary paid building buildup/);
            unchanged(live,before,world,extension);
        }
        expect(getTaskStateFactory("unclassified-task")).toBeUndefined();
        expect(getTaskStateFactory("callback")).toBeUndefined();
        // Direct orphan factory has no actual original root/pointer context.
        expect(()=>restoreRegisteredTask(child,{game:live.game,gameObject:live.hall(),strict:true})).toThrow(/Invalid ordinary paid building buildup/);
        unchanged(live,before,world,extension);
    }finally{live.dispose();}
},45000);

test("strict direct extension and solo/viewer malformed or missing duplicate ledger reject before either envelope",()=>{
    const live=make(undefined,{limited:true});try{
        live.preparePaid();live.placePaid();live.step(10);
        const save=live.snapshot(),world=clone(save.worldState as WorldStateSnapshot),ext=clone(save.extensionState),before=live.state();
        const owner=(e:any)=>e.players.find((p:any)=>p.playerListIndex===live.local.playerListIndex);
        for(const mutate of [(e:any)=>owner(e).productionState.queues[0].maxSize++,
            (e:any)=>owner(e).buildLimitState.limitedUnitsBuiltByFamily["hall"]++,
            (e:any)=>delete owner(e).productionState,(e:any)=>delete owner(e).buildLimitState]){
            const bad=clone(ext);mutate(bad);
            expect(()=>live.restoreExtension(bad)).toThrow(/Invalid ordinary paid building buildup production or build history/);
            unchanged(live,before,world,ext);
            const invalid=cloneReplay(save);invalid.extensionState=bad;
            const cold=make(invalid,{limited:true});
            try{expect(()=>cold.resumeToFrontier()).toThrow(/Invalid ordinary paid building buildup production or build history/);
                expect(cold.turns.getErrorState()).toBe(true);expect(cold.restoreCalls).toEqual({world:0,extension:0});
                expect(cold.state()).toEqual(before);
            }finally{cold.dispose();}
        }
        for(const missing of ["world","extension"]){
            const invalid=cloneReplay(save);
            if(missing==="world")invalid.worldState=undefined;else invalid.extensionState=undefined;
            const cold=make(invalid,{limited:true});try{
                expect(()=>cold.resumeToFrontier()).toThrow(/Missing ordinary paid building buildup checkpoint envelope/);
                expect(cold.restoreCalls).toEqual({world:0,extension:0});expect(cold.state()).toEqual(before);
            }finally{cold.dispose();}
        }
        // Both existing structural parsers must run before either envelope.
        // Valid changed unrelated owner credits would expose a world write
        // if a bad extension version or collection were rejected too late.
        const structuralCases:{bad:Replay;error:RegExp}[]=[];
        for(const mutate of [(r:Replay)=>(r.extensionState as any).version=999,
            (r:Replay)=>(r.extensionState as any).attachEffects="not-an-array",
            (r:Replay)=>(r.worldState as any).version=999]){
            const invalid=cloneReplay(save),other=(invalid.worldState as WorldStateSnapshot).players.find(p=>p.index!==live.local.playerListIndex)!;
            other.credits++;mutate(invalid);
            structuralCases.push({bad:invalid,error:/Unsupported extension state snapshot version|Invalid extension state snapshot: collections|Unsupported world state version/});
            const cold=make(invalid,{limited:true});
            try{
                expect(()=>cold.resumeToFrontier()).toThrow(structuralCases.at(-1)!.error);
                expect(cold.turns.getErrorState()).toBe(true);expect(cold.restoreCalls).toEqual({world:0,extension:0});
                expect(cold.state()).toEqual(before);expect(clone(captureWorldState(cold.game))).toEqual(world);
                expect(clone(captureExtensionState(cold.game))).toEqual(ext);
            }finally{cold.dispose();}
        }
        const viewerCases=[cloneReplay(save),cloneReplay(save),cloneReplay(save)];
        (viewerCases[0].extensionState as any).players.find((p:any)=>p.playerListIndex===live.local.playerListIndex).productionState.queues[0].maxSize++;
        viewerCases[1].worldState=undefined;viewerCases[2].extensionState=undefined;
        const cases=[...viewerCases.map(bad=>({bad,error:/(Invalid ordinary paid building buildup production|Missing ordinary paid building buildup checkpoint envelope)/})),...structuralCases];
        for(const {bad:invalid,error} of cases){
            const viewer=make(undefined,{limited:true}),calls={world:0,extension:0};
            const playback=new ReplayTurnManager(viewer.game,invalid,viewer.factory,undefined,
                s=>{calls.extension++;viewer.restoreExtension(s);},s=>{calls.world++;viewer.restoreWorld(s);});
            try{
                playback.init();while(viewer.game.currentTick<save.finishedTick!)playback.doGameTurn(0);
                expect(()=>playback.doGameTurn(0)).toThrow(error);
                expect(calls).toEqual({world:0,extension:0});expect(viewer.state()).toEqual(before);
                expect(clone(captureWorldState(viewer.game))).toEqual(world);expect(clone(captureExtensionState(viewer.game))).toEqual(ext);
                expect(playback.isFinished()).toBe(false);expect(viewer.readyEvents).toHaveLength(0);
            }finally{playback.dispose();viewer.dispose();}
        }
    }finally{live.dispose();}
},45000);

function cloneReplay(replay:Replay):Replay { const copy=new Replay();copy.unserialize(replay.serialize());return copy; }

test("unsupported actual paid undeployable building and unpaid direct placement retain original unknown closure and Ready cadence",()=>{
    const legacy=make(undefined,{undeployable:true}),unpaid=make();
    try{
        legacy.preparePaid();const placed=legacy.placePaid(),d=descriptor(legacy);
        expect(d.type).toBe("unclassified-task");expect(d.children[1].type).toBe("unclassified-task");
        expect(task(legacy)).toBeInstanceOf(WaitForBuildUpTask);expect(legacy.finishBuildup().tick).toBe(placed.orderTick+45);
        // Explicit negative fixture: normal ConstructionWorker placement is
        // NOT a paid action, even though it produces a real purchaseValue.
        unpaid.step(100);const yard=unpaid.yard(),worker=unpaid.game.getConstructionWorker(unpaid.local);
        let tile:any;
        for(let dx=2;dx<=6&&!tile;dx++){const t=unpaid.game.map.tiles.getByMapCoords(yard.tile.rx+dx,yard.tile.ry);
            if(t&&worker.canPlaceAt("HALL",t,{normalizedTile:true,paidPlacement:false}))tile=t;}
        expect(tile).toBeDefined();const tick=unpaid.game.currentTick;
        const placedUnpaid=worker.placeAt("HALL",tile,true,false);expect(placedUnpaid).toHaveLength(1);
        unpaid.step();expect(unpaid.hall()).toBe(placedUnpaid[0]);expect(descriptor(unpaid).type).toBe("unclassified-task");
        expect(unpaid.finishBuildup().tick).toBe(tick+45);expect(unpaid.state().credits).toBe(1000);
        expect(unpaid.state().unitsBuilt).toBe(0);
    }finally{legacy.dispose();unpaid.dispose();}
},45000);

test("typed save cannot reconstruct an actor or its buildup phase without genuine independently replayed task",()=>{
    const live=make(),fresh=make();
    try{
        live.preparePaid();live.placePaid();const save=live.snapshot(),expected=fresh.state();
        expect(()=>fresh.restoreWorld(save.worldState)).toThrow(/Invalid ordinary paid building buildup replay body or task graph/);
        expect(fresh.state()).toEqual(expected);expect(fresh.hall()).toBeUndefined();
        // Actual canceled provenance (the original noncancellable group
        // remains running) cannot be promoted from an old typed descriptor.
        task(live).cancel();expect(descriptor(live).type).toBe("unclassified-task");
        const before=live.state();expect(()=>live.restoreWorld(save.worldState)).toThrow(/Invalid ordinary paid building buildup replay body or task graph/);
        expect(live.state()).toEqual(before);expect(live.finishBuildup().tick).toBe((parent(save.worldState as WorldStateSnapshot,live).startedTick as number)+45);
    }finally{fresh.dispose();live.dispose();}
},45000);
