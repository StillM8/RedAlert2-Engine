// Disposable authored OPFS packages: no retail assets, installed user files,
// native executables or public game services.
import "@/setupThreeGlobal";
import { Engine } from "@/engine/Engine";
import { GAME_PROFILES } from "@/engine/GameProfile";
import { GameRes } from "@/engine/gameRes/GameRes";
import { mountStandaloneGameResources } from "@/engine/gameRes/mountStandaloneGameResources";
import { ContentRegistry, readPersistedContentSelection } from "@/content/ContentRegistry";
import { RealFileSystemDir } from "@/data/vfs/RealFileSystemDir";
import { ModManager } from "@/gui/screen/mainMenu/modSel/ModManager";
import { ModSelScreen } from "@/gui/screen/mainMenu/modSel/ModSelScreen";
import { renderJsx } from "@/gui/jsx/jsx";
import { zipBytes } from "@/test/content/zipFixture";
import { LocalPrefs, StorageKey } from "@/LocalPrefs";

const root=await navigator.storage.getDirectory(),prefs=new LocalPrefs(localStorage);
const keys=[StorageKey.Options,StorageKey.Mixer,StorageKey.LastPlayerCountry,StorageKey.LanPlayerName];
const fixtureSettings=["fixture-options","fixture-mixer","fixture-country","Fixture commander"];
const noop=()=>{};
async function write(name:string,content:string|Uint8Array){
    const writer=await (await root.getFileHandle(name,{create:true})).createWritable();
    await writer.write(typeof content==="string"?content:content as FileSystemWriteChunkType);await writer.close();
}
if(!await root.getFileHandle("fixture-marker.ini").then(()=>true,()=>false)){
    for(const name of new Set([...GAME_PROFILES.ra2.requiredFiles,...GAME_PROFILES.yr.requiredFiles]))await write(name,new Uint8Array(6));
    await write("fixture-marker.ini","[General]\nOwner=BASE\n");
    keys.forEach((key,i)=>prefs.setItem(key,fixtureSettings[i]));
}
const selected=await new ContentRegistry().resolveSelection({location:window.location});
const rfs=await Engine.initRfs(root),mods=await Engine.getModDir();
const gameRes=Object.assign(Object.create(GameRes.prototype),{modName:selected.modId,packageExtensions:selected.packageProfile?.extensions});
await gameRes.loadMod(rfs,mods);
const profile=GAME_PROFILES[selected.profileId];
Engine.setActiveEngine(profile.engine);
const vfs=await Engine.initVfs(rfs,console,profile);
await mountStandaloneGameResources(vfs);

function authoredArchive(id:"a"|"b",version="1"){
    const rules=id==="a"?"rulesmd.ini":"rules.ini";
    return new File([zipBytes({
        "modcd.ini":`[General]\nID=lifecycle-${id}\nName=Lifecycle ${id.toUpperCase()}\nVersion=${version}\n`,
        [rules]:"[General]\nName=Independent fixture\n",
        "fixture-marker.ini":`[General]\nOwner=${id.toUpperCase()}${version}\n`,
    }) as BlobPart],`lifecycle-${id}-${version}.zip`);
}
let nextFile=authoredArchive("a"),confirmations=0,actionCalls=0;
let pendingConfirmation:(value:boolean)=>void;
let holdConfirmation=false;
const errors:string[]=[];
const messages={
    show:noop,destroy:noop,updateText:noop,alert:async()=>{},
    confirm:async()=>{confirmations++;if(holdConfirmation)return await new Promise<boolean>(resolve=>pendingConfirmation=resolve);return true;},
};
const directory=new RealFileSystemDir(mods!);
const manager=new ModManager(window.location,directory,{loadText:async()=>"[General]\n"});
const box={handle(e:any,label:string){errors.push(label+": "+String(e));document.body.dataset.error=errors.at(-1);}};
const strings={get:(s:string)=>s};
const screen=new ModSelScreen({goToScreen:noop},strings,{render:(el:any)=>renderJsx(el,{})},box,messages,manager as any,Engine.getActiveMod()??"",undefined,{} as any,
    {showOpenFilePicker:async()=>[{kind:"file",getFile:async()=>nextFile}]},
    {captureException(e){errors.push(String(e));}});
Object.defineProperty(window,"showOpenFilePicker",{configurable:true,value:async()=>[{kind:"file",getFile:async()=>nextFile}]});
let callbacks=new Map<string,()=>Promise<void>>(), capturedCallback:(()=>Promise<void>)|undefined;
screen.setController({
    toggleMainVideo:noop,hideSidebarButtons:async()=>{},showSidebarButtons:noop,
    setMainComponent(obj:any){
        const host=obj.getHtmlContainer();host.setSize("100%","auto");host.setRelativeMode(true);host.render();
        document.querySelector("#list")!.replaceChildren(host.getElement());
    },
    setSidebarButtons(items:any[]){
        callbacks=new Map(items.map(item=>[item.label,item.onClick]));
        document.querySelector("#actions")!.replaceChildren(...items.map(item=>{
            const button=document.createElement("button");button.textContent=item.label;button.disabled=!!item.disabled;
            button.onclick=async()=>{
                delete document.body.dataset.completed;
                try{await item.onClick();actionCalls++;document.body.dataset.completed=item.label;}
                catch(e){errors.push(String(e));document.body.dataset.error=String(e);}
            };
            return button;
        }));
    },
    pushScreen(_type:any,params:any){document.body.dataset.browse=params.startIn;},
});
await screen.onEnter();
Object.assign(window,{
    lifecycleReady:true,
    prepareImport(id:"a"|"b",version="1"){nextFile=authoredArchive(id,version);delete document.body.dataset.completed;},
    // Exercise the actual importer/refresh path used for a confirmed update,
    // in this disposable package set. No native or remote download is used.
    async overwriteActive(){await (screen as any).importModFromFile(authoredArchive("a","2"),true);},
    captureAction(label:string){capturedCallback=callbacks.get(label);},
    async invokeCaptured(){await capturedCallback?.();},
    async invokeAction(label:string){await callbacks.get(label)?.();},
    startDeferredConfirm(){holdConfirmation=true;},
    approveDeferred(){holdConfirmation=false;pendingConfirmation?.(true);},
    hasDeferredConfirm(){return !!pendingConfirmation;},
    async lifecycleState(){
        const dir=await root.getDirectoryHandle("mods");
        const installed:string[]=[];
        for await(const [name,handle] of (dir as any).entries())if(handle.kind==="directory")installed.push(name);
        const text=(name:string)=>vfs.openFile(name).readAsString().trim();
        return {selected:selected.id,persisted:readPersistedContentSelection(),active:Engine.getActiveMod()??null,
            profile:Engine.getActiveProfile().id,marker:text("fixture-marker.ini"),
            installed:installed.sort(),settings:keys.map(key=>prefs.getItem(key)),confirmations,actionCalls,errors,
            activeRow:document.querySelector(".mod-name")?.textContent,allRows:[...document.querySelectorAll(".mod-name")].map(e=>e.textContent)};
    },
});
