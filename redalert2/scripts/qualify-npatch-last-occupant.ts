import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-last-occupant.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const significant=(s:any)=>s.assets.filter((a:any)=>a.significant).map((a:any)=>a.id);
const live=(s:any)=>{assert(!s.blueDefeated);assert(s.combatant);assert(!s.ended);assert(!s.amberDefeated);assert.deepEqual(s.defeats,[]);};
const garrisoned=(s:any)=>{
    live(s);assert(!s.soldier.spawned);assert(!s.soldier.dead);assert.equal(s.soldier.hp,100);
    assert.equal(s.shelter.owner,"Blue");assert(s.shelter.temporary);assert.deepEqual(s.shelter.occupants,[s.soldier.id]);
    const building=s.assets.find((a:any)=>a.id===s.shelter.id),infantry=s.assets.find((a:any)=>a.id===s.soldier.id);
    assert(!building.significant&&!building.keepAlive&&building.spawned);
    assert(infantry.significant&&!infantry.keepAlive&&!infantry.spawned&&infantry.limbo&&!infantry.inTransport);
};
const defeat=(s:any)=>{
    assert(s.blueDefeated&&s.ended&&!s.combatant&&!s.amberDefeated);assert.deepEqual(s.assets,[]);
    assert.deepEqual(s.defeats,[{owner:"Blue",tick:s.tick-1}]);assert(s.soldier.dead);
};
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runLastOccupant==="function");
    for(const edition of ["extended-169","none"] as const)for(const options of [{shortGame:false,anchor:false},{shortGame:false,anchor:true},{shortGame:true,anchor:true}]){
        const opts={edition,...options},r=await page.evaluate(o=>(window as any).runLastOccupant(o),opts),id=r.before.soldier.id;
        live(r.initial);live(r.before);assert.equal(r.before.shortGame,options.shortGame);
        assert(r.initial.assets.some((a:any)=>a.id===r.initial.startVehicle));assert(!r.before.assets.some((a:any)=>a.id===r.before.startVehicle));
        assert.equal(r.before.destructions.length,1);assert.equal(r.before.destructions[0].id,r.before.startVehicle);assert.equal(r.before.destructions[0].by,"Amber");
        assert.deepEqual(significant(r.before),options.anchor?[r.before.base,id]:[id]);assert(r.before.soldier.spawned);
        assert.equal(r.before.shelter.owner,r.before.shelter.neutral);garrisoned(r.entered);garrisoned(r.held);
        assert.equal(r.held.tick-r.entered.tick,120);assert.deepEqual(r.held.destructions,r.before.destructions);
        assert.deepEqual(significant(r.held),options.anchor?[r.before.base,id]:[id]);
        if(!options.anchor)assert.deepEqual(r.held.assets.filter((a:any)=>a.significant&&a.spawned),[]);
        if(options.anchor){
            assert.deepEqual(r.held.assets.filter((a:any)=>a.keepAlive).map((a:any)=>a.id),[r.before.base]);
            assert.deepEqual(r.after.sales,[{id:r.before.base,tick:r.held.tick,credits:r.held.credits+50}]);assert.equal(r.after.credits-r.held.credits,50);
        }else assert.deepEqual(r.after.sales,[]);
        if(options.shortGame){
            defeat(r.after);assert(r.after.defeats[0].tick>r.after.sales[0].tick);
            assert.equal(r.after.destructions[1].id,id);assert.equal(r.after.destructions[1].by,null);
            assert.equal(r.left,null);assert.equal(r.reentered,null);
        }else{
            const sold=r.afterSale,left=r.left,reentered=r.reentered;
            garrisoned(sold);assert.deepEqual(significant(sold),[id]);assert.deepEqual(sold.assets.filter((a:any)=>a.significant&&a.spawned),[]);
            live(left);assert(left.soldier.spawned);assert.equal(left.soldier.id,id);assert.equal(left.soldier.hp,100);
            assert.deepEqual(left.shelter.occupants,[]);assert.equal(left.shelter.owner,left.shelter.neutral);assert.deepEqual(left.assets.map((a:any)=>a.id),[id]);
            garrisoned(reentered);assert.deepEqual(significant(reentered),[id]);assert.deepEqual(reentered.destructions,r.before.destructions);
            defeat(r.after);assert.equal(r.after.destructions.length,2);assert.equal(r.after.destructions[1].id,id);assert.equal(r.after.destructions[1].by,"Amber");
            assert(r.after.defeats[0].tick>=r.after.destructions[1].tick);
        }
        console.log(JSON.stringify({opts,...r}));
    }
    const r=await page.evaluate(()=>(window as any).rebindLastOccupant());
    garrisoned(r.before);assert.deepEqual(significant(r.before),[r.before.soldier.id]);assert.deepEqual(r.before.assets.filter((a:any)=>a.significant&&a.spawned),[]);
    defeat(r.after);assert.equal(r.after.destructions[1].id,r.before.soldier.id);assert.equal(r.after.destructions[1].by,"Amber");
    assert(r.after.defeats[0].tick>=r.after.destructions[1].tick);assert.equal(r.compared,r.after.tick-r.before.tick);assert(r.compared>100);assert(r.equal);
    console.log(JSON.stringify({rebind:r}));assert.deepEqual(errors,[]);
    console.log("7 offline Chromium authored last-garrison-occupant scenarios passed, including "+r.compared+" strict continuation hashes; no page errors, sockets or external requests");
}finally{await browser.close();}
