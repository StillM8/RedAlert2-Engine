import {expect,test} from "bun:test";
import {LoadGameScreen} from "@/gui/screen/mainMenu/loadGame/LoadGameScreen";
import {ReplayManager} from "@/gui/ReplayManager";
import {ReplayStorageMemStorage} from "@/gui/replay/ReplayStorageMemStorage";
import {Replay} from "@/network/gamestate/Replay";

function deferred<T>() {
    let resolve!: (v:T)=>void, reject!: (e:unknown)=>void;
    const promise=new Promise<T>((r,j)=>{resolve=r;reject=j;});
    return {promise,resolve,reject};
}
class DelayedStorage extends ReplayStorageMemStorage {
    deleteGate=deferred<void>();
    entered=deferred<void>();
    deleted:string[]=[];
    override async deleteReplayData(meta: Parameters<ReplayStorageMemStorage["deleteReplayData"]>[0]) {
        this.entered.resolve();
        await this.deleteGate.promise;
        await super.deleteReplayData(meta);
        this.deleted.push(meta.id);
    }
}
function authoredReplay(name:string) {
    const r=new Replay();
    r.name="[SAVE] "+name;r.gameId=name;r.gameTimestamp=42;r.engineVersion="fixture";r.modHash="fixture";
    r.gameOpts={mapName:"fixture.map",humanPlayers:[{name:"Fixture"}]};r.finish(1);
    return r;
}
async function fixture() {
    const storage=new DelayedStorage(),manager=new ReplayManager(storage);
    const b=await manager.saveReplay(authoredReplay("B"),true),a=await manager.saveReplay(authoredReplay("A"),true);
    const confirm=deferred<boolean>(),errors:string[]=[],confirmations:string[]=[],buttonsHistory:any[][]=[];
    let buttons:any[]=[], form:any={}, select:(row:any)=>void=()=>{};
    const screen=new LoadGameScreen({}, {get:(s:string,...args:string[])=>[s,...args].join("|")},
        {render:(node:any)=>{form={...node.props.props};select=form.onSelectReplay;node.props.innerRef({applyOptions:(fn:(f:any)=>void)=>fn(form)});return [{}];}},
        {handle:(_e:Error,s:string)=>errors.push(s)}, {confirm:(msg:string)=>{confirmations.push(msg);return confirm.promise;}}, manager);
    screen.setController({toggleMainVideo(){},setMainComponent(){},setSidebarButtons(v:any[]){buttons=v;buttonsHistory.push(v);},
        showSidebarButtons(){},hideSidebarButtons:async()=>{}});
    await screen.onEnter();
    return {storage,manager,screen,a,b,confirm,errors,confirmations,buttonsHistory,form:()=>form,buttons:()=>buttons,
        select:(id:string)=>select(form.replays.find((v:any)=>v.id===id)),delete:()=>buttons.find(v=>v.label==="GUI:DeleteReplay").onClick(),
        installOtherRoute(){buttons=[{label:"Home sentinel"}];buttonsHistory.push(buttons);}};
}
test("confirmed asynchronous delete removes only its original save and preserves a newer selected save",async()=>{
    const f=await fixture();
    expect(f.form().selectedReplay.id).toBe(f.a);
    const operation=f.delete();
    const duplicate=f.delete();await duplicate;
    expect(f.confirmations).toEqual(["GUI:ConfirmDeleteReplay|[SAVE] A"]);
    f.confirm.resolve(true);await f.storage.entered.promise;
    f.select(f.b);
    expect(f.form().selectedReplay.id).toBe(f.b);
    f.storage.deleteGate.resolve();await operation;
    expect(f.storage.deleted).toEqual([f.a]);
    expect((await f.manager.loadList()).map(v=>v.id)).toEqual([f.b]);
    expect(f.form().replays.map((v:any)=>v.id)).toEqual([f.b]);
    expect(f.form().selectedReplay.id).toBe(f.b);
    expect(f.buttons().find(v=>v.label==="GUI:LoadGame").disabled).toBe(false);
    expect(f.errors).toEqual([]);
});
test("confirmed deletion already in storage can complete after leaving without overwriting the current Home menu",async()=>{
    const f=await fixture();const operation=f.delete();f.confirm.resolve(true);await f.storage.entered.promise;
    await f.screen.onLeave();f.installOtherRoute();const count=f.buttonsHistory.length;
    f.storage.deleteGate.resolve();await operation;
    expect(f.storage.deleted).toEqual([f.a]);
    expect((await f.manager.loadList()).map(v=>v.id)).toEqual([f.b]);
    expect(f.buttons()).toEqual([{label:"Home sentinel"}]);expect(f.buttonsHistory).toHaveLength(count);expect(f.errors).toEqual([]);
});
test("leaving before confirmation resolves prevents stale deletion; a new view has its own operation",async()=>{
    const f=await fixture();const operation=f.delete();await f.screen.onLeave();f.installOtherRoute();const count=f.buttonsHistory.length;
    f.confirm.resolve(true);await operation;
    expect(f.storage.deleted).toEqual([]);
    expect((await f.manager.loadList()).map(v=>v.id)).toEqual([f.a,f.b]);
    expect(f.buttonsHistory).toHaveLength(count);
    await f.screen.onEnter();expect(f.form().selectedReplay.id).toBe(f.a);
    const newOperation=f.delete();await f.storage.entered.promise;f.storage.deleteGate.resolve();await newOperation;
    expect(f.storage.deleted).toEqual([f.a]);
    expect(f.form().selectedReplay).toBeUndefined();
});
test("storage rejection on the destroyed view does not send stale errors or buttons into another menu",async()=>{
    const f=await fixture();const operation=f.delete();f.confirm.resolve(true);await f.storage.entered.promise;
    f.screen.destroy();f.installOtherRoute();const count=f.buttonsHistory.length;
    f.storage.deleteGate.reject(new Error("authored delayed failure"));await operation;
    expect(f.storage.deleted).toEqual([]);expect(f.errors).toEqual([]);expect(f.buttonsHistory).toHaveLength(count);
    expect((await f.manager.loadList()).map(v=>v.id)).toEqual([f.a,f.b]);
});
test("active view storage rejection keeps selected save and reports the existing translated error",async()=>{
    const f=await fixture();const operation=f.delete();f.confirm.resolve(true);await f.storage.entered.promise;
    f.storage.deleteGate.reject(new Error("authored active failure"));await operation;
    expect(f.storage.deleted).toEqual([]);expect(f.errors).toEqual(["GUI:DeleteReplayError"]);
    expect(f.form().selectedReplay.id).toBe(f.a);
    expect((await f.manager.loadList()).map(v=>v.id)).toEqual([f.a,f.b]);
    expect(f.buttons().find(v=>v.label==="GUI:LoadGame").disabled).toBe(false);
});
test("a queued old Delete button cannot confirm a replacement selection, and cancellation deletes nothing",async()=>{
    const f=await fixture();const old=f.buttons().find(v=>v.label==="GUI:DeleteReplay").onClick;
    f.select(f.b);await old();expect(f.confirmations).toEqual([]);
    const operation=f.delete();expect(f.confirmations).toEqual(["GUI:ConfirmDeleteReplay|[SAVE] B"]);
    f.confirm.resolve(false);await operation;
    expect(f.storage.deleted).toEqual([]);expect(f.form().selectedReplay.id).toBe(f.b);
    expect((await f.manager.loadList()).map(v=>v.id)).toEqual([f.a,f.b]);
});
