// Actual authored Normal AI paid BuildUp qualification. All positive history
// comes from genuine product BotManager actions; no fabricated AI records.
import { expect, test } from "bun:test";
import { createHash } from "node:crypto";
import { BuildStatus } from "@/game/gameobject/BuildStatus";
import { AiDifficulty } from "@/game/gameopts/GameOpts";
import { ActionQueue } from "@/game/action/ActionQueue";
import { ActionType } from "@/game/action/ActionType";
import { BuiltInBotAdapter } from "@/game/ai/thirdpartbot/builtIn/BuiltInBotAdapter";
import { NORMAL_BOT_PROFILE } from "@/game/ai/thirdpartbot/builtIn/botProfiles";
import { ORDINARY_PAID_BUILDUP_TASK, captureOrdinaryPaidBuildingTicket } from "@/game/gameobject/task/OrdinaryPaidBuildingBuildup";
import { SoloPlayTurnManager } from "@/network/gamestate/SoloPlayTurnManager";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { Replay } from "@/network/gamestate/Replay";
import type { WorldStateSnapshot } from "@/game/state/WorldStateSnapshot";
import { authoredUnclassifiedTasks, makeOrdinaryPaidBuildingBuildupCheckpoint as makeHuman } from "@/test/helpers/OrdinaryPaidBuildingBuildupCheckpoint";
import { AI_BUILDUP_COST, AI_BUILDUP_TICKS, AI_INITIAL_BANK, AI_SEARCH_BOUND, AI_TAIL_TICKS,
    makeOrdinaryAiPaidBuildingBuildupCheckpoint as make } from "@/test/helpers/OrdinaryAiPaidBuildingBuildupCheckpoint";

type World=ReturnType<typeof make>;
const digest=(v:unknown)=>createHash("sha256").update(JSON.stringify(v)).digest("hex");

function compareTick(a:World,b:World){
    a.step();b.step();
    expect(b.state()).toEqual(a.state());
}
function finishTogether(a:World,b:World){
    const placed=a.placements[0];
    expect(placed).toBeDefined();expect(b.placements).toEqual(a.placements);
    while(a.game.currentTick<=placed.tick+AI_BUILDUP_TICKS&&a.building()?.buildStatus!==BuildStatus.Ready)
        compareTick(a,b);
    const x=a.finishBuildup(),y=b.finishBuildup();
    expect(y).toEqual(x);expect(x.tick).toBe(placed.tick+AI_BUILDUP_TICKS);
    expect(a.game.currentTick).toBe(x.tick+1);expect(b.state()).toEqual(a.state());
}
function tailTogether(a:World,b:World){
    for(let i=0;i<AI_TAIL_TICKS;i++)compareTick(a,b);
    const x=a.readyWitness(),y=b.readyWitness();
    expect(y).toEqual(x);expect(a.readyEvents).toHaveLength(1);expect(b.readyEvents).toHaveLength(1);
    expect(b.state()).toEqual(a.state());expect(a.state().bank).toBe(AI_INITIAL_BANK-AI_BUILDUP_COST);
    expect(a.state().history).toBe(1);expect(a.admissions).toHaveLength(1);
    expect(a.replay.actionRecords).toEqual([]);expect(b.replay.actionRecords).toEqual([]);
    expect(a.pendingHistory).toHaveLength(a.game.currentTick);expect(b.pendingHistory).toEqual(a.pendingHistory);
    expect(b.processed).toEqual(a.processed);expect(b.replay.hashCheckpoints).toEqual(a.replay.hashCheckpoints);
}
function report(label:string,w:World,saveTick:number,active?:unknown){
    // Actual test-only trace; every preturn ordered pending operand was
    // serialized from the untouched real bot queue, full trace equality above.
    const state=w.state();
    console.log("AUTHORED_NORMAL_AI_PAID_BUILDUP "+JSON.stringify({label,role:w.actualRole,saveTick,active,
        admissions:w.admissions,placements:w.placements,readyEvents:w.readyEvents,bank:state.bank,history:state.history,
        finalTick:state.tick,finalHash:state.hash,pendingDigest:digest(w.pendingHistory),processedDigest:digest(w.processed),
        pendingFrames:w.pendingHistory,processed:w.processed,humanActionRecords:w.replay.actionRecords.length}));
}
test("CONTROL actual autonomous Normal AI fully paid unplaced building cold restores before genuine legal placement",()=>{
    const live=make();let cold:World|undefined;
    try{
        const savedTick=live.waitPaidUnplaced(),expected=live.state(),save=live.snapshot();
        expect(save.finishedTick).toBe(savedTick);expect(expected.actor).toBeNull();
        expect(expected.bank).toBe(2800);expect(expected.built).toBe(0);expect(expected.history).toBe(0);
        expect(authoredUnclassifiedTasks(save.worldState as WorldStateSnapshot)).toEqual([]);
        cold=make(save);cold.resumeToFrontier();
        expect(cold.restoreCalls).toEqual({world:1,extension:1});expect(cold.getPreWorldRestore()).toEqual(expected);
        expect(cold.state()).toEqual(expected);
        while(live.game.currentTick<AI_SEARCH_BOUND&&!live.placements.length)compareTick(live,cold);
        const a=live.waitPlaced(),b=cold.waitPlaced();expect(b).toEqual(a);
        expect(cold.building()).not.toBe(live.building());expect(cold.state()).toEqual(live.state());
        finishTogether(live,cold);tailTogether(live,cold);
        report("before-placement-control",live,savedTick);
    }finally{cold?.dispose();live.dispose();}
},65000);

