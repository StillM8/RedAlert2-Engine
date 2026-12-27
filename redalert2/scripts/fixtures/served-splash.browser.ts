import "../../src/setupThreeGlobal";
import React from "react";
import { createRoot } from "react-dom/client";
import SplashScreen from "../../src/gui/component/SplashScreen";
import { GameRes } from "../../src/engine/gameRes/GameRes";
import { GameResConfig } from "../../src/engine/gameRes/GameResConfig";
import { GameResSource } from "../../src/engine/gameRes/GameResSource";
import { Engine } from "../../src/engine/Engine";
import { GAME_PROFILES } from "../../src/engine/GameProfile";
import { ContentRegistry } from "../../src/content/ContentRegistry";
import { packMix } from "./profile-shell-art";

const scenario=new URL(location.href).searchParams.get("case")!;
const manifestCase=scenario.startsWith("manifest-");
async function writeBytes(dir:FileSystemDirectoryHandle,name:string,bytes:Uint8Array){
    const w=await (await dir.getFileHandle(name,{create:true})).createWritable();
    await w.write(bytes as FileSystemWriteChunkType);await w.close();
}
const host=document.querySelector<HTMLElement>("#splash")!;
const react=createRoot(document.querySelector("#react")!);
function png(color:string) {
    const c=document.createElement("canvas");c.width=c.height=2;
    const ctx=c.getContext("2d")!;ctx.fillStyle=color;ctx.fillRect(0,0,2,2);
    return c;
}
async function writeSplash(dir:FileSystemDirectoryHandle,color:string){
    const blob=await new Promise<Blob>(r=>png(color).toBlob(b=>r(b!)));
    const w=await (await dir.getFileHandle("glsl.png",{create:true})).createWritable();
    await w.write(blob);await w.close();
}
async function boot(){
    const root=await navigator.storage.getDirectory();
    const modDirectory=await root.getDirectoryHandle("mods",{create:true});
    const chosen=await modDirectory.getDirectoryHandle("splash-a",{create:true});
    const unrelated=await modDirectory.getDirectoryHandle("unselected",{create:true});
    await writeSplash(unrelated,"rgb(227,49,201)");
    if(scenario==="local"||scenario==="mod")await writeSplash(root,"rgb(31,177,89)");
    if(scenario==="mod")await writeSplash(chosen,"rgb(235,128,24)");
    let selectedMod=scenario==="mod"?"splash-a":undefined;
    let mountEvidence:{local:number;inherited:number|null;servedFiles:number}|undefined;
    if(manifestCase){
        // The complete local inventory is independent of a configured
        // malformed/valid served catalog. These are inventory markers,
        // not actual retail archives. Only the authored numbered MIX below
        // is parsed by the runtime loadResources boundary.
        for(const name of GAME_PROFILES.yr.requiredFiles)await writeBytes(root,name,new Uint8Array(6));
        await writeSplash(root,"rgb(31,177,89)");
        await writeBytes(root,"expandmd95.mix",packMix({"marker.shp":Uint8Array.of(17)}));
        await writeBytes(chosen,"expandmd95.mix",packMix({"marker.shp":Uint8Array.of(42)}));
        await writeBytes(chosen,".ra2-content.json",new TextEncoder().encode(JSON.stringify({
            schemaVersion:1,id:"splash-a",name:"Authored",runtimeProfile:"yr",baseProfile:"yr"
        })));
        const selection=await new ContentRegistry().resolveSelection({location});
        document.body.dataset.selection=selection.id;
        if(selection.id!=="mod:splash-a")throw new Error("Local mod selection unexpectedly rejected: "+selection.id);
        selectedMod=selection.modId;
    }
    const bg=png("rgb(28,32,40)").toDataURL();
    let current=bg;
    const show=()=>react.render(React.createElement(SplashScreen,{width:48,height:48,parentElement:host,backgroundImage:current,loadingText:""}));
    show();
    await new Promise<void>((resolve,reject)=>{
        const t=setTimeout(()=>reject(new Error("Fallback splash did not render")),6000);
        const frame=()=>{const i=host.querySelector("img");if(i?.src===bg && i.complete){clearTimeout(t);resolve()}else requestAnimationFrame(frame)};frame();
    });
    let proceed!:()=>void;
    const gate=new Promise<void>(r=>proceed=r);
    // Full production startup through mount, mod, splash lookup and render;
    // only the expensive downstream retail resource loading is held here.
    const gameRes=new GameRes("fixture",selectedMod,
        {support:{adapter:{native:true,cache:false,indexeddb:false}},adapters:{indexeddb:null,cache:null},getOriginPrivateDirectory:async()=>root},
        {getItem:()=>undefined,removeItem:()=>{}} as any,{get:(k:string)=>k} as any,host,
        {setBackgroundImage(url:string){current=url;show()},setLoadingText(){}},{} as any,
        {gameResHttpBaseUrl:location.origin+"/base"} as any,"/res/",undefined,"yr");
    (gameRes as any).loadResources=async(rfs:any)=>{
        if(manifestCase){
            // Actual GameRes supplied the mounted RFS. Exercise its real
            // numbered-MIX discovery and resolve both collision and fallback.
            const vfs=await Engine.initVfs(rfs,console,GAME_PROFILES.yr);
            await vfs.loadExtraMixFiles(GAME_PROFILES.yr.engine,GAME_PROFILES.yr);
            mountEvidence={local:vfs.openFile("marker.shp").getBytes()[0],
                inherited:vfs.fileExists("served-only.shp")?vfs.openFile("served-only.shp").getBytes()[0]:null,
                servedFiles:(gameRes as any).servedGameFiles.length};
        }
        document.body.dataset.at="post-splash";await gate;
    };
    const cfg=new GameResConfig("");cfg.source=GameResSource.Local;
    (window as any).splashEvidence=()=>({activeMod:Engine.getActiveMod()??null,art:current===bg?"fallback":"replacement",decoded:host.querySelector("img")?.src===current && host.querySelector("img")?.complete,
        ...(manifestCase?{selection:document.body.dataset.selection,mountEvidence}:{})});
    (window as any).finishSplash=proceed;
    await gameRes.init(cfg,async e=>{throw e},async e=>{throw e});
    document.body.dataset.done="1";
}
boot().catch(e=>{document.body.dataset.error=String(e);console.error(e)});
