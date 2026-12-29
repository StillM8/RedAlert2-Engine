import { expect, test } from "bun:test";

import { VirtualFile } from "@/data/vfs/VirtualFile";
import { Engine } from "@/engine/Engine";
import { MapFile } from "@/data/MapFile";
import { MapSupport } from "@/engine/MapSupport";
import { PregameController } from "@/gui/screen/mainMenu/lobby/PregameController";
import { IniFile } from "@/data/IniFile";
import { GameModes } from "@/game/ini/GameModes";
import { MapList } from "@/engine/MapList";
import { MapDigest } from "@/engine/MapDigest";

const previousWindow=Object.getOwnPropertyDescriptor(globalThis, "window");
if (!(globalThis as any).window) Object.defineProperty(globalThis,"window",{configurable:true,writable:true,value:{}});
const { MapSelScreen }=await import("@/gui/screen/mainMenu/mapSel/MapSelScreen");
if (previousWindow) Object.defineProperty(globalThis, "window", previousWindow);
else Reflect.deleteProperty(globalThis,"window");

function deferred<T>() {
    let resolve!:(value:T)=>void,reject!:(e:unknown)=>void;
    const promise=new Promise<T>((a,b)=>{resolve=a;reject=b});
    return {promise,resolve,reject};
}
const settle=()=>new Promise(r=>setTimeout(r,0));
async function run(body:(f:any)=>Promise<void>) {
    const modes=new GameModes(new IniFile("[Battle]\n1=Battle,desc,lobby.ini,Standard,yes"),()=>new IniFile());
    const maps=new MapList(modes),files:VirtualFile[]=[];
    for (const name of ["alpha.map","bravo.map","charlie.map","unsupported.map"]) {
        const file=VirtualFile.fromBytes(new TextEncoder().encode("[Basic]\nName="+name+"\nGameMode=standard\n[Waypoints]\n0=1001\n1=2002"),name);
        maps.addFromMapFile(file);files.push(file);
    }
    const strings={get:(s:string)=>s},prefs={getItem:()=>undefined,setItem:()=>{},removeItem:()=>{}};
    const model=new PregameController(strings,{getMultiplayerColors:()=>new Map(),getMultiplayerCountries:()=>[],mpDialogSettings:{}},
        {load:async()=>files[0]},maps,modes,prefs,"Player 1");
    await model.initialize();
    const reads:any[]=[],alerts:string[]=[],pops:any[]=[];
    let props:any,buttons:any[],formVisible=true,buttonsVisible=true;
    const pop=async(result:any)=>{pops.push(result);model.applyMapSelection(result);};
    const form={show(){formVisible=true;},hide(){formVisible=false;},applyOptions:(f:any)=>f(props)};
    const screen=new MapSelScreen(strings,{render:(node:any)=>{props=node.props.props;node.props.innerRef(form);return [{}];}},
        {load:(name:string)=>{const d=deferred<VirtualFile>();reads.push({name,...d});return d.promise;}},
        {handle:()=>{}},{alert:async(s:string)=>{alerts.push(s);},confirm:async()=>true,destroy(){}},prefs,maps,modes,undefined as any,{} as any,{} as any);
    screen.setController({setSidebarButtons:(b:any[])=>buttons=b,showSidebarButtons:()=>{buttonsVisible=true;},
        hideSidebarButtons:()=>{buttonsVisible=false;},setSidebarMpContent(){},setSidebarPreview(){},
        getSidebarPreviewSize(){return {width:0,height:0};},setMainComponent(){},popScreen:pop});
    const load=Engine.loadMapList,prepare=Engine.prepareSelectedProfileMap,from=MapFile.fromProfileFile,check=MapSupport.check;
    Engine.loadMapList=async()=>maps;Engine.prepareSelectedProfileMap=async(f:VirtualFile)=>f;
    MapFile.fromProfileFile=(f:VirtualFile)=>({name:f.filename}) as any;
    MapSupport.check=(m:any)=>m.name==="unsupported.map"?"Unsupported authored theater":undefined;
    try{
        await screen.onEnter({gameOpts:model.getGameOpts(),usedSlots:()=>2,lobbyType:0});
        await body({model,files,reads,alerts,pops,select:(name:string,double=false)=>props.onSelectMap(name,double),
            use:()=>buttons.find(b=>b.label==="GUI:UseMap").onClick(),visible:()=>[formVisible,buttonsVisible]});
    } finally {
        await screen.onLeave();Engine.loadMapList=load;Engine.prepareSelectedProfileMap=prepare;
        MapFile.fromProfileFile=from;MapSupport.check=check;
    }
}
test("missing selected map never replaces the lobby map or digest; controls return and choosing another map recovers",async()=>run(async f=>{
    f.select("bravo.map",true); f.reads[0].reject(Error("file unavailable")); await settle();
    expect(f.pops).toHaveLength(0);expect(f.alerts).toHaveLength(1);expect(f.visible()).toEqual([true,true]);
    expect(f.model.getGameOpts().mapName).toBe("alpha.map");
    f.select("charlie.map",true);f.reads[1].resolve(f.files[2]);await settle();
    expect(f.pops).toHaveLength(1);expect(f.model.getGameOpts().mapDigest).toBe(MapDigest.compute(f.files[2]));
}));
test("out-of-order non-cancellable file reads cannot submit a stale map under the currently selected name",async()=>run(async f=>{
    f.select("bravo.map");f.select("charlie.map",true);
    f.reads[1].resolve(f.files[2]);f.reads[0].resolve(f.files[1]);await settle();
    expect(f.pops).toHaveLength(1);expect(f.pops[0].mapName).toBe("charlie.map");expect(f.pops[0].changedMapFile).toBe(f.files[2]);
    expect(f.model.getGameOpts().mapDigest).toBe(MapDigest.compute(f.files[2]));
}));
test("unsupported changed map restores the hidden chooser and sidebar",async()=>run(async f=>{
    f.select("unsupported.map",true); f.reads[0].resolve(f.files[3]);await settle();
    expect(f.alerts).toEqual(["Unsupported authored theater"]);expect(f.pops).toHaveLength(0);expect(f.visible()).toEqual([true,true]);
}));
test("pending duplicate submissions finish exactly once",async()=>run(async f=>{
    f.select("bravo.map",true);f.use();f.reads[0].resolve(f.files[1]);await settle();
    expect(f.pops).toHaveLength(1);expect(f.model.getGameOpts().mapName).toBe("bravo.map");
}));
test("accepting unchanged map preserves the current bytes",async()=>run(async f=>{
    f.use();await settle();expect(f.reads).toHaveLength(0);expect(f.pops).toHaveLength(1);
    expect(f.model.getGameOpts().mapDigest).toBe(MapDigest.compute(f.files[0]));
}));

test("lobby rejects changed name with no bytes before changing previous mode or map",async()=>run(async f=>{
    const old=f.model.getSnapshot();
    expect(()=>f.model.applyMapSelection({mapName:"bravo.map",gameMode:{id:7}})).toThrow("Missing selected map file");
    expect(f.model.getSnapshot()).toEqual(old);
}));
test("changing selection while a submit waits invalidates the pending submission, even when returning to the same name",async()=>run(async f=>{
    f.select("bravo.map",true);f.select("charlie.map");f.select("bravo.map");
    f.reads[0].resolve(f.files[1]);f.reads[1].resolve(f.files[2]);await settle();
    expect(f.pops).toHaveLength(0);expect(f.alerts).toHaveLength(0);expect(f.visible()).toEqual([true,true]);
    // The current preview may fail in this headless host; the actual file is still readable.
    f.reads[2].resolve(f.files[1]);await settle();f.use();await settle();
    expect(f.pops).toHaveLength(1);expect(f.pops[0].changedMapFile).toBe(f.files[1]);
}));
