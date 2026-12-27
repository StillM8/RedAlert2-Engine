import { expect, test } from "bun:test";
import { ActionType } from "@/game/action/ActionType";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { CampaignSelectionAction } from "@/game/action/CampaignSelectionAction";
import { EventType } from "@/game/event/EventType";
import { UnitSelectionHandler } from "@/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { startBranchingCampaign as start } from "@/test/helpers/BranchingCampaign";

// Three identical infantry in the same cell: an untagged control and two
// targets in separate subcells. Selection of each tagged unit changes ONLY
// its own owner via action 14 and sets its own objective via action 56.
const map = (source: string) => source
    .replace("0=Lead,MECHANIC,256,20,22,1,Guard,0,PRIMARYTAG,0,0,0,0\n1=Lead,MECHANIC,256,20,21,1,Guard,0,ALTTAG,0,0,0,0",
        "0=Lead,MECHANIC,256,20,22,1,Guard,0,<none>,0,0,0,0\n1=Lead,MECHANIC,256,20,22,2,Guard,0,primarytag,0,0,0,0\n2=Lead,MECHANIC,256,20,22,3,Guard,0,ALTTAG,0,0,0,0")
    .replace("[VariableNames]", "[VariableNames]\n30=FirstCaptured,0\n31=SecondCaptured,0")
    .replace(/^PRIMARY=.*$/m, "PRIMARY=Lead,<none>,First capture,0,1,1,1,0")
    .replace(/^ALTERNATE=.*$/m, "ALTERNATE=Lead,<none>,Second capture,0,1,1,1,0")
    .replace(/^PRIMARY=5,.*$/m, "PRIMARY=2,14,0,Guard,0,0,0,0,0,56,0,30,0,0,0,0,0")
    .replace(/^ALTERNATE=5,.*$/m, "ALTERNATE=2,14,0,Guard,0,0,0,0,0,56,0,31,0,0,0,0,0");

type Run = ReturnType<typeof start>;
function unit(run: Run, subCell: number) {
    const found = run.game.world.getAllObjects().find(o =>
        o.name === "MECHANIC" && o.position.subCell === subCell);
    if (!found) throw new Error("missing authored infantry " + subCell);
    return found;
}
function select(run: Run, subCell: number) {
    new UnitSelectionHandler(undefined, undefined, run.local, run.game.getUnitSelection(), undefined, 2)
        .selectSingleUnit(unit(run, subCell));
}
function choose(run: Run, subCell: number) {
    select(run, subCell);
    run.step();
}
function snapshot(run: Run) {
    return {
        owners: [1, 2, 3].map(n => unit(run, n).owner.houseName),
        roster: ["Lead","Guard"].map(house => [house, [1,2,3].filter(n => run.game.getPlayerByHouseName(house).getOwnedObjectById(unit(run,n).id) === unit(run,n))]),
        flags: [30, 31].map(n => run.game.triggers.getLocalVariable(n)),
        triggerHash: run.game.triggers.getHash(),
        retired: run.game.triggers.captureState().retired,
    };
}

test("each co-located authored infantry selection changes only the intended attached unit's owner after cold restore", () => {
    const a = start(undefined, undefined, 1, map);
    let b: Run | undefined;
    try {
        expect([1,2,3].map(n => [unit(a,n).tile.rx,unit(a,n).tile.ry,unit(a,n).position.subCell]))
            .toEqual([[20,22,1],[20,22,2],[20,22,3]]);
        expect([1,2,3].map(n => unit(a,n).tag?.id)).toEqual([undefined, "PRIMARYTAG", "ALTTAG"]);
        a.step(3);
        choose(a,1);
        expect(snapshot(a)).toMatchObject({ owners:["Lead","Lead","Lead"], flags:[false,false], retired:undefined });
        const save = new Replay(); save.unserialize(a.checkpoint());
        b = start(save, undefined, 1, map); b.step(save.finishedTick);
        expect(snapshot(b)).toEqual(snapshot(a));
        choose(a,2); choose(b,2);
        expect(snapshot(b)).toEqual(snapshot(a));
        expect(snapshot(a)).toMatchObject({ owners:["Lead","Guard","Lead"], flags:[true,false],
            retired:{tags:["PRIMARYTAG"], triggers:["PRIMARY"]} });
        choose(a,3); choose(b,3);
        expect(snapshot(b)).toEqual(snapshot(a));
        expect(snapshot(a)).toMatchObject({ owners:["Lead","Guard","Guard"], flags:[true,true],
            retired:{tags:["ALTTAG","PRIMARYTAG"], triggers:["ALTERNATE","PRIMARY"]} });
    } finally { b?.dispose(); a.dispose(); }
});

