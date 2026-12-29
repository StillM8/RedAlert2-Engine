import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {basename} from "node:path";
import {chromium} from "playwright";

const origin="http://127.0.0.1:4000",documentPath="/ares-simple-deploy-dir";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-simple-deploy-dir.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const assets=new Map<string,{body:Buffer;mime:string}>();
const artifactRows: Array<{path:string;bytes:number;sha256:string}>=[];
let js:string|undefined,css:string|undefined;
for(const output of built.outputs){
    const name=basename(output.path),path="/"+name;
    assert.match(name,/^[A-Za-z0-9_.-]+$/);assert.ok(!assets.has(path));
    const body=Buffer.from(new Uint8Array(await output.arrayBuffer()));
    assert.ok(body.length>0);
    if(name.endsWith(".js")){assert.equal(js,undefined);js=path;}
    else if(name.endsWith(".css")){assert.equal(css,undefined);css=path;}
    else throw Error("Unclassified authored browser output: "+name);
    assets.set(path,{body,mime:name.endsWith(".css")?"text/css":"text/javascript"});
    artifactRows.push({path,bytes:body.length,sha256:createHash("sha256").update(body).digest("hex")});
}
assert.ok(js);assert.equal(assets.size,css?2:1);console.log("ARTIFACTS",JSON.stringify(artifactRows));
const html='<!doctype html><title>Authored Ares deploy direction</title>'+
    (css?'<link rel="stylesheet" href="'+css+'">':'')+'<script type="module" src="'+js+'"></script>';
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio"]});
try{
    const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],requests:string[]=[];
    await ctx.route("**/*",r=>{
        const req=r.request(),u=new URL(req.url());
        if(req.method()==="GET"&&u.origin===origin&&!u.search&&!u.hash){
            if(u.pathname===documentPath){requests.push(u.pathname);return r.fulfill({contentType:"text/html",body:html});}
            const asset=assets.get(u.pathname);
            if(asset){requests.push(u.pathname);return r.fulfill({contentType:asset.mime,body:asset.body});}
        }
        errors.push(req.method()+" "+u.toString());return r.abort();
    });
    await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    page.setDefaultTimeout(120000);await page.goto(origin+documentPath);await page.waitForFunction(()=>typeof(window as any).runAresSimpleDeployDirCase==="function");
    if(css)assert.ok(await page.evaluate(path=>Array.from(document.styleSheets).some(s=>s.href===location.origin+path),css));
    const modes=["omitted","direction-no-animation","direction-empty-animation","direction-animation","direction-land-control",
        "phobos-selected","npatch-selected","direction-convert-control","checkpoint-missing","checkpoint-empty"] as const;
    for(const mode of modes){
        const r=await page.evaluate(m=>(window as any).runAresSimpleDeployDirCase(m),mode);
        console.log("OBS",mode,JSON.stringify(r));
        if(mode==="direction-convert-control"){
            assert.deepEqual(r.denials,[]);assert.equal(r.events.length,1);
            assert.equal(r.events[0].id,r.before.id);assert.equal(r.events[0].type,"deploy");assert.equal(r.events[0].direction,0);
            assert.equal(r.before.direction,270);assert.equal(r.formerDisposed,true);assert.notEqual(r.after.id,r.before.id);
            assert.deepEqual(r.after,{id:r.after.id,name:"TURNALT",direction:0,owner:r.before.owner,
                tile:r.before.tile,hp:r.before.hp,purchaseValue:r.before.purchaseValue});
        }else if(mode==="checkpoint-missing"||mode==="checkpoint-empty"){
            assert.deepEqual([r.before.deployed,r.deployed.deployed,r.displaced.deployed,r.after.deployed],[false,true,false,false]);
            assert.deepEqual([r.before.direction,r.deployed.direction,r.displaced.direction,r.after.direction],[270,270,270,270]);
            assert.deepEqual([r.deployed.id,r.displaced.id,r.after.id],[r.before.id,r.before.id,r.before.id]);
            assert.deepEqual(r.events.map((e:any)=>[e.type,e.direction]),[["deploy",270],["undeploy",270]]);
            assert.deepEqual(r.restoredEvents,[r.events[1]]);
            assert.equal(r.exactWholeSnapshots,true);assert.equal(r.strictRestoreCalls,3);assert.equal(r.settledComparisons,20);
        }else{
            const {before,deployed,undeployed,events,denials}=r;
            assert.deepEqual(denials,[]);assert.equal(before.direction,270);
            assert.deepEqual([before.deployed,deployed.deployed,undeployed.deployed],[false,true,false]);
            for(const key of ["id","tile","owner","health"])assert.deepEqual([deployed[key],undeployed[key]],[before[key],before[key]]);
            assert.deepEqual([deployed.spawned,undeployed.spawned],[true,true]);
            assert.deepEqual(events.map((e:any)=>[e.id,e.type]),[[before.id,"deploy"],[before.id,"undeploy"]]);
            assert.ok(events[1].tick>events[0].tick);
            const expected=["direction-animation","direction-land-control","phobos-selected","npatch-selected"].includes(mode)?0:270;
            assert.deepEqual([events[0].facing,deployed.direction,events[1].facing,undeployed.direction],[expected,expected,expected,expected]);
        }
    }
    assert.deepEqual(errors,[]);assert.deepEqual([...requests].sort(),[documentPath,...assets.keys()].sort());
    console.log("REQUESTS",JSON.stringify(requests));
    console.log("PASS Chromium",browser.version(),"10 authored Ares deploy direction worlds, 2 strict detached checkpoints, no unexpected network or page errors");
}finally{await browser.close();}