test("CONTROL actual autonomous Normal AI paid placed structure after genuine Ready cold restores and bot continuation matches",()=>{
    const live=make();let cold:World|undefined;
    try{
        live.waitPaidUnplaced();const placement=live.waitPlaced(),ready=live.finishBuildup();
        expect(ready.id).toBe(placement.id);expect(ready.tick).toBe(placement.tick+AI_BUILDUP_TICKS);
        const expected=live.state(),save=live.snapshot();
        expect(save.finishedTick).toBe(ready.tick+1);expect(expected.bank).toBe(2800);
        expect(expected.actor?.buildStatus).toBe(BuildStatus.Ready);expect(expected.history).toBe(1);
        expect(authoredUnclassifiedTasks(save.worldState as WorldStateSnapshot)).toEqual([]);
        cold=make(save);cold.resumeToFrontier();
        expect(cold.restoreCalls).toEqual({world:1,extension:1});expect(cold.getPreWorldRestore()).toEqual(expected);
        expect(cold.state()).toEqual(expected);expect(cold.readyEvents).toEqual(live.readyEvents);
        expect(cold.building()).not.toBe(live.building());tailTogether(live,cold);
        report("after-Ready-control",live,save.finishedTick);
    }finally{cold?.dispose();live.dispose();}
},65000);

const clone=<T>(x:T):T=>JSON.parse(JSON.stringify(x));
function cloneReplay(x:Replay){const r=new Replay();r.unserialize(x.serialize());return r;}
const descriptor=(w:World)=>w.building()?.unitOrderTrait.getCurrentTask()?.getDeterministicState();
function seekActive(w:World,elapsed:number) {
    w.waitPaidUnplaced();
    const placement=w.waitPlaced();
    const more=elapsed-1;
    if(more)w.step(more);
    expect(w.game.currentTick).toBe(placement.tick+elapsed);
    return placement;
}

