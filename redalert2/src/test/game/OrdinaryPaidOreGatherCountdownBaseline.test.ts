// Authored fixture only. Never assigns a task, cargo, position, paid origin or
// clock. Observe the real natural auto-gather path and strict cold frontier.
import {expect,test} from "bun:test";
import {paidHarvestScenario as scenario} from "../helpers/OrdinaryPaidHarvestScenario";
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
const newWorld=(r?:Replay)=>scenario(r,"ordinary",-1);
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
test("desired strict cold save/resume at independently witnessed natural stationary paid countdown",()=>{
    const a=newWorld(),denials:{tick:number;cargo:number;remaining:number;reason:string}[]=[],observed:number[]=[];
    try{
        a.step(10);paid(a);
        while(a.game.currentTick<355){
            const row=witness(a);
            if(row&&row.credits===875&&[GameSpeed.BASE_TICKS_PER_SECOND,7,0].includes(row.wait.ticks)){
                observed.push(row.tick);
                const anchor=snapshot(a),r=save(a);
                expect(r.finishedTick).toBe(row.tick);
                const paidRecord=actualPaidRecord(a,r);
                const encoded=exclusiveUnknown(r.worldState,row);
                expect(exclusiveUnknown(anchor.world,row)).toEqual(encoded);
                // Replay the genuine recorded paid production action into an
                // independent fresh world with NO snapshot authority. Validate
                // the exact decoded header and operands before creating it.
                const onlyHistory=save(a);onlyHistory.worldState=undefined;onlyHistory.extensionState=undefined;
                const historyReplay=unpack(onlyHistory.serialize());
                expect(historyReplay.worldState).toBeUndefined();
                expect(historyReplay.extensionState).toBeUndefined();
                expect(historyReplay.finishedTick).toBe(row.tick);
                expect(historyReplay.actionRecords).toEqual(r.actionRecords);
                expect(actualPaidRecord(a,historyReplay)).toEqual(paidRecord);
                const history=newWorld(historyReplay);
                try{
                    assertHeader(history,historyReplay);
                    history.step(row.tick);
                    expect(snapshot(history)).toEqual(anchor);
                    expect(witness(history)).toEqual(row);
                    expect(exclusiveUnknown(captureWorldState(history.game),row)).toEqual(encoded);
                }finally{history.dispose();}
                // Actual cold checkpoint through SoloPlayTurnManager, no
                // injected data/task or stub. Preserve refusal/no-mutation
                // evidence but express desired positive acceptance at end.
                const cold=newWorld(r);
                try{
                    assertHeader(cold,r);
                    let reason:string|undefined;
                    try{cold.step(row.tick);}catch(e){reason=e instanceof Error?e.message:String(e);}
                    expect(snapshot(cold)).toEqual(anchor);expect(witness(cold)).toEqual(row);
                    expect(exclusiveUnknown(captureWorldState(cold.game),row)).toEqual(encoded);
                    if(reason!==undefined){
                        expect(reason).toBe("Cannot restore unit order task unclassified-task");
                        denials.push({tick:row.tick,cargo:row.cargo,remaining:row.wait.ticks,reason});
                    }
                    console.log("GATHER_BASELINE_STRICT "+JSON.stringify({row,encoded,header:{gameId:r.gameId,gameTimestamp:r.gameTimestamp,gameOpts:r.gameOpts},paidRecord,
                        independentHistoryExact:true,strictCold:reason!==undefined?"rejected":"accepted",unchanged:true,reason}));
                }finally{cold.dispose();}
            }
            a.step();
        }
        expect(observed).toHaveLength(6);expect(new Set(observed).size).toBe(6);
        console.log("GATHER_BASELINE_RESULT "+JSON.stringify({observed,denials,desired:"strict acceptance at all actual stationary checkpoints"}));
        // This final assertion is expected red on the pinned unmodified
        // product. If acceptance already exists, don't manufacture a defect.
        expect(denials).toEqual([]);
    }finally{a.dispose();}
},90000);
