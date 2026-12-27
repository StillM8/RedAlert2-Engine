import {chromium} from "playwright";
import assert from "node:assert/strict";

const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-passenger-shoreline.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-gpu-sandbox"]});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):u.pathname==="/"?r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'}):r.abort();});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runPassengerShoreline==="function");
    const cases=[["extended-169",true],["none",true],["extended-169",false]] as const;
    for(const [edition,open] of cases){
        const a=await page.evaluate(([e,o])=>(window as any).runPassengerShoreline(e,o),[edition,open]);
        assert.deepEqual(errors,[]);
        const rider=a.initial.rider.id,walker=a.initial.walker.id;
        assert.equal(a.initial.rider.rendered,true);assert.equal(a.initial.rider.spawned,true);
        assert.deepEqual(a.boarded.cargo,[rider]);assert.equal(a.boarded.armed,open?1:0);
        assert.equal(a.boarded.rider.spawned,false);assert.equal(a.boarded.rider.limbo,true);
        const carried=a.rows.filter((r:any)=>r.tick>=a.boarded.tick&&r.tick<=a.dry.tick);
        assert.ok(carried.length>2);assert.ok(carried.every((r:any)=>r.cargo.includes(rider)&&r.armed===(open?1:0)&&r.rider.limbo&&!r.rider.spawned&&!r.rider.rendered));
        assert.equal(a.wet.carrier.zone,a.water);assert.equal(a.dry.carrier.zone,a.ground);
        assert.deepEqual(a.wet.carrier.tile,[25,22]);assert.deepEqual(a.dry.carrier.tile,[29,22]);
        assert.deepEqual(a.carriedCalls.map((c:any)=>[c.object,c.name]),[[walker,"ProbeEnter"],[walker,"ProbeLeave"]]);
        assert.equal(a.unloaded.rider.rendered,true);assert.equal(a.unloaded.rider.spawned,true);
        assert.equal(a.unloaded.rider.limbo,false);assert.equal(a.unloaded.rider.zone,a.ground);assert.deepEqual(a.unloaded.cargo,[]);
        assert.equal(a.riderWet.rider.zone,a.water);assert.equal(a.riderDry.rider.zone,a.ground);
        assert.deepEqual(a.calls.map((c:any)=>[c.object,c.name]),[[walker,"ProbeEnter"],[walker,"ProbeLeave"],[rider,"ProbeEnter"],[rider,"ProbeLeave"]]);
        assert.ok(a.calls.every((c:any)=>c.owner==="Blue"&&c.spawned&&!c.limbo&&c.volume===1&&c.loops===0));
        assert.deepEqual(a.events.map((e:any)=>e.event),["enter","leave"]);
        assert.equal(a.lifetimes.filter((r:any)=>r.id===rider).length,2);
        console.log("PASS",JSON.stringify({edition,open,initial:a.initial,boarded:a.boarded,wet:a.wet,dry:a.dry,unloaded:a.unloaded,riderWet:a.riderWet,riderDry:a.riderDry,carriedTicks:carried.length,cues:a.calls,events:a.events,lifetimes:a.lifetimes,hashes:a.rows.map((r:any)=>r.hash)}));
    }
    console.log("PASS Chromium",browser.version(),cases.length,"authored actual renderer/passenger shoreline symbolic cases; no page errors/external requests or actual audio");
}finally{await browser.close();}
