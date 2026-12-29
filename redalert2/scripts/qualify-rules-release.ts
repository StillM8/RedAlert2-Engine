// Local opt-in for a separately obtained, inspected rules-only mod. No downloads,
// native mod execution, real network peers or distribution of either source file.
import { chromium, type Page } from "playwright";
import { constants } from "node:fs";
import { open } from "node:fs/promises";
import { createHash } from "node:crypto";
import { basename } from "node:path";
import assert from "node:assert/strict";
import { MixFile } from "../src/data/MixFile";
import { VirtualFile } from "../src/data/vfs/VirtualFile";

interface RulesCase {
    title: string; filename: string; size: number; sha256: string;
    member: string; memberSize: number; memberSha256: string;
    profile: "yr" | "ra2"; baseContainerMember: string;
    country: string; vehicle: string; expectedCountrySide: string;
    expectedUndefinedBaseUnits: string[]; expectedTarget: {defined:boolean;registered:boolean};
    expectedVehicle: { strength: number; cost: number; image: string; deploy: string; owners: string[] };
}
const [caseFile, packageFile, ownedBaseMix] = process.argv.slice(2);
if (!caseFile || !packageFile || !ownedBaseMix) throw Error("Usage: bun scripts/qualify-rules-release.ts <reviewed-case.json> <local-mod-archive> <owned-base.mix>");
async function bounded(path: string, limit: number) {
    const f = await open(path, constants.O_RDONLY | (constants.O_NOFOLLOW ?? 0) | (constants.O_NONBLOCK ?? 0));
    try {
        const st = await f.stat();
        assert.ok(st.isFile() && st.size > 0 && st.size <= limit, "Invalid input size/type");
        const bytes = await f.readFile(); assert.equal(bytes.length, st.size); return bytes;
    } finally { await f.close(); }
}
const c = JSON.parse((await bounded(caseFile, 16384)).toString()) as RulesCase;
assert.ok(c.profile === "ra2" || c.profile === "yr");
for (const n of [c.filename, c.member, c.baseContainerMember]) assert.match(n, /^[\w .-]+$/);
assert.match(c.member, /^rules(md)?\.ini$/i);
assert.match(c.baseContainerMember, /^[\w-]+\.mix$/i);
assert.match(c.filename, /\.(rar|zip|7z)$/i);
assert.ok(c.size > 0 && c.size <= 4 * 1024 * 1024 && c.memberSize > 0 && c.memberSize <= 4 * 1024 * 1024);
assert.equal(basename(packageFile), c.filename);
for (const digest of [c.sha256,c.memberSha256]) assert.match(digest,/^[0-9a-f]{64}$/);
const archive = await bounded(packageFile, c.size);
const hash = (b: Uint8Array) => createHash("sha256").update(b).digest("hex");
assert.equal(archive.length,c.size); assert.equal(hash(archive), c.sha256, "Not the reviewed archive");
async function ownedRules() {
    const outer = new MixFile(VirtualFile.fromBytes(await bounded(ownedBaseMix, 384*1024*1024),basename(ownedBaseMix)).stream,{strictIndex:true});
    const inner = new MixFile(outer.openFile(c.baseContainerMember).stream,{strictIndex:true});
    const bytes = inner.openFile(c.member).getBytes();
    assert.ok(bytes.length > 0 && bytes.length <= 4 * 1024 * 1024);
    const art = inner.openFile(c.profile==="yr" ? "artmd.ini" : "art.ini").getBytes();
    assert.ok(art.length>0 && art.length<=4*1024*1024);
    return {rules:Buffer.from(bytes),art:Buffer.from(art)}; // Copy only selected tables, not the containing MIX.
}
const {rules:base,art:stockArt} = await ownedRules(), baseHash = hash(base);
assert.notEqual(baseHash,c.memberSha256);
const u = new URL(process.env.RA2_PLAYTEST_URL || "https://127.0.0.1:4000");
if (!["http:","https:"].includes(u.protocol) || !["localhost","127.0.0.1","[::1]"].includes(u.hostname) || u.username || u.password) throw Error("Only an explicitly local Vite origin can be used");
const origin = u.origin;
const browser = await chromium.launch({executablePath:process.env.RA2_CHROMIUM || undefined,headless:true});
try {
    const ctx = await browser.newContext({ignoreHTTPSErrors:true,serviceWorkers:"block"});
    // Nothing from a downloaded archive is served as script. Vite serves only the engine.
    await ctx.route("**/*",route=>{
        const url=new URL(route.request().url());
        if (url.origin!==origin) return route.abort();
        if (url.pathname==="/__rules_release") return route.fulfill({contentType:"text/html",body:"<!doctype html><main></main>"});
        return route.continue();
    });
    const page=await ctx.newPage();page.setDefaultTimeout(90000);
    const setupPage=async (p:Page)=>p.evaluate(async()=>{
        const load=(s:string)=>import(s);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>(t:unknown)=>t});
        await load("/src/setupThreeGlobal.ts");
    });
    await page.goto(origin+"/__rules_release"); await setupPage(page);
    await page.evaluate(async({filename,b64})=>{
        const load=(s:string)=>import(s);
        const [{ModSelScreen},{ModManager},{RealFileSystemDir}]=await Promise.all([
            load("/src/gui/screen/mainMenu/modSel/ModSelScreen.ts"),load("/src/gui/screen/mainMenu/modSel/ModManager.ts"),load("/src/data/vfs/RealFileSystemDir.ts")]);
        const opfs=await navigator.storage.getDirectory();
        const fs=new RealFileSystemDir(await opfs.getDirectoryHandle("mods",{create:true}));
        const file=new File([Uint8Array.from(atob(b64),c=>c.charCodeAt(0))],filename);
        // Replace only the OS file picker and the fixture's generic sidebar/message host.
        // Production ModSelScreen, platform content provider/importer, 7-Zip, OPFS and ContentRegistry remain unmodified.
        const picker={showOpenFilePicker:async()=>{document.body.dataset.picked="yes";return [{name:filename,getFile:async()=>file}];}}; Object.defineProperty(window,"showOpenFilePicker",{configurable:true,value:picker.showOpenFilePicker});
        const strings={get:(s:string)=>s};
        const msg={show(s:string){document.body.dataset.progress=s;},destroy(){},updateText(s:string){document.body.dataset.progress=s;},alert:async(s:string)=>{throw Error(s);},
            confirm:async(s:string)=>{if(s!=="GUI:ImportModUnsupportedWarn")throw Error(s);
                document.body.dataset.confirmed="yes";return true;}};
        const errors={handle:(e:unknown)=>{document.body.dataset.error=String(e);}};
        const manager=new ModManager(window.location,fs,{});
        const screen=new ModSelScreen({},strings,{},errors,msg,manager,"",undefined,{},picker,{captureException(e:unknown){document.body.dataset.exception=String(e);}});
        screen.setController({setSidebarButtons(bs:{label:string;disabled?:boolean;onClick:()=>Promise<void>}[]){
            document.querySelector("main")!.replaceChildren(...bs.map(b=>{
                const n=document.createElement("button");n.textContent=b.label;n.disabled=!!b.disabled;
                n.onclick=async()=>{try{await b.onClick();}catch(e){document.body.dataset.error=String(e);}finally{document.body.dataset.done="true";}};return n;
            }));
        }});screen.updateSidebarButtons();
    },{filename:c.filename,b64:archive.toString("base64")});
    await page.getByRole("button",{name:"GUI:ImportMod",exact:true}).click();
    await page.waitForFunction(()=>document.body.dataset.done||document.body.dataset.error,null,{timeout:90000});
    console.log("menu import",await page.evaluate(()=>({...document.body.dataset})));
    assert.equal(await page.locator("body").getAttribute("data-error"),null);
    assert.equal(await page.locator("body").getAttribute("data-picked"),"yes");
    // Rebuild both the VFS and parsed runtime on every new page. Base is read from the owner's local
    // archive rather than a fabricated vanilla sentinel; only its chosen INI is passed to the browser.
    const evidence=[];
    for (const selected of [false,true,false]) {
        await page.reload();await setupPage(page);
        evidence.push(await page.evaluate(async({c,selected,base64,art64})=>{
            const load=(s:string)=>import(s);
            const [{ContentRegistry},{RealFileSystem},{VirtualFileSystem},{MemArchive},{VirtualFile},{ResourceLayer},{IniSourceLoader},{Rules},{ObjectType}]=await Promise.all([
                load("/src/content/ContentRegistry.ts"),load("/src/data/vfs/RealFileSystem.ts"),load("/src/data/vfs/VirtualFileSystem.ts"),load("/src/data/vfs/MemArchive.ts"),load("/src/data/vfs/VirtualFile.ts"),load("/src/data/vfs/ResourceLayer.ts"),load("/src/engine/IniSourceLoader.ts"),load("/src/game/rules/Rules.ts"),load("/src/engine/type/ObjectType.ts")]);
            const mods=(await new ContentRegistry().listLibrary()).filter((e:any)=>e.kind==="mod");
            if(mods.length!==1||mods[0].profileId!==c.profile||mods[0].status!=="needs-base")throw Error("Did not retain the one manifest-less package and its true base requirement");
            const root=await navigator.storage.getDirectory(),rfs=new RealFileSystem();
            if(selected)rfs.addDirectoryHandle(await(await root.getDirectoryHandle("mods")).getDirectoryHandle(mods[0].modId));
            const vfs=new VirtualFileSystem(rfs,console),stock=new MemArchive();
            stock.addFile(VirtualFile.fromBytes(Uint8Array.from(atob(base64),s=>s.charCodeAt(0)),c.member));
            vfs.addArchive(stock,c.baseContainerMember,{source:"game",layer:ResourceLayer.BaseGame});
            await vfs.loadStandaloneFiles();
            const data=vfs.openFile(c.member).getBytes(),digest=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",data)),v=>v.toString(16).padStart(2,"0")).join("");
            const effective=new IniSourceLoader(vfs).loadEffectiveIni(c.member);
            if(!effective||effective.graph.diagnostics.length)throw Error("Missing effective rules or includes");
            const { IniFile }=await load("/src/data/IniFile.ts");
            const { exerciseRulesRelease }=await load("/scripts/rulesReleaseScenario.ts");
            const { observeReleaseDeploy }=await load("/scripts/rulesReleaseDeploy.ts");
            let deployment;
            const movement=exerciseRulesRelease(effective.ini,new IniFile(atob(art64)),selected?c.country:"Americans",selected?c.vehicle:"AMCV",undefined,
                (ctx:any)=>{deployment=observeReleaseDeploy(ctx);});
            const r=new Rules(effective.ini),hasVehicle=r.hasObject(c.vehicle,ObjectType.Vehicle);
            const vehicle=hasVehicle?r.getObject(c.vehicle,ObjectType.Vehicle):null,country=r.getMultiplayerCountries().find((x:any)=>x.id===c.country);
            return {id:mods[0].modId,profile:mods[0].profileId,selected,bytes:data.length,digest,winner:vfs.explain(c.member).winner?.source,
                movement,deployment,baseUnitDiagnostics:r.baseUnitDiagnostics,countrySide:country?.sideId??null,vehicle:vehicle?{strength:vehicle.strength,cost:vehicle.cost,image:vehicle.imageName,deploy:vehicle.deploysInto,owners:vehicle.owner}:null,
                targetDefined:vehicle?!!effective.ini.getSection(vehicle.deploysInto):null,targetRegistered:vehicle?r.hasObject(vehicle.deploysInto,ObjectType.Building):null};
        },{c,selected,base64:base.toString("base64"),art64:stockArt.toString("base64")}));
    }
    const [a,b,d]=evidence;
    assert.deepEqual(a,d,"Removing the overlay did not restore stock");
    assert.equal(a.digest,baseHash);assert.equal(a.winner,"game");assert.equal(a.vehicle,null);assert.equal(a.countrySide,null);
    assert.equal(b.digest,c.memberSha256);assert.equal(b.bytes,c.memberSize);assert.equal(b.winner,"mod");
    assert.equal(b.movement.vehicle,c.vehicle);assert.ok(b.movement.tick>1);
    assert.deepEqual(b.baseUnitDiagnostics.map((d:any)=>[d.code,d.id]), c.expectedUndefinedBaseUnits.map(s=>["UNDEFINED_BASE_UNIT",s]));
    assert.deepEqual({defined:b.targetDefined, registered:b.targetRegistered},c.expectedTarget);
    assert.equal(b.countrySide,c.expectedCountrySide);assert.deepEqual(b.vehicle,c.expectedVehicle);
    assert.equal(a.deployment.registered,true);assert.deepEqual(a.deployment.morphs,[a.deployment.target]);
    assert.equal(b.deployment.registered,c.expectedTarget.registered);
    if(!c.expectedTarget.registered) {
        assert.deepEqual(b.deployment.denials,[{source:c.vehicle,target:c.expectedVehicle.deploy,code:"UNRESOLVED_DEPLOY_TARGET"}]);
        assert.equal(b.deployment.unchanged,true);assert.equal(b.deployment.subsequentMove,true);
    }
    console.log(JSON.stringify({title:c.title,archive:c.sha256,controls:evidence},null,2));
    console.log("PASS: actual menu import, cold selection, named vehicle movement and player Deploy orders on an authored map; not graphical or native parity.");
} finally {await browser.close();}
