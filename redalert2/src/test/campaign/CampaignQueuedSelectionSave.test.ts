import {expect,test} from "bun:test";
import {Replay} from "@/network/gamestate/Replay";
import {ActionType} from "@/game/action/ActionType";
import {ActionFactory} from "@/game/action/ActionFactory";
import {ActionFactoryReg} from "@/game/action/ActionFactoryReg";
import {ReplayTurnManager} from "@/network/gamestate/ReplayTurnManager";
import {restoreExtensionState} from "@/game/state/ExtensionStateSnapshot";
import {OrderType} from "@/game/order/OrderType";
import { NoAction } from "@/game/action/NoAction";
import {startBranchingCampaign as start} from "@/test/helpers/BranchingCampaign";
import {authoredCollisionMap,unit,select,snapshot,type Run} from "@/test/helpers/CampaignCoincidentInfantry";
const launch=(resume?:Replay,solo=true)=>start(resume,undefined,1,authoredCollisionMap,undefined,solo,false,"Guard");
function selectReverse(run:Run) {
    select(run,3);run.game.getUnitSelection().addToSelection(unit(run,2));
}
const read=(run:Run)=>({tick:run.game.currentTick,hash:run.game.getHash(),...snapshot(run)});
function saved(run:Run) { const r=new Replay();r.unserialize(run.checkpoint(true));return r; }
test("ordered queued selections survive strict frontier restore and append to recorded history exactly once",()=>{
    const live=launch();let cold:Run|undefined;
    try {
        live.step(3);selectReverse(live);
        const before=read(live),save=saved(live);
        const ids=[unit(live,3).id,unit(live,2).id];
        expect(save.actionRecords).toEqual([]);
        expect((save.extensionState as any).pendingSoloCampaignSelections)
            .toEqual({version:1,tick:3,playerId:0,unitIds:ids});
        cold=launch(save);cold.step(save.finishedTick);
        expect(read(cold)).toEqual(before);
        expect(cold.turns.capturePendingSoloCampaignSelections()?.unitIds).toEqual(ids);
        const resaved=saved(cold);
        expect((resaved.extensionState as any).pendingSoloCampaignSelections)
            .toEqual((save.extensionState as any).pendingSoloCampaignSelections);
        expect(resaved.actionRecords).toEqual([]);
        const recorded=()=>cold!.replay.actionRecords.map(r=>[r.tick,r.playerId,r.actionType,new DataView(r.data.buffer,r.data.byteOffset,r.data.byteLength).getUint32(0,true)]);
        live.step();cold.step();
        expect(read(cold)).toEqual(read(live));
        expect(recorded()).toEqual(ids.map(id=>[3,0,ActionType.CampaignSelection,id]));
        expect(cold.turns.capturePendingSoloCampaignSelections()).toBeUndefined();
        live.step(4);cold.step(4);expect(read(cold)).toEqual(read(live));
        expect(recorded()).toEqual(ids.map(id=>[3,0,ActionType.CampaignSelection,id]));
    }finally{cold?.dispose();live.dispose();}
});
test("tick zero pending restore completes without advancing and records the next live turn at zero",()=>{
    const live=launch();let cold:Run|undefined;
    try {
        selectReverse(live);const save=saved(live);
        expect(save.finishedTick).toBe(0);
        cold=launch(save);
        expect(cold.turns.isResuming()).toBe(true);
        cold.turns.doGameTurn(0);
        expect(cold.turns.isResuming()).toBe(false);
        expect(cold.game.currentTick).toBe(0);expect(read(cold)).toEqual(read(live));
        live.step();cold.step();expect(read(cold)).toEqual(read(live));
        expect(cold.replay.actionRecords.map(r=>r.tick)).toEqual([0,0]);
    }finally{cold?.dispose();live.dispose();}
});
const badPendingCases: [string,(r:any,live:Run)=>void][] = [
    ["version",r=>r.extensionState.pendingSoloCampaignSelections.version++],
    ["tick",r=>r.extensionState.pendingSoloCampaignSelections.tick++],
    ["foreign player",r=>r.extensionState.pendingSoloCampaignSelections.playerId=1],
    ["duplicate",(r,live)=>r.extensionState.pendingSoloCampaignSelections.unitIds.push(unit(live,2).id)],
    ["unselected owned unit",(r,live)=>r.extensionState.pendingSoloCampaignSelections.unitIds[0]=unit(live,1).id],
    ["incomplete selected set",r=>r.extensionState.pendingSoloCampaignSelections.unitIds.pop()],
    ["unresolved object",r=>r.extensionState.pendingSoloCampaignSelections.unitIds[0]=99999],
    ["extra field",r=>r.extensionState.pendingSoloCampaignSelections.extra=true],
    ["future history",r=>r.actionRecords.push({tick:3,playerId:0,actionType:ActionType.CampaignSelection,data:new Uint8Array(4)})],
    ["missing world snapshot",r=>r.worldState=undefined],
];
for(const [name,mutate] of badPendingCases) test("reject pending solo selection "+name,()=>{
    const live=launch();let run:Run|undefined;
    try {
        live.step(3);selectReverse(live);
        const altered=saved(live);mutate(altered,live);
        expect(()=>{run=launch(altered);run.step(altered.finishedTick);}).toThrow();
        if(run) expect(run.queue.peekAll()).toHaveLength(0);
    }finally{run?.dispose();live.dispose();}
});
test("non-solo resume and a preexisting action queue are rejected without overwriting the queue",()=>{
    const live=launch();let run:Run|undefined;
    try {
        live.step(3);selectReverse(live);const save=saved(live);
        expect(()=>launch(save,false)).toThrow(/pending solo campaign/i);
        run=launch(save);run.queue.push(new NoAction());
        const queue=run.queue.peekAll();
        expect(()=>run!.step()).toThrow(/nonempty/);
        expect(run.queue.peekAll()).toEqual(queue);
    }finally{run?.dispose();live.dispose();}
});

