// Authored fixture only. Never assigns a task, cargo, position, paid origin or
// clock. Observe the real natural auto-gather path and strict cold frontier.
import {expect,test} from "bun:test";
import {createHash} from "node:crypto";
import {paidHarvestScenario as scenario,type PaidHarvestScenarioOptions} from "../helpers/OrdinaryPaidHarvestScenario";
import {ORDINARY_PAID_ORE_GATHER_TASK,ORDINARY_PAID_ORE_GATHER_CHILD} from "@/game/gameobject/task/harvester/OrdinaryPaidOreGatherType";
import {firstPaidGatherReturnBinding,startInitialPaidGather} from "@/game/gameobject/task/harvester/OrdinaryPaidOreGatherCheckpoint";
import {capturePaidHarvestReturnOrigin} from "@/game/gameobject/task/harvester/OrdinaryPaidOreUnloadCheckpoint";
import {sameOrdinaryPaidGatherWire} from "@/game/gameobject/task/harvester/OrdinaryPaidGatherWireEquality";
import {ActionType} from "@/game/action/ActionType";
import {UpdateQueueAction,UpdateType} from "@/game/action/UpdateQueueAction";
import {QueueType} from "@/game/player/production/ProductionQueue";
import {isRestorableTaskType} from "@/game/gameobject/task/TaskStateRegistry";
import {GameSpeed} from "@/game/GameSpeed";
import {HarvesterStatus} from "@/game/gameobject/trait/HarvesterTrait";
import {DockableTrait} from "@/game/gameobject/trait/DockableTrait";
import {MoveState} from "@/game/gameobject/trait/MoveTrait";
import {TiberiumTrait} from "@/game/gameobject/trait/TiberiumTrait";
import {TiberiumType} from "@/engine/type/TiberiumType";
import {ObjectType} from "@/engine/type/ObjectType";
import {GatherOreTask} from "@/game/gameobject/task/harvester/GatherOreTask";
import {WaitMinutesTask} from "@/game/gameobject/task/system/WaitMinutesTask";
import {TaskStatus} from "@/game/gameobject/task/system/TaskStatus";
import {Replay} from "@/network/gamestate/Replay";
import {captureWorldState} from "@/game/state/WorldStateSnapshot";
import {captureExtensionState} from "@/game/state/ExtensionStateSnapshot";

