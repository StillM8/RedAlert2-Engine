import "../../src/setupThreeGlobal";
import { startBranchingCampaign as start } from "../../src/test/helpers/BranchingCampaign";
import { destroyedInfantryMap, unit, select, type Run } from "../../src/test/helpers/CampaignCoincidentInfantry";
import { EventType } from "../../src/game/event/EventType";
import { GameScreen } from "../../src/gui/screen/game/GameScreen";
import { ReplayManager } from "../../src/gui/ReplayManager";
import { ReplayStorageFileSystem } from "../../src/gui/replay/ReplayStorageFileSystem";
import { RealFileSystemDir } from "../../src/data/vfs/RealFileSystemDir";
import { Replay } from "../../src/network/gamestate/Replay";
const w=window as any;
let run:Run|undefined, doomedId:number, doomedType:number, doomed:any,
    manager:ReplayManager, storage:ReplayStorageFileSystem, nativeDir:FileSystemDirectoryHandle;
let deathEvents:number[][]=[];
function mountRun(resume?:Replay) {
    run?.dispose();
    run=start(resume,undefined,1,destroyedInfantryMap,undefined,true,false,true);
    doomed=unit(run,2); doomedId=doomed.id; doomedType=doomed.type; deathEvents=[];
    const game=run.game;
    game.events.subscribe(EventType.ObjectDestroy,(e:any)=>deathEvents.push([game.currentTick,e.type,e.target.id]));
    game.events.subscribe(EventType.ObjectUnspawn,(e:any)=>deathEvents.push([game.currentTick,e.type,e.gameObject.id]));
    if(resume) run.step(resume.finishedTick);
}
function read() {
    const m=run!,g=m.game,state=g.triggers.captureState();
    return {tick:g.currentTick,hash:g.getHash(),triggerHash:g.triggers.getHash(),
        own:g.getAllPlayers().map(p=>[p.playerListIndex,p.getOwnedObjects().map(o=>o.id).sort((a,b)=>a-b)]),
        losses:g.getAllPlayers().map(p=>p.getUnitsLost()),flags:[30,31,32].map(i=>g.triggers.getLocalVariable(i)),
        timer:g.countdownTimer.captureState(),pendingCount:state.pendingEventCount,
        proof:state.pendingScriptedInfantryDeaths??null,ownerProof:state.pendingOwnerChanges??null,
        doom:{id:doomedId,type:doomedType,name:doomed.name,destroyed:doomed.isDestroyed,
            disposed:doomed.isDisposed,spawned:doomed.isSpawned,present:g.world.hasObjectId(doomedId)},
        events:deathEvents.map(row=>[...row])};
}
function button(label:string,fn:()=>void|Promise<void>) {
    const b=document.createElement("button");b.textContent=label;
    b.onclick=()=>{void Promise.resolve(fn()).catch(error=>{w.failure=String(error);throw error;});};
    document.body.append(b);
}
w.mountScriptedDeath=async()=>{
    mountRun();
    nativeDir=await(await navigator.storage.getDirectory()).getDirectoryHandle("pending-scripted-death",{create:true});
    storage=new ReplayStorageFileSystem(new RealFileSystemDir(nativeDir) as any);
    manager=new ReplayManager(storage);w.saved=undefined;w.loaded=undefined;w.failure=undefined;w.toasts=[];
    document.body.replaceChildren();
    button("Select doomed courier",()=>select(run!,2));
    button("Save mission",async()=>{
        const screen:any=Object.create(GameScreen.prototype);
        Object.assign(screen,{isSinglePlayer:true,replay:run!.replay,replayManager:manager,
            toastApi:{push:(message:string)=>w.toasts.push(message)}});
        await screen.saveGame(run!.game);
        const list=await manager.loadList(),entry=list[0],replay=await manager.loadReplay(entry);
        const file=await(await nativeDir.getFileHandle(storage.getReplayFileName(entry))).getFile();
        const manifest=JSON.parse(await(await(await nativeDir.getFileHandle(ReplayStorageFileSystem.manifestFileName)).getFile()).text());
        w.saved={tick:replay.finishedTick,keep:entry.keep,bytes:file.size,manifestCount:manifest.length,
            world:!!replay.worldState,extension:!!replay.extensionState,
            records:replay.actionRecords.map(r=>[r.tick,r.playerId,r.actionType,new DataView(r.data.buffer,r.data.byteOffset,r.data.byteLength).getUint32(0,true)]),
            proof:(replay.extensionState as any)?.triggerState?.pendingScriptedInfantryDeaths??null,
            pendingCount:(replay.extensionState as any)?.triggerState?.pendingEventCount,toasts:[...w.toasts]};
    });
    button("Load mission",async()=>{
        const list=await manager.loadList(),replay=await manager.loadReplay(list[0]);
        mountRun(replay);w.loaded=read();
    });
    return read();
};
w.readScriptedDeath=read;
w.stepScriptedDeath=(n:number)=>Array.from({length:n},()=>{run!.step();return read();});
w.closeScriptedDeath=()=>run?.dispose();
