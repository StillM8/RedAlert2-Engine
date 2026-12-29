import { chromium } from "playwright";
import assert from "node:assert/strict";

// Authored gameplay in a bundled Chromium page isolated from simultaneous
// repo/dev-server changes; every simulation uses ordinary player action queues.
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-legacy-emp.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{
        const url=new URL(r.request().url());
        if(url.origin!==origin){errors.push("external");return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});
    });
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);
    await page.waitForFunction(()=>typeof(window as any).mountEmp==="function");
    const read=()=>page.evaluate(()=>(window as any).readEmp());
    const click=(name:string)=>page.getByRole("button",{name,exact:true}).click();
    const begin=async(args:readonly any[])=>{
        const before=await page.evaluate(a=>(window as any).mountEmp(a),args);
        assert.equal(before.target.hp,200);assert.equal(before.target.remaining,0);
        await click("Pulse target");
        const after=await read();
        assert.deepEqual(after.shots.map((s:any)=>s.weapon),["TestPulse"]);
        return {before,after};
    };
    const active=await begin(["extended-169","vehicle"]);
    assert.equal(active.after.target.hp,200);
    assert.equal(active.after.effects[0].frames,60);
    assert.equal(active.after.target.moveDisabled,true);
    assert.equal(active.after.target.attackDisabled,true);
    await click("Attempt reply");
    assert.equal((await read()).shooterHealth,200);
    await click("Attempt move");
    assert.deepEqual((await read()).target.tile,active.before.target.tile);
    await click("Wait for recovery");
    const recovered=await read();
    assert.equal(recovered.target.remaining,0);
    assert.equal(recovered.target.attackDisabled,false);
    assert.equal(recovered.target.moveDisabled,false);
    await click("Reply after recovery");
    assert.equal((await read()).shooterHealth,193);
    await click("Move after recovery");
    const moved=await read();
    assert.notDeepEqual(moved.target.tile,active.before.target.tile);
    console.log("PASS pulse/recovery",JSON.stringify({effects:recovered.effects,before:active.before.target.tile,after:moved.target.tile,HP:moved.shooterHealth}));
    const cases=[
        [["extended-169","vehicle","EMPHardened=yes"],200,0],
        [["extended-169","vehicle","Organic=yes"],200,0],
        [["extended-169","infantry","Organic=no"],200,60],
        [["extended-169","infantry","Cyborg=yes\nEMPHardened=yes"],200,0],
        [["extended-169","building","Powered=no\nPower=-10"],200,60],
        [["extended-169","building","Powered=yes\nPower=10"],200,0],
        [["none","vehicle","EMPHardened=yes"],140,0],
        [["extended-169","vehicle","",false,100,false,25],140,25],
    ] as const;
    for(const [args,hp,duration] of cases){
        const {after}=await begin(args);
        assert.equal(after.target.hp,hp);
        assert.equal(after.effects[0]?.frames??0,duration);
        console.log("PASS class/edition control",JSON.stringify({args,hp,duration}));
    }
    const area=await begin(["extended-169","vehicle","",true,50]);
    assert.equal(area.after.target.hp,200);assert.equal(area.after.witness.hp,200);
    assert.equal(area.after.effects.find((e:any)=>e.object==="target").frames,30);
    assert.equal(area.after.effects.find((e:any)=>e.object==="witness").frames,22);
    console.log("PASS duration falloff",JSON.stringify(area.after.effects));
    for(const hardened of [false,true]){
        const {before,after}=await begin(["extended-169","aircraft",hardened?"EMPHardened=yes":"",false,100,true,0,true]);
        assert.equal(before.target.zone,1);assert.equal(before.target.elevation,400);
        assert.equal(after.target.hp,200);
        assert.equal(after.target.crashing,!hardened);
        await click("Advance flight");
        const later=await read();
        assert.equal(later.target.destroyed,!hardened);
        assert.deepEqual(later.crashEvents.map((e:any)=>e.type),hardened?[]:["crash","destroy"]);
        console.log("PASS airborne pulse",JSON.stringify({hardened,crashes:later.crashEvents}));
    }
    await page.evaluate(()=>(window as any).shutdownEmp());
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"12 authored legacy pulse cases; zero external requests or page errors.");
} finally {await browser.close();}