type Scenario=ReturnType<typeof scenario>;
const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
const newWorld=(r?:Replay,options:PaidHarvestScenarioOptions={})=>scenario(r,"ordinary",-1,options);
const snapshot=(g:Scenario)=>clone({view:g.view(),world:captureWorldState(g.game),extension:captureExtensionState(g.game)});
const unpack=(raw:string)=>{const r=new Replay();r.unserialize(raw);return r;};
// The unchanged scenario helper records actual ActionsApi commands and both
// envelopes but leaves the replay identity blank. Bind that generated replay
// to the real live fixed-seed game before using it in any cold world.
function assertHeader(g:Scenario,r:Replay){
    expect(String(g.game.id)).toBe("71");
    expect(g.game.startTimestamp).toBe(1);
    expect(r.gameId).toBe(String(g.game.id));
    expect(r.gameTimestamp).toBe(g.game.startTimestamp);
    expect(r.gameOpts).toEqual(g.game.gameOpts);
}
function save(g:Scenario){
    const recorded=unpack(g.save());
    expect(recorded.gameOpts).toEqual(g.game.gameOpts);
    expect(recorded.finishedTick).toBe(g.game.currentTick);
    recorded.gameId=String(g.game.id);
    recorded.gameTimestamp=g.game.startTimestamp;
    const decoded=unpack(recorded.serialize());
    assertHeader(g,decoded);
    expect(decoded.finishedTick).toBe(recorded.finishedTick);
    expect(decoded.actionRecords).toEqual(recorded.actionRecords);
    return decoded;
}
function actualPaidRecord(g:Scenario,r:Replay){
    assertHeader(g,r);
    expect(r.actionRecords).toHaveLength(1);
    const record=r.actionRecords[0];
    expect({tick:record.tick,playerId:record.playerId,actionType:record.actionType})
        .toEqual({tick:10,playerId:g.game.getPlayerNumber(g.local),actionType:ActionType.UpdateQueue});
    expect(record.playerId).toBe(0);
    expect(record.data.byteLength).toBe(9);
    // Decode the actual recorded operand using the shipping action reader.
    // Never dispatch this inspection object or replace the recorded bytes.
    const action=new UpdateQueueAction(g.game) as any;
    action.unserialize(record.data);
    const item=g.game.rules.getObject("MINER",ObjectType.Vehicle);
    expect(action.queueType).toBe(QueueType.Vehicles);
    expect(action.updateType).toBe(UpdateType.Add);
    expect(action.item).toBe(item);
    expect(action.item.name).toBe("MINER");
    expect(action.item.type).toBe(ObjectType.Vehicle);
    expect(action.quantity).toBe(1);
    expect(Array.from(action.serialize())).toEqual(Array.from(record.data));
    return {tick:record.tick,playerId:record.playerId,type:record.actionType,bytes:Array.from(record.data),
        queue:action.queueType,update:action.updateType,item:action.item.name,itemIndex:action.item.index,quantity:action.quantity};
}
const links=(g:Scenario)=>{const u=g.units()[0],l=u.traits.get(DockableTrait);return {dock:l.dock?.id??null,reserved:l.reservedDock?.id??null,ref:g.ref.dockTrait.captureState()};};
const emptyLinks=(g:Scenario)=>expect(links(g)).toEqual({dock:null,reserved:null,ref:{version:1,docked:[null],reserved:[null]}});
function paid(g:Scenario){
    expect(g.units()).toHaveLength(0);
    expect(g.game.currentTick).toBe(10);
    g.order();g.until(()=>g.units().length===1);
    expect(g.game.currentTick).toBe(65);
    expect(g.births).toEqual([{tick:64,id:9,value:125}]);
    expect(g.local.credits).toBe(875);
    expect(g.local.getLimitedUnitsBuilt("MINER")).toBe(1);
}
function witness(g:Scenario){
    const actor=g.units()[0],task=actor?.unitOrderTrait.getCurrentTask() as any;
    if(!actor||actor.harvesterTrait.status!==HarvesterStatus.Harvesting||
        task?.constructor!==GatherOreTask||task.children.length!==1||
        task.children[0].constructor!==WaitMinutesTask)return;
    // The only selector is the live natural task/status/child shape; the
    // economic, physical and provenance assertions below are observations,
    // not filters that could hide a counterexample.
    const child=task.children[0],wait=child.getDeterministicState() as any;
    const h=actor.harvesterTrait.captureState() as any,move=actor.moveTrait.captureState();
    const paidOrigin=actor.harvesterTrait.getPaidOrdinaryOrigin();
    const ore=g.ore.traits.get(TiberiumTrait),bails=ore.getBailCount();
    const ground=g.game.map.tileOccupation.getGroundObjectsOnTile(actor.tile);
    expect(g.units()).toHaveLength(1);
    expect(actor.isSpawned).toBe(true);
    expect(actor.owner).toBe(g.local);
    expect(actor.owner.isAi).toBeFalsy();
    expect(g.game.world.getObjectById(actor.id)).toBe(actor);
    expect(actor.id).toBe(9);expect(actor.purchaseValue).toBe(125);
    expect(paidOrigin).toEqual({version:1,actor:9,owner:0,factory:6,price:125,tick:64});
    expect(Object.isFrozen(paidOrigin)).toBe(true);
    expect(actor.unitOrderTrait.isIsolatedTask(task)).toBe(true);
    expect(task.status).toBe(TaskStatus.Running);
    expect(task.initialTarget).toBeUndefined();expect(task.explicitOrder).toBe(false);
    expect(task.forceMoveTried).toBe(false);expect(task.target).toBe(actor.tile);
    expect(task.paidOrdinaryInvalid).toBe(false);
    expect(task.paidOrdinaryOreId).toBe(g.ore.id);expect(task.paidOrdinaryBails).toBe(h.ore);
    expect(task.paidOrdinaryInitialBails-task.paidOrdinaryBails).toBe(bails);
    expect([1,2]).toContain(h.ore);expect(h.gems).toBe(0);
    expect(h.lastGatherExplicit).toBe(false);expect(h.autoGatherOnNextIdle).toBe(false);
    expect(h.lastOreSite).toEqual({x:actor.tile.rx,y:actor.tile.ry});
    expect(actor.rules.storage).toBe(2);expect(actor.tile).toBe(g.ore.tile);
    expect(g.game.world.getObjectById(g.ore.id)).toBe(g.ore);expect(g.ore.id).toBe(2);
    expect(ore.getTiberiumType()).toBe(TiberiumType.Ore);expect(bails).toBeGreaterThan(0);
    expect(ground.map(o=>o.id).sort((a,b)=>a-b)).toEqual([2,9]);
    expect(move.moveState).toBe(MoveState.Idle);expect(move.reservedPathNodes).toHaveLength(0);
    expect(move.currentWaypoint).toBeFalsy();expect(actor.onBridge).toBeFalsy();
    expect(g.ref.owner).toBe(g.local);expect(g.shop.owner).toBe(g.local);emptyLinks(g);
    expect(g.shop.factoryTrait.status).toBe(0);
    expect(g.shop.factoryTrait.deliveringUnit).toBeUndefined();
    expect(g.view().queue.items).toEqual([]);
    expect(g.local.getUnitsBuilt(ObjectType.Vehicle)).toBe(1);
    expect(g.local.getLimitedUnitsBuilt("MINER")).toBe(1);
    expect(wait.type).toBe("wait-ticks");
    expect(Number.isSafeInteger(wait.ticks)).toBe(true);
    expect(wait.ticks).toBeGreaterThanOrEqual(0);expect(wait.ticks).toBeLessThanOrEqual(GameSpeed.BASE_TICKS_PER_SECOND);
    expect(wait.status).toBe(wait.ticks===GameSpeed.BASE_TICKS_PER_SECOND?TaskStatus.NotStarted:TaskStatus.Running);
    expect(wait.children).toEqual([]);
    const v=g.view();
    return clone({tick:g.game.currentTick,actor:actor.id,owner:g.local.playerListIndex,paidOrigin,
        factory:g.shop.id,refinery:g.ref.id,oreId:g.ore.id,cell:[actor.tile.rx,actor.tile.ry],groundIds:ground.map(o=>o.id).sort((a,b)=>a-b),
        cargo:h.ore,gems:h.gems,bails,initialBails:task.paidOrdinaryInitialBails,paidBails:task.paidOrdinaryBails,invalid:task.paidOrdinaryInvalid,
        credits:g.local.credits,buildLimit:g.local.captureBuildLimitState(),queue:v.queue,harvest:h,
        root:task.getDeterministicState(),wait,move,links:links(g),rng:v.rng,rngIndex:v.rngIndex,hash:v.hash});
}
// Inspect the actual serialized world descriptor, not merely the live class
// name or an error substring. Scan all regular/attached unit-order and
// opportunity-fire task trees in spawned and limbo rows, including descendants.
function exclusiveUnknown(world:any,row:NonNullable<ReturnType<typeof witness>>){
    expect(world.tick).toBe(row.tick);
    const actors=world.objects.filter((o:any)=>o.id===row.actor);
    expect(actors).toHaveLength(1);
    expect(world.limboObjects.some((o:any)=>o.id===row.actor)).toBe(false);
    const actor=actors[0];
    expect(actor).toMatchObject({id:9,type:ObjectType.Vehicle,name:"MINER",ownerIndex:0,spawned:true});
    const orders=actor.traits.filter((t:any)=>Array.isArray(t.state?.orders)&&Array.isArray(t.state?.tasks));
    expect(orders).toHaveLength(1);
    expect(orders[0].state.orders).toEqual([]);
    expect(orders[0].state.tasks).toEqual([row.root]);
    const root=orders[0].state.tasks[0];
    expect(root.type).toBe("unclassified-task");
    expect(root.status).toBe(TaskStatus.Running);
    expect(root.children).toEqual([row.wait]);
    expect(root.children[0]).toMatchObject({type:"wait-ticks",ticks:row.wait.ticks,children:[]});
    const unknown:{actor:number;container:string;trait:string;path:string;type:string}[]=[];
    function inspect(task:any,actorId:number,container:string,trait:string,path:string){
        expect(typeof task?.type).toBe("string");
        expect(Array.isArray(task.children)).toBe(true);
        if(!isRestorableTaskType(task.type))unknown.push({actor:actorId,container,trait,path,type:task.type});
        for(const [i,child] of task.children.entries())inspect(child,actorId,container,trait,path+".children["+i+"]");
    }
    for(const [container,objects] of [["world",world.objects],["limbo",world.limboObjects]] as const)
        for(const o of objects)
            for(const [kind,traits] of [["regular",o.traits],["attached",o.attachedTraits??[]]] as const)
                for(const trait of traits){
                    const state=trait.state,identity=kind+":"+trait.key;
                    if(Array.isArray(state?.tasks))
                        for(const [i,task] of state.tasks.entries())inspect(task,o.id,container,identity,"tasks["+i+"]");
                    if(state?.opportunity!=null)
                        inspect(state.opportunity,o.id,container,identity,"opportunity");
                }
    expect(unknown).toEqual([{actor:9,container:"world",trait:"regular:"+orders[0].key,path:"tasks[0]",type:"unclassified-task"}]);
    return {unknown,root};
}
function assertSupported(g:Scenario,label:string){
    const before=snapshot(g),r=save(g),cold=newWorld(r);
    try{
        assertHeader(cold,r);
        cold.step(g.game.currentTick);
        expect(snapshot(cold)).toEqual(before);
        console.log("GATHER_BASELINE_SUPPORTED "+JSON.stringify({label,tick:g.game.currentTick,bank:g.local.credits,
            task:g.view().unit?.task??null,hash:g.view().hash}));
    }finally{cold.dispose();}
}
test("actual ordinary paid gather natural countdowns and unchanged paid unload/settled controls",()=>{
    const g=newWorld();
    try{
        g.step(10);assertSupported(g,"pre-purchase");paid(g);
        const rows:NonNullable<ReturnType<typeof witness>>[]=[];
        while(g.game.currentTick<=675){
            const row=witness(g);if(row)rows.push(row);
            const t=g.game.currentTick;
            if(t===324||t===644){
                expect(g.view().unit?.task).toBe("ReturnOreTask");
                expect(g.view().unit?.descriptor?.type).toBe("ordinary-paid-ore-unload-wait");
                assertSupported(g,"existing-unload");
            }
            if(t===355||t===675){
                expect(g.local.credits).toBe(t===355?925:975);
                expect(g.view().unit?.harvest.ore).toBe(0);emptyLinks(g);
                console.log("GATHER_BASELINE_PAYOUT "+JSON.stringify({tick:t,bank:g.local.credits,bails:g.view().ore.bails,hash:g.view().hash}));
            }
            if(t===675)break;
            g.step();
        }
        // Observe every actual stationary countdown turn, not guessed
        // checkpoint ticks. Group by actual bank and cargo, and require both
        // complete consecutive runs in both normal cycles.
        const durations=Array.from({length:GameSpeed.BASE_TICKS_PER_SECOND+1},(_,i)=>GameSpeed.BASE_TICKS_PER_SECOND-i);
        for(const bank of [875,925])for(const cargo of [1,2]){
            const group=rows.filter(r=>r.credits===bank&&r.cargo===cargo);
            expect(group.map(r=>r.wait.ticks)).toEqual(durations);
            expect(group.map(r=>r.tick)).toEqual(group.map((_,i)=>group[0].tick+i));
            for(const row of group){
                assertQualifiedDescriptor(row);
            }
            console.log("GATHER_BASELINE_OBSERVED "+JSON.stringify({bank,cargo,ticks:group.map(r=>r.tick),remaining:group.map(r=>r.wait.ticks),
                first:group[0],last:group.at(-1)}));
        }
        expect(rows).toHaveLength(4*durations.length);
        expect(g.view().ore.bails).toBe(5);
        g.stop(9);g.step(809-675);
        expect(g.units()[0].unitOrderTrait.isIdle()).toBe(true);expect(g.local.credits).toBe(975);emptyLinks(g);
        expect(g.local.getLimitedUnitsBuilt("MINER")).toBe(1);assertSupported(g,"normal-stop-settled");
    }finally{g.dispose();}
},90000);
type Row=NonNullable<ReturnType<typeof witness>>;
function assertQualifiedDescriptor(row:Row){
    const p=row.root,r=p.receipt,c=p.children[0],T=row.tick-(GameSpeed.BASE_TICKS_PER_SECOND-row.wait.ticks)-1;
    const second=row.credits===925,initial=second?7:9;
    expect([875,925]).toContain(row.credits);
    expect(p).toMatchObject({type:ORDINARY_PAID_ORE_GATHER_TASK,version:1,actor:9,owner:0,factory:6,refinery:3,ore:2,
        status:TaskStatus.Running,cancellable:true,blocking:true,waitingForChildrenToFinish:false,preventOpportunityFire:false,
        preventLanding:true,isAttackMove:false,cargo:row.cargo,credits:row.credits,built:1,buildLimit:row.buildLimit,queue:row.queue,dock:row.links.ref});
    expect(r).toMatchObject({version:1,paid:row.paidOrigin,actor:9,owner:0,factory:6,oreId:2,cell:{rx:31,ry:25},
        initialBails:initial,previousBails:initial+1-row.cargo,currentBails:initial-row.cargo,cargo:row.cargo,paidBails:row.cargo,
        spawnTick:64,collectionTick:T});
    expect(Number.isSafeInteger(r.startedTick)).toBe(true);expect(r.startedTick).toBeGreaterThanOrEqual(64);
    expect(r.startedTick).toBeLessThanOrEqual(T);
    if(second){
        expect(r.startedTick).toBe(354);
        expect(r.priorUnload).toMatchObject({version:1,firstCollection:{version:1,paid:row.paidOrigin,actor:9,owner:0,factory:6,oreId:2,
            cell:{rx:31,ry:25},initialBails:9,previousBails:8,currentBails:7,cargo:2,paidBails:2,spawnTick:64,collectionTick:169},
            returned:{version:1,paid:row.paidOrigin,oreId:2,cell:{rx:31,ry:25},bails:7,cargo:2,tick:185},
            dock:{version:1,actor:9,refinery:3,slot:0,tick:323},payoutTick:354,beforeCredits:875,afterCredits:925,payout:50});
        expect(r.priorUnload.firstCollection.priorUnload).toBeUndefined();
    }else expect(Object.prototype.hasOwnProperty.call(r,"priorUnload")).toBe(false);
    expect(p.children).toHaveLength(1);
    expect(c).toEqual({...row.wait,type:ORDINARY_PAID_ORE_GATHER_CHILD,version:1,actor:9,ore:2,collectionTick:T});
    return {root:p,child:c,receipt:r};
}
function exclusiveQualified(world:any,row:Row){
    const typed=assertQualifiedDescriptor(row);
    expect(world.tick).toBe(row.tick);
    const actors=world.objects.filter((o:any)=>o.id===row.actor);
    expect(actors).toHaveLength(1);expect(world.limboObjects.some((o:any)=>o.id===row.actor)).toBe(false);
    const actor=actors[0],orders=actor.traits.filter((t:any)=>Array.isArray(t.state?.orders)&&Array.isArray(t.state?.tasks));
    expect(actor).toMatchObject({id:9,type:ObjectType.Vehicle,name:"MINER",ownerIndex:0,spawned:true});
    expect(orders).toHaveLength(1);expect(orders[0].state.orders).toEqual([]);
    expect(orders[0].state.tasks).toEqual([typed.root]);
    const markers:{actor:number;container:string;trait:string;path:string;type:string}[]=[],unknown:any[]=[];
    function inspect(task:any,id:number,container:string,trait:string,path:string){
        expect(typeof task?.type).toBe("string");expect(Array.isArray(task.children)).toBe(true);
        if(!isRestorableTaskType(task.type))unknown.push({id,path,type:task.type});
        if(task.type===ORDINARY_PAID_ORE_GATHER_TASK||task.type===ORDINARY_PAID_ORE_GATHER_CHILD)
            markers.push({actor:id,container,trait,path,type:task.type});
        for(const [i,child] of task.children.entries())inspect(child,id,container,trait,path+".children["+i+"]");
    }
    for(const [container,objects] of [["world",world.objects],["limbo",world.limboObjects]] as const)
        for(const o of objects)for(const [kind,traits] of [["regular",o.traits],["attached",o.attachedTraits??[]]] as const)
            for(const trait of traits){
                const state=trait.state,identity=kind+":"+trait.key;
                if(Array.isArray(state?.tasks))for(const [i,task] of state.tasks.entries())inspect(task,o.id,container,identity,"tasks["+i+"]");
                if(state?.opportunity!=null)inspect(state.opportunity,o.id,container,identity,"opportunity");
            }
    expect(unknown).toEqual([]);
    expect(markers).toEqual([
        {actor:9,container:"world",trait:"regular:"+orders[0].key,path:"tasks[0]",type:ORDINARY_PAID_ORE_GATHER_TASK},
        {actor:9,container:"world",trait:"regular:"+orders[0].key,path:"tasks[0].children[0]",type:ORDINARY_PAID_ORE_GATHER_CHILD}]);
    return {markers,...typed};
}
const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");
const frame=(g:Scenario)=>({tick:g.game.currentTick,worldAndExtension:digest(snapshot(g)),hash:g.view().hash,
    bank:g.local.credits,bails:g.view().ore.bails,cargo:g.view().unit?.harvest.ore??null,task:g.view().unit?.task??null,
    queue:g.view().queue,buildLimit:g.local.captureBuildLimitState()});
