import { expect, test } from "bun:test";
import { Replay } from "@/network/gamestate/Replay";
import { EventType } from "@/game/event/EventType";
import { GameSpeed } from "@/game/GameSpeed";
import { startBranchingCampaign as start } from "@/test/helpers/BranchingCampaign";
import { destroyedInfantryMap, unit, select, type Run } from "@/test/helpers/CampaignCoincidentInfantry";

function read(run:Run) {
    const game=run.game;
    return {tick:game.currentTick,hash:game.getHash(), triggerHash:game.triggers.getHash(),
        own:game.getAllPlayers().map(p=>[p.playerListIndex,p.getOwnedObjects().map(o=>o.id).sort((a,b)=>a-b)]),
        flags:[30,31,32].map(i=>game.triggers.getLocalVariable(i)),
        timer:game.countdownTimer.captureState(), losses:game.getAllPlayers().map(p=>p.getUnitsLost()),
        pending:game.triggers.captureState().pendingEventCount,
        retired:game.triggers.captureState().retired};
}
test("immediate recorded scripted destruction checkpoints preserve exact linked pending death events",()=>{
    const a=start(undefined,undefined,1,destroyedInfantryMap,undefined,true,false,true);
    let b:Run|undefined;
    try {
        const doomed=unit(a,2), id=doomed.id;
        a.step(3);select(a,2);a.step();
        expect(doomed.isDestroyed).toBe(true);expect(doomed.isDisposed).toBe(true);
        expect(a.game.world.hasObjectId(id)).toBe(false);
        expect(a.local.getOwnedObjectById(id)).toBeUndefined();
        expect(read(a).flags).toEqual([true,false,false]);
        const queue=(a.game.triggers as any).pendingGameEvents;
        expect(queue.map((e:any)=>[e.type,e.target?.id??e.gameObject?.id]))
            .toEqual([[EventType.ObjectDestroy,id],[EventType.ObjectUnspawn,id]]);
        expect(queue[0].target).toBe(doomed);
        expect(queue[1].gameObject).toBe(doomed);
        expect(queue[0].attackerInfo).toBeUndefined(); expect(queue[0].incidental).toBe(false);
        expect(read(a).timer.ticks).toBe(0); expect(a.local.getUnitsLost()).toBe(1);
        const save=new Replay();save.unserialize(a.checkpoint(true));
        const history=new Replay();history.unserialize(a.checkpoint(true));
        history.worldState=undefined;history.extensionState=undefined;
        const rebuilt=start(history,undefined,1,destroyedInfantryMap,undefined,true,false,true);
        try {
            rebuilt.step(history.finishedTick);
            expect(read(rebuilt)).toEqual(read(a));
        } finally {rebuilt.dispose();}
        b=start(save,undefined,1,destroyedInfantryMap,undefined,true,false,true);
        b.step(save.finishedTick);
        expect(read(b)).toEqual(read(a));
        const expectedProof={version:1,tick:4,events:[
            [EventType.ObjectDestroy,id,doomed.type,"MECHANIC",a.local.playerListIndex,null,false],
            [EventType.ObjectUnspawn,id,doomed.type,"MECHANIC",a.local.playerListIndex],
        ]};
        expect((save.extensionState as any).triggerState.pendingScriptedInfantryDeaths).toEqual(expectedProof);
        expect(b.game.triggers.captureState().pendingScriptedInfantryDeaths).toEqual(expectedProof);
        const restoredQueue=(b.game.triggers as any).pendingGameEvents;
        const retained=(b.game.triggers as any).triggerInstances.get("AFTER").targets[0];
        expect(restoredQueue[0].target===retained).toBe(true);
        expect(restoredQueue[1].gameObject===retained).toBe(true);
        expect(b.game.world.hasObjectId(id)).toBe(false);
        a.step();b.step();
        expect(read(b)).toEqual(read(a));expect(read(b).flags).toEqual([true,false,true]);
        expect(read(b).timer.ticks).toBe(2*GameSpeed.BASE_TICKS_PER_SECOND-1);
        a.step(3);b.step(3);expect(read(b)).toEqual(read(a));
        expect(read(b).timer.ticks).toBe(2*GameSpeed.BASE_TICKS_PER_SECOND-4);
        expect(b.local.getUnitsLost()).toBe(1);
    } finally {b?.dispose();a.dispose();}
});

