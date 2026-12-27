import "../../src/setupThreeGlobal";
import { startBranchingCampaign as start } from "../../src/test/helpers/BranchingCampaign";
import { authoredCollisionMap,select,unit,type Run } from "../../src/test/helpers/CampaignCoincidentInfantry";
import { EventType } from "../../src/game/event/EventType";
import { OrderType } from "../../src/game/order/OrderType";
import { GameScreen } from "../../src/gui/screen/game/GameScreen";
import { ReplayManager } from "../../src/gui/ReplayManager";
import { ReplayStorageFileSystem } from "../../src/gui/replay/ReplayStorageFileSystem";
import { RealFileSystemDir } from "../../src/data/vfs/RealFileSystemDir";
import { Replay } from "../../src/network/gamestate/Replay";
const w=window as any;
let run:Run|undefined, actorId:number, manager:ReplayManager, storage:ReplayStorageFileSystem,
    dir:FileSystemDirectoryHandle, selectedEvents:number[][]=[];
function newRun(resume?:Replay){
    run?.dispose();
    run=start(resume,undefined,1,authoredCollisionMap,undefined,true,false,"Guard");
    actorId=unit(run,1).id;selectedEvents=[];
    const game=run.game;
    game.events.subscribe(EventType.ObjectSelected,(event:any)=>
        selectedEvents.push([game.currentTick,event.target.id,event.player.playerListIndex]));
    if(resume)run.step(resume.finishedTick);
}
const rawRecords=()=>run!.replay.actionRecords.map(r=>[r.tick,r.playerId,r.actionType,[...r.data]]);
function read(){
    const m=run!,g=m.game,actor=g.getObjectById(actorId);
    return {tick:g.currentTick,hash:g.getHash(),triggerHash:g.triggers.getHash(),id:actorId,
        localDisplay:m.local.name,localHouse:m.local.houseName,localSlot:m.local.playerListIndex,
        enemyDisplay:g.getPlayer(1).name,enemyHouse:g.getPlayer(1).houseName,
        owner:actor.owner.playerListIndex,tile:[actor.tile.rx,actor.tile.ry],position:actor.position.worldPosition.toArray(),
        subCell:actor.position.subCell,task:actor.unitOrderTrait.getCurrentTask()?.constructor.name??null,
        owners:g.world.getAllObjects().filter(o=>o.isTechno()).sort((a,b)=>a.id-b.id).map(o=>[o.id,o.owner.playerListIndex]),
        roster:g.getAllPlayers().map(p=>[p.playerListIndex,p.getOwnedObjects().map(o=>o.id).sort((a,b)=>a-b)]),
        flags:[30,31,32].map(i=>g.triggers.getLocalVariable(i)),
        selectedEvents:selectedEvents.map(r=>[...r]),records:rawRecords()};
}
function button(label:string,fn:()=>void|Promise<void>){
    const b=document.createElement("button");b.textContent=label;
    b.onclick=()=>{void Promise.resolve().then(fn).catch(error=>{w.failure=String(error);throw error;});};
    document.body.append(b);
}
w.mountOrdinaryActionIdentity=async()=>{
    newRun();dir=await(await navigator.storage.getDirectory()).getDirectoryHandle("ordinary-identity",{create:true});
    storage=new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any);manager=new ReplayManager(storage);
    w.saved=undefined;w.loaded=undefined;w.failure=undefined;w.toasts=[];document.body.replaceChildren();
    button("Select courier",()=>select(run!,1));
    button("Move courier",()=>run!.actions.orderUnits([actorId],OrderType.Move,18,22));
    button("Return courier",()=>run!.actions.orderUnits([actorId],OrderType.Move,19,22));
    button("Save mission",async()=>{
        const screen:any=Object.create(GameScreen.prototype);
        Object.assign(screen,{isSinglePlayer:true,replay:run!.replay,replayManager:manager,gameTurnMgr:run!.turns,
            toastApi:{push:(message:string)=>w.toasts.push(message)}});
        await screen.saveGame(run!.game);
        const list=await manager.loadList(),entry=list[0],r=await manager.loadReplay(entry);
        const file=await(await dir.getFileHandle(storage.getReplayFileName(entry))).getFile();
        const manifest=JSON.parse(await(await(await dir.getFileHandle(ReplayStorageFileSystem.manifestFileName)).getFile()).text());
        w.saved={tick:r.finishedTick,keep:entry.keep,bytes:file.size,manifestCount:manifest.length,
            world:!!r.worldState,extension:!!r.extensionState,records:r.actionRecords.map(r=>[r.tick,r.playerId,r.actionType,[...r.data]]),
            queued:(r.extensionState as any)?.pendingSoloCampaignSelections??null,toasts:[...w.toasts]};
    });
    button("Load mission",async()=>{
        const list=await manager.loadList(),r=await manager.loadReplay(list[0]);newRun(r);w.loaded=read();
    });
    return read();
};
w.readOrdinaryActionIdentity=read;
w.stepOrdinaryActionIdentity=(n:number)=>Array.from({length:n},()=>{run!.step();return read();});
w.closeOrdinaryActionIdentity=()=>run?.dispose();