type Frame=ReturnType<typeof frame>;
type Saved={row:Row;anchor:ReturnType<typeof snapshot>;r:Replay};
const sameFrame=(g:Scenario,frames:Map<number,Frame>)=>expect(frame(g),"gather continuation tick "+g.game.currentTick).toEqual(frames.get(g.game.currentTick));
function naturalToSettled(g:Scenario,frames:Map<number,Frame>){
    const trace:{tick:number;hash:number|string;bank:number;bails:number}[]=[],
        trajectory:{tick:number;stateSha256:string;hash:number|string}[]=[];
    while(g.game.currentTick<809){
        if(g.game.currentTick===675)g.stop(9); // exact real ordinary Stop as immutable baseline
        g.step();const actual=frame(g);
        expect(actual,"gather continuation tick "+g.game.currentTick).toEqual(frames.get(g.game.currentTick));
        trajectory.push({tick:actual.tick,stateSha256:actual.worldAndExtension,hash:actual.hash});
        if([185,186,324,355,469,500,644,675,809].includes(g.game.currentTick))
            trace.push({tick:g.game.currentTick,hash:g.view().hash,bank:g.local.credits,bails:g.view().ore.bails});
    }
    expect(g.units()[0].unitOrderTrait.isIdle()).toBe(true);expect(g.local.credits).toBe(975);
    expect(g.view().ore.bails).toBe(5);expect(g.local.getLimitedUnitsBuilt("MINER")).toBe(1);emptyLinks(g);
    return {trace,trajectory};
}
function independentHistory(live:Scenario,s:Saved){
    const only=unpack(s.r.serialize());only.worldState=undefined;only.extensionState=undefined;
    const r=unpack(only.serialize());
    expect(r.worldState).toBeUndefined();expect(r.extensionState).toBeUndefined();
    expect(r.finishedTick).toBe(s.row.tick);expect(r.actionRecords).toEqual(s.r.actionRecords);
    const paidRecord=actualPaidRecord(live,s.r);expect(actualPaidRecord(live,r)).toEqual(paidRecord);
    return {r,paidRecord};
}
test("actual first and second paid load initial/mid/zero strict cold + real viewer",()=>{
    const a=newWorld(),frames=new Map<number,Frame>(),first:Saved[]=[],later:Saved[]=[];
    try{
        a.step(10);paid(a);
        while(a.game.currentTick<=809){
            const t=a.game.currentTick,row=witness(a);frames.set(t,frame(a));
            if(row&&[GameSpeed.BASE_TICKS_PER_SECOND,7,0].includes(row.wait.ticks)){
                const r=save(a),anchor=snapshot(a);
                expect(r.finishedTick).toBe(row.tick);actualPaidRecord(a,r);
                if(row.credits===875){
                    expect(exclusiveQualified(r.worldState,row)).toEqual(exclusiveQualified(anchor.world,row));
                    first.push({row,anchor,r});
                }else if(row.credits===925){
                    expect(exclusiveQualified(r.worldState,row)).toEqual(exclusiveQualified(anchor.world,row));
                    later.push({row,anchor,r});
                }else throw Error("Unexpected actual gather cycle");
            }
            if(t===324||t===644){
                expect(a.view().unit?.descriptor?.type).toBe("ordinary-paid-ore-unload-wait");
                expect(a.view().hash).toBe(t===324?2862731602:795267084);
            }
            if(t===355||t===675){expect(a.local.credits).toBe(t===355?925:975);expect(a.view().ore.bails).toBe(t===355?7:5);}
            if(t===809)break;
            if(t===675)a.stop(9);
            a.step();
        }
        expect(first.map(s=>s.row.tick)).toEqual([154,162,169,170,178,185]);
        expect(later.map(s=>s.row.tick)).toEqual([469,477,484,485,493,500]);
        expect(a.local.credits).toBe(975);expect(a.units()[0].unitOrderTrait.isIdle()).toBe(true);emptyLinks(a);
        expect(a.view().hash).toBe(2254136042);
        const settled=snapshot(a);
        for(const s of first){
            const {r:historyReplay,paidRecord}=independentHistory(a,s),encoded=exclusiveQualified(s.r.worldState,s.row);
            // The actual recorded hot saved identity has been checked before
            // either fresh world construction; no world/extension for history.
            const history=newWorld(historyReplay);
            try{
                assertHeader(history,historyReplay);history.step(s.row.tick);
                expect(history.restoreCalls).toEqual({world:0,extension:0});
                expect(snapshot(history)).toEqual(s.anchor);expect(witness(history)).toEqual(s.row);
                expect(exclusiveQualified(captureWorldState(history.game),s.row)).toEqual(encoded);
                naturalToSettled(history,frames);expect(snapshot(history)).toEqual(settled);
            }finally{history.dispose();}
            const cold=newWorld(s.r);
            try{
                assertHeader(cold,s.r);cold.step(s.row.tick);
                expect(cold.restoreCalls).toEqual({world:1,extension:1});
                expect(snapshot(cold)).toEqual(s.anchor);expect(witness(cold)).toEqual(s.row);
                // Repeated real detached same-world restores preserve the
                // original replay-derived binding, not old task/child ref.
                for(let i=0;i<2;i++){
                    const old=cold.units()[0].unitOrderTrait.getCurrentTask(),oldChild=old.children[0];
                    cold.restore(s.r.worldState);cold.restoreExtension(s.r.extensionState);
                    const current=cold.units()[0].unitOrderTrait.getCurrentTask();
                    expect(current.constructor).toBe(GatherOreTask);expect(current).not.toBe(old);
                    expect(current.children[0].constructor).toBe(WaitMinutesTask);expect(current.children[0]).not.toBe(oldChild);
                    expect(snapshot(cold)).toEqual(s.anchor);expect(witness(cold)).toEqual(s.row);emptyLinks(cold);
                }
                const continuation=naturalToSettled(cold,frames);expect(snapshot(cold)).toEqual(settled);
                console.log("GATHER_CANDIDATE_STRICT "+JSON.stringify({row:s.row,header:{gameId:s.r.gameId,gameTimestamp:s.r.gameTimestamp,gameOpts:s.r.gameOpts},
                    paidRecord,encoded,actualHistoryEqual:true,actualStrictCallbacks:cold.restoreCalls,repeatedDetached:2,
                    continuationFrames:809-s.row.tick,...continuation,final:frame(cold)}));
            }finally{cold.dispose();}
            const viewer=newWorld(s.r,{viewer:true});
            try{
                expect(viewer.game.localPlayer).toBeUndefined();assertHeader(viewer,s.r);
                viewer.step(s.row.tick);viewer.step(); // genuine ReplayTurnManager saved-frontier inspection
                expect(viewer.game.currentTick).toBe(s.row.tick);expect(viewer.restoreCalls).toEqual({world:1,extension:1});
                expect(snapshot(viewer)).toEqual(s.anchor);expect(witness(viewer)).toEqual(s.row);
                expect(viewer.game.localPlayer).toBeUndefined();
                console.log("GATHER_CANDIDATE_VIEWER "+JSON.stringify({tick:s.row.tick,localAbsent:true,callbacks:viewer.restoreCalls,frame:frame(viewer)}));
            }finally{viewer.dispose();}
        }
        for(const s of later){
            const {r}=independentHistory(a,s),history=newWorld(r);
            try{
                history.step(s.row.tick);expect(snapshot(history)).toEqual(s.anchor);expect(witness(history)).toEqual(s.row);
                expect(history.restoreCalls).toEqual({world:0,extension:0});
            }finally{history.dispose();}
            const cold=newWorld(s.r);
            try{
                cold.step(s.row.tick);
                expect(cold.restoreCalls).toEqual({world:1,extension:1});expect(snapshot(cold)).toEqual(s.anchor);
                expect(witness(cold)).toEqual(s.row);
                const previous=cold.units()[0].unitOrderTrait.getCurrentTask();
                cold.restore(s.r.worldState);cold.restoreExtension(s.r.extensionState);
                expect(cold.units()[0].unitOrderTrait.getCurrentTask()).not.toBe(previous);
                expect(snapshot(cold)).toEqual(s.anchor);expect(witness(cold)).toEqual(s.row);
                if(s.row.tick===477){naturalToSettled(cold,frames);expect(snapshot(cold)).toEqual(settled);}
                console.log("GATHER_CANDIDATE_SECOND_STRICT "+JSON.stringify({tick:s.row.tick,cargo:s.row.cargo,remaining:s.row.wait.ticks,
                    callbackCounts:cold.restoreCalls,historyEqual:true,root:s.row.root.type,priorUnload:s.row.root.receipt.priorUnload}));
            }finally{cold.dispose();}
            if(s.row.tick===477){
                const viewer=newWorld(s.r,{viewer:true});
                try{
                    expect(viewer.game.localPlayer).toBeUndefined();viewer.step(s.row.tick);viewer.step();
                    expect(viewer.game.currentTick).toBe(s.row.tick);expect(viewer.restoreCalls).toEqual({world:1,extension:1});
                    expect(snapshot(viewer)).toEqual(s.anchor);expect(witness(viewer)).toEqual(s.row);
                }finally{viewer.dispose();}
            }
        }
    }finally{a.dispose();}
// Previous first-cycle plus held-later baseline took 507.1s in CI. The
// newly supported second-cycle restores add actual continuation and viewer work.
},900_000);