test("recorded checkpoint after selecting and transferring one infantry restores exact ownership and continues", () => {
    const a = start(undefined, undefined, 1, map);
    let b: Run | undefined;
    try {
        a.step(3);
        const events: [number,number][] = [];
        a.game.events.subscribe(EventType.ObjectSelected, (event: any) => events.push([a.game.currentTick,event.target.id]));
        const before = a.game.getHash(), beforeUi = a.game.getUnitSelection().getHash();
        select(a,1);
        expect(a.game.getUnitSelection().getHash()).not.toBe(beforeUi);
        expect(a.game.getHash()).toBe(before);
        expect(events).toEqual([]);
        a.step();
        choose(a,2);
        expect(events).toEqual([[3,unit(a,1).id],[4,unit(a,2).id]]);
        expect(snapshot(a)).toMatchObject({ owners:["Lead","Guard","Lead"], flags:[true,false],
            retired:{tags:["PRIMARYTAG"], triggers:["PRIMARY"]} });
        // Ownership changes publish a follow-up trigger event; let one turn
        // settle that event before capturing the strict checkpoint.
        a.step(2);
        const save = new Replay(); save.unserialize(a.checkpoint(true));
        expect(save.actionRecords.map(r => [r.tick, r.actionType, new DataView(r.data.buffer, r.data.byteOffset, r.data.byteLength).getUint32(0, true)]))
            .toEqual([[3, ActionType.CampaignSelection,unit(a,1).id],[4, ActionType.CampaignSelection,unit(a,2).id]]);
        b = start(save, undefined, 1, map);
        // Live click attempted while resuming must not dispatch or queue.
        select(b,3);
        b.step(save.finishedTick);
        expect(snapshot(b)).toEqual(snapshot(a));
        expect(b.game.getHash()).toEqual(a.game.getHash());
        choose(a,3); choose(b,3);
        expect(snapshot(b)).toEqual(snapshot(a));
        expect(snapshot(a)).toMatchObject({ owners:["Lead","Guard","Guard"], roster:[["Lead",[1]],["Guard",[2,3]]], flags:[true,true],
            retired:{tags:["ALTTAG","PRIMARYTAG"], triggers:["ALTERNATE","PRIMARY"]} });
        a.step(2); b.step(2);
        const again = new Replay(); again.unserialize(b.checkpoint(true));
        expect(again.actionRecords.length).toBe(3);
        const c = start(again, undefined, 1, map);
        try {
            c.step(again.finishedTick);
            expect(snapshot(c)).toEqual(snapshot(a));
            expect(c.game.getHash()).toEqual(a.game.getHash());
        } finally { c.dispose(); }
    } finally { b?.dispose(); a.dispose(); }
});

test("campaign-only input guard rejects malformed operands, nonexistent objects, nonlocal owners and noncampaign registration", () => {
    const run = start(undefined, undefined, 1, map);
    try {
        const factory = new ActionFactory();
        const action = new CampaignSelectionAction(run.game);
        expect(() => action.unserialize(new Uint8Array(3))).toThrow();
        action.player = run.local;
        action.unitId = 0xffffffff;
        action.process();
        action.unitId = unit(run,2).id;
        action.player = run.game.getPlayerByHouseName("Guard");
        action.process();
        run.game.campaignMode = false;
        new ActionFactoryReg().register(factory, run.game, run.local.name);
        expect(() => factory.create(ActionType.CampaignSelection)).toThrow();
        action.player = run.local;
        action.process();
        run.game.campaignMode = true;
        // Campaign metadata alone is insufficient: a multiplayer-authored
        // mission must not register or process this solo-only input either.
        run.game.soloCampaignSelection = false;
        new ActionFactoryReg().register(factory, run.game, run.local.name);
        expect(() => factory.create(ActionType.CampaignSelection)).toThrow();
        action.process();
        const oldHash = run.game.getHash();
        select(run,1);
        expect(run.game.getHash()).not.toBe(oldHash);
        run.game.soloCampaignSelection = true;
        const attached = unit(run,2);
        const limbo = attached.limboData;
        attached.limboData = { testOnly: true };
        try { action.process(); } finally { attached.limboData = limbo; }
        run.step();
        expect(snapshot(run)).toMatchObject({ owners:["Lead","Lead","Lead"], flags:[false,false], retired:undefined });
    } finally { run.dispose(); }
});

