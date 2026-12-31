import { expect, test } from "bun:test";
import { ReplayManager } from "@/gui/ReplayManager";
import { ReplayStorageFileSystem } from "@/gui/replay/ReplayStorageFileSystem";
import { Replay } from "@/network/gamestate/Replay";

// Deterministic storage delays the first file write, allowing a concurrent
// save and cleanup to try to read the same stale manifest on the old code.
test("autosave and immediate manual saves/cleanup preserve every distinct file and index identity", async () => {
    const files = new Map<string,string>();
    const key=(entry:any)=>ReplayStorageFileSystem.prototype.getReplayFileName(entry);
    let manifest:any[]=[];
    let release!:()=>void, begun!:()=>void;
    const stalled = new Promise<void>(r=>release=r), started = new Promise<void>(r=>begun=r);
    let stall = false;
    const storage = {
        async getManifest(){return JSON.parse(JSON.stringify(manifest));},
        async getManifestExact(){return JSON.parse(JSON.stringify(manifest));},
        getReplayStorageKey: key,
        async saveManifest(rows:any[]){manifest=JSON.parse(JSON.stringify(rows));},
        async getReplayData(entry:any){return files.get(key(entry))!;},
        async hasReplayData(entry:any){return files.has(key(entry));},
        async saveReplayData(entry:any,data:string){
            if(stall){stall=false;begun();await stalled;}
            files.set(key(entry),data);
        },
        async deleteReplayData(entry:any){files.delete(key(entry));},
    };
    const manager=new ReplayManager(storage);
    const make=(name:string,tick:number)=>{
        const r=new Replay();Object.assign(r,{name,timestamp:100+tick,gameId:"fixture",gameTimestamp:42,
            engineVersion:"fixture-version",modHash:"fixture-content",gameOpts:{mapName:"ridge.map"}});
        r.finish(tick);return r;
    };
    await manager.saveReplay(make("old checkpoint",1),true);
    const old=(await manager.loadList())[0];
    stall=true;
    const auto=make("[SAVE] Mission start",0), pending=manager.saveReplay(auto,true);
    await started;
    const manual=make("[SAVE] Mission start",4);
    const other=manager.saveReplay(manual,true);
    manual.finish(9); // queued write must retain invocation frontier (4)
    const cleanup=manager.deleteReplay(old);
    const refreshed=manager.loadList(true);
    release();
    const [first,second]=await Promise.all([pending,other,cleanup]);
    const list=await manager.loadList(),byId=new Map(list.map(e=>[e.id,e]));
    expect(await refreshed).toEqual(list);
    expect(list).toHaveLength(2);expect(files.size).toBe(2);
    expect(byId.get(first)?.name).toBe("[SAVE] Mission start");
    expect(byId.get(second)?.name).toBe("[SAVE] Mission start (2)");
    expect((await manager.loadReplay(byId.get(first)!)).finishedTick).toBe(0);
    expect((await manager.loadReplay(byId.get(second)!)).finishedTick).toBe(4);
});