function parts(r:Replay){
    const w=r.worldState as any,e=r.extensionState as any,a=w.objects.find((o:any)=>o.id===9),ore=w.objects.find((o:any)=>o.id===2),
        factory=w.objects.find((o:any)=>o.id===6),ref=w.objects.find((o:any)=>o.id===3),
        ord=a.traits.find((t:any)=>Array.isArray(t.state?.tasks)&&Array.isArray(t.state?.orders)),
        move=e.moveStates.find((x:any)=>x.objectId===9),owner=w.players.find((x:any)=>x.index===0),
        other=w.players.find((x:any)=>x.index===1),extOwner=e.players.find((x:any)=>x.playerListIndex===0);
    return {w,e,a,ore,factory,ref,ord,move,owner,other,extOwner,root:ord.state.tasks[0],child:ord.state.tasks[0].children[0]};
}
type Bad=(r:Replay,x:ReturnType<typeof parts>)=>void;
function rejectError(e:unknown){const m=e instanceof Error?e.message:String(e);expect(m).toMatch(/Invalid|Missing|Cannot restore|Unsupported|duplicate/i);return m;}
test("actual first-load paired/direct strict prewrite rejection, no callback or raw accessor",()=>{
    const hot=newWorld();
    try{
        hot.step(10);const before=save(hot);paid(hot);hot.step(162-hot.game.currentTick);
        const row=witness(hot)!;expect(row.tick).toBe(162);assertQualifiedDescriptor(row);
        const good=save(hot),anchor=snapshot(hot);exclusiveQualified(good.worldState,row);
        const historyReplay=unpack(good.serialize());historyReplay.worldState=undefined;historyReplay.extensionState=undefined;
        const direct=newWorld(historyReplay);let unsafeCalls=0;
        // Actual decoded recorded bytes, with a malicious own accessor
        // installed only in a rejection probe. Exercise comparison itself,
        // not just the earlier structural guard.
        const forgedArray=unpack(good.serialize()).actionRecords[0].data,canonicalArray=good.actionRecords[0].data;
        Object.defineProperty(forgedArray,"length",{get:()=>{unsafeCalls++;return 9;},enumerable:true});
        expect(sameOrdinaryPaidGatherWire(forgedArray,canonicalArray)).toBe(false);
        expect(unsafeCalls).toBe(0);
        const cases:[string,Bad,"world"|"extension"|"paired"][]=[
            ["NaN-only world",(_r,x)=>{expect(x.ord.state.currentWaypointIndex).toBeNull();x.ord.state.currentWaypointIndex=NaN;},"world"],
            ["NaN world + sentinel",(_r,x)=>{x.ord.state.currentWaypointIndex=NaN;x.other.credits+=73;},"world"],
            ["NaN-only extension",(_r,x)=>{expect(x.move.state.currentWaypoint).toBeNull();x.move.state.currentWaypoint=NaN;},"extension"],
            ["NaN extension + sentinel",(_r,x)=>{x.move.state.currentWaypoint=NaN;x.other.credits+=73;},"paired"],
            ["getter",(_r,x)=>{Object.defineProperty(x.ord.state,"currentWaypointIndex",{get:()=>{unsafeCalls++;return null;},enumerable:true});},"world"],
            ["extension pending selection getter",(_r,x)=>{
                Object.defineProperty(x.e,"pendingSoloCampaignSelections",{get:()=>{unsafeCalls++;return undefined;},enumerable:true,configurable:true});
            },"extension"],
            ["typed extension own length getter",(r,x)=>{
                const bytes=new Uint8Array(r.actionRecords[0].data);
                Object.defineProperty(bytes,"length",{get:()=>{unsafeCalls++;return 9;},enumerable:true});
                x.e.rejectionOnlyBytes=bytes;
            },"extension"],
            ["raw recorded tick getter",r=>{
                const record=r.actionRecords[0],tick=record.tick;
                Object.defineProperty(record,"tick",{get:()=>{unsafeCalls++;return tick;},enumerable:true,configurable:true});
            },"paired"],
            ["raw recorded data getter",r=>{
                const record=r.actionRecords[0],bytes=record.data;
                Object.defineProperty(record,"data",{get:()=>{unsafeCalls++;return bytes;},enumerable:true,configurable:true});
            },"paired"],
            ["raw recorded toJSON",r=>{
                Object.defineProperty(r.actionRecords[0],"toJSON",{value:()=>{unsafeCalls++;return {};},enumerable:true});
            },"paired"],
            ["typed recorded own length getter",r=>{
                Object.defineProperty(r.actionRecords[0].data,"length",{get:()=>{unsafeCalls++;return 9;},enumerable:true});
            },"paired"],
            ["recorded array entry getter",r=>{
                const record=r.actionRecords[0];
                Object.defineProperty(r.actionRecords,"0",{get:()=>{unsafeCalls++;return record;},enumerable:true,configurable:true});
            },"paired"],
            ["toJSON",(_r,x)=>{Object.defineProperty(x.root,"toJSON",{value:()=>{unsafeCalls++;return {};},enumerable:true});},"world"],
            ["cycle",(_r,x)=>{x.root.extra=x.root;},"world"],
            ["extra undefined",(_r,x)=>{x.root.extra=undefined;},"world"],
            ["bad world version",(_r,x)=>{x.w.version=99;x.other.credits+=73;},"world"],
            ["bad extension version + sentinel",(_r,x)=>{x.e.version=99;x.other.credits+=73;},"paired"],
            ["missing world",r=>{r.worldState=undefined;},"paired"],
            ["missing extension",r=>{r.extensionState=undefined;},"paired"],
            ["world owner cash",(_r,x)=>{x.owner.credits++;},"world"],
            ["unrelated owner cash",(_r,x)=>{x.other.credits+=73;},"world"],
            ["owner defeated",(_r,x)=>{x.owner.defeated=true;},"world"],
            ["lifetime ledger",(_r,x)=>{x.owner.buildLimitState.limitedUnitsBuiltByFamily={};},"world"],
            ["numeric alias",(_r,x)=>{x.owner.unitsBuilt["07"]=1;},"world"],
            ["actual actor purchase",(_r,x)=>{x.a.core.purchaseValue=1;},"world"],
            ["actual actor owner",(_r,x)=>{x.a.ownerIndex=1;},"world"],
            ["actual ore body",(_r,x)=>{x.ore.core.value++;},"world"],
            ["actor cell",(_r,x)=>{x.a.position.rx++;},"world"],
            ["factory owner",(_r,x)=>{x.factory.ownerIndex=1;},"world"],
            ["refinery owner",(_r,x)=>{x.ref.ownerIndex=1;},"world"],
            ["omitted marker",(_r,x)=>{x.ord.state.tasks=[];},"world"],
            ["generic substituted marker",(_r,x)=>{x.root.type="unclassified-task";x.child.type="wait-ticks";},"world"],
            ["root duplicate",(_r,x)=>{x.ord.state.tasks.push(clone(x.root));},"world"],
            ["orphan child",(_r,x)=>{x.ord.state.tasks=[x.child];},"world"],
            ["child residual",(_r,x)=>{x.child.ticks=-1;},"world"],
            ["child status",(_r,x)=>{x.child.status=TaskStatus.NotStarted;},"world"],
            ["paid origin tick",(_r,x)=>{x.root.receipt.paid.tick++;},"world"],
            ["collection tick",(_r,x)=>{x.root.receipt.collectionTick++;},"world"],
            ["initial bails",(_r,x)=>{x.root.receipt.initialBails--; },"world"],
            ["current bails",(_r,x)=>{x.root.receipt.currentBails--; },"world"],
            ["cargo",(_r,x)=>{x.root.cargo=2;},"world"],
            ["malformed state wrapper",(_r,x)=>{x.ord.state={wrapper:[{tasks:[clone(x.root)]}]};},"world"],
            ["forged attached marker",(_r,x)=>{x.a.attachedTraits??=[];x.a.attachedTraits.push({key:"negative-only-invalid",context:{},state:{tasks:[clone(x.root)]}});},"world"],
            ["forged opportunity marker (unarmed miner has no real AttackTrait)",(_r,x)=>{
                x.a.traits.push({key:"negative-only-invalid-opportunity",state:{opportunity:clone(x.root)}});
            },"world"],
            ["duplicate move",(_r,x)=>{x.e.moveStates.push(clone(x.move));},"extension"],
            ["missing move",(_r,x)=>{x.e.moveStates=x.e.moveStates.filter((m:any)=>m!==x.move);},"extension"],
            ["production rows",(_r,x)=>{x.extOwner.productionState.queues=[];},"extension"],
            ["extension lifetime ledger",(_r,x)=>{x.extOwner.buildLimitState.limitedUnitsBuiltByFamily={};},"extension"],
            ["record neutral owner",r=>{r.actionRecords[0].playerId=2;},"paired"],
            ["record frontier tick",r=>{r.actionRecords[0].tick=r.finishedTick;},"paired"],
            ["record wrong operand",r=>{r.actionRecords[0].data=r.actionRecords[0].data.slice(0,8);},"paired"],
            ["record wrong queue exact wire size",r=>{r.actionRecords[0].data[0]=QueueType.Structures;},"paired"],
            ["record wrong quantity exact wire size",r=>{r.actionRecords[0].data[7]=2;},"paired"]
        ];
        const outcomes:any[]=[];
        try{
            direct.step(row.tick);expect(snapshot(direct)).toEqual(anchor);
            for(const [label,mutate,path] of cases){
                const bad=unpack(good.serialize());mutate(bad,parts(bad));
                let early:any,cold:Scenario|undefined,message:string|undefined;
                try{
                    try{cold=newWorld(bad,{onEarlyRejection:r=>{early=r;}});}catch(e){message=rejectError(e);}
                    if(early){
                        expect(early.calls).toEqual({world:0,extension:0});expect(early.after).toEqual(early.before);
                        expect(early.before.tick).toBe(0);
                    }else{
                        expect(cold).toBeDefined();
                        try{cold!.step(row.tick);}catch(e){message=rejectError(e);}
                        expect(cold!.restoreCalls).toEqual({world:0,extension:0});
                        expect(snapshot(cold!)).toEqual(anchor);
                    }
                    expect(message,label).toBeDefined();expect(unsafeCalls).toBe(0);
                    outcomes.push({label,pairedCallbacks:0,tick:early?0:cold!.game.currentTick,message});
                }finally{cold?.dispose();}
                if(path!=="paired"){
                    let directMessage:string|undefined;
                    try{
                        if(path==="world")direct.restore(bad.worldState);else direct.restoreExtension(bad.extensionState);
                    }catch(e){directMessage=rejectError(e);}
                    expect(directMessage,label).toBeDefined();expect(snapshot(direct)).toEqual(anchor);expect(unsafeCalls).toBe(0);
                    outcomes.push({label:"direct "+label,noWrite:true,message:directMessage});
                }
            }
        }finally{direct.dispose();}
        // Genuine before-purchase world, no live witness. A malformed offer
        // inside a known trait state wrapper must fail before catchup/callbacks.
        const forged=unpack(before.serialize()),pre=forged.worldState as any,mid=parts(unpack(good.serialize()));
        pre.objects.find((o:any)=>o.id===6).traits.push({key:"negative-only-offer",state:[{wrapper:{opportunity:{children:[clone(mid.root)]}}}]});
        let early:any,unexpected:Scenario|undefined,reason:string|undefined;
        try{unexpected=newWorld(forged,{onEarlyRejection:r=>{early=r;}});}catch(e){reason=rejectError(e);}finally{unexpected?.dispose();}
        expect(reason).toBeDefined();expect(early.calls).toEqual({world:0,extension:0});expect(early.after).toEqual(early.before);
        outcomes.push({label:"malformed forged marker pre-purchase",pairedCallbacks:0,tick:0,message:reason});
        // Genuine no-local viewer: both offered envelopes and the original
        // recorded input must be guarded in the constructor, before any
        // manager-specific pending selection read or history iteration.
        const earlyViewerLabels=new Set(["extension pending selection getter","typed extension own length getter",
            "raw recorded tick getter","raw recorded data getter","raw recorded toJSON",
            "typed recorded own length getter","recorded array entry getter"]);
        for(const [label,mutate] of cases.filter(([label])=>earlyViewerLabels.has(label))){
            const bad=unpack(good.serialize());mutate(bad,parts(bad));
            let receipt:any,impossible:Scenario|undefined,message:string|undefined;
            try{impossible=newWorld(bad,{viewer:true,onEarlyRejection:r=>{receipt=r;}});}
            catch(e){message=rejectError(e);}finally{impossible?.dispose();}
            expect(message,label).toBeDefined();expect(receipt,label).toBeDefined();
            expect(receipt.calls).toEqual({world:0,extension:0});expect(receipt.after).toEqual(receipt.before);
            expect(receipt.before.tick).toBe(0);expect(unsafeCalls).toBe(0);
            outcomes.push({label:"actual viewer early "+label,pairedCallbacks:0,tick:0,message});
        }
        // Genuine no-local viewer malformed extension with unrelated sentinel.
        const viewerBad=unpack(good.serialize()),vx=parts(viewerBad);vx.e.version=99;vx.other.credits+=73;
        const viewer=newWorld(viewerBad,{viewer:true});
        try{
            expect(viewer.game.localPlayer).toBeUndefined();viewer.step(row.tick);
            let message:string|undefined;try{viewer.step();}catch(e){message=rejectError(e);}
            expect(message).toBeDefined();expect(viewer.restoreCalls).toEqual({world:0,extension:0});expect(snapshot(viewer)).toEqual(anchor);
            outcomes.push({label:"actual viewer malformed extension",pairedCallbacks:0,message});
        }finally{viewer.dispose();}
        expect(unsafeCalls).toBe(0);
        console.log("GATHER_CANDIDATE_NEGATIVE_ONLY "+JSON.stringify({outcomes,unsafeCalls,typedComparisonRejected:true}));
    }finally{hot.dispose();}
},180000);

