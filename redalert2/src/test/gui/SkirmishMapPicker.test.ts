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
import { gamePathKey } from "@/engine/GamePath";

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
async function run(body:(f:any)=>Promise<void>,enableImport=false) {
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
    const reads:any[]=[],alerts:string[]=[],pops:any[]=[],errors:any[]=[],captures:any[]=[];
    const pickers:any[]=[],writes:any[]=[],confirmations:any[]=[];
    const stored=new Map<string,Uint8Array>();
    let uiWrites=0,prepareHook:((f:VirtualFile)=>Promise<VirtualFile>)|undefined;
    const makeFile=(name="imported.map",title=name)=>new File(["[Basic]\nName="+title+"\nGameMode=standard\n[Waypoints]\n0=1001\n1=2002"],name);
    let props:any,buttons:any[],formVisible=true,buttonsVisible=true;
    const pop=async(result:any)=>{pops.push(result);model.applyMapSelection(result);};
    const form={show(){formVisible=true;},hide(){formVisible=false;},applyOptions:(f:any)=>{uiWrites++;f(props);}};
    const createScreen=()=>new MapSelScreen(strings,{render:(node:any)=>{props=node.props.props;node.props.innerRef(form);return [{}];}},
        {load:(name:string)=>{const d=deferred<VirtualFile>();reads.push({name,...d});return d.promise;}},
        {handle:(error:any,message:string)=>{errors.push({error,message});}},
        {alert:async(s:string)=>{alerts.push(s);},confirm:async(s:string)=>{
            if(!enableImport)return true;
            const d=deferred<boolean>();confirmations.push({message:s,...d});return d.promise;
        },destroy(){}},prefs,maps,modes,
        enableImport?{writeFile:(file:VirtualFile)=>{const d=deferred<void>();writes.push({file,...d});return d.promise.then(()=>{stored.set(gamePathKey(file.filename),file.getBytes().slice());});}}:undefined as any,
        enableImport?{showOpenFilePicker:()=>{const d=deferred<any>();pickers.push(d);return d.promise;}}:{} as any,
        {captureException:(error:Error)=>{captures.push(error);}});
    const controller={setSidebarButtons:(b:any[])=>{uiWrites++;buttons=b;},showSidebarButtons:()=>{uiWrites++;buttonsVisible=true;},
        hideSidebarButtons:()=>{uiWrites++;buttonsVisible=false;},setSidebarMpContent(){uiWrites++;},setSidebarPreview(){uiWrites++;},
        getSidebarPreviewSize(){return {width:0,height:0};},setMainComponent(){uiWrites++;},popScreen:pop};
    let screen=createScreen();screen.setController(controller);
    const load=Engine.loadMapList,prepare=Engine.prepareSelectedProfileMap,from=MapFile.fromProfileFile,check=MapSupport.check;
    Engine.loadMapList=async()=>maps;Engine.prepareSelectedProfileMap=async(f:VirtualFile)=>prepareHook?prepareHook(f):f;
    MapFile.fromProfileFile=(f:VirtualFile)=>({name:f.filename,unknownActionTypes:new Set(f.filename==="warning.map"?[999]:[]),
        unknownEventTypes:new Set(),incompleteEventTriggerIds:new Set(),incompleteActionTriggerIds:new Set()}) as any;
    MapSupport.check=(m:any)=>m.name==="unsupported.map"?"Unsupported authored theater":undefined;
    try{
        const enter=()=>screen.onEnter({gameOpts:model.getGameOpts(),usedSlots:()=>2,lobbyType:0});
        const leave=()=>screen.onLeave();
        const replaceChooser=async()=>{await leave();screen=createScreen();screen.setController(controller);await enter();};
        await enter();
        await body({model,files,reads,alerts,pops,errors,captures,pickers,writes,confirmations,maps,stored,makeFile,enter,leave,replaceChooser,
            prepare:(hook:typeof prepareHook)=>{prepareHook=hook;},ui:()=>uiWrites,props:()=>props,
            importButton:()=>buttons.find(b=>b.label==="TS:ImportMap").onClick,
            select:(name:string,double=false)=>props.onSelectMap(name,double),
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


test("current map import admits one picker and write, then selects the exact registered map",async()=>run(async f=>{
    const file=f.makeFile(),start=f.importButton()();await f.importButton()();
    expect(f.pickers).toHaveLength(1);
    f.pickers[0].resolve([{getFile:async()=>file}]);await settle();
    expect(f.writes).toHaveLength(1);expect(f.writes[0].file.filename).toBe(file.name);
    expect(f.writes[0].file.getBytes()).toEqual(new Uint8Array(await file.arrayBuffer()));
    expect(f.maps.getByName(file.name)).toBeUndefined();
    f.writes[0].resolve();await start;
    expect(f.maps.getByName(file.name)?.fileName).toBe(file.name);
    expect(f.props().selectedMapName).toBe(file.name);
    expect(f.model.getGameOpts().mapName).toBe("alpha.map");
    expect(f.reads).toHaveLength(1);f.reads[0].resolve(f.writes[0].file);await settle();
    await f.use();await settle();
    expect(f.pops).toHaveLength(1);expect(f.model.getGameOpts().mapName).toBe(file.name);
    expect(f.model.getGameOpts().mapDigest).toBe(MapDigest.compute(f.writes[0].file));
    expect(f.alerts).toEqual([]);expect(f.errors).toEqual([]);
},true));

test("departed map import picker and stale sidebar button cannot read or write into a new chooser",async()=>run(async f=>{
    const oldButton=f.importButton(),pending=oldButton();const file=f.makeFile();let reads=0;
    await f.leave();await f.enter();const ui=f.ui();
    f.pickers[0].resolve([{getFile:async()=>{reads++;return file;}}]);await pending;await oldButton();
    expect(reads).toBe(0);expect(f.pickers).toHaveLength(1);expect(f.writes).toHaveLength(0);
    expect(f.maps.getByName(file.name)).toBeUndefined();expect(f.props().selectedMapName).toBe("alpha.map");
    expect(f.ui()).toBe(ui);expect(f.alerts).toEqual([]);expect(f.errors).toEqual([]);
    const next=f.importButton()();expect(f.pickers).toHaveLength(2);f.pickers[1].reject(new DOMException("cancelled","AbortError"));await next;
    expect(f.errors).toEqual([]);
},true));

test("departed native map file handle cannot read bytes after the chooser is left",async()=>run(async f=>{
    const file=f.makeFile(),handle=deferred<File>();let fileReads=0,byteReads=0;
    const readBytes=file.arrayBuffer.bind(file);file.arrayBuffer=()=>{byteReads++;return readBytes();};
    const old=f.importButton()();f.pickers[0].resolve([{getFile:()=>{fileReads++;return handle.promise;}}]);await settle();expect(fileReads).toBe(1);
    await f.leave();await f.enter();const ui=f.ui();handle.resolve(file);await old;
    expect(byteReads).toBe(0);expect(f.ui()).toBe(ui);expect(f.writes).toHaveLength(0);expect(f.maps.getByName(file.name)).toBeUndefined();
    expect(f.errors).toEqual([]);expect(f.alerts).toEqual([]);
},true));

test("departed map import file bytes and profile preparation never begin a stale write",async()=>run(async f=>{
    const file=f.makeFile(),bytes=deferred<ArrayBuffer>();let bytesRead=0;
    file.arrayBuffer=()=>{bytesRead++;return bytes.promise;};
    const old=f.importButton()();f.pickers[0].resolve([{getFile:async()=>file}]);await settle();expect(bytesRead).toBe(1);
    await f.leave();await f.enter();const ui=f.ui();bytes.resolve(new TextEncoder().encode("[Basic]\nName=old\n[Waypoints]\n0=1001\n1=2002").buffer as ArrayBuffer);await old;
    expect(f.ui()).toBe(ui);expect(f.writes).toHaveLength(0);expect(f.maps.getByName(file.name)).toBeUndefined();
    const prepared=deferred<VirtualFile>();let preparing=0;f.prepare((input:VirtualFile)=>{preparing++;return prepared.promise;});
    const newer=f.importButton()();f.pickers[1].resolve([{getFile:async()=>f.makeFile()}]);await settle();expect(preparing).toBe(1);
    await f.leave();await f.enter();const ui2=f.ui();prepared.resolve(await VirtualFile.fromRealFile(f.makeFile()));await newer;
    expect(f.ui()).toBe(ui2);expect(f.writes).toHaveLength(0);expect(f.maps.getByName(file.name)).toBeUndefined();
    expect(f.alerts).toEqual([]);expect(f.errors).toEqual([]);
},true));

test("departed map import late picker or profile rejection never reports an error in the new chooser",async()=>run(async f=>{
    const old=f.importButton()();await f.leave();await f.enter();const ui=f.ui();
    f.pickers[0].reject(Error("authored late picker error"));await old;expect(f.ui()).toBe(ui);
    const prepared=deferred<VirtualFile>();f.prepare(()=>prepared.promise);
    const newer=f.importButton()();f.pickers[1].resolve([{getFile:async()=>f.makeFile()}]);await settle();
    await f.leave();await f.enter();const ui2=f.ui();prepared.reject(Error("authored late profile error"));await newer;
    expect(f.ui()).toBe(ui2);expect(f.errors).toEqual([]);expect(f.captures).toEqual([]);expect(f.alerts).toEqual([]);expect(f.writes).toHaveLength(0);
},true));

test("departed unsupported-trigger confirmation cannot admit a map write",async()=>run(async f=>{
    const old=f.importButton()();f.pickers[0].resolve([{getFile:async()=>f.makeFile("warning.map")}]);await settle();
    expect(f.confirmations).toHaveLength(1);expect(f.confirmations[0].message).toBe("TS:MapUnsupportedTriggers");
    await f.leave();await f.enter();const ui=f.ui();f.confirmations[0].resolve(true);await old;
    expect(f.ui()).toBe(ui);expect(f.writes).toHaveLength(0);expect(f.maps.getByName("warning.map")).toBeUndefined();
    expect(f.errors).toEqual([]);expect(f.alerts).toEqual([]);
},true));

test("admitted map write may register its exact file after leaving without modifying the new chooser",async()=>run(async f=>{
    const file=f.makeFile(),old=f.importButton()();f.pickers[0].resolve([{getFile:async()=>file}]);await settle();
    expect(f.writes).toHaveLength(1);expect(f.maps.getByName(file.name)).toBeUndefined();
    await f.leave();await f.enter();const ui=f.ui(),props=f.props();
    f.writes[0].resolve();await old;
    expect(f.maps.getByName(file.name)?.fileName).toBe(file.name);expect(f.writes[0].file.getBytes()).toEqual(new Uint8Array(await file.arrayBuffer()));
    expect(f.props()).toBe(props);expect(f.props().selectedMapName).toBe("alpha.map");expect(f.ui()).toBe(ui);
    expect(f.model.getGameOpts().mapName).toBe("alpha.map");expect(f.alerts).toEqual([]);expect(f.errors).toEqual([]);expect(f.reads).toHaveLength(0);
},true));

test("admitted map write rejection after departure is silent while current write rejection remains visible",async()=>run(async f=>{
    const file=f.makeFile(),old=f.importButton()();f.pickers[0].resolve([{getFile:async()=>file}]);await settle();expect(f.writes).toHaveLength(1);
    await f.leave();await f.enter();const ui=f.ui();f.writes[0].reject(Error("authored late write failure"));await old;
    expect(f.ui()).toBe(ui);expect(f.maps.getByName(file.name)).toBeUndefined();expect(f.errors).toEqual([]);expect(f.captures).toEqual([]);
    const current=f.importButton()();f.pickers[1].resolve([{getFile:async()=>file}]);await settle();expect(f.writes).toHaveLength(2);
    const error=Error("authored current write failure");f.writes[1].reject(error);await current;
    expect(f.errors).toEqual([{error,message:"TS:ImportMapError"}]);expect(f.captures).toHaveLength(1);expect(f.maps.getByName(file.name)).toBeUndefined();
},true));


test("overlapping admitted map imports reserve same and casefolded filenames across chooser instances",async()=>run(async f=>{
    const original=f.makeFile("Arena.map","Original"),old=f.importButton()();f.pickers[0].resolve([{getFile:async()=>original}]);await settle();
    expect(f.writes).toHaveLength(1);expect(f.maps.getByName(original.name)).toBeUndefined();
    await f.replaceChooser();
    for (const name of ["Arena.map","arena.map"]) {
        const alias=f.makeFile(name,"Would overwrite original"),current=f.importButton()();
        f.pickers.at(-1).resolve([{getFile:async()=>alias}]);await current;
        expect(f.writes).toHaveLength(1);expect(f.stored.size).toBe(0);expect(f.maps.getByName(name)).toBeUndefined();
    }
    expect(f.alerts).toEqual(["TS:ImportMapDuplicateError","TS:ImportMapDuplicateError"]);
    // A different canonical filename can still finish in the new chooser.
    const distinct=f.makeFile("Different.map"),other=f.importButton()();f.pickers.at(-1).resolve([{getFile:async()=>distinct}]);await settle();
    expect(f.writes).toHaveLength(2);f.writes[1].resolve();await other;
    expect(f.props().selectedMapName).toBe(distinct.name);const ui=f.ui();
    f.writes[0].resolve();await old;
    expect(f.ui()).toBe(ui);expect(f.props().selectedMapName).toBe(distinct.name);
    expect(f.stored.size).toBe(2);expect(f.stored.get(gamePathKey(original.name))).toEqual(new Uint8Array(await original.arrayBuffer()));
    expect(f.stored.get(gamePathKey(distinct.name))).toEqual(new Uint8Array(await distinct.arrayBuffer()));
    expect(f.maps.getAll().filter((m:any)=>gamePathKey(m.fileName)===gamePathKey(original.name))).toHaveLength(1);
    expect(f.maps.getByName("arena.map")?.fileName).toBe(original.name);expect(f.errors).toEqual([]);
},true));

test("final map import duplicate check refuses a name registered during profile preparation",async()=>run(async f=>{
    const oldFile=f.makeFile("Race.map","Original"),old=f.importButton()();f.pickers[0].resolve([{getFile:async()=>oldFile}]);await settle();
    expect(f.writes).toHaveLength(1);await f.replaceChooser();
    const prepared=deferred<VirtualFile>(),alias=f.makeFile("race.map","Would overwrite original");let preparing=0;
    f.prepare(()=>{preparing++;return prepared.promise;});const current=f.importButton()();f.pickers[1].resolve([{getFile:async()=>alias}]);await settle();
    expect(preparing).toBe(1);const ui=f.ui();f.writes[0].resolve();await old;
    expect(f.ui()).toBe(ui);prepared.resolve(await VirtualFile.fromRealFile(alias));await current;
    expect(f.writes).toHaveLength(1);expect(f.stored.size).toBe(1);expect(f.stored.get(gamePathKey(oldFile.name))).toEqual(new Uint8Array(await oldFile.arrayBuffer()));
    expect(f.maps.getAll().filter((m:any)=>gamePathKey(m.fileName)===gamePathKey(oldFile.name))).toHaveLength(1);
    expect(f.alerts).toEqual(["TS:ImportMapDuplicateError"]);expect(f.errors).toEqual([]);expect(f.props().selectedMapName).toBe("alpha.map");
},true));

test("rejected admitted import releases canonical reservation for a new chooser retry",async()=>run(async f=>{
    const oldFile=f.makeFile("Retry.map","Old failed write"),old=f.importButton()();f.pickers[0].resolve([{getFile:async()=>oldFile}]);await settle();
    expect(f.writes).toHaveLength(1);await f.replaceChooser();const ui=f.ui();
    f.writes[0].reject(Error("authored departed write rejection"));await old;expect(f.ui()).toBe(ui);expect(f.errors).toEqual([]);
    const replacement=f.makeFile("retry.map","New verified write"),current=f.importButton()();f.pickers[1].resolve([{getFile:async()=>replacement}]);await settle();
    expect(f.writes).toHaveLength(2);f.writes[1].resolve();await current;
    expect(f.stored.size).toBe(1);expect(f.stored.get(gamePathKey(replacement.name))).toEqual(new Uint8Array(await replacement.arrayBuffer()));
    expect(f.maps.getAll().filter((m:any)=>gamePathKey(m.fileName)===gamePathKey(replacement.name))).toHaveLength(1);
    expect(f.props().selectedMapName).toBe(replacement.name);expect(f.alerts).toEqual([]);expect(f.errors).toEqual([]);
},true));
