import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {RepairBibOptions,runRepairBib} from "../src/test/helpers/NpatchRepairBib";

const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-repair-bib.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
function check(r:ReturnType<typeof runRepairBib>,o:RepairBibOptions){
    const ordinary=!!o.ordinary,onBib=o.parkOnBib!==false;
    const isolated=!onBib||o.edition!=="none"&&!ordinary&&!o.area;
    assert(r.factory&&r.legal&&r.repairCursor);assert.equal(r.contained,!ordinary);
    assert.equal(r.spent,ordinary?160:260);assert.equal(r.before.onFactory,onBib);assert(r.before.onTarget);
    assert.deepEqual([r.before.targetHP,r.before.buildingHP],[50,150]);
    assert.deepEqual(r.changes.map(c=>[c.targetHP,c.buildingHP,c.onFactory,c.onTarget]),
        [[75,isolated?150:175,onBib,true],[100,isolated?150:200,onBib,true]]);
    assert.deepEqual(r.shots.map(s=>s.name),["MEND","MEND"]);
    assert.deepEqual(r.impacts,r.shots.map(s=>({wh:"MENDWH",at:[r.before.x,r.before.y],tick:s.tick})));
    assert.equal(r.after.credits,r.before.credits);assert.equal(r.hashes.length,90);
}
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runRepairBib==="function");
    const cases:RepairBibOptions[]=[{area:true}];
    for(const edition of ["extended-169","none"] as const)for(const options of [{},{force:true},{parkOnBib:false},{ordinary:true}])cases.push({edition,...options});
    for(const o of cases){
        const r=await page.evaluate(o=>(window as any).runRepairBib(o),o);
        check(r,o);console.log(JSON.stringify({case:o,before:r.before,changes:r.changes,after:r.after,shots:r.shots}));
    }
    const r=await page.evaluate(()=>(window as any).rebindRepairBib());
    assert(r.equal);check(r.first,{});assert.deepEqual(errors,[]);
    console.log("10 offline Chromium scenarios passed; 90 strict continuation ticks; no external requests, sockets or page errors.");
}finally{await browser.close();}
