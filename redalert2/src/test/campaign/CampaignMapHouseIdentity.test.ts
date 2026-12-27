import { expect, test } from "bun:test";
import { Replay } from "@/network/gamestate/Replay";
import { EventType } from "@/game/event/EventType";
import { startBranchingCampaign as start } from "@/test/helpers/BranchingCampaign";
import { authoredCollisionMap, unit, select, snapshot, type Run } from "@/test/helpers/CampaignCoincidentInfantry";

function read(run:Run) {
    const game=run.game;
    const players=game.getAllPlayers().filter(p=>p.mapHouse);
    return {tick:game.currentTick,hash:game.getHash(),
        players:players.map(p=>[p.playerListIndex,p.houseName,p.name]),
        objects:game.world.getAllObjects().filter(o=>o.isTechno()).map(o=>[o.id,o.name,o.owner.playerListIndex]).sort((a,b)=>Number(a[0])-Number(b[0])),
        roster:players.map(p=>[p.playerListIndex,p.getOwnedObjects().map(o=>o.id).sort((a,b)=>a-b)]),
        alliances:players.map(p=>[p.playerListIndex,game.alliances.getAllies(p).map(a=>a.playerListIndex).sort((a,b)=>a-b)]),
        trigger:game.triggers.captureState(),
    };
}

test("actual campaign map placement and alliance use authored Guard house despite local nickname Guard",()=>{
    const run=start(undefined,undefined,1,authoredCollisionMap,undefined,true,false,"Guard");
    try {
        const {game}=run, lead=game.getPlayer(0), guard=game.getPlayer(1), support=game.getPlayer(2);
        expect([lead.name,guard.name]).toEqual(["Guard","Guard"]);
        expect([lead.houseName,guard.houseName,support.houseName]).toEqual(["Lead","Guard","Support"]);
        const depot=game.world.getAllObjects().find(o=>o.name==="DEPOT")!;
        expect(depot.owner.playerListIndex).toBe(guard.playerListIndex);
        expect([1,2,3].map(n=>unit(run,n).owner.playerListIndex)).toEqual([0,0,0]);
        expect(unit(run,4).owner.playerListIndex).toBe(support.playerListIndex);
        expect(guard.getOwnedObjectById(depot.id)===depot).toBe(true);
        expect(lead.getOwnedObjectById(depot.id)).toBeUndefined();
        expect(game.alliances.areAllied(guard,support)).toBe(true);
        expect(game.alliances.areAllied(lead,support)).toBe(false);
        expect(()=>game.getPlayerByName("Guard")).toThrow(/ambiguous/);
    } finally {run.dispose();}
});

test("actual authored diplomacy never substitutes a colliding nickname for source house",()=>{
    const run=start(undefined,undefined,1,authoredCollisionMap,undefined,true,false,"Guard");
    try {
        const {game}=run;
        expect(game.alliances.getAllies(game.getPlayer(1)).map(p=>p.playerListIndex)).toEqual([2]);
        expect(game.alliances.getAllies(game.getPlayer(0)).map(p=>p.playerListIndex)).toEqual([]);
    } finally {run.dispose();}
});

test("solo UI session lookup resolves the authored human even when generic display identity is ambiguous",()=>{
    const run=start(undefined,undefined,1,authoredCollisionMap,undefined,true,false,"Guard");
    try {
        expect(run.game.resolveLocalPlayerForSession("Guard").playerListIndex).toBe(0);
        expect(()=>run.game.getPlayerByName("Guard")).toThrow(/ambiguous/);
        expect(()=>run.game.resolveLocalPlayerForSession("Support")).toThrow(/does not match/);
        run.game.soloCampaignSelection=false;
        expect(()=>run.game.resolveLocalPlayerForSession("Guard")).toThrow(/ambiguous/);
        run.game.soloCampaignSelection=true;
    } finally {run.dispose();}
});