// The original real first unload is itself cold-restored before the next
// automatic gather. Its hidden prior provenance must come from replay, not
// be manufactured from the unload or second checkpoint payload.
test("second paid natural gather after actual cold first unload preserves prior payout witness and rejects tampering; third remains held",()=>{
    const hot=newWorld();let cold:Scenario|undefined;
    try{
        hot.step(10);paid(hot);
        // Actual original paid source before first collection. A shallow
        // frozen copy has all the same live object references and fields,
        // but cannot act as the real source or as the second factory input.
        const miner=hot.units()[0];
        // Paid spawn at tick 65 is still delivering through the factory's
        // exit task. Wait only for the genuine automatic Gather to become
        // the current real task, not for a favorable proof or cargo result.
        hot.until(()=>miner.unitOrderTrait.getCurrentTask()?.constructor===GatherOreTask,100);
        const originalTask=miner.unitOrderTrait.getCurrentTask() as any,
            initialSource=originalTask.initialPaidGatherSource,initialBefore=snapshot(hot);
        expect(miner.harvesterTrait.isEmpty()).toBe(true);
        expect(hot.game.currentTick).toBeLessThan(154);
        expect(initialSource?.actor).toBe(miner);
        expect(initialSource).toBeDefined();expect(Object.isFrozen(initialSource)).toBe(true);
        expect(startInitialPaidGather(hot.game,miner,initialSource)).toBe(hot.game.currentTick);
        const copiedSource=Object.freeze({...initialSource});
        expect(startInitialPaidGather(hot.game,miner,copiedSource)).toBeUndefined();
        expect((GatherOreTask.forSecondPaidNaturalGather(hot.game,initialSource) as any).initialPaidGatherSource).toBeUndefined();
        expect((GatherOreTask.forSecondPaidNaturalGather(hot.game,copiedSource) as any).initialPaidGatherSource).toBeUndefined();
        expect(snapshot(hot)).toEqual(initialBefore);
        hot.step(185-hot.game.currentTick);
        const actualLast=witness(hot)!;expect(actualLast.cargo).toBe(2);expect(actualLast.wait.ticks).toBe(0);
        const binding=(miner.unitOrderTrait.getCurrentTask() as any).paidGatherCountdown;
        expect(binding.source).toBe(initialSource);
        // The origin is the shipping read-only observer of actual full ore,
        // not a fabricated origin or a dispatched return. The real binding
        // remains untouched for the next genuine task-runner tick.
        const observedOrigin=capturePaidHarvestReturnOrigin(hot.game,miner,miner.tile,hot.ore.id,7);
        expect(observedOrigin).toBeDefined();expect(observedOrigin?.tick).toBe(185);
        const beforeCopyProbe=snapshot(hot);
        expect(firstPaidGatherReturnBinding(hot.game,miner,Object.freeze({...binding}),observedOrigin)).toBeUndefined();
        expect(firstPaidGatherReturnBinding(hot.game,miner,Object.freeze({...binding,source:copiedSource}),observedOrigin)).toBeUndefined();
        expect(snapshot(hot)).toEqual(beforeCopyProbe);
        hot.step(339-hot.game.currentTick);
        expect(hot.view().unit?.descriptor?.type).toBe("ordinary-paid-ore-unload-wait");
        const originalUnload=save(hot);cold=newWorld(originalUnload);
        cold.step(339);expect(snapshot(cold)).toEqual(snapshot(hot));
        expect(cold.restoreCalls).toEqual({world:1,extension:1});
        const priorReturn=cold.units()[0].unitOrderTrait.getCurrentTask() as any,dockReceipt=priorReturn.paidOreDockReceipt;
        cold.restore(originalUnload.worldState);cold.restoreExtension(originalUnload.extensionState);
        const rebuiltReturn=cold.units()[0].unitOrderTrait.getCurrentTask() as any;
        expect(rebuiltReturn).not.toBe(priorReturn);expect(rebuiltReturn.paidOreDockReceipt).toBe(dockReceipt);
        expect(rebuiltReturn.firstPaidGather).toBe(priorReturn.firstPaidGather);
        // Exactly the original unload fields; neither a synthetic prior
        // gather descriptor nor a future second-source receipt is serialized.
        expect((cold.view().unit?.descriptor as any).priorUnload).toBeUndefined();
        while(hot.game.currentTick<477){
            hot.step();cold.step();
            if(hot.game.currentTick===355){
                expect(hot.local.credits).toBe(925);emptyLinks(hot);emptyLinks(cold);
                const actualSecond=(miner.unitOrderTrait.getCurrentTask() as any).initialPaidGatherSource;
                expect(actualSecond.prior.receipt.payoutTick).toBe(354);
                // Already used by the genuine automatic scheduling; copies
                // and repeated use cannot create a second authorized task.
                const before=snapshot(hot);
                expect((GatherOreTask.forSecondPaidNaturalGather(hot.game,actualSecond) as any).initialPaidGatherSource).toBeUndefined();
                expect((GatherOreTask.forSecondPaidNaturalGather(hot.game,Object.freeze({...actualSecond})) as any).initialPaidGatherSource).toBeUndefined();
                expect(snapshot(hot)).toEqual(before);
            }
        }
        const row=witness(hot)!;
        expect(row.tick).toBe(477);assertQualifiedDescriptor(row);
        expect(witness(cold)).toEqual(row);
        const exact=save(hot),anchor=snapshot(hot);
        expect(snapshot(cold)).toEqual(anchor);exclusiveQualified(exact.worldState,row);
        const mutations:Bad[]=[
            (_r,x)=>{delete x.root.receipt.priorUnload;},
            (_r,x)=>{x.root.receipt.priorUnload.beforeCredits++;},
            (_r,x)=>{x.root.receipt.priorUnload.afterCredits--;},
            (_r,x)=>{x.root.receipt.priorUnload.payout++;},
            (_r,x)=>{x.root.receipt.priorUnload.payoutTick++;},
            (_r,x)=>{x.root.receipt.priorUnload.firstCollection.currentBails++;},
            (_r,x)=>{x.root.receipt.priorUnload.returned.bails--;},
            (_r,x)=>{x.root.receipt.priorUnload.dock.tick++;},
            (_r,x)=>{x.owner.buildLimitState.limitedUnitsBuiltByFamily={};},
            (_r,x)=>{x.root.receipt.initialBails++;},
            (_r,x)=>{x.other.credits+=73;},
        ];
        for(const mutate of mutations){
            const bad=unpack(exact.serialize());mutate(bad,parts(bad));
            expect(()=>cold!.restore(bad.worldState)).toThrow();
            expect(snapshot(cold)).toEqual(anchor);emptyLinks(cold);
        }
        const bad=unpack(exact.serialize());parts(bad).root.receipt.priorUnload.payout++;
        const forged=newWorld(bad);
        try{
            expect(()=>forged.step(477)).toThrow();
            expect(forged.restoreCalls).toEqual({world:0,extension:0});
            expect(snapshot(forged)).toEqual(anchor);
        }finally{forged.dispose();}
        // No second payout provenance can qualify the following cycle.
        hot.until(()=>hot.local.credits===975&&!!witness(hot),1200);
        const third=witness(hot)!;expect(third.initialBails).toBe(5);
        expect(third.credits).toBe(975);expect(third.root.type).toBe("unclassified-task");
        const held=save(hot);exclusiveUnknown(held.worldState,third);
        const thirdCold=newWorld(held);
        try{
            expect(()=>thirdCold.step(third.tick)).toThrow("Cannot restore unit order task unclassified-task");
            expect(thirdCold.restoreCalls).toEqual({world:1,extension:0});
            expect(witness(thirdCold)).toEqual(third);
        }finally{thirdCold.dispose();}
    }finally{cold?.dispose();hot.dispose();}
},180_000);
