import { expect, test } from "bun:test";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { OrderType } from "@/game/order/OrderType";
import { Replay } from "@/network/gamestate/Replay";
import { ReplayTurnManager } from "@/network/gamestate/ReplayTurnManager";
import { restoreExtensionState } from "@/game/state/ExtensionStateSnapshot";
import { startBranchingCampaign as start } from "@/test/helpers/BranchingCampaign";
import { authoredCollisionMap, unit, select, type Run } from "@/test/helpers/CampaignCoincidentInfantry";

const launch=(save?:Replay, viewer=false)=>start(save,undefined,1,authoredCollisionMap,undefined,true,viewer,"Guard");
const save=(r:Run)=>{const s=new Replay();s.unserialize(r.checkpoint(true));return s;};
const ready=(r:Run)=>{select(r,1);r.step(3);};
const move=(r:Run)=>r.actions.orderUnits([unit(r,1).id],OrderType.Move,18,22);
const records=(r:Run)=>r.replay.actionRecords.map(a=>[a.tick,a.playerId,a.actionType,[...a.data]]);
const read=(r:Run,id:number)=>{const a=r.game.getObjectById(id);return [r.game.currentTick,r.game.getHash(),a.position.worldPosition.toArray(),a.tile.rx,a.tile.ry,a.unitOrderTrait.getCurrentTask()?.constructor.name??null,records(r)];};

test("a single selected infantry move survives an immediate solo save and is recorded only on its next live turn",()=>{
    const live=launch();let cold:Run|undefined,viewer:Run|undefined,turns:ReplayTurnManager|undefined;
    try{
        ready(live);const id=unit(live,1).id;move(live);const s=save(live);
        expect(s.actionRecords.map(a=>[a.tick,a.actionType])).toEqual([[0,16]]);
        const payload={version:2,tick:3,playerId:0,unitIds:[id],rx:18,ry:22};
        expect((s.extensionState as any).pendingSoloCampaignSelections).toEqual(payload);
        expect(()=>restoreExtensionState(live.game,s.extensionState,{strict:true,superWeaponWorld:live.game})).toThrow(/explicit solo resume or viewer/);
        viewer=launch(undefined,true);const factory=new ActionFactory();new ActionFactoryReg().register(factory,viewer.game,undefined);
        turns=new ReplayTurnManager(viewer.game,s,factory);turns.init();while(!turns.isFinished()) turns.doGameTurn(0);
        expect([viewer.game.getHash(),viewer.queue.peekAll(),viewer.game.localPlayer]).toEqual([live.game.getHash(),[],undefined]);
        cold=launch(s);cold.step(3);expect(read(cold,id)).toEqual(read(live,id));
        expect((save(cold).extensionState as any).pendingSoloCampaignSelections).toEqual(payload);
        for(let i=0;i<35;i++){cold.step();live.step();expect(read(cold,id)).toEqual(read(live,id));}
        expect(read(cold,id).slice(3,5)).toEqual([18,22]);
        const idBytes=new Uint8Array(4);new DataView(idBytes.buffer).setUint32(0,id,true);
        expect(records(cold)).toEqual([[0,0,16,[...idBytes]],[3,0,8,[...idBytes]],[3,0,9,[OrderType.Move,2,18,0,22,0]]]);
        expect((save(cold).extensionState as any).pendingSoloCampaignSelections).toBeUndefined();
    }finally{turns?.dispose();viewer?.dispose();cold?.dispose();live.dispose();}
});

const unsupportedQueues:[string,(r:Run)=>void][]=[
        ["unselected-owned",r=>r.actions.orderUnits([unit(r,2).id],OrderType.Move,18,22)],
        ["multiple units",r=>r.actions.orderUnits([unit(r,1).id,unit(r,2).id],OrderType.Move,18,22)],
        ["object",r=>r.actions.orderUnits([unit(r,1).id],OrderType.Move,unit(r,2).id)],
        ["attack",r=>r.actions.orderUnits([unit(r,1).id],OrderType.Attack,18,22)],
        ["explicit ground",r=>r.actions.orderUnits([unit(r,1).id],OrderType.Move,18,22,false)],
        ["waypoint",r=>{move(r);(r.queue.peekAll()[1] as any).queue=true;}],
        ["foreign actor",r=>{move(r);(r.queue.peekAll()[0] as any).player=r.game.getPlayer(1);}],
        ["order without select",r=>{move(r);const pair=r.queue.dequeueAll();r.queue.push(pair[1]);}],
        ["another pair",r=>{move(r);move(r);}],
        ["mixed UI selection",r=>{select(r,3);move(r);}],
    ];
for(const [name,queue] of unsupportedQueues) test("live move frontier rejects "+name,()=>{
        const run=launch();try{
            ready(run);queue(run);const before=run.queue.peekAll();
            expect(()=>save(run)).toThrow();expect(run.queue.peekAll()).toEqual(before);
        }finally{run.dispose();}
});

const malformedMoves:[string,(payload:any,save:Replay,live:Run)=>void][]=[
    ["v1 with move fields",p=>p.version=1],["unknown version",p=>p.version=3],["missing ry",p=>delete p.ry],
    ["extra key",p=>p.extra=true],["negative coordinate",p=>p.rx=-1],["fraction",p=>p.rx=18.5],
    ["overflow",p=>p.rx=65536],["off-map",p=>p.rx=65535],["empty unit IDs",p=>p.unitIds=[]],
    ["extra unit",(p,_s,r)=>p.unitIds.push(unit(r,2).id)],["wrong selected unit",(p,_s,r)=>p.unitIds=[unit(r,2).id]],
    ["unknown unit",p=>p.unitIds=[9999]],["future tick",p=>p.tick++],["wrong actor",p=>p.playerId=1],
    ["no world",(_p,s)=>s.worldState=undefined],["future history",(_p,s)=>s.actionRecords.push({...s.actionRecords[0],tick:3})],
];
for(const [name,alter] of malformedMoves) test("neither half of a malformed move is enqueued: "+name,()=>{
    const live=launch();let cold:Run|undefined;
    try{
        ready(live);move(live);const s=save(live);alter((s.extensionState as any).pendingSoloCampaignSelections,s,live);
        expect(()=>{cold=launch(s);cold.step(3);}).toThrow();
        if(cold) expect(cold.queue.peekAll()).toHaveLength(0);
    }finally{cold?.dispose();live.dispose();}
});

test("viewer rejects conflicting move history, missing world or displaced frontier before playback",()=>{
    const live=launch(),viewer=launch(undefined,true);try{
        ready(live);move(live);const s=save(live),factory=new ActionFactory();new ActionFactoryReg().register(factory,viewer.game,undefined);
        const hash=viewer.game.getHash();
        for(const mutate of [(r:Replay)=>r.worldState=undefined,(r:Replay)=>r.finishedTick=4,
            (r:Replay)=>r.actionRecords.push({...r.actionRecords[0],tick:3})]){
            const bad=new Replay();bad.unserialize(s.serialize());mutate(bad);
            expect(()=>new ReplayTurnManager(viewer.game,bad,factory)).toThrow(/pending solo campaign move boundary/);
            expect([viewer.game.currentTick,viewer.game.getHash(),viewer.queue.peekAll()]).toEqual([0,hash,[]]);
        }
    }finally{viewer.dispose();live.dispose();}
});
