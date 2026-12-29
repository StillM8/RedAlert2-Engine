import { expect,test } from "bun:test";
import { ActionType } from "@/game/action/ActionType";
import { OrderType } from "@/game/order/OrderType";
import { Replay } from "@/network/gamestate/Replay";
import { ActionsApi } from "@/game/api/ActionsApi";
import { ActionFactory } from "@/game/action/ActionFactory";
import { ActionFactoryReg } from "@/game/action/ActionFactoryReg";
import { ActionQueue } from "@/game/action/ActionQueue";
import { startBranchingCampaign as start } from "@/test/helpers/BranchingCampaign";
import { authoredCollisionMap,unit,type Run } from "@/test/helpers/CampaignCoincidentInfantry";

const launch=(resume?:Replay,solo=true,nickname="Guard")=>start(resume,undefined,1,authoredCollisionMap,undefined,solo,false,nickname);
function read(run:Run) {
    const game=run.game;
    return {tick:game.currentTick,hash:game.getHash(),
        positions:game.world.getAllObjects().filter(o=>o.name==="MECHANIC").sort((a,b)=>a.id-b.id)
            .map(o=>[o.id,o.tile.rx,o.tile.ry,o.position.subCell,o.owner.playerListIndex]),
        roster:game.getAllPlayers().map(p=>[p.playerListIndex,p.getOwnedObjects().map(o=>o.id).sort((a,b)=>a-b)]),
        flags:[30,31,32].map(n=>game.triggers.getLocalVariable(n))};
}
function move(run:Run,subCell:number,x:number,y:number) {
    run.actions.orderUnits([unit(run,subCell).id],OrderType.Move,x,y);
}
function records(run:Run) {
    return run.replay.actionRecords.map(r=>({tick:r.tick,actor:r.playerId,type:r.actionType,bytes:[...r.data]}));
}

test("actual duplicate-nickname campaign ordinary move is attributed to canonical human and replays exactly",()=>{
    const live=launch();let cold:Run|undefined;
    try {
        const lead=live.game.getPlayer(0),guard=live.game.getPlayer(1);
        expect([lead.name,guard.name]).toEqual(["Guard","Guard"]);
        expect(()=>live.game.getPlayerByName("Guard")).toThrow(/ambiguous/);
        live.step(3);
        const id=unit(live,1).id;
        move(live,1,19,22);
        const queued=live.queue.peekAll() as any[];
        expect(queued.map(a=>a.actionType)).toEqual([ActionType.SelectUnits,ActionType.OrderUnits]);
        expect(queued.map(a=>a.player.playerListIndex)).toEqual([0,0]);
        expect(queued.every(a=>a.player===lead)).toBe(true);
        live.step(30);
        expect(read(live).positions.find(row=>row[0]===id)?.slice(1,3)).toEqual([19,22]);
        const idBytes=new Uint8Array(4);new DataView(idBytes.buffer).setUint32(0,id,true);
        expect(records(live)).toEqual([
            {tick:3,actor:0,type:8,bytes:[...idBytes]},
            {tick:3,actor:0,type:9,bytes:[OrderType.Move,2,19,0,22,0]},
        ]);
        expect(read(live).flags).toEqual([false,false,false]);
        const save=new Replay();save.unserialize(live.checkpoint(true));
        const history=new Replay();history.unserialize(save.serialize());
        history.worldState=undefined;history.extensionState=undefined;
        const rebuilt=launch(history);
        try {
            rebuilt.step(history.finishedTick);
            expect(read(rebuilt)).toEqual(read(live));
        }finally{rebuilt.dispose();}
        cold=launch(save);cold.step(save.finishedTick);
        expect(read(cold)).toEqual(read(live));
        expect(records(cold)).toEqual(records(live));
        move(live,1,20,22);move(cold,1,20,22);
        live.step(30);cold.step(30);
        expect(read(cold)).toEqual(read(live));
        expect(records(cold)).toEqual(records(live));
    }finally{cold?.dispose();live.dispose();}
});

test("solo action actor rejects a colliding foreign player and name-only wrapper; target display lookup remains strict",()=>{
    const run=launch();
    try{
        const factory=new ActionFactory(),queue=new ActionQueue();
        new ActionFactoryReg().register(factory,run.game,run.local.name);
        const enemy=run.game.getPlayer(1);
        for(const sender of [enemy,{name:"Guard",getDebugMode:()=>false}]) {
            const api=new ActionsApi(run.game as any,factory,queue,sender);
            expect(()=>api.orderUnits([unit(run,1).id],OrderType.Move,19,22)).toThrow(/actual local player/);
            expect(queue.peekAll()).toHaveLength(0);
        }
        // Named alliance target is a separate legacy identifier; no guessing
        // an authored recipient from a colliding UI display label.
        expect(()=>run.actions.toggleAlliance("Guard",true)).toThrow(/ambiguous/);
        expect(run.queue.peekAll()).toHaveLength(0);
        expect(()=>run.game.getPlayerByName("Guard")).toThrow(/ambiguous/);
    }finally{run.dispose();}
});

test("non-solo duplicate nickname rejects ordinary actions while a unique nickname retains the existing path",()=>{
    const collision=launch(undefined,false),ordinary=launch(undefined,false,"Commander");
    try{
        expect(collision.game.soloCampaignSelection).toBe(false);
        expect(()=>move(collision,1,19,22)).toThrow(/ambiguous/);
        expect(collision.queue.peekAll()).toHaveLength(0);
        move(ordinary,1,19,22);
        const queued=ordinary.queue.peekAll() as any[];
        expect(queued.map(a=>a.player.playerListIndex)).toEqual([0,0]);
        expect(queued.every(a=>a.player===ordinary.local)).toBe(true);
        expect(queued.map(a=>a.actionType)).toEqual([ActionType.SelectUnits,ActionType.OrderUnits]);
    }finally{ordinary.dispose();collision.dispose();}
});

test("ordinary move checkpoint during active movement reconstructs its actual task and trajectory at canonical slot",()=>{
    const live=launch();let cold:Run|undefined;
    const actorId=unit(live,1).id;
    const readMotion=(run:Run)=>{
        const actor=run.game.getObjectById(actorId);
        return {...read(run),position:actor.position.worldPosition.toArray(),
            task:actor.unitOrderTrait.getCurrentTask()?.constructor.name??null};
    };
    try{
        live.step(3);move(live,1,18,22);live.step(3);
        const mid=readMotion(live);
        expect(mid.task).toBe("MoveTask");
        expect([unit(live,1).tile.rx,unit(live,1).tile.ry]).not.toEqual([18,22]);
        const save=new Replay();save.unserialize(live.checkpoint(true));
        cold=launch(save);cold.step(save.finishedTick);
        expect(readMotion(cold)).toEqual(mid);
        for(let i=0;i<30;i++){live.step();cold.step();expect(readMotion(cold)).toEqual(readMotion(live));}
        const actor=cold.game.getObjectById(actorId);
        expect([actor.tile.rx,actor.tile.ry]).toEqual([18,22]);
    }finally{cold?.dispose();live.dispose();}
});