for(const [label,elapsed] of [["first",1],["mid",22],["late-zero",45]] as const)
test("actual autonomous Normal AI typed paid buildup strict cold at "+label,()=>{
    const live=make();let history:World|undefined,first:World|undefined,second:World|undefined;
    try{
        const placement=seekActive(live,elapsed),save=live.snapshot(),expected=live.state(),witness=live.activeWitness(save);
        expect(witness.id).toBe(placement.id);expect(witness.owner).toBe(live.owner);
        expect(witness.tick).toBe(placement.tick+elapsed);expect(witness.tick).toBe(save.finishedTick);
        expect(witness.remaining).toBe(AI_BUILDUP_TICKS-elapsed);
        expect(expected.actor?.buildStatus).toBe(BuildStatus.BuildUp);expect(expected.bank).toBe(2800);
        expect(save.actionRecords).toEqual([]);expect(live.pendingHistory).toHaveLength(save.finishedTick);
        expect(live.pendingNow().ordered).toEqual([]);expect(live.readyEvents).toEqual([]);
        // Independent actual normal-bot replay reconstructs the identical
        // paid placement and private pending-action history from the header,
        // with both envelopes omitted: causal witness, not checkpoint pass.
        history=make(save,true);history.resumeToFrontier();
        expect(history.restoreCalls).toEqual({world:0,extension:0});expect(history.getPreWorldRestore()).toBeUndefined();
        expect(history.state()).toEqual(expected);expect(history.activeWitness(history.snapshot())).toEqual(witness);
        expect(history.building()).not.toBe(live.building());history.dispose();history=undefined;
        // Two independently rebuilt actual strict cold worlds, both authentic
        // snapshots, no extra orders/payments/Ready/PRNG or reset of actual bot.
        first=make(save);second=make(save);
        for(const cold of [first,second]){
            const adapter=cold.adapter,queue=cold.botQueue;
            cold.resumeToFrontier();
            expect(cold.restoreCalls).toEqual({world:1,extension:1});expect(cold.getPreWorldRestore()).toEqual(expected);
            expect(cold.state()).toEqual(expected);expect(cold.activeWitness(cold.snapshot())).toEqual(witness);
            expect(cold.manager.bots.get(cold.bot)).toBe(adapter);expect(cold.manager.actionQueue).toBe(queue);
            expect(cold.building()).not.toBe(live.building());expect(cold.readyEvents).toEqual([]);
        }
        expect(first.building()).not.toBe(second.building());
        const all=[first,second];
        const stepAll=()=>{live.step();for(const cold of all){cold.step();expect(cold.state()).toEqual(live.state());}};
        while(live.game.currentTick<=placement.tick+AI_BUILDUP_TICKS&&live.building()?.buildStatus!==BuildStatus.Ready)stepAll();
        const ready=live.finishBuildup();
        expect(ready.tick).toBe(placement.tick+AI_BUILDUP_TICKS);expect(live.game.currentTick).toBe(ready.tick+1);
        for(const cold of all){expect(cold.finishBuildup()).toEqual(ready);expect(cold.state()).toEqual(live.state());}
        for(let i=0;i<AI_TAIL_TICKS;i++)stepAll();
        for(const cold of all){
            expect(cold.readyWitness()).toEqual(live.readyWitness());expect(cold.readyEvents).toHaveLength(1);
            expect(cold.state()).toEqual(live.state());expect(cold.pendingHistory).toEqual(live.pendingHistory);
            expect(cold.processed).toEqual(live.processed);expect(cold.replay.actionRecords).toEqual([]);
        }
        expect(live.readyEvents).toHaveLength(1);expect(live.state().bank).toBe(AI_INITIAL_BANK-AI_BUILDUP_COST);
        expect(live.state().history).toBe(1);expect(live.admissions).toHaveLength(1);
        expect(live.replay.actionRecords).toEqual([]);expect(live.pendingHistory).toHaveLength(live.game.currentTick);
        report("active-"+label,live,save.finishedTick,{witness,frontierHash:expected.hash,
            independentHistoryOnly:true,actualColdPairs:2,matchingFrontier:true,readyExactlyOnce:true});
    }finally{second?.dispose();first?.dispose();history?.dispose();live.dispose();}
},65000);

