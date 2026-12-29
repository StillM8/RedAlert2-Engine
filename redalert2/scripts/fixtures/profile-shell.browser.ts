// Tiny independent authored fixtures. No original art, sound, or game installation.
import "../../src/setupThreeGlobal";
import { Engine } from "../../src/engine/Engine";
import { GAME_PROFILES } from "../../src/engine/GameProfile";
import { GameRes } from "../../src/engine/gameRes/GameRes";
import { mountStandaloneGameResources } from "../../src/engine/gameRes/mountStandaloneGameResources";
import { ImageUtils } from "../../src/engine/gfx/ImageUtils";
import { ContentRegistry } from "../../src/content/ContentRegistry";
import { RealFileSystemDir } from "../../src/data/vfs/RealFileSystemDir";
import { MainMenu } from "../../src/gui/screen/mainMenu/component/MainMenu";
import { ModManager } from "../../src/gui/screen/mainMenu/modSel/ModManager";
import { ModSelScreen } from "../../src/gui/screen/mainMenu/modSel/ModSelScreen";
import { renderJsx } from "../../src/gui/jsx/jsx";
import { zipBytes } from "../../src/test/content/zipFixture";

import { packages, packMix } from "./profile-shell-art";
import { HttpDirectory } from "../../src/data/vfs/HttpDirectory";
import { MemArchive } from "../../src/data/vfs/MemArchive";
import { VirtualFile } from "../../src/data/vfs/VirtualFile";
import { ResourceLayer } from "../../src/data/vfs/ResourceLayer";
const params = new URL(location.href).searchParams;
const served = params.get("source")==="served";
const malformed = params.get("optional")==="malformed";
const rejections: string[] = [];
window.addEventListener("unhandledrejection", event => rejections.push(String(event.reason)));
const rootEl = document.querySelector<HTMLElement>("#shell")!;
const strings = {get:(k:string)=>k};
const noOp = () => {};
function authoredFile(name: "A"|"B") {
    const files = {...packages[name]};
    if(malformed && name==="B"){
        // Bad signature in an otherwise selected, compatible package.
        // All unrelated image and palette sources still belong to B/base.
        files["cue_i.pcx"] = Uint8Array.of(1,2,3,4);
    }
    const payload=served ? {"expandmd95.mix":packMix(files)} : files;
    const bytes=zipBytes({...payload, "modcd.ini":"[General]\nID=color-"+name.toLowerCase()+"\nName=Palette "+name+"\nVersion=1\n",
        "rulesmd.ini":"[General]\nName=Authored\n"});
    return new File([bytes as BlobPart], name+".zip");
}
async function boot() {
    const root = await navigator.storage.getDirectory();
    if (!served && !await root.getFileHandle("shell.pal").then(()=>true,()=>false)) {
        for (const name of GAME_PROFILES.yr.requiredFiles) {
            // Only the install inventory is exercised, not the retail archives.
            const w = await (await root.getFileHandle(name,{create:true})).createWritable();
            await w.write(new Uint8Array(6)); await w.close();
        }
        for (const [name,bytes] of Object.entries(packages.stock)) {
            const w = await (await root.getFileHandle(name,{create:true})).createWritable();
            await w.write(bytes as FileSystemWriteChunkType); await w.close();
        }
    }
    const selected = await new ContentRegistry().resolveSelection({location:window.location});
    const rfs = await Engine.initRfs(root);
    if(served){
        const {files}=await (await fetch("/served/manifest.json")).json();
        rfs.addHttpDirectory(new HttpDirectory(location.origin+"/served",files));
    }
    const res = Object.assign(Object.create(GameRes.prototype),{rootEl,modName:selected.modId,packageExtensions:selected.packageProfile?.extensions});
    const mods = await Engine.getModDir();
    await res.loadMod(rfs, mods);
    const profile=GAME_PROFILES[selected.profileId];
    Engine.setActiveEngine(profile.engine);
    const vfs=await Engine.initVfs(rfs,console,profile);
    await mountStandaloneGameResources(vfs);
    if(served)await vfs.loadExtraMixFiles(profile.engine,profile,{deferMapArchives:true,deferAfterProfileFiles:true});
    await res.refreshShellCss();
    const shellName="mnscrnl.shp";
    // The actual Home screen uses this resolver/decoded collection; its displayed
    // size and container hierarchy are outside this tiny comparison crop.
    const main=Object.assign(Object.create(MainMenu.prototype),{images:Engine.getImages()});
    const shell=main.getImage(shellName);
    const shellCanvas=ImageUtils.convertShpToCanvas(shell,Engine.getPalettes().get("shell.pal")!);
    document.querySelector("#backdrop")!.replaceChildren(shellCanvas);
    function owner(name: string) {
        const actual=vfs.openFile(name).getBytes();
        const owners=Object.entries(packages).filter(([,files])=>{
            const expected=files[name]; return expected?.length===actual.length && expected.every((v,i)=>v===actual[i]);
        }).map(([label])=>label);
        if (owners.length !== 1) throw new Error("No unique source for "+name+": "+owners);
        return owners[0];
    }
    const src=[owner(shell.filename),owner("shell.pal"),owner("pudlgbgn.shp"),owner("dialogn.pal")];
    Object.defineProperty(window,"showOpenFilePicker",{configurable:true,value:async()=>[{kind:"file",getFile:async()=>authoredFile((window as any).nextPackage)}]});
    const manager = new ModManager(window.location,new RealFileSystemDir(mods!),{loadText:async()=>"[General]"});
    const errorHandler={handle(e:any,label:string){throw new Error(label+": "+e);}};
    const screen=new ModSelScreen({goToScreen:noOp}, strings, {render:(el:any)=>renderJsx(el,{})},errorHandler,
        {show:(s:any)=>{document.body.dataset.step=String(s)},confirm:async()=>true,alert:async(s:string)=>{document.body.dataset.alert=s},destroy:noOp,updateText:(s:string)=>{document.body.dataset.step=s}},manager as any,selected.modId??"",undefined,
        {} as any,{showOpenFilePicker:async()=>[{getFile:async()=>authoredFile((window as any).nextPackage)}]},
        {captureException(e){console.warn(e);}});
    screen.setController({toggleMainVideo:noOp,hideSidebarButtons:async()=>{},showSidebarButtons:noOp,
        setMainComponent(obj:any) {
            const host=obj.getHtmlContainer(); host.setSize("100%","auto"); host.setRelativeMode(true); host.render();
            document.querySelector("#list")!.replaceChildren(host.getElement());
        },
        setSidebarButtons(items:any[]) {
            document.querySelector("#actions")!.replaceChildren(...items.map(item=>{
                const btn=document.createElement("button"); btn.textContent=item.label; btn.disabled=!!item.disabled;
                btn.onclick=async()=>{try{document.body.dataset.action=item.label;await item.onClick();document.body.dataset.completed=item.label}catch(e){document.body.dataset.error=String(e); throw e;}};
                return btn;
            }));
        },
    });
    await screen.onEnter();
    Object.assign(window,{profileRejections:rejections,profileEvidence:{selected:selected.id,mainFile:shell.filename,owners:src,
        optional:!!rootEl.style.getPropertyValue("--res-cue-i")},
        // Test a same-document replacement of A's previously valid icon
        // independently from the cold picker reload path.
        async replaceOptionalWithMalformed(){
            const icon=new MemArchive();
            icon.addFile(VirtualFile.fromBytes(Uint8Array.of(1,2,3,4),"cue_i.pcx"));
            vfs.addArchive(icon,"fixture-malformed.mix",{layer:ResourceLayer.MapOverride,source:"map"});
            await res.refreshShellCss();
            const current=getComputedStyle(rootEl).getPropertyValue("--res-cue-i").trim();
            vfs.removeArchive("fixture-malformed.mix");
            await res.refreshShellCss();
            return {current,restored:!!getComputedStyle(rootEl).getPropertyValue("--res-cue-i").trim()};
        },
        // A separate same-document cache test; normal picker loads a fresh document.
        async dropLooseShell(){
            vfs.removeArchive(served?"expandmd95.mix":"mem.archive"); await res.refreshShellCss();
            return ["--res-cue-i","--res-dlg-bgn"].map(name => getComputedStyle(rootEl).getPropertyValue(name).trim());
        }});
}
boot().catch(e=>{document.body.dataset.error=String(e);console.error(e);});
