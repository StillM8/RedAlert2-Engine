import { expect,test } from "bun:test";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { captureWorldState } from "@/game/state/WorldStateSnapshot";
import { captureExtensionState } from "@/game/state/ExtensionStateSnapshot";
import {startBranchingCampaign as start} from "@/test/helpers/BranchingCampaign";
import { authoredCollisionMap,unit,select,type Run } from "@/test/helpers/CampaignCoincidentInfantry";
const launch=(s?:Replay,viewer=false)=>start(s,undefined,1,authoredCollisionMap,undefined,true,viewer,"Guard");
function save(r:Run){const s=new Replay();s.unserialize(r.checkpoint(true));return s;}
const read=(r:Run)=>({tick:r.game.currentTick,hash:r.game.getHash(),world:captureWorldState(r.game),extension:captureExtensionState(r.game),
  history:r.replay.actionRecords.map(a=>[a.tick,a.playerId,a.actionType,[...a.data]])});
function resumeBoundary(r:Run){let turns=0;while(r.turns.isResuming()){r.turns.doGameTurn(0);++turns;}return turns;}

test("real no-input tick-zero snapshots restore once before either simulation or recorded action advances",()=>{
    const live=launch();let cold:Run|undefined,viewer:Run|undefined,playback:ReplayTurnManager|undefined;
    try{
        // Unlike adding a unit to the local selection (Action16), this UI group
        // assignment does not queue simulation input.
        const id=unit(live,1).id;live.game.getUnitSelection().addUnitsToGroup(4,[unit(live,1)]);
        const s=save(live),before=read(live);
        expect(s.finishedTick).toBe(0);expect(s.actionRecords).toEqual([]);
        expect((s.extensionState as any).pendingSoloCampaignSelections).toBeUndefined();
        expect(live.queue.peekAll()).toEqual([]);
        cold=launch(s);
        expect(cold.game.getUnitSelection().getGroupUnits(4)).toEqual([]);
        expect(resumeBoundary(cold)).toBe(1);
        expect(cold.game.currentTick).toBe(0);expect(cold.queue.peekAll()).toEqual([]);
        expect(read(cold)).toEqual(before);
        expect(cold.game.getUnitSelection().getGroupUnits(4).map(u=>u.id)).toEqual([id]);
        viewer=launch(undefined,true);const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.game,undefined);
        playback=new ReplayTurnManager(viewer.game,s,f);playback.init();expect(playback.doGameTurn(0)).toBe(false);
        expect(playback.isFinished()).toBe(true);expect(read(viewer)).toEqual(before);
        expect(viewer.game.localPlayer).toBeUndefined();expect(viewer.queue.peekAll()).toEqual([]);
        expect(resumeBoundary(cold)).toBe(0);
        // Recall the restored control group through the ordinary local
        // selection sink and continue via the actual next live turn.
        for(const r of [live,cold]) r.game.getUnitSelection().selectGroup(4);
        for(let i=0;i<8;i++){live.step();cold.step();expect(read(cold)).toEqual(read(live));}
        expect(cold.replay.actionRecords.map(a=>[a.tick,a.actionType])).toEqual([[0,16]]);
    }finally{playback?.dispose();viewer?.dispose();cold?.dispose();live.dispose();}
});

const invalid:[string,(r:Replay)=>void,RegExp][]=[
    ["world version",r=>(r.worldState as any).version=987654,/Unsupported world state version/],
    ["extension version",r=>(r.extensionState as any).version=987654,/Unsupported extension state snapshot version/],
    ["world tick displaced",r=>(r.worldState as any).tick=1,/tick-zero.*boundary/],
    ["world status displaced",r=>(r.worldState as any).status=2,/tick-zero.*boundary/],
    ["world collections",r=>delete (r.worldState as any).objects,/Invalid world state/],
    ["extension collections",r=>delete (r.extensionState as any).players,/Invalid extension state snapshot/],
    ["future history",r=>r.actionRecords.push({tick:0,playerId:0,actionType:16,data:Uint8Array.of(2,0,0,0)}),/tick-zero.*history/],
];
for(const [name,alter,pattern] of invalid)test("strict tick-zero no-input checkpoint refuses "+name+" before advancing",()=>{
    const live=launch();let cold:Run|undefined;
    try{
        live.game.getUnitSelection().addUnitsToGroup(4,[unit(live,1)]);
        const s=save(live);alter(s);
        let before:ReturnType<typeof read>|undefined;
        expect(()=>{cold=launch(s);before=read(cold);cold.turns.doGameTurn(0);}).toThrow(pattern);
        // Refusal may happen at manager construction or before applying the
        // malformed envelope; in the latter case inspect the actual cold world.
        if(cold){expect(read(cold)).toEqual(before);expect(cold.queue.peekAll()).toEqual([]);
            expect(cold.turns.getErrorState()).toBe(true);expect(cold.turns.doGameTurn(0)).toBe(false);}
    }finally{cold?.dispose();live.dispose();}
});

for(const keep of ["world","extension","neither"] as const)test("zero-tick legacy "+keep+" snapshot behavior",()=>{
    const live=launch();let cold:Run|undefined;
    try{
        const s=save(live);
        if(keep!=="world")s.worldState=undefined;
        if(keep!=="extension")s.extensionState=undefined;
        cold=launch(s);
        expect(resumeBoundary(cold)).toBe(keep==="neither"?0:1);
        expect(cold.game.currentTick).toBe(0);expect(cold.queue.peekAll()).toEqual([]);
        expect(cold.turns.isResuming()).toBe(false);
        cold.step();live.step();expect(read(cold)).toEqual(read(live));
    }finally{cold?.dispose();live.dispose();}
});

test("nonzero record-only replay catches up without an extra restore turn",()=>{
    const live=launch();let cold:Run|undefined;
    try{
        live.step(3);const s=save(live);s.worldState=s.extensionState=undefined;
        cold=launch(s);expect(resumeBoundary(cold)).toBe(3);expect(read(cold)).toEqual(read(live));
        cold.step();live.step();expect(read(cold)).toEqual(read(live));
    }finally{cold?.dispose();live.dispose();}
});

// Viewer already reaches the zero terminal restore path. Keep its original
// strict refusal in both malformed-envelope cases (without a rollback claim).
for(const field of ["worldState","extensionState"] as const)test("zero-tick viewer refuses malformed "+field,()=>{
    const live=launch(),viewer=launch(undefined,true);let playback:ReplayTurnManager|undefined;
    try{
        const s=save(live);(s[field] as any).version=987654;
        const f=new ActionFactory();new ActionFactoryReg().register(f,viewer.game,undefined);
        playback=new ReplayTurnManager(viewer.game,s,f);playback.init();
        expect(()=>playback!.doGameTurn(0)).toThrow(/Unsupported (?:world state|extension state snapshot) version/);
        expect(viewer.game.currentTick).toBe(0);expect(playback.isFinished()).toBe(false);
        expect(viewer.queue.peekAll()).toEqual([]);expect(viewer.game.localPlayer).toBeUndefined();
    }finally{playback?.dispose();viewer.dispose();live.dispose();}
});