test("recorded campaign action also plays once at its tick in ReplayTurnManager with preturn hash and no viewer-click mutation", () => {
    const live = start(undefined, undefined, 1, map);
    const viewer = start(undefined, undefined, 1, map);
    let playback: ReplayTurnManager | undefined;
    try {
        live.step(3);
        select(live,2);
        live.replay.hashCheckpoints.push({ tick:live.game.currentTick, hash:live.game.getHash() });
        live.step(3);
        const replay = new Replay(); replay.unserialize(live.checkpoint(true));
        const factory = new ActionFactory();
        new ActionFactoryReg().register(factory, viewer.game, viewer.local.name);
        playback = new ReplayTurnManager(viewer.game, replay, factory);
        playback.init();
        const events: [number,number][] = [];
        viewer.game.events.subscribe(EventType.ObjectSelected, (event:any) => events.push([viewer.game.currentTick,event.target.id]));
        select(viewer,3);
        while (!playback.isFinished()) playback.doGameTurn(0);
        expect(events).toEqual([[3,unit(viewer,2).id]]);
        expect(snapshot(viewer)).toEqual(snapshot(live));
        expect(viewer.game.getHash()).toEqual(live.game.getHash());
    } finally { playback?.dispose(); viewer.dispose(); live.dispose(); }
});

test("GameFactory-created non-solo campaign map retains the old selection hash and does not register action 16", () => {
    const run = start(undefined, undefined, 1, map, undefined, false);
    try {
        expect(run.game.campaignMode).toBe(true);
        expect(run.game.soloCampaignSelection).toBe(false);
        const factory = new ActionFactory();
        new ActionFactoryReg().register(factory, run.game, run.local.name);
        expect(() => factory.create(ActionType.CampaignSelection)).toThrow();
        const before = run.game.getHash();
        select(run,1);
        expect(run.game.getHash()).not.toBe(before);
        run.step();
        expect(run.replay.actionRecords).toEqual([]);
        expect(snapshot(run)).toMatchObject({ owners:["Lead","Lead","Lead"], flags:[false,false], retired:undefined });
    } finally { run.dispose(); }
});

test("observer-style campaign replay without local player processes the canonical authored human click only", () => {
    const live = start(undefined, undefined, 1, map, undefined, true, false, true);
    const viewer = start(undefined, undefined, 1, map, undefined, true, true);
    let playback: ReplayTurnManager | undefined;
    try {
        expect(viewer.game.localPlayer).toBeUndefined();
        expect(viewer.game.soloCampaignSelection).toBe(true);
        expect(viewer.game.gameOpts.humanPlayers).toHaveLength(1);
        live.step(3);
        live.replay.hashCheckpoints.push({ tick:3, hash:live.game.getHash() });
        choose(live,2); live.step(2);
        const replay = new Replay(); replay.unserialize(live.checkpoint(true));
        // Exercise the actual recorded input before any world snapshot can
        // correct it. Observer playback must continue without a fake local player.
        const factory = new ActionFactory();
        new ActionFactoryReg().register(factory, viewer.game, undefined);
        playback = new ReplayTurnManager(viewer.game, replay, factory);
        playback.init();
        const events: [number,number,string][] = [];
        viewer.game.events.subscribe(EventType.ObjectSelected, (event:any) =>
            events.push([viewer.game.currentTick,event.target.id,event.player.houseName]));
        const refused = new CampaignSelectionAction(viewer.game);
        refused.unitId = unit(viewer,2).id;
        refused.process(); // missing actor
        refused.player = viewer.game.getPlayerByHouseName("Guard");
        refused.unitId = viewer.game.world.getAllObjects().find(o => o.name === "DEPOT").id;
        refused.process(); // other house acting on its own object
        refused.player = viewer.game.getSoloCampaignHuman();
        refused.process(); // canonical human cannot select enemy-owned object
        expect(events).toEqual([]);
        for (let i=0;i<4;i++) playback.doGameTurn(0);
        expect(events).toEqual([[3,unit(viewer,2).id,"Lead"]]);
        expect(snapshot(viewer)).toMatchObject({ owners:["Lead","Guard","Lead"], roster:[["Lead",[1,3]],["Guard",[2]]],
            flags:[true,false], retired:{tags:["PRIMARYTAG"],triggers:["PRIMARY"]} });
        expect(viewer.game.localPlayer).toBeUndefined();
        while (!playback.isFinished()) playback.doGameTurn(0);
        expect(snapshot(viewer)).toEqual(snapshot(live));
        expect(viewer.game.getHash()).toEqual(live.game.getHash());
    } finally { playback?.dispose(); viewer.dispose(); live.dispose(); }
});