test("scripted infantry death proof fails closed on forged payload, missing or reordered pair and stale/ambiguous dead target",()=>{
    const a=start(undefined,undefined,1,destroyedInfantryMap,undefined,true,false,true);
    const blank=start(undefined,undefined,1,destroyedInfantryMap,undefined,true,false,true);
    try {
        const doomed=unit(a,2), control=unit(a,1);
        a.step(3);select(a,2);a.step();
        const manager=a.game.triggers, queue=(manager as any).pendingGameEvents;
        const saved=JSON.parse(JSON.stringify(manager.captureState()));
        const original=[...queue];
        for(const change of [
            (s:any)=>delete s.pendingScriptedInfantryDeaths,
            (s:any)=>{delete s.pendingScriptedInfantryDeaths;s.pendingEventCount=0;},
            (s:any)=>s.pendingScriptedInfantryDeaths.version=2,
            (s:any)=>s.pendingScriptedInfantryDeaths.tick++,
            (s:any)=>s.pendingScriptedInfantryDeaths.events.reverse(),
            (s:any)=>s.pendingScriptedInfantryDeaths.events.pop(),
            (s:any)=>s.pendingScriptedInfantryDeaths.events[0][0]=EventType.ObjectOwnerChange,
            (s:any)=>s.pendingScriptedInfantryDeaths.events[0][1]=control.id,
            (s:any)=>s.pendingScriptedInfantryDeaths.events[1][1]=control.id,
            (s:any)=>s.pendingScriptedInfantryDeaths.events[0][2]++,
            (s:any)=>s.pendingScriptedInfantryDeaths.events[0][3]="WrongType",
            (s:any)=>s.pendingScriptedInfantryDeaths.events[0][4]++,
            (s:any)=>s.pendingScriptedInfantryDeaths.events[0][5]=a.local.playerListIndex,
            (s:any)=>s.pendingScriptedInfantryDeaths.events[0][6]=true,
            (s:any)=>s.pendingScriptedInfantryDeaths.events[1].push("unexpected"),
            (s:any)=>s.pendingScriptedInfantryDeaths.extra=true,
            (s:any)=>s.pendingScriptedInfantryDeaths.events.extra=true,
            (s:any)=>s.pendingEventCount++,
            (s:any)=>s.pendingOwnerChanges=s.pendingScriptedInfantryDeaths,
        ]) {
            const altered=JSON.parse(JSON.stringify(saved));change(altered);
            const before=manager.getHash();
            expect(()=>manager.restoreState(altered,{strict:true})).toThrow(/in-flight/);
            expect(manager.getHash()).toBe(before);
            expect(manager.captureState()).toEqual(saved);
            expect(queue[0]===original[0]&&queue[1]===original[1]).toBe(true);
        }
        expect(()=>blank.game.triggers.restoreState(saved,{strict:true})).toThrow(/in-flight/);
        manager.restoreState(saved,{strict:true});
        expect(queue[0]===original[0]&&queue[1]===original[1]).toBe(true);

        // Every mutation below uses the real emitted events/world objects
        // as a negative control, never inventing a positive event.
        const rejected=()=>{
            expect(()=>manager.restoreState(saved,{strict:true})).toThrow(/in-flight/);
            expect(manager.captureState().pendingScriptedInfantryDeaths).toBeUndefined();
        };
        queue[0].attackerInfo={player:a.local,obj:control};rejected();queue[0].attackerInfo=undefined;
        queue[0].incidental=true;rejected();queue[0].incidental=false;
        queue[1].gameObject=control;rejected();queue[1].gameObject=doomed;
        queue.reverse();rejected();queue.reverse();
        const unspawn=queue.pop();rejected();queue.push(unspawn);
        queue.push(...original);rejected();queue.splice(2);
        const instances=[...(manager as any).triggerInstances.values()] as any[];
        const anchored=instances.filter(i=>i.targets.includes(doomed));
        const oldTargets=anchored.map(i=>[...i.targets]);
        const runtimes=[...(manager as any).tagRuntimes.values()].filter(r=>r.targets.includes(doomed)) as any[];
        const oldRuntimeTargets=runtimes.map(r=>[...r.targets]);
        const byTag=(manager as any).targetsByTag;
        const setRuntimeTargets=(runtime:any,targets:any[])=>{
            runtime.targets=targets;byTag.set(runtime.id,targets);
        };
        anchored.forEach(i=>i.targets=i.targets.filter((o:any)=>o!==doomed));
        runtimes.forEach(r=>setRuntimeTargets(r,r.targets.filter((o:any)=>o!==doomed)));
        rejected();
        anchored.forEach((i,n)=>i.targets=[...oldTargets[n]]);
        runtimes.forEach((r,n)=>setRuntimeTargets(r,[...oldRuntimeTargets[n]]));
        const id=control.id;control.id=doomed.id;
        anchored[0].targets.push(control);
        setRuntimeTargets(runtimes[0],[...runtimes[0].targets,control]);
        rejected();
        control.id=id;
        anchored.forEach((i,n)=>i.targets=[...oldTargets[n]]);
        runtimes.forEach((r,n)=>setRuntimeTargets(r,[...oldRuntimeTargets[n]]));
        // A mixed actual unsupported selection event must not get either proof.
        a.game.dispatchObjectSelected(control);
        const unsupported=manager.captureState();
        expect(unsupported.pendingEventCount).toBe(3);
        expect(unsupported.pendingOwnerChanges).toBeUndefined();
        expect(unsupported.pendingScriptedInfantryDeaths).toBeUndefined();
        expect(()=>manager.restoreState(unsupported,{strict:true})).toThrow(/in-flight/);
    } finally {blank.dispose();a.dispose();}
});

test("non-solo campaign with the same actual death pair retains the former strict rejection",()=>{
    const run=start(undefined,undefined,1,destroyedInfantryMap,undefined,false,false,true);
    try {
        const doomed=unit(run,2);
        run.step(3);select(run,2);run.step();
        const state=run.game.triggers.captureState();
        expect(run.game.soloCampaignSelection).toBe(false);
        expect(doomed.isDestroyed).toBe(true);
        expect(state.pendingEventCount).toBe(2);
        expect(state.pendingScriptedInfantryDeaths).toBeUndefined();
        expect(()=>run.game.triggers.restoreState(state,{strict:true})).toThrow(/in-flight/);
    } finally {run.dispose();}
});