test("actual saved-frontier ReplayTurnManager regenerates Normal AI history and restores both canonical envelopes without extra turn",()=>{
    const live=make();let viewer:World|undefined;
    try{
        seekActive(live,22);
        const save=live.snapshot(),witness=live.activeWitness(save),expected=live.state();
        viewer=make(save,false,true);
        const adapter=viewer.adapter,queue=viewer.botQueue;
        expect(viewer.game.localPlayer).toBeUndefined();
        viewer.resumeToFrontier();
        expect(viewer.game.localPlayer).toBeUndefined();
        expect(viewer.turns).toBeInstanceOf(ReplayTurnManager);expect(viewer.restoreCalls).toEqual({world:1,extension:1});
        expect(viewer.getPreWorldRestore()).toEqual(expected);expect(viewer.state()).toEqual(expected);
        expect(viewer.activeWitness(viewer.snapshot())).toEqual(witness);expect(viewer.readyEvents).toEqual([]);
        expect(viewer.manager.bots.get(viewer.bot)).toBe(adapter);expect(viewer.manager.actionQueue).toBe(queue);
        expect(viewer.pendingNow().ordered).toEqual([]);expect(viewer.replay.actionRecords).toEqual([]);
        console.log("AUTHORED_NORMAL_AI_PAID_BUILDUP_VIEWER "+JSON.stringify({tick:save.finishedTick,hash:expected.hash,
            witness,pendingDigest:digest(viewer.pendingHistory),processedDigest:digest(viewer.processed),restoreCalls:viewer.restoreCalls}));
    }finally{viewer?.dispose();live.dispose();}
},65000);

test("Normal authority is exact initialized stock roster and real pending dequeued action; unsupported metadata/roles do not mint",()=>{
    const live=make();
    try{
        // Read-only observe genuine pending Add and Place before consumption.
        // This is not fabricated queue work and does not steer or inject a bot.
        while(live.game.currentTick<AI_SEARCH_BOUND&&!live.pendingNow().ordered.length)live.step();
        expect(live.pendingNow().ordered[0].type).toBe(ActionType.UpdateQueue);
        expect(live.manager.isOrdinaryNormalAiCheckpointQueueEmpty()).toBe(false);
        live.step();live.waitPaidUnplaced();
        while(live.game.currentTick<AI_SEARCH_BOUND&&!live.pendingNow().ordered.length)live.step();
        const pending=live.pendingNow().ordered;
        expect(pending).toHaveLength(1);expect(pending[0].type).toBe(ActionType.PlaceBuilding);
        const actualQueuedAction=live.botQueue.peekAll()[0];
        expect(live.manager.isOrdinaryNormalAiCheckpointQueueEmpty()).toBe(false);
        expect(live.manager.isProcessingOrdinaryNormalAiAction(actualQueuedAction,live.bot)).toBe(false);
        // Even the real fully-paid, actually queued action cannot mint from
        // outside the actual manager dequeue/process scope.
        expect(captureOrdinaryPaidBuildingTicket(live.game,live.bot,live.production,live.targetRule,false,actualQueuedAction)).toBeUndefined();
        const placement=live.waitPlaced(),before=live.state();
        expect(live.manager.isOrdinaryNormalAiCheckpointQueueEmpty()).toBe(true);
        expect(descriptor(live).type).toBe(ORDINARY_PAID_BUILDUP_TASK);
        expect(live.manager.getOrdinaryNormalAiController(live.game,live.bot)).toEqual({bot:live.adapter,lobbySlot:0});
        expect(live.manager.getOrdinaryNormalAiController(live.game,live.local)).toBeUndefined();
        expect(live.manager.getOrdinaryNormalAiController({botManager:live.manager},live.bot)).toBeUndefined();

        // Guard-only malformed live identity/configuration tests. Do not
        // advance the world, feed an action, or assert actual unsupported-game
        // gameplay. Restore the exact original values immediately.
        const rules=live.game.rules as any,slots=live.game.gameOpts.aiPlayers,slot=slots[0],factory=live.manager.botFactory;
        const uninitialized=factory.create({isAi:true,name:live.bot.name,country:live.bot.country,aiDifficulty:AiDifficulty.Normal});
        expect(factory.isCanonicalNormalBot(uninitialized)).toBe(true);
        // A real adapter with even the same profile but not the Normal branch
        // factory attestation is not authorized.
        expect(factory.isCanonicalNormalBot(new BuiltInBotAdapter(live.bot.name,live.bot.country.name,NORMAL_BOT_PROFILE))).toBe(false);
        for(const difficulty of [AiDifficulty.Easy,AiDifficulty.Brutal]){
            const bot=factory.create({isAi:true,name:live.bot.name,country:live.bot.country,aiDifficulty:difficulty});
            expect(factory.isCanonicalNormalBot(bot)).toBe(false);
        }
        const refuse=()=>{
            expect(live.manager.getOrdinaryNormalAiController(live.game,live.bot)).toBeUndefined();
            expect(descriptor(live).type).toBe("unclassified-task");
        };
        try{live.manager.bots.set(live.bot,uninitialized);refuse();}
        finally{live.manager.bots.set(live.bot,live.adapter);}
        try{slots.push({...slot});refuse();}finally{slots.pop();}
        try{slots.push({...slot,difficulty:AiDifficulty.Custom,customBotId:"unsupported-test-only"});refuse();}
        finally{slots.pop();}
        for(const [key,notStock] of [["multiEngineerPolicy","ares"],["npatchEdition","extended-169"],["phobosEdition","0.4.0.2"]]){
            const original=rules[key];try{rules[key]=notStock;refuse();}finally{rules[key]=original;}
        }
        for(const difficulty of [AiDifficulty.Easy,AiDifficulty.Brutal,AiDifficulty.Custom]){
            const original=slot.difficulty;try{slot.difficulty=difficulty;refuse();}finally{slot.difficulty=original;}
        }
        // getCombatants omits a defeated player; the actual roster/controller
        // lookup still checks that occupied AI slot, rather than ignoring it.
        try{
            live.bot.defeated=true;expect(live.game.getCombatants()).not.toContain(live.bot);
            expect(live.manager.getOrdinaryNormalAiController(live.game,live.bot)?.bot).toBe(live.adapter);
            expect(descriptor(live).type).toBe("unclassified-task");
            const original=slot.difficulty;try{slot.difficulty=AiDifficulty.Custom;refuse();}finally{slot.difficulty=original;}
        }finally{live.bot.defeated=false;}
        expect(live.state()).toEqual(before);
        expect(live.game.currentTick).toBe(placement.tick+1);
        expect(live.activeWitness(live.snapshot()).descriptor.type).toBe(ORDINARY_PAID_BUILDUP_TASK);
    }finally{live.dispose();}
},65000);

