import "../../src/setupThreeGlobal";
import {hiddenAreaBattle} from "../../src/test/helpers/AresTunnelContainmentBattle";
import {GameScreen} from "../../src/gui/screen/game/GameScreen";
import {ReplayManager} from "../../src/gui/ReplayManager";
import {ReplayStorageFileSystem} from "../../src/gui/replay/ReplayStorageFileSystem";
import {RealFileSystemDir} from "../../src/data/vfs/RealFileSystemDir";
import {OrderType} from "../../src/game/order/OrderType";
const w=window as any;
let b:ReturnType<typeof hiddenAreaBattle>|undefined, manager:ReplayManager|undefined;
const cfg={oneSeat:true};
const read=()=>({tick:b!.game.currentTick,hash:b!.game.getHash(),cargo:b!.cargoRead()});
const button=(label:string,fn:()=>void|Promise<void>)=>{const x=document.createElement("button");x.textContent=label;x.onclick=()=>{void Promise.resolve(fn()).catch(e=>{w.failure=String(e);throw e;});};document.body.append(x);};
w.mountBoarding=async(name:string)=>{
 b?.dispose();b=hiddenAreaBattle(cfg);
 const dir=await (await navigator.storage.getDirectory()).getDirectoryHandle(name,{create:true});
 manager=new ReplayManager(new ReplayStorageFileSystem(new RealFileSystemDir(dir) as any));
 w.saved=undefined;w.loaded=undefined;
 document.body.replaceChildren();
 button("Board carrier",()=>{const info=b!.cargoRead();b!.actions.orderUnits([info.rider.id],OrderType.EnterTransport,info.carrier.id);});
 button("Save boarding",async()=>{
  const gameScreen:any=Object.create(GameScreen.prototype);
  Object.assign(gameScreen,{isSinglePlayer:true,replay:b!.replay,replayManager:manager});
  await gameScreen.saveGame(b!.game);
  const list=await manager!.loadList();const r=await manager!.loadReplay(list[0]);w.saved={tick:r.finishedTick,checkpoint:!!r.worldState,extension:!!r.extensionState,actions:r.actionRecords.length,keep:list[0].keep};
 });
 button("Load boarding",async()=>{
  const list=await manager!.loadList();const r=await manager!.loadReplay(list[0]);
  b!.dispose();b=hiddenAreaBattle(cfg,r);b.step(r.finishedTick);w.loaded=read();
 });
 button("Unload carrier",()=>b!.unload());
 return read();
};
w.readBoarding=read;
w.boardingTrace=(n:number)=>Array.from({length:n},()=>{b!.step();return read();});
w.closeBoarding=()=>b?.dispose();
