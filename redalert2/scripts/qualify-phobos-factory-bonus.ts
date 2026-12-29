import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundled=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-factory-bonus.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundled.success)throw Error(bundled.logs.map(l=>l.message).join("\n"));
const script=await bundled.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountFactoryBonus==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountFactoryBonus(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readFactoryBonus());
    const events=()=>page.evaluate(()=>(window as any).factoryBonusEvents());
    const trace=(n:number)=>page.evaluate(x=>(window as any).factoryBonusTrace(x),n);
    const count=(n:number)=>page.evaluate(x=>(window as any).factoryBonusWaitCount(x),n);
    const produced=()=>page.evaluate(()=>(window as any).factoryBonusWaitProduced());
    const traceProduced=()=>page.evaluate(()=>(window as any).factoryBonusTraceProduced());
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const matrix:any[]=[];
    for(const [cfg,spent,finish] of [
        [{factories:["NORM"]},69,436],[{factories:["NORM","NORM"]},138,220],[{factories:["NORM","NORM","NORM"]},277,112],
        [{factories:["NORM","AUX"]},69,436],[{factories:["AUX","NORM"]},69,436],[{factories:["NORM","NORM","AUX"]},138,220],
        [{factories:["AUX"]},69,436],[{factories:["AUX","AUX"]},69,436],
        [{factories:["NORM","AUX"],flag:"no"},138,220],[{factories:["NORM","AUX"],flag:null},138,220],[{factories:["NORM","AUX"],flag:"invalid"},138,220],
        [{factories:["NORM","AUX"],stock:true},138,220],[{factories:["NORM","AUX"],stock:true,npatch:true},138,220],
        [{factories:["NORM","AUX"],npatch:true},69,436],[{factories:["NORM","AUX"],ares:true},69,436],
        [{factories:["NORM","NORM"],extraCategory:true},138,220],
        [{product:"TRACK",factories:["AUX","NORM"]},69,436],[{product:"TRACK",factories:["NORM","NORM"],extraCategory:true},138,220],
    ] as const){
        const before=await mount(cfg);assert.equal(before.count,cfg.factories.length);assert.equal(before.otherCount,(cfg as any).extraCategory?1:0);assert.equal(before.credits,2000);
        await press("Purchase item");const partial=(await trace(60))[59];assert.equal(partial.queue.price,500);assert.equal(partial.queue.spent,spent);
        const after=await produced(),e=await events();assert.equal(after.tick,finish);assert.equal(after.credits,1500);assert.equal(after.queue,null);assert.equal(after.count,before.count);
        assert.equal(after.products.length,1);assert.deepEqual(e.produced[0].cell,before.factories.find((x:any)=>x.id===before.primary).cell);
        matrix.push({cfg,before,partial,after,events:e});
    }
    const beforePrimary=await mount({factories:["NORM","AUX"]}),aux=beforePrimary.factories.find((x:any)=>x.name==="AUX");
    await press("Set flagged primary");await trace(1);assert.equal((await read()).primary,aux.id);await press("Purchase item");
    const primary=await produced(),primaryEvents=await events();assert.equal(primary.tick,437);assert.equal(primary.credits,1500);assert.equal(primary.count,2);
    assert.deepEqual(primaryEvents.produced[0].cell,aux.cell);
    const changes:any[]=[];
    for(const [cfg,kind,type,firstSpent,afterSpend] of [
        [{factories:["NORM","AUX"]},"sale","AUX",69,35],
        [{factories:["NORM","NORM","AUX"]},"sale","NORM",138,35],
        [{factories:["NORM","AUX"],capture:"AUX"},"capture","AUX",69,35],
        [{factories:["NORM","AUX"],capture:"NORM"},"capture","NORM",69,69],
    ] as const){
        const before=await mount(cfg);await press("Purchase item");const partial=(await trace(60))[59];assert.equal(partial.queue.spent,firstSpent);
        await press(kind==="sale"?(type==="AUX"?"Sell flagged factory":"Sell normal factory"):"Capture enemy factory");
        const changed=await count(before.count+(kind==="sale"?-1:1));assert.equal(changed.queue.price,500);assert.ok(changed.queue.spent>=firstSpent);
        const later=(await trace(30))[29];assert.ok(Math.abs(later.queue.spent-changed.queue.spent-afterSpend)<=1);
        const after=await produced(),e=await events();assert.equal(after.products.length,1);assert.equal(after.credits,kind==="sale"?1600:1500);assert.equal(after.queue,null);
        assert.deepEqual(e.produced[0].cell,after.factories.find((x:any)=>x.id===after.primary).cell);
        changes.push({cfg,kind,type,before,partial,changed,later,after,events:e});
    }
    const checkpoints:any[]=[];
    for(const kind of ["sale","capture"]){
        await mount({factories:["NORM","AUX"],capture:kind==="capture"?"NORM":undefined});await press("Purchase item");const before=(await trace(60))[59];
        assert.equal(before.queue.spent,69);assert.equal(before.count,2);assert.deepEqual(before.products,[]);
        await press("Save battle");const label=kind==="sale"?"Sell flagged factory":"Capture enemy factory",wantCount=kind==="sale"?1:3;
        await press(label);const rows=await traceProduced(),e=await events(),last=rows[rows.length-1];
        assert.ok(rows.some((x:any)=>x.count===wantCount));assert.equal(last.products.length,1);assert.equal(last.queue,null);assert.equal(last.credits,kind==="sale"?1600:1500);
        await press("Load fresh battle");assert.deepEqual(await read(),before);await press(label);assert.deepEqual(await traceProduced(),rows);assert.deepEqual(await events(),e);
        checkpoints.push({kind,before,last,comparedRows:rows.length,events:e});
    }
    await page.evaluate(()=>(window as any).closeFactoryBonus());assert.deepEqual(errors,[]);
    console.log("PASS: 25 authored offline Chromium battles: actual paid infantry/land vehicle rates, category exclusion, flagged primary delivery, stock and Ares controls, real sale/engineer capture and two strict partial production continuations. No external requests or page errors.",browser.version(),JSON.stringify({matrix,beforePrimary,primary,primaryEvents,changes,checkpoints}));
} finally {await browser.close();}
