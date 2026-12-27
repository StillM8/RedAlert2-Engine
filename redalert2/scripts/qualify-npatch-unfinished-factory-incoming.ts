import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {UnfinishedFactoryOptions} from "../src/test/helpers/NpatchUnfinishedFactoryIncoming";
import {OrderType} from "../src/game/order/OrderType";
import {BuildStatus} from "../src/game/gameobject/Building";
import {QueueStatus} from "../src/game/player/production/ProductionQueue";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-unfinished-factory-incoming.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runUnfinishedFactory==="function");
    for(const edition of ["extended-169","none"] as const)for(const kind of ["unfinished-primary","ready-primary","sole-unfinished","select-after-ready","routed-only"] as const){
        const opts:UnfinishedFactoryOptions={edition,kind},r=await page.evaluate(o=>(window as any).runUnfinishedFactory(o),opts);
        const sole=kind==="sole-unfinished",late=kind==="select-after-ready",routed=kind==="routed-only",select=kind==="unfinished-primary"||late;
        const old=r.initial.old,fresh=r.placed.fresh,birth=r.delivered.paidBirths[0],ready=r.settled.statuses.find((s:any)=>s.id===fresh.id&&s.status===BuildStatus.Ready);
        assert.equal(r.initial.credits,1000);assert.equal(r.initial.primary,old?.id??null);assert.equal(r.initial.fresh,null);assert.equal(!!old,!sole);
        if(old)assert.equal(old.status,BuildStatus.Ready);
        assert.deepEqual(r.paidPlacement,{spent:240,credits:760});assert.equal(fresh.status,BuildStatus.BuildUp);assert.equal(fresh.name,"FIELD_B");
        assert.deepEqual(r.placed.placements,[{id:fresh.id,tick:r.placed.tick-1,at:[26,22],status:BuildStatus.BuildUp}]);assert.equal(r.placed.primary,old?.id??fresh.id);
        if(select){
            assert(r.input);assert.deepEqual(r.input.ids,[fresh.id]);assert.deepEqual(r.input.clicked,[{orderType:OrderType.Deploy,id:fresh.id}]);assert(r.input.clickedOk);
            assert.equal(r.input.state.primary,fresh.id);assert.equal(r.input.state.fresh.status,late?BuildStatus.Ready:BuildStatus.BuildUp);
            assert.deepEqual(r.input.state.primaryEvents,[{id:fresh.id,status:late?BuildStatus.Ready:BuildStatus.BuildUp,tick:r.input.state.tick-1}]);
        }else assert.equal(r.input,null);
        assert.equal(r.queued.queue.size,1);assert.equal(r.queued.queue.status,QueueStatus.Active);if(routed)assert.equal(r.queued.queue.spent,0);
        assert(r.firstPaidReady);assert.deepEqual(r.firstPaidReady.queue,{status:QueueStatus.Ready,size:1,spent:120,progress:1});assert.equal(r.firstPaidReady.credits,640);
        assert.deepEqual(r.firstPaidReady.paidBirths,[]);assert.deepEqual(r.firstPaidReady.couriers,[]);
        assert.equal(r.delivered.paidBirths.length,1);assert.deepEqual(r.delivered.queue,{status:QueueStatus.Idle,size:0,spent:null,progress:null});
        assert.equal(birth.owner,"Blue");assert.equal(birth.hp,100);assert.equal(birth.value,120);assert.equal(birth.queueStatus,QueueStatus.Ready);assert.equal(birth.spent,120);assert.equal(birth.credits,640);
        assert.equal(r.delivered.credits,640);assert(ready);
        const expectReady=edition==="extended-169"||kind==="ready-primary"||late||routed;
        assert.equal(birth.facility.status,expectReady?BuildStatus.Ready:BuildStatus.BuildUp);
        if(kind==="ready-primary"||(kind==="unfinished-primary"&&edition==="extended-169")){
            assert.equal(birth.facility.id,old.id);assert(birth.tick<ready.tick);
        }else{
            assert.equal(birth.facility.id,fresh.id);
            if(sole&&edition==="extended-169"){
                assert.equal(r.firstPaidReady.fresh.status,BuildStatus.BuildUp);assert(birth.tick>r.firstPaidReady.tick&&birth.tick>=ready.tick);
                assert(r.heldPaidTicks>300&&r.heldPaidConsistent);
            }else if(late||routed)assert(birth.tick>ready.tick);
            else assert(birth.tick<ready.tick);
        }
        if(routed)assert.equal(r.firstPaidReady.fresh.status,BuildStatus.Ready);
        assert.equal(r.settled.primary,select||sole?fresh.id:old.id);assert.deepEqual(r.settled.paidBirths,r.delivered.paidBirths);
        assert.equal(r.settled.credits,640);assert.equal(r.settled.couriers.length,1);
        const unit=r.settled.couriers[0];assert.equal(unit.id,birth.id);assert.equal(unit.owner,"Blue");assert(unit.spawned&&!unit.dead&&unit.hp===100&&unit.task===null);
        assert.notDeepEqual(unit.at,birth.at);assert.equal(r.settled.fresh.delivering,null);if(old)assert.equal(r.settled.old.delivering,null);
        console.log(JSON.stringify({opts,selected:r.settled.primary,paidReady:r.firstPaidReady.tick,credits:r.settled.credits,birthTick:birth.tick,bornAt:birth.at,source:birth.facility.id,sourceStatus:birth.facility.status,heldTicks:r.heldPaidTicks}));
    }
    const r=await page.evaluate(()=>(window as any).rebindUnfinishedFactory()),birth=r.first.delivered.paidBirths[0];
    assert.equal(r.pre.fresh.status,BuildStatus.BuildUp);assert.deepEqual(r.pre.queue,{status:QueueStatus.Ready,size:1,spent:120,progress:1});
    assert.equal(r.pre.credits,640);assert.deepEqual(r.pre.couriers,[]);assert.equal(birth.facility.status,BuildStatus.Ready);
    assert(r.first.heldPaidTicks>300&&r.first.heldPaidConsistent);assert.deepEqual(r.first.settled.paidBirths,[birth]);assert.equal(r.first.settled.credits,640);
    assert.equal(r.first.settled.couriers.length,1);assert.equal(r.first.settled.couriers[0].id,birth.id);assert(r.equal&&r.compared>400);
    assert.deepEqual(errors,[]);
    console.log("11 offline Chromium authored unfinished-factory scenarios passed, including "+r.compared+" strict continuation hashes; no page errors, sockets or external requests");
}finally{await browser.close();}
