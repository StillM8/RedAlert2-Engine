import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {OrganicRepairOptions} from "../src/test/helpers/NpatchOrganicRepair";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-organic-repair.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const check=(r:any,restricted:boolean,ordinary:boolean,mode:number,aresMode=false)=>{
    assert.deepEqual(r.initial.hp,{organic:50,forceOrganic:50,normal:50});assert.deepEqual(r.booked.hp,r.initial.hp);
    assert.equal(r.initial.credits-r.booked.credits,ordinary?160:260);assert.equal(r.booked.hostValue,160);
    assert.deepEqual(r.produced.map((p:any)=>({id:p.id,name:p.name,value:p.value})),ordinary?
        [{id:r.booked.host,name:"MENDER",value:160}]:
        [{id:r.booked.host,name:"FIELDVAN",value:160},{id:r.booked.passenger,name:"RIDER",value:100}]);
    assert.equal(r.defaultMode.weapon,ordinary?"MEND":"STANDARD");assert.equal(r.defaultMode.slot,0);
    assert.equal(r.booked.weapon,"MEND");assert.equal(r.booked.gunner,!ordinary);assert.equal(r.booked.aresIfv,aresMode);
    assert.equal(r.booked.slot,ordinary?0:mode);assert.equal(r.booked.mode,ordinary?null:mode);
    assert.equal(r.booked.engineer,!ordinary);assert.equal(r.booked.contained,!ordinary);assert.equal(r.booked.passengerSpawned,ordinary?null:false);
    assert.equal(r.booked.passengerValue,ordinary?null:100);if(!ordinary)assert.equal(r.booked.turret,mode);
    for(const a of [r.organic,r.forced]){
        assert(a.organic);assert.equal(a.selected,restricted?null:"MEND");assert.equal(a.valid,!restricted);assert.equal(a.repairCursor,!restricted);
        assert.equal(a.creditsDelta,0);assert.equal(a.shots.length,restricted?0:2);assert(a.shots.every((s:any)=>s.name==="MEND"));
        assert.deepEqual(a.impacts,a.shots.map((s:any)=>({wh:"MENDWH",at:a.at,tick:s.tick})));
    }
    assert(!r.organic.force&&r.forced.force);assert.deepEqual(r.organic.before,r.initial.hp);
    const organic=restricted?50:100;
    assert.deepEqual(r.organic.after,{organic,forceOrganic:50,normal:50});assert.deepEqual(r.forced.before,r.organic.after);
    assert.deepEqual(r.forced.after,{organic,forceOrganic:organic,normal:50});assert(!r.normal.organic);assert.equal(r.normal.selected,"MEND");
    assert(r.normal.valid&&r.normal.repairCursor);assert.deepEqual(r.normal.before,r.forced.after);
    assert.deepEqual(r.normal.after,{organic,forceOrganic:organic,normal:100});assert.equal(r.normal.creditsDelta,0);
    assert.equal(r.normal.shots.length,2);assert(r.normal.shots.every((s:any)=>s.name==="MEND"));
    assert.deepEqual(r.normal.impacts,r.normal.shots.map((s:any)=>({wh:"MENDWH",at:r.normal.at,tick:s.tick})));
    if(ordinary||aresMode){assert.equal(r.unloaded,null);assert.equal(r.standardAttack,null);}
    else{
        assert.deepEqual(r.unloaded,{weapon:"STANDARD",mode:0,slot:0,turret:0,passengerSpawned:true,passenger:r.booked.passenger,passengers:[]});
        assert.equal(r.standardAttack.selected,"STANDARD");assert.equal(r.standardAttack.before,100);assert(r.standardAttack.after<100);
        assert(r.standardAttack.shots.length>0&&r.standardAttack.shots.every((s:any)=>s.name==="STANDARD"));
    }
};
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runOrganicRepair==="function");
    for(const edition of ["extended-169","none"] as const)for(const options of [{ordinary:false,mode:1,aresMode:false},{ordinary:false,mode:2,aresMode:false},{ordinary:false,mode:2,aresMode:true},{ordinary:true,mode:1,aresMode:false}]){
        const opts:OrganicRepairOptions={edition,...options},r=await page.evaluate(o=>(window as any).runOrganicRepair(o),opts);
        check(r,edition==="extended-169"&&!options.ordinary,options.ordinary,options.mode,options.aresMode);
        console.log(JSON.stringify({opts,...r}));
    }
    const r=await page.evaluate(()=>(window as any).rebindOrganicRepair());
    check(r.first,true,false,2);assert(r.equal);assert(r.compared>300);
    console.log(JSON.stringify({rebind:r}));assert.deepEqual(errors,[]);
    console.log("9 offline Chromium authored organic IFV repair scenarios passed, including "+r.compared+" strict continuation hashes; no page errors, sockets or external requests");
}finally{await browser.close();}