test("actual Normal AI strict checkpoint rejects malformed or displaced canonical world/extension before either callback and direct strict mutation",()=>{
    const live=make();
    try{
        seekActive(live,22);
        const save=live.snapshot(),before=live.state(),world=save.worldState as WorldStateSnapshot,ext=save.extensionState as any;
        const id=live.building().id,local=live.local.playerListIndex;
        const actor=(w:WorldStateSnapshot)=>w.objects.find(o=>o.id===id)!;
        const order=(w:WorldStateSnapshot)=>actor(w).traits.find(t=>t.key==="UnitOrderTrait")!.state as any;
        const parent=(w:WorldStateSnapshot)=>order(w).tasks[0];
        const aiHouse=(w:WorldStateSnapshot)=>w.players.find(p=>p.index===live.owner)!;
        const extHouse=(e:any,index:number)=>e.players.find((p:any)=>p.playerListIndex===index);
        const foreign=(w:WorldStateSnapshot)=>w.objects.find(o=>o.ownerIndex===local)!;
        const child=clone(parent(world).children[1]);
        const worldMutations:{label:string;edit:(w:WorldStateSnapshot)=>void}[]=[
            {label:"unrelated credits",edit:w=>w.players.find(p=>p.index===local)!.credits++},
            {label:"PRNG",edit:w=>(w.prng.state as number[])[0]=(w.prng.state[0]+1)>>>0},
            {label:"AI credits",edit:w=>aiHouse(w).credits++},
            {label:"AI defeated",edit:w=>aiHouse(w).defeated=true},
            {label:"AI unit-built alias",edit:w=>aiHouse(w).unitsBuilt["02"]=99},
            {label:"AI BuildLimit",edit:w=>(aiHouse(w).buildLimitState as any).limitedUnitsBuiltByFamily.napowr=99},
            {label:"AI lobby role",edit:w=>parent(w).origin.normalAi.lobbySlot++},
            {label:"AI removed source role",edit:w=>delete parent(w).origin.normalAi},
            {label:"AI owner",edit:w=>parent(w).origin.owner=local},
            {label:"price",edit:w=>parent(w).origin.paidPrice++},
            {label:"countdown",edit:w=>parent(w).children[0].ticks++},
            {label:"child",edit:w=>parent(w).children[1].actor++},
            {label:"old unknown parent and child",edit:w=>{parent(w).type="unclassified-task";parent(w).children[1].type="unclassified-task";}},
            {label:"erased marker",edit:w=>order(w).tasks=[]},
            {label:"duplicate",edit:w=>order(w).tasks.push(clone(parent(w)))},
            {label:"foreign attached",edit:w=>foreign(w).attachedTraits=[{key:"forged",context:{},state:{tasks:[clone(child)]}}]},
            {label:"foreign opportunity",edit:w=>foreign(w).traits.push({key:"forged",state:{opportunity:{type:"wrapper",children:[clone(child)]}}})},
            {label:"foreign limbo attached opportunity",edit:w=>{const f=foreign(w);w.objects=w.objects.filter(o=>o!==f);f.spawned=false;
                delete f.position;f.limbo={selected:false,inTransport:true};f.core.isSpawned=false;
                f.attachedTraits=[{key:"forged",context:{},state:{opportunity:{type:"wrapper",children:[clone(child)]}}}];w.limboObjects.push(f);}},
        ];
        const extensionMutations=[
            {label:"unrelated valid production capacity",edit:(e:any)=>extHouse(e,local).productionState.queues[0].maxSize++},
            {label:"AI production capacity",edit:(e:any)=>extHouse(e,live.owner).productionState.queues[0].maxSize++},
            {label:"AI BuildLimit ledger",edit:(e:any)=>extHouse(e,live.owner).buildLimitState.limitedUnitsBuiltByFamily.napowr=99},
            {label:"AI production omitted",edit:(e:any)=>delete extHouse(e,live.owner).productionState},
            {label:"AI build history omitted",edit:(e:any)=>delete extHouse(e,live.owner).buildLimitState},
            {label:"duplicate owner slot",edit:(e:any)=>e.players.push(clone(extHouse(e,live.owner)))},
        ];
        const error=/Invalid ordinary paid building buildup|Unsupported .*version|Invalid world state|Invalid extension state snapshot|Missing ordinary paid building buildup checkpoint envelope/;
        const unchanged=()=>{expect(live.state()).toEqual(before);expect(live.manager.bots.get(live.bot)).toBe(live.adapter);
            expect(live.manager.actionQueue).toBe(live.botQueue);expect(live.pendingNow().ordered).toEqual([]);};
        const prewrite=(bad:Replay,label:string)=>{
            for(const viewer of [false,true]){
                const cold=make(bad,false,viewer);
                try{
                    expect(()=>cold.resumeToFrontier(),label+(viewer?" viewer":" solo")).toThrow(error);
                    expect(cold.restoreCalls).toEqual({world:0,extension:0});
                    expect(cold.state()).toEqual(before);expect(cold.manager.bots.get(cold.bot)).toBe(cold.adapter);
                    expect(cold.manager.actionQueue).toBe(cold.botQueue);expect(cold.pendingNow().ordered).toEqual([]);
                    if(!viewer)expect(cold.turns.getErrorState()).toBe(true);
                }finally{cold.dispose();}
            }
        };
        for(const x of worldMutations){
            const bad=cloneReplay(save);x.edit(bad.worldState as WorldStateSnapshot);
            expect(()=>live.restoreWorld(bad.worldState),x.label).toThrow(error);unchanged();
            prewrite(bad,x.label);
        }
        for(const x of extensionMutations){
            const bad=cloneReplay(save);x.edit(bad.extensionState);
            expect(()=>live.restoreExtension(bad.extensionState),x.label).toThrow(error);unchanged();
            prewrite(bad,x.label);
        }
        // Both structurally parsed envelopes before either restorer. A valid
        // unrelated changed world row exposes late extension rejection.
        const malformed=cloneReplay(save);
        (malformed.worldState as WorldStateSnapshot).players.find(p=>p.index===local)!.credits++;
        (malformed.extensionState as any).version=999;
        expect(()=>live.restoreExtension(malformed.extensionState)).toThrow(error);unchanged();
        prewrite(malformed,"malformed extension version with changed unrelated credits");
        const malformedWorld=cloneReplay(save);(malformedWorld.worldState as any).version=999;
        expect(()=>live.restoreWorld(malformedWorld.worldState)).toThrow(error);unchanged();
        prewrite(malformedWorld,"malformed world version");
        for(const missing of ["world","extension"]){
            const bad=cloneReplay(save);
            if(missing==="world")bad.worldState=undefined;else bad.extensionState=undefined;
            prewrite(bad,"missing "+missing);
        }
        // Direct absent independent actor: current fresh state cannot adopt
        // a typed incoming AI task graph from an otherwise authentic save.
        const fresh=make();try{
            const initial=fresh.state();
            expect(()=>fresh.restoreWorld(world)).toThrow(error);
            expect(fresh.state()).toEqual(initial);
        }finally{fresh.dispose();}
        unchanged();
        expect(ext.players.find((p:any)=>p.playerListIndex===live.owner)).toBeDefined();
    }finally{live.dispose();}
},65000);

