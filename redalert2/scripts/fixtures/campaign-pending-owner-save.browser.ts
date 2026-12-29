// Asset-free adapter for the shipping GameScreen save and ReplayManager OPFS path.
// Actual game, selection, trigger dispatch, ordered event proof and turn restore.
import "../../src/setupThreeGlobal";
import { startBranchingCampaign as start } from "../../src/test/helpers/BranchingCampaign";
import { authoredCollisionMap, pendingInfantryMap, unit, snapshot, type Run } from "../../src/test/helpers/CampaignCoincidentInfantry";
import { EventType } from "../../src/game/event/EventType";
import { UnitSelectionHandler } from "../../src/gui/screen/game/worldInteraction/UnitSelectionHandler";
import { GameScreen } from "../../src/gui/screen/game/GameScreen";
import { ReplayManager } from "../../src/gui/ReplayManager";
import { ReplayStorageFileSystem } from "../../src/gui/replay/ReplayStorageFileSystem";
import { RealFileSystemDir } from "../../src/data/vfs/RealFileSystemDir";
import { Replay } from "../../src/network/gamestate/Replay";

const w=window as any;
let run:Run|undefined, manager:ReplayManager|undefined, storage:ReplayStorageFileSystem|undefined,
    nativeDir:FileSystemDirectoryHandle|undefined;
let ownershipEvents: number[][] = [];
let launchNickname="Commander", useCollisionMap=false;
function newRun(resume?:Replay) {
    run?.dispose();
    run=start(resume,undefined,1,useCollisionMap?authoredCollisionMap:pendingInfantryMap,undefined,true,false,launchNickname);
    ownershipEvents=[];
    const game=run.game;
    game.events.subscribe(EventType.ObjectOwnerChange,(event:any)=>ownershipEvents.push(
        [game.currentTick,event.target.id,event.prevOwner.playerListIndex,event.target.owner.playerListIndex]));
    if(resume) run.step(resume.finishedTick);
}
function read() {
    const m=run!, state=m.game.triggers.captureState();
    return {
        tick:m.game.currentTick, hash:m.game.getHash(), ...snapshot(m),
        ids:[1,2,3].map(n=>unit(m,n).id), types:[1,2,3].map(n=>unit(m,n).type),
        playerSlots:["Lead","Guard"].map(h=>m.game.getPlayerByHouseName(h).playerListIndex),
        localDisplay:m.local.name, localHouse:m.local.houseName,
        authoredPlayers:m.game.getAllPlayers().filter(p=>p.mapHouse).map(p=>[p.playerListIndex,p.houseName,p.name]),
        authoredObjectOwners:m.game.world.getAllObjects().filter(o=>o.isTechno()).map(o=>[o.id,o.name,o.owner.playerListIndex]),
        authoredAlliances:m.game.getAllPlayers().filter(p=>p.mapHouse).map(p=>[
            p.playerListIndex,m.game.alliances.getAllies(p).map(a=>a.playerListIndex).sort((a,b)=>a-b)]),
        followUp:m.game.triggers.getLocalVariable(32), pendingCount:state.pendingEventCount,
        proof:state.pendingOwnerChanges??null, ownershipEvents:ownershipEvents.map(row=>[...row]),
        retired:state.retired??null,
    };
}
function button(label:string,fn:()=>void|Promise<void>) {
    const b=document.createElement("button"); b.textContent=label;
    b.onclick=()=>{void Promise.resolve(fn()).catch(error=>{w.failure=String(error);throw error;});};
    document.body.append(b);
}
w.mountPendingOwnerSave=async (name:string,nickname="Commander",collision=false)=>{
    launchNickname=nickname;useCollisionMap=collision;
    newRun();
    nativeDir=await (await navigator.storage.getDirectory()).getDirectoryHandle(name,{create:true});
    storage=new ReplayStorageFileSystem(new RealFileSystemDir(nativeDir) as any);
    manager=new ReplayManager(storage);
    w.saved=undefined;w.loaded=undefined;w.failure=undefined;w.toasts=[];
    document.body.replaceChildren();
    button("Select both couriers",()=>{
        const m=run!;
        new UnitSelectionHandler(undefined,undefined,m.local,m.game.getUnitSelection(),undefined,2)
            .selectMultipleUnits([unit(m,2),unit(m,3)]);
    });
    button("Save mission",async()=>{
        const screen:any=Object.create(GameScreen.prototype);
        Object.assign(screen,{isSinglePlayer:true,replay:run!.replay,replayManager:manager,gameTurnMgr:run!.turns,
            toastApi:{push:(message:string)=>w.toasts.push(message)}});
        await screen.saveGame(run!.game);
        const list=await manager!.loadList();
        const entry=list[0], replay=await manager!.loadReplay(entry);
        const file=await (await nativeDir!.getFileHandle(storage!.getReplayFileName(entry))).getFile();
        const index=await (await nativeDir!.getFileHandle(ReplayStorageFileSystem.manifestFileName)).getFile();
        const manifest=JSON.parse(await index.text());
        w.saved={tick:replay.finishedTick,keep:entry.keep,bytes:file.size,manifestCount:manifest.length,
            world:!!replay.worldState,extension:!!replay.extensionState,
            records:replay.actionRecords.map(r=>[r.tick,r.playerId,r.actionType,new DataView(r.data.buffer,r.data.byteOffset,r.data.byteLength).getUint32(0,true)]),
            proof:(replay.extensionState as any)?.triggerState?.pendingOwnerChanges??null,
            pendingCount:(replay.extensionState as any)?.triggerState?.pendingEventCount,
            queued:(replay.extensionState as any)?.pendingSoloCampaignSelections??null,
            toasts:[...w.toasts]};
    });
    button("Load mission",async()=>{
        const list=await manager!.loadList();
        const replay=await manager!.loadReplay(list[0]);
        newRun(replay);
        w.loaded=read();
    });
    return read();
};
w.readPendingOwner=read;
w.stepPendingOwner=(n:number)=>Array.from({length:n},()=>{run!.step();return read();});
w.closePendingOwner=()=>run?.dispose();