// Both selected infantry transfer during one turn. A linked persistent tag
// consumes the first ownership event next turn and returns that infantry once.
const pendingMap = (source: string) => map(source)
    .replace("PRIMARYTAG=0", "PRIMARYTAG=2")
    .replace("PRIMARY=Lead,<none>,First capture", "PRIMARY=Lead,AFTER,First capture")
    .replace("[Triggers]", "[Triggers]\nAFTER=Lead,<none>,Transfer verified,0,1,1,1,0")
    .replace("[Events]", "[Events]\nAFTER=1,29,0,0")
    .replace("PRIMARY=2,14,0,Guard,0,0,0,0,0,56,0,30,0,0,0,0,0",
        "PRIMARY=3,14,0,Guard,0,0,0,0,0,56,0,30,0,0,0,0,0,54,0,PRIMARY,0,0,0,0,0")
    .replace("[Actions]", "[Actions]\nAFTER=3,14,0,Lead,0,0,0,0,0,56,0,32,0,0,0,0,0,54,0,AFTER,0,0,0,0,0")
    .replace("[VariableNames]", "[VariableNames]\n32=TransferVerified,0");

function pendingTransfer(run: Run) {
    run.step(3);
    select(run,2);
    run.game.getUnitSelection().addToSelection(unit(run,3));
    run.step();
}

test("immediate recorded post-transfer snapshot preserves queued ownership events and linked follow-up", () => {
    const a = start(undefined, undefined, 1, pendingMap);
    let b: Run|undefined;
    try {
        pendingTransfer(a);
        expect(snapshot(a)).toMatchObject({ owners:["Lead","Guard","Guard"], flags:[true,true] });
        expect(a.game.triggers.getLocalVariable(32)).toBe(false);
        const queue = (a.game.triggers as any).pendingGameEvents;
        expect(queue.map((e:any)=>[e.type,e.target.id,e.prevOwner.playerListIndex]))
            .toEqual([[EventType.ObjectOwnerChange,unit(a,2).id,a.local.playerListIndex],
                [EventType.ObjectOwnerChange,unit(a,3).id,a.local.playerListIndex]]);
        const save = new Replay(); save.unserialize(a.checkpoint(true));
        const history = new Replay(); history.unserialize(a.checkpoint(true));
        history.extensionState = undefined; history.worldState = undefined;
        const reconstructed = start(history, undefined, 1, pendingMap);
        try {
            reconstructed.step(history.finishedTick);
            const replayQueue = (reconstructed.game.triggers as any).pendingGameEvents;
            const identity = (e:any) => [e.type,e.target.id,e.prevOwner.playerListIndex,e.target.owner.playerListIndex];
            expect(replayQueue.map(identity)).toEqual(queue.map(identity));
            expect(reconstructed.game.triggers.getHash()).toEqual(a.game.triggers.getHash());
        } finally { reconstructed.dispose(); }
        b = start(save, undefined, 1, pendingMap);
        b.step(save.finishedTick);
        expect(snapshot(b)).toEqual(snapshot(a));
        expect(b.game.getHash()).toEqual(a.game.getHash());
        expect((save.extensionState as any).triggerState.pendingOwnerChanges)
            .toEqual(a.game.triggers.captureState().pendingOwnerChanges);
        expect(b.game.triggers.captureState().pendingOwnerChanges)
            .toEqual(a.game.triggers.captureState().pendingOwnerChanges);
        expect(b.game.triggers.getLocalVariable(32)).toBe(false);
        const observed: [number,number][] = [];
        b.game.events.subscribe(EventType.ObjectOwnerChange,(event:any)=>observed.push([b!.game.currentTick,event.target.id]));
        a.step(); b.step();
        expect(observed).toEqual([[4,unit(b,2).id]]);
        expect(snapshot(b)).toEqual(snapshot(a));
        expect(snapshot(b)).toMatchObject({owners:["Lead","Lead","Guard"]});
        expect(b.game.triggers.getLocalVariable(32)).toBe(true);
        a.step(3); b.step(3);
        expect(observed).toEqual([[4,unit(b,2).id]]);
        expect(b.game.getHash()).toEqual(a.game.getHash());
    } finally { b?.dispose(); a.dispose(); }
});

