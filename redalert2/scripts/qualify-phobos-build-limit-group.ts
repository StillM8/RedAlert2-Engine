import assert from "node:assert/strict";
import {chromium} from "playwright";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-build-limit-group.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4241";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external "+u);return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountBuildLimitGroup==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountBuildLimitGroup(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).buildLimitGroupRead());
    const press=(name:string)=>page.getByRole("button",{name,exact:true}).click();
    const step=(n:number)=>page.evaluate(n=>(window as any).buildLimitGroupStep(n),n);
    const wait=(name:string,num:number)=>page.evaluate(([n,q])=>(window as any).buildLimitGroupWait(n,q),[name,num] as const);
    const ready=()=>page.evaluate(()=>(window as any).buildLimitGroupAwaitReady());
    const materialized=()=>page.evaluate(()=>(window as any).buildLimitGroupAwaitMaterialized());
    const exit=()=>page.evaluate(()=>(window as any).buildLimitGroupAwaitExit());
    const awaitScout=()=>page.evaluate(()=>(window as any).buildLimitGroupAwaitScout());
    const trace=(n:number)=>page.evaluate(n=>(window as any).buildLimitGroupTrace(n),n);
    const state=()=>page.evaluate(()=>(window as any).buildLimitGroupState());
    const observations:any[]=[];
    for(const stock of [false,true])for(const npatch of [false,true]){
        const cfg={stock,npatch},selected=!stock&&!npatch;await mount(cfg);await press("Buy scout");const scout=await read();assert.equal(scout.wallet,2900);
        await press("Buy truck");const capped=await read();assert.equal(capped.liveWeight,3);assert.equal(capped.wallet,2750);assert.equal(capped.available.SCOUT,!selected);assert.equal(capped.available.TRUCK,!selected);assert.equal(capped.available.OTHER,true);
        if(selected){await press("Queue scout");await press("Queue next truck");const denied=await step(20);assert.equal(denied.queue,"Idle");assert.equal(denied.wallet,2750);assert.deepEqual(denied.units,capped.units);await press("Buy other");assert.equal((await read()).wallet,2675);}
        else{await press("Buy scout");assert.equal((await read()).liveWeight,4);assert.equal((await read()).wallet,2650);}
        observations.push({mode:"cross-type actual paid",cfg,scout,capped,end:await read()});
    }
    await mount({asymmetric:true,cap:2});await press("Buy truck");const asymmetric=await read();assert.equal(asymmetric.available.SCOUT,false);assert.equal(asymmetric.available.TRUCK,true);await press("Queue scout");assert.equal((await step(20)).wallet,2850);
    await press("Buy truck");assert.equal((await read()).liveWeight,4);observations.push({mode:"asymmetric contributor",asymmetric,end:await read()});
    await mount({cap:2,ordinaryLimit:1});await press("Buy scout");const ownLimit=await read();assert.equal(ownLimit.budget.SCOUT,1);assert.equal(ownLimit.budget.TRUCK,0);assert.equal(ownLimit.available.SCOUT,false);
    await press("Queue truck");await press("Queue next scout x9");assert.equal((await step(20)).queue,"Idle");observations.push({mode:"weighted plus ordinary own limit",ownLimit,end:await read()});
    for(const stock of [false,true]){
        await mount({stock,cap:4});await press("Queue truck");const paid=await step(10);assert.equal(paid.items[0].paid,27);
        await press("Queue next scout x9");const queued=await step(1);assert.deepEqual(queued.items.map((q:any)=>[q.name,q.quantity]),[["TRUCK",1],["SCOUT",stock?6:2]]);
        assert.equal(queued.queuedWeight,stock?8:4);assert.equal(queued.items[0].paid,30);
        await press("Queue scout x3");assert.equal((await step(1)).items[1].quantity,stock?6:2);await press("Park first truck");const final=await wait("SCOUT",stock?6:2);
        assert.equal(final.liveWeight,stock?8:4);assert.equal(final.wallet,stock?2250:2650);assert.equal(final.queue,"Idle");observations.push({mode:"encoded AddNext actual queue",stock,paid,queued,final});
    }
    for(const queueMatch of ["no","yes"]){
        await mount({cap:3,queueMatch});await press("Queue truck");await step(10);await press("Queue scout x3");const queued=await step(1);assert.deepEqual(queued.items.map((q:any)=>[q.name,q.quantity]),[["TRUCK",1],["SCOUT",1]]);assert.equal(queued.queuedWeight,3);observations.push({mode:"inside aggregate queue match",queueMatch,queued});
    }
    await mount({cap:3,enemyTruck:true});await press("Queue scout");await press("Queue truck");const tailBefore=await step(20);assert.equal(tailBefore.items[0].paid,37);await press("Capture truck");const tailCapture=await read();assert.equal(tailCapture.items[0].paid,38);const tailTrim=await step(1);assert.deepEqual(tailTrim.items.map((q:any)=>[q.name,q.quantity,q.paid]),[["SCOUT",1,40]]);assert.equal(tailTrim.wallet,2960);
    const tailFinal=await wait("SCOUT",1);assert.equal(tailFinal.liveWeight,3);assert.equal(tailFinal.wallet,2900);observations.push({mode:"trim only other tail",tailBefore,tailCapture,tailTrim,tailFinal});
    await mount({cap:4,enemyTruck:true});await press("Queue scout x3");const multipleBefore=await step(20);await press("Capture truck");const multipleCapture=await read();assert.equal(multipleCapture.items[0].paid,38);const multipleTrim=await step(1);assert.equal(multipleTrim.items[0].quantity,2);assert.equal(multipleTrim.items[0].paid,40);const multipleFinal=await wait("SCOUT",2);assert.equal(multipleFinal.wallet,2800);assert.equal(multipleFinal.liveWeight,4);observations.push({mode:"trim same-type tail",multipleBefore,multipleCapture,multipleTrim,multipleFinal});
    for(const [stock,npatch,delay] of [[false,false,19],[false,false,20],[true,false,19],[false,true,20]] as const){
        const selected=!stock&&!npatch;await mount({stock,npatch,cap:2,enemyTruck:true});await press("Queue scout");const before=await step(delay);assert.equal(before.items[0].paid,delay===19?35:37);
        await press("Capture truck");const captured=await read();const spent=delay===19?37:38;assert.equal(captured.items[0].paid,spent);assert.equal(captured.wallet,3000-spent);assert.equal(captured.liveWeight,2);assert.equal(captured.available.SCOUT,!selected);
        const checked=await step(1);if(selected){assert.equal(checked.queue,"Idle");assert.equal(checked.wallet,3000);assert.equal(checked.units.filter((o:any)=>o.name==="SCOUT").length,0);await press("Queue scout");assert.equal((await step(20)).wallet,3000);}
        else{assert.equal(checked.queue,"Active");assert.equal((await wait("SCOUT",1)).wallet,2900);}
        await press("Destroy captured truck");const destroyed=await read();assert.equal(destroyed.liveWeight,selected?0:1);if(selected){await press("Buy scout");assert.equal((await read()).wallet,2900);}
        observations.push({mode:"actual ownership partial ticket",stock,npatch,delay,before,captured,checked,destroyed,end:await read()});
    }
    await mount({cap:2,enemyTruck:true});await press("Queue scout");await step(20);await press("Pause vehicles");const paused=await step(1);assert.equal(paused.items[0].paid,37);assert.equal(paused.queue,"OnHold");await press("Capture truck");assert.equal((await read()).items[0].paid,37);const pauseRefund=await step(1);assert.equal(pauseRefund.wallet,3000);assert.equal(pauseRefund.queue,"Idle");await press("Resume vehicles");assert.equal((await step(20)).wallet,3000);observations.push({mode:"paused paid capture",paused,pauseRefund});
    await mount({cap:3});await press("Queue scout x3");await step(20);await press("Cancel scout");const firstCancel=await step(1);assert.equal(firstCancel.items[0].quantity,2);assert.equal(firstCancel.wallet,2962);await press("Cancel scout");const secondCancel=await step(1);assert.equal(secondCancel.items[0].quantity,1);await press("Cancel scout");const thirdCancel=await step(1);assert.equal(thirdCancel.wallet,3000);assert.equal(thirdCancel.queue,"Idle");observations.push({mode:"manual cancel semantics",firstCancel,secondCancel,thirdCancel});
    for(const stock of [false,true]){
        await mount({stock,cap:2,enemyTruck:true,blockedExit:true});await press("Queue other");await press("Queue scout");const paidReady=await ready();const id=paidReady.delivery.id;assert.equal(paidReady.wallet,2825);assert.equal(paidReady.items[0].paid,100);
        await press("Capture truck");const captured=await read();assert.equal(captured.queue,"Ready");assert.equal(captured.delivery.id,id);const checked=await step(1);assert.equal(checked.queue,stock?"Ready":"Idle");assert.equal(checked.wallet,stock?2825:2925);
        await step(30);await press("Open factory exit");const final=stock?await awaitScout():await exit();assert.equal(final.wallet,stock?2825:2925);assert.equal(final.liveWeight,stock?3:2);assert.equal(final.units.find((o:any)=>o.id===id).paid,75);
        assert.equal(final.units.find((o:any)=>o.name==="SCOUT")?.paid,stock?100:undefined);observations.push({mode:"fully paid Ready versus materialized OTHER",stock,paidReady,captured,checked,final});
    }
    await mount({cap:2,enemyTruck:true,blockedExit:true});await press("Queue scout");const born=await materialized();const bornId=born.delivery.id;assert.equal(born.wallet,2900);
    await press("Capture truck");const capturedBorn=await read();assert.equal(capturedBorn.liveWeight,3);assert.equal(capturedBorn.wallet,2900);assert.equal(capturedBorn.delivery.id,bornId);await press("Open factory exit");const materializedFinal=await exit();assert.equal(materializedFinal.units.find((o:any)=>o.id===bornId).paid,100);assert.equal(materializedFinal.wallet,2900);observations.push({mode:"no rewind of materialized group product",born,capturedBorn,materializedFinal});
    for(const cfg of [{groupNums:"1,1"},{anyMatch:"yes"},{groupTypes:"TRUCK",asymmetric:true},{groupTypes:"SCOUT,NOTREGISTERED"},
        {groupTypes:"SCOUT,scout"},{groupExtra:"BuildLimitGroup.ExtraLimit.Types=DEPOT\nBuildLimitGroup.ExtraLimit.Nums=1"},{factorText:"0"},{groupNums:"-1"},{routed:true}]){
        await mount({cap:1,...cfg});assert.equal((await read()).budget.SCOUT,null);await press("Buy scout");assert.equal((await read()).available.SCOUT,true);await press("Buy scout");const final=await read();assert.equal(final.wallet,2800);assert.equal(final.units.filter((o:any)=>o.name==="SCOUT").length,2);observations.push({mode:"unqualified group config legacy",cfg,final});
    }
    await mount({wheel:true,groupTypes:"scout,truck",factorText:"",cap:3});await press("Buy scout");await press("Buy truck");const wheels=await read();assert.equal(wheels.liveWeight,3);assert.equal(wheels.wallet,2750);assert.equal(wheels.available.SCOUT,false);observations.push({mode:"canonical wheel and default factor",wheels});
    for(const ordinaryLimit of [1,-1]){
        await mount({cap:3,ordinaryLimit});await press("Buy scout");const limited=await read();assert.equal(limited.available.SCOUT,false);assert.equal(limited.budget.SCOUT,2);
        await press("Destroy first scout");const destroyed=await read();assert.equal(destroyed.liveWeight,0);assert.equal(destroyed.budget.SCOUT,3);assert.equal(destroyed.available.SCOUT,ordinaryLimit>0);
        if(ordinaryLimit>0){await press("Buy scout");assert.equal((await read()).wallet,2800);}
        else{await press("Queue next scout x9");assert.equal((await step(20)).wallet,2900);}
        observations.push({mode:"signed ordinary limit after real destruction",ordinaryLimit,limited,destroyed});
    }
    await mount({cap:3});await press("Buy scout");await press("Buy truck");await step(20);await page.evaluate(()=>(window as any).buildLimitGroupSave("settled"));const settled=await state();
    await press("Queue next scout x9");await press("Queue other");const hot=await trace(150),continuation=await state(),end=await read();
    await page.evaluate(()=>(window as any).buildLimitGroupLoad("settled"));assert.deepEqual(await state(),settled);await press("Queue next scout x9");await press("Queue other");assert.deepEqual(await trace(150),hot);
    assert.deepEqual(await state(),continuation);assert.equal((await read()).wallet,2675);assert.equal((await read()).liveWeight,3);
    const worlds=await page.evaluate(()=>(window as any).buildLimitGroupWorlds());await page.evaluate(()=>(window as any).closeBuildLimitGroup());assert.deepEqual(errors,[]);
    console.log(JSON.stringify({pass:true,worlds,strictTicks:150,chromium:browser.version(),observations,settledContinuation:end}));
}finally{await browser.close();}
