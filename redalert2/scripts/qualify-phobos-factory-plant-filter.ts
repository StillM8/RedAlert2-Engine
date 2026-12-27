import assert from "node:assert/strict";
import {chromium} from "playwright";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-factory-plant-filter.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",err=>errors.push(err.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4228";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        return url.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountPlantFilter==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountPlantFilter(c),cfg);
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const step=(n:number)=>page.evaluate(t=>(window as any).plantFilterStep(t),n);
    const trace=(n:number)=>page.evaluate(t=>(window as any).plantFilterTrace(t),n);
    const read=()=>page.evaluate(()=>(window as any).plantFilterRead());
    const wait=(name:string)=>page.evaluate(t=>(window as any).plantFilterWait(t),name);
    const tooltip=(name:string)=>page.evaluate(t=>(window as any).plantFilterTooltip(t),name);
    const refund=(name:string)=>page.evaluate(t=>(window as any).plantFilterRefund(t),name);
    const cases=[];
    for(const [cfg,a,b] of [[{},100,200],[{deny:"SCOUT"},200,200],[{allow:"",deny:"WORKER"},100,200],
        [{allow:"UNKNOWN"},100,100],[{stock:true},100,100],[{stock:true,npatch:true},100,100],[{npatch:true},100,200],
        [{plants:2,multiplier:"0.5"},125,200],[{ordinary:true,multiplier:"0.5"},120,160],
        [{ordinary:true,secondaryAllow:"SCOUT,WORKER",multiplier:"0.5"},130,160],
        [{ordinary:true,secondaryAllow:"SCOUT,WORKER",secondaryDeny:"SCOUT",multiplier:"0.5"},150,160],
        [{ordinary:true,multiplier:"0.5",stock:true},130,130],[{multiplier:"-1"},300,200],[{plantFlag:"no"},200,200],
    ] as const){
        const initial=await mount(cfg);assert.equal(initial.quotes.SCOUT,a);assert.equal(initial.quotes.WORKER,b);
        assert.equal(await tooltip("SCOUT"),"SCOUT\n$"+a);assert.equal(await tooltip("WORKER"),"WORKER\n$"+b);
        await press("Buy SCOUT");await press("Buy WORKER");const ticket=await step(1);assert.deepEqual(ticket.queues.flat().map((i:any)=>i.price),[a,b]);
        const end=await wait("infantry");assert.deepEqual(end.items.map((i:any)=>i.paid),[a,b]);assert.equal(end.credits,5000-a-b);assert.deepEqual(end.queues.flat(),[]);
        cases.push({cfg,prices:initial.quotes,wallet:end.credits});
    }
    const vehicles=[];
    for(const [cfg,steel,organic] of [[{},100,100],[{npatch:true},100,200],[{stock:true},100,100],[{stock:true,npatch:true},100,200],
        [{deny:"STEEL"},200,100],[{deny:"STEEL",npatch:true},200,200]] as const){
        await mount(cfg);assert.equal(await tooltip("STEEL"),"STEEL\n$"+steel);assert.equal(await tooltip("ORGAN"),"ORGAN\n$"+organic);
        await press("Buy ORGAN");await press("Buy STEEL");const ticket=await step(1);assert.deepEqual(ticket.queues.flat().map((i:any)=>i.price),[organic,steel]);
        await wait("organ");await press("Move ORGAN");await wait("moved");const end=await wait("steel");
        assert.deepEqual(end.items.map((i:any)=>i.paid),[steel,organic]);assert.equal(end.credits,5000-steel-organic);
        assert.equal(await refund("STEEL"),steel/2);assert.equal(await refund("ORGAN"),organic/2);vehicles.push({cfg,steel,organic,wallet:end.credits});
    }
    const start=await mount({enemy:true});await press("Buy SCOUT");const saved=await step(3);assert.equal(saved.queues.flat()[0].price,100);await press("Save");
    async function continuation(){
        await press("Sell filter");const sale=await trace(30);assert.equal(sale.at(-1).filters.length,0);assert.equal(sale.at(-1).quotes.SCOUT,200);
        await press("Buy SCOUT");const reordered=await trace(1);assert.ok(reordered[0].queues.flat().some((i:any)=>i.price===200));
        await press("Capture filter");const capture=await trace(220);const end=capture.at(-1);
        assert.equal(end.quotes.SCOUT,100);assert.equal(end.enemyQuotes.SCOUT,200);assert.deepEqual(end.items.map((i:any)=>i.paid),[100,200]);assert.equal(end.credits,4750);
        return {sale,reordered,capture};
    }
    const hot=await continuation();await press("Load");assert.deepEqual(await read(),saved);assert.deepEqual(await continuation(),hot);
    await mount({});await press("Buy LAB");const ticket=await step(1);assert.equal(ticket.queues.flat()[0].price,100);
    await press("Sell filter");const sale=await wait("sold");assert.equal(sale.quotes.LAB,200);await press("Place LAB");await wait("placed");const placed=await step(50);
    assert.equal(placed.items[0].paid,100);assert.equal(await refund("LAB"),50);await press("Sell LAB");const sold=await wait("labsold");assert.equal(sold.credits,5000);
    await page.evaluate(()=>(window as any).closePlantFilter());assert.deepEqual(errors,[]);
    console.log(JSON.stringify({pass:true,worlds:23,strictTicks:251,chromium:browser.version(),cases,vehicles,cycle:{start,saved,sale:hot.sale.at(-1),capture:hot.capture.at(-1)},building:{ticket,sale,placed,sold}}));
}finally{await browser.close();}
