import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundled=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-initial-strength.browser.ts"],target:"browser",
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountInitialStrength==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountInitialStrength(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readInitialStrength());
    const events=()=>page.evaluate(()=>(window as any).initialStrengthEvents());
    const ready=()=>page.evaluate(()=>(window as any).initialStrengthWaitReady());
    const placed=()=>page.evaluate(()=>(window as any).initialStrengthWaitPlaced());
    const partial=()=>page.evaluate(()=>(window as any).initialStrengthWaitPartial());
    const moved=()=>page.evaluate(()=>(window as any).initialStrengthWaitMove());
    const damaged=()=>page.evaluate(()=>(window as any).initialStrengthWaitDamage());
    const trace=(n:number)=>page.evaluate(x=>(window as any).initialStrengthTrace(x),n);
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const matrix:any[]=[];
    for(const [cfg,hp] of [
        [{strength:"230"},230],[{strength:"0"},1],[{strength:"-5"},1],[{strength:"900"},500],[{},500],
        [{strength:"bogus"},500],[{strength:"230",stock:true},500],[{strength:"230",stock:true,npatch:true},500],
        [{strength:"230",npatch:true},230],[{product:"TRACK",strength:"230"},230],[{product:"TRACK",strength:"0"},1],
        [{product:"TRACK"},500],[{product:"TRACK",strength:"230",stock:true},500],
        [{product:"FORT",strength:"230"},230],[{product:"FORT",strength:"-12"},1],[{product:"FORT",strength:"900"},500],
        [{product:"FORT"},500],[{product:"FORT",strength:"230",stock:true},500],
    ] as const){
        const before=await mount(cfg);assert.equal(before.credits,1000);assert.deepEqual(before.map.map((x:any)=>[x.hp,x.max,x.projected]),[[250,500,250],[500,500,500]]);
        assert.deepEqual(before.placed,[]);await press("Purchase item");const paid=await ready();assert.equal(paid.credits,840);
        if((cfg as any).product==="FORT"){assert.deepEqual(paid.placed,[]);assert.equal(paid.queue.spent,160);await press("Place paid building");await placed();}
        const after=await read(),e=await events();assert.equal(after.queue,null);assert.equal(after.credits,840);assert.equal(after.placed.length,1);
        const a=after.placed[0];assert.deepEqual([a.hp,a.max,a.projected],[hp,500,hp]);assert.equal(a.owner,"Lead");assert.equal(a.destroyed,false);
        assert.deepEqual(e.produced,[{id:a.id,hp,max:500,projected:hp}]);assert.deepEqual(after.map,before.map);matrix.push({cfg,before,paid,after,events:e});
    }
    const checkpoints:any[]=[];
    const continuePurchase=async(product:string)=>{
        const rows=await trace(85);
        if(product==="FORT"){assert.equal((await read()).queue.spent,160);await press("Place paid building");rows.push(...await trace(1));}
        const completed=await read();assert.equal(completed.placed.length,1);assert.equal(completed.placed[0].hp,230);assert.equal(completed.placed[0].max,500);assert.equal(completed.credits,840);
        if(product==="SCOUT"){await press("Move paid infantry");rows.push(...await trace(120));assert.deepEqual((await read()).placed[0].cell,[23,21]);}
        await press("Damage paid object");rows.push(...await trace(35));
        const after=await read(),e=await events();assert.equal(after.placed[0].hp,205);assert.equal(after.placed[0].max,500);
        assert.deepEqual(e.hits.map((x:any)=>x.amount),[25]);assert.deepEqual(after.map.map((x:any)=>x.hp),[250,500]);return {rows,completed,after,events:e};
    };
    for(const product of ["SCOUT","TRACK","FORT"]){
        await mount({product,strength:"230"});await press("Purchase item");const before=await partial();
        assert.ok(before.queue.spent<160);assert.equal(before.credits,1000-before.queue.spent);assert.deepEqual(before.placed,[]);
        await press("Save battle");const expected=await continuePurchase(product);
        await press("Load fresh battle");assert.deepEqual(await read(),before);
        const restored=await continuePurchase(product);assert.deepEqual(restored,expected);const {rows,...evidence}=expected;
        checkpoints.push({product,before,comparedRows:rows.length,...evidence});
    }
    await mount({product:"SCOUT",strength:"230"});await press("Purchase item");await ready();await press("Move paid infantry");await moved();
    await press("Damage paid object");await damaged();const before=(await trace(5))[4];
    assert.equal(before.placed[0].hp,205);assert.equal(before.placed[0].max,500);
    await press("Save battle");const rows=await trace(50);assert.equal(rows[49].placed[0].hp,205);assert.equal(rows[49].credits,840);
    await press("Load fresh battle");assert.deepEqual(await read(),before);assert.deepEqual(await trace(50),rows);
    await page.evaluate(()=>(window as any).closeInitialStrength());assert.deepEqual(errors,[]);
    console.log("PASS: 22 authored offline Chromium battles: actual paid infantry/vehicle/building production/placement, initial/max/projected HP and clamps, map override, profile controls, three strict partial queue→real damage continuations and post-damage checkpoint. No external requests or page errors.",browser.version(),JSON.stringify({matrix,checkpoints,postDamage:{before,last:rows[49]}}));
} finally {await browser.close();}
