// Asset-free browser regression for a served installed mod's path-qualified
// map catalog. Only synthetic bytes and loopback servers are used.
import { chromium } from "@playwright/test";
import { mkdtemp, mkdir, writeFile, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { startRetailSource } from "./playtest-retail-source";

const root = await mkdtemp(join(tmpdir(),"ra2-mo-map-browser-"));
const modules = Bun.file(join(import.meta.dir,"qualify-mo-map-source-browser.ts"));
try {
    // Tiny independent authored fixtures; not game archives.
    const archives = ["language.mix","multi.mix","ra2.mix","langmd.mix","multimd.mix","ra2md.mix",
        "expandmo94.mix","expandmo95.mix","expandmo96.mix","expandmo97.mix","expandmo99.mix"];
    for(const name of archives) await writeFile(join(root,name),"synthetic");
    await mkdir(join(root,"INI"));
    await writeFile(join(root,"INI","BattleClient.ini"),"[Battles]\n");
    await writeFile(join(root,"INI","MentalOmegaMaps.ini"),String.raw`
[MultiMaps]
0=MapsMO\Standard\Twin Arena
1=MapsMO\Special\Twin Arena
2=MapsMO\Missing\Twin Arena
[MapsMO\Standard\Twin Arena]
Description=Standard twin
MaxPlayers=2
GameMode=standard
[MapsMO\Special\Twin Arena]
Description=Special twin
MaxPlayers=2
GameMode=standard
[MapsMO\Missing\Twin Arena]
Description=Unavailable twin
MaxPlayers=2
GameMode=standard
`);
    await writeFile(join(root,"version"),"[DTA]\nVersion=3.3.6\n");
    for(const dir of ["Standard","Special"]) {
        await mkdir(join(root,"MapsMO",dir),{recursive:true});
        await writeFile(join(root,"MapsMO",dir,"Twin Arena.map"),"[Basic]\nName="+dir+" twin\n[Waypoints]\n0=100\n1=200\n");
    }
    const bundle=await Bun.build({entrypoints:[modules.name],target:"browser"});
    if(!bundle.success)throw new Error(bundle.logs.map(l=>l.message).join("; "));
    const script=await bundle.outputs[0].text();
    const app=Bun.serve({hostname:"127.0.0.1",port:0,fetch(req){
        return new URL(req.url).pathname==="/probe.js"?
            new Response(script,{headers:{"Content-Type":"text/javascript"}}):
            new Response('<!doctype html><script type="module" src="/probe.js"></script>',{headers:{"Content-Type":"text/html"}});
    }});
    const source=await startRetailSource(root,app.url.origin,"mo-3.3.6",{moSkirmish:true});
    const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYTEST_CHROME??process.env.RA2_CHROMIUM??undefined,args:["--no-sandbox"]});
    try {
        const page=await browser.newPage();
        const errors:string[]=[];const requests:string[]=[];
        page.on("pageerror",e=>errors.push(e.message));
        await page.route("**/*",async route=>{
            const u=new URL(route.request().url());requests.push(u.origin);
            if(u.origin!==app.url.origin&&u.origin!==new URL(source.url).origin) return route.abort();
            return route.continue();
        });
        await page.goto(app.url.href);
        await page.waitForFunction(()=>typeof (window as any).runMoMapProbe==="function");
        const result=await page.evaluate(url=>(window as any).runMoMapProbe(url),source.url);
        if(errors.length || requests.some(u=>u!==app.url.origin && u!==new URL(source.url).origin))
            throw new Error("Unexpected browser error or network origin");
        console.log("PASS: Chromium real HTTP directory/VFS and authored map catalog:",JSON.stringify(result));
    } finally {await browser.close();await source.close();app.stop(true);}
} finally {await rm(root,{recursive:true,force:true});}