test("colliding nickname has distinct canonical ownership through selection-only transfer and immediate recorded cold save",()=>{
    const live=start(undefined,undefined,1,authoredCollisionMap,undefined,true,false,"Guard");
    let cold:Run|undefined;
    try {
        expect(live.game.localPlayer.playerListIndex).toBe(0);
        expect(live.game.localPlayer.name).toBe("Guard");
        const initial=read(live);
        expect(initial.roster).toEqual([[0,[2,3,4]],[1,[1]],[2,[5]]]);
        live.step(3);
        select(live,2);
        live.game.getUnitSelection().addToSelection(unit(live,3));
        live.step();
        expect(snapshot(live)).toMatchObject({owners:["Lead","Guard","Guard"],flags:[true,true]});
        expect(live.game.getPlayer(0).getOwnedObjectById(unit(live,2).id)).toBeUndefined();
        expect(live.game.getPlayer(1).getOwnedObjectById(unit(live,2).id)===unit(live,2)).toBe(true);
        const save=new Replay(); save.unserialize(live.checkpoint(true));
        expect(save.actionRecords.map(r=>[r.tick,r.playerId,r.actionType])).toEqual([[3,0,16],[3,0,16]]);
        expect((save.extensionState as any).triggerState.pendingOwnerChanges.events)
            .toEqual([[EventType.ObjectOwnerChange,unit(live,2).id,unit(live,2).type,"MECHANIC",0,1],
                [EventType.ObjectOwnerChange,unit(live,3).id,unit(live,3).type,"MECHANIC",0,1]]);
        cold=start(save,undefined,1,authoredCollisionMap,undefined,true,false,"Guard");
        cold.step(save.finishedTick);
        expect(read(cold)).toEqual(read(live));
        const returns:number[][]=[];
        cold.game.events.subscribe(EventType.ObjectOwnerChange,(event:any)=>
            returns.push([cold!.game.currentTick,event.target.id,event.prevOwner.playerListIndex,event.target.owner.playerListIndex]));
        live.step();cold.step();
        expect(returns).toEqual([[4,unit(cold,2).id,1,0]]);
        expect(snapshot(cold)).toMatchObject({owners:["Lead","Lead","Guard"]});
        expect(read(cold)).toEqual(read(live));
        expect(cold.game.triggers.getLocalVariable(32)).toBe(true);
        live.step(3);cold.step(3);
        expect(returns).toHaveLength(1);
        expect(read(cold)).toEqual(read(live));
    } finally {cold?.dispose();live.dispose();}
});

test("authored named map owner ambiguity is closed without changing numeric, country, neutral, unknown or noncampaign fallback",()=>{
    const run=start(undefined,undefined,1,authoredCollisionMap,undefined,true,false,"Guard");
    try {
        const game=run.game, lead=game.getPlayer(0), guard=game.getPlayer(1), support=game.getPlayer(2);
        expect(game.resolveMapOwner("gUaRd").playerListIndex).toBe(1);
        expect(game.getPlayerByHouseName("gUaRd").playerListIndex).toBe(1);
        expect(game.resolveMapOwner("1").playerListIndex).toBe(1);
        expect(game.resolveMapOwner("Ochre").playerListIndex).toBe(1);
        expect(game.resolveMapOwner("civilian")===game.getCivilianPlayer()).toBe(true);
        expect(game.resolveMapOwner("no-such-house")).toBeUndefined();
        expect(game.getPlayerByHouseName("no-such-house")).toBeUndefined();
        const oldHouse=support.houseName; support.houseName="Guard";
        expect(game.resolveMapOwner("Guard")).toBeUndefined();
        expect(game.getPlayerByHouseName("Guard")).toBeUndefined();
        support.houseName=oldHouse;
        support.isAi=false;
        expect(()=>game.resolveLocalPlayerForSession("Guard")).toThrow(/does not match/);
        support.isAi=true;
        game.campaignMode=false;
        expect(game.getPlayerByHouseName("Guard").playerListIndex).toBe(0);
        expect(game.resolveMapOwner("Guard").playerListIndex).toBe(0);
        expect(()=>game.resolveLocalPlayerForSession("Guard")).toThrow(/ambiguous/);
        game.campaignMode=true;
        const authored=[lead,guard,support].map(p=>p.mapHouse);
        [lead,guard,support].forEach(p=>p.mapHouse=undefined);
        // No authored human identity to use: retain the existing strict
        // generic fallback, with no new guessed player.
        expect(game.resolveLocalPlayerForSession("Support").playerListIndex).toBe(2);
        expect(()=>game.resolveLocalPlayerForSession("Guard")).toThrow(/ambiguous/);
        [lead,guard,support].forEach((p,i)=>p.mapHouse=authored[i]);
    } finally {run.dispose();}
});

test("observer-style solo campaign construction leaves the UI player absent despite duplicate nicknames",()=>{
    const run=start(undefined,undefined,1,authoredCollisionMap,undefined,true,true,"Guard");
    try {
        expect(run.game.localPlayer).toBeUndefined();
        expect(run.game.getSoloCampaignHuman().playerListIndex).toBe(0);
        expect(()=>run.game.getPlayerByName("Guard")).toThrow(/ambiguous/);
    } finally {run.dispose();}
});