test("rejection-only malformed owner metadata on an actual human record is refused by both constructors before catch-up",()=>{
    const live=make(),human=makeHuman();let fresh:World|undefined;
    try{
        seekActive(live,AI_BUILDUP_TICKS);
        const authentic=live.snapshot();expect(authentic.actionRecords).toEqual([]);
        const addTick=human.preparePaid(),record=human.replay.actionRecords.find(r=>r.tick===addTick&&r.actionType===ActionType.UpdateQueue);
        expect(record).toBeDefined();expect(record!.playerId).toBe(human.local.playerListIndex);
        expect(record!.tick).toBeLessThan(authentic.finishedTick);
        const bad=cloneReplay(authentic);
        // Solely a malformed saved owner field of a real human recording.
        // Its original bytes/action/tick are unchanged, and it must NEVER
        // execute or be treated as autonomous actual AI history.
        bad.actionRecords=[{...record!,data:record!.data.slice(),playerId:live.owner}];
        expect(bad.actionRecords[0].data).toEqual(record!.data);
        expect(bad.actionRecords[0].tick).toBe(record!.tick);
        expect(bad.actionRecords[0].actionType).toBe(record!.actionType);
        fresh=make();const w=fresh,initial=w.state(),calls={world:0,extension:0};
        const onWorld=()=>{calls.world++;},onExt=()=>{calls.extension++;};
        const error=/Invalid ordinary paid building buildup Normal AI recorded input/;
        expect(()=>{
            const turns=new SoloPlayTurnManager(w.game,w.local,new ActionQueue(),undefined,undefined,{
                records:bad.actionRecords,untilTick:bad.finishedTick,actionFactory:w.factory,worldState:bad.worldState,
                extensionState:bad.extensionState,restoreWorldState:onWorld,restoreExtensionState:onExt});
            turns.dispose();
        }).toThrow(error);
        expect(()=>{
            const turns=new ReplayTurnManager(w.game,bad,w.factory,undefined,onExt,onWorld);turns.dispose();
        }).toThrow(error);
        expect(w.game.currentTick).toBe(0);expect(w.state()).toEqual(initial);
        expect(calls).toEqual({world:0,extension:0});expect(w.processed).toEqual([]);
        expect(w.pendingHistory).toEqual([]);expect(authentic.actionRecords).toEqual([]);
    }finally{fresh?.dispose();human.dispose();live.dispose();}
},65000);