test("direct extension restore refuses unconsumed future input while an explicit replay viewer inspects only committed state",()=>{
    const live=launch(),viewer=start(undefined,undefined,1,authoredCollisionMap,undefined,true,true,"Guard");
    let playback:ReplayTurnManager|undefined;
    try {
        live.step(3);selectReverse(live);const save=saved(live);
        expect(()=>restoreExtensionState(live.game,save.extensionState,{strict:true,superWeaponWorld:live.game}))
            .toThrow(/explicit solo resume or viewer/);
        expect(viewer.game.localPlayer).toBeUndefined();
        const factory=new ActionFactory();new ActionFactoryReg().register(factory,viewer.game,undefined);
        playback=new ReplayTurnManager(viewer.game,save,factory);playback.init();
        while(!playback.isFinished()) playback.doGameTurn(0);
        expect(read(viewer)).toEqual(read(live));
        expect(viewer.queue.peekAll()).toHaveLength(0);
        expect(viewer.replay.actionRecords).toEqual([]);
        expect(viewer.game.localPlayer).toBeUndefined();
    }finally{playback?.dispose();viewer.dispose();live.dispose();}
});

test("save fails closed rather than dropping mixed, duplicate or displaced selection inputs",()=>{
    const live=start(undefined,undefined,1,authoredCollisionMap,undefined,true,false,"Commander"),duplicate=launch(),displaced=launch();
    try {
        live.step(3);selectReverse(live);
        live.actions.orderUnits([unit(live,1).id],OrderType.Move,21,22);
        const queued=live.queue.peekAll();expect(()=>saved(live)).toThrow(/mixed/);
        expect(live.queue.peekAll()).toEqual(queued);
        select(duplicate,2);select(duplicate,2);
        expect(()=>saved(duplicate)).toThrow(/duplicate/);
        select(displaced,2);select(displaced,3);
        expect(()=>saved(displaced)).toThrow(/match/);
    }finally{live.dispose();duplicate.dispose();displaced.dispose();}
});

test("non-solo ordinary order queue retains prior save behavior and does not gain a pending selection payload",()=>{
    const run=start(undefined,undefined,1,authoredCollisionMap,undefined,false,false,"Commander");
    try {
        run.actions.orderUnits([unit(run,1).id],OrderType.Move,21,22);
        expect(run.queue.peekAll().length).toBeGreaterThan(0);
        expect(run.turns.capturePendingSoloCampaignSelections()).toBeUndefined();
        expect((saved(run).extensionState as any).pendingSoloCampaignSelections).toBeUndefined();
    }finally{run.dispose();}
});
