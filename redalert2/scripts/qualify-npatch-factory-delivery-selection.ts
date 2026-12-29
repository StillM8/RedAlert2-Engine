import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-factory-delivery-selection.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runDeliverySelection==="function");
    for(const edition of ["extended-169","none"]){
        for(const slow of [true,false]){
            const r=await page.evaluate(a=>(window as any).runDeliverySelection(...a),[edition,slow]);
            const admitted=edition==="none",ordinary=[r.ordinaryId],paid=[r.before.deliveringId],both=[...ordinary,...paid].sort((a,b)=>a-b);
            assert(r.before.inside);assert.equal(r.before.paid,100);assert(r.ordinaryAccepted);
            assert.equal(r.insideAccepted,admitted);assert.deepEqual(r.clicked,admitted?paid:ordinary);
            assert.deepEqual(r.box,{accepted:admitted,ids:admitted?paid:ordinary,closed:true});
            for(const selected of [r.toggled,r.type,r.group,r.combat,r.serialized])assert.deepEqual(selected,admitted?both:ordinary);
            assert.equal(r.inEvents>0,admitted);assert(r.attempted.inside);
            assert.equal(r.attempted.task,admitted?"MoveTask":slow?"TaskGroup":"ExitFactoryTask");
            assert(r.exited.present);assert(r.exited.factoryStillDelivering);assert(r.exited.tick>r.before.tick);
            assert.deepEqual(r.exited.at,admitted?[25,21]:[26,23]);
            assert(r.afterAccepted);assert.deepEqual(r.afterIds,paid);assert.deepEqual(r.postSerialized,both);assert.deepEqual(r.moved,[20,22]);
            assert.notEqual(r.second.id,r.before.deliveringId);assert(r.second.present);assert.equal(r.paid,200);assert.equal(r.queue,0);
            assert.deepEqual(r.produced.map((e:any)=>e.id),[r.before.deliveringId,r.second.id]);
            console.log(JSON.stringify({edition,slow,...r}));
        }
    }
    for(const edition of ["extended-169","none"])for(const foundation of ["1x1","2x2","3x2"]){
        const r=await page.evaluate(a=>(window as any).runDeliverySelection(...a),[edition,false,{foundation,earlyOrder:false}]);
        assert(r.before.inside&&r.attempted.inside);assert.notDeepEqual(r.exited.at,r.before.at);
        assert(r.traversedPositions>2&&r.exited.tick>r.before.tick+1);assert(r.afterAccepted&&r.second.present);
        assert.deepEqual(r.moved,[20,22]);assert.equal(r.paid,200);assert.equal(r.queue,0);
        console.log(JSON.stringify({edition,foundation,unassisted:true,birth:r.before.at,firstClear:r.exited.at,traversedPositions:r.traversedPositions,destination:r.moved}));
    }
    for(const edition of ["extended-169","none"]){
        const r=await page.evaluate(a=>(window as any).runDeliverySelection(...a),[edition,false,{foundation:"1x1",earlyOrder:false,blockedExit:true}]);
        assert.equal(r.blockedTicks,180);assert.equal(r.blockerRefund,50);assert.deepEqual(r.exited.at,[24,22]);assert(r.traversedPositions>2);
        assert.deepEqual(r.moved,[20,22]);assert.equal(r.paid,200);assert.equal(r.queue,0);
        console.log(JSON.stringify({edition,blockedTicks:r.blockedTicks,soldBlockerRefund:r.blockerRefund,unassistedExit:r.exited.at,paid:r.paid}));
    }
    assert.deepEqual(errors,[]);console.log("12 offline Chromium paid factory delivery/selection/exit geometry scenarios passed; no page errors, sockets or external requests");
} finally {await browser.close();}