test("strict pending ownership proof rejects absent, altered, unsupported and reordered events before mutation", () => {
    const a = start(undefined, undefined, 1, pendingMap);
    const blank = start(undefined, undefined, 1, pendingMap);
    try {
        pendingTransfer(a);
        const manager = a.game.triggers;
        const saved = JSON.parse(JSON.stringify(manager.captureState()));
        expect(saved.pendingOwnerChanges).toEqual({
            version:1, tick:4, events:[2,3].map(n=>[EventType.ObjectOwnerChange,unit(a,n).id,
                unit(a,n).type,unit(a,n).name,a.local.playerListIndex,
                a.game.getPlayerByHouseName("Guard").playerListIndex]),
        });
        const originals = [...(manager as any).pendingGameEvents];
        for (const mutate of [
            (s:any)=>delete s.pendingOwnerChanges,
            (s:any)=>{delete s.pendingOwnerChanges; s.pendingEventCount=0;},
            (s:any)=>s.pendingOwnerChanges.version=2,
            (s:any)=>s.pendingOwnerChanges.tick++,
            (s:any)=>s.pendingOwnerChanges.events.reverse(),
            (s:any)=>s.pendingOwnerChanges.events.pop(),
            (s:any)=>s.pendingOwnerChanges.events[0][0]=EventType.ObjectSelected,
            (s:any)=>s.pendingOwnerChanges.events[0][1]=unit(a,1).id,
            (s:any)=>s.pendingOwnerChanges.events[0][2]++,
            (s:any)=>s.pendingOwnerChanges.events[0][3]="AnotherType",
            (s:any)=>s.pendingOwnerChanges.events[0][4]=a.game.getPlayerByHouseName("Guard").playerListIndex,
            (s:any)=>s.pendingOwnerChanges.events[0][5]=a.local.playerListIndex,
            (s:any)=>s.pendingOwnerChanges.events[0].push("unexpected"),
            (s:any)=>s.pendingOwnerChanges.extra=true,
            (s:any)=>s.pendingEventCount++,
        ]) {
            const changed = JSON.parse(JSON.stringify(saved)); mutate(changed);
            const before = manager.getHash();
            expect(()=>manager.restoreState(changed,{strict:true})).toThrow(/in-flight/);
            expect(manager.getHash()).toBe(before);
            expect(manager.captureState()).toEqual(saved);
            originals.forEach((event,i)=>expect((manager as any).pendingGameEvents[i]).toBe(event));
        }

        expect(()=>blank.game.triggers.restoreState(saved,{strict:true})).toThrow(/in-flight/);
        manager.restoreState(saved,{strict:true});
        originals.forEach((event,i)=>expect((manager as any).pendingGameEvents[i]).toBe(event));

        // Dispatch an actual unsupported event into the live event bus, not
        // a fabricated ownership object. Mixed queues do not gain a proof.
        a.game.dispatchObjectSelected(unit(a,1));
        const unsupported = manager.captureState();
        expect(unsupported.pendingEventCount).toBe(3);
        expect(unsupported.pendingOwnerChanges).toBeUndefined();
        expect(()=>manager.restoreState(unsupported,{strict:true})).toThrow(/in-flight/);
        expect(()=>manager.restoreState(saved,{strict:true})).toThrow(/in-flight/);
        expect(()=>manager.restoreState({...unsupported,pendingEventCount:0},{strict:true})).toThrow(/in-flight/);
        expect(manager.captureState()).toEqual(unsupported);
    } finally { blank.dispose(); a.dispose(); }
});
