import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-spawn-select.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runSpawnSelection==="function");
    for(const [edition,flag,allowed] of [["extended-169",true,false],["none",true,true],["extended-169",false,false],["none",false,false]] as const) {
        const r=await page.evaluate(([e,f])=>(window as any).runSpawnSelection(e,f),[edition,flag]);
        assert(r.airborne);assert.equal(r.parentId,r.carrierId);assert.equal(r.independentLinked,false);assert.equal(r.childFlag,flag);
        assert.equal(r.pilotAccepted,true);assert.equal(r.childAccepted,allowed);assert.deepEqual(r.clicked,allowed?["TESTFLYER"]:["PILOT"]);
        assert.deepEqual(r.boxed,{accepted:allowed,names:allowed?["TESTFLYER"]:["PILOT"],overlayClosed:true});
        for(const pick of [r.toggled,r.typeFirst,r.typeAll,r.decoded])assert.deepEqual(pick,allowed?["PILOT","TESTFLYER"]:["PILOT"]);
        assert.deepEqual(r.recalled,allowed?["PILOT","TESTFLYER","VAN"]:["PILOT","VAN"]);
        assert(r.combat.includes("PILOT"));assert.equal(r.combat.includes("TESTFLYER"),allowed);
        assert.equal(r.childEvents>0,allowed);assert(r.pilotEvents>0);
        assert(r.killed);assert.deepEqual(r.shots,["VAN","TESTFLYER"]);assert.equal(r.killActor,"TESTFLYER");
        console.log(JSON.stringify({edition,flag,...r}));
    }
    assert.deepEqual(errors,[]);console.log("4 offline Chromium sortie/selection matches passed; no page errors, sockets or external requests");
} finally {await browser.close();}
