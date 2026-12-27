import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-impact-vision.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{
        const url=new URL(r.request().url());
        if(url.origin!==origin){errors.push("external");return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});
    });
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);
    await page.waitForFunction(()=>typeof(window as any).mountImpactVision==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountImpactVision(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readImpactVision());
    const press=(name:string)=>page.getByRole("button",{name,exact:true}).click();
    const rows:any[]=[];
    for(const [config,before,after,cover,clear] of [
        [{spy:true},[true,false,false,false],[false,false,false,false],0,1],
        [{gap:true},[false,false,false,false],[false,true,false,false],1,0],
        [{spy:true,gap:true},[true,false,false,false],[false,true,false,false],1,1],
        [{},[false,false,false,false],[false,false,false,false],0,0],
        [{spy:true,gap:true,stock:true},[true,false,false,false],[true,false,false,false],0,0],
        [{spy:true,allyUnknown:true},[true,false,true,false],[false,false,true,false],0,1],
        [{spy:true,gap:true,area:true},[true,false,false,false],[false,true,false,false],1,1],
        [{spy:true,gap:true,area:true,farArea:true,credit:true,allyUnknown:true},[true,false,true,false],[false,true,true,false],1,1],
    ] as const){
        await mount(config);assert.deepEqual((await read()).far,before);
        await press("Order survey strike");await press("Advance 45 turns");
        const actual=await read();assert.deepEqual(actual.far,after);assert.equal(actual.events.cover,cover);assert.equal(actual.events.clear,clear);
        assert.equal(actual.currentSight[1],false);
        if("farArea" in config){assert.equal(actual.events.labels,1);assert.deepEqual(actual.events.atLabel,after);assert.equal(actual.credits,1012);}
        else assert.ok(actual.hp<3000);
        rows.push({config,before,after:actual.far,events:actual.events});
    }
    await mount({gap:true,dead:true});await press("Resign remote player");await press("Order survey strike");await press("Advance 45 turns");
    const gone=await read();assert.equal(gone.defeated,true);assert.equal(gone.departedSeen,true);assert.deepEqual(gone.far,[false,true,false,false]);
    await mount({gap:true,spy:true,delay:true,credit:true,allyUnknown:true});await press("Order survey strike");await press("Advance a turn");
    const first=await read();assert.equal(first.shots,1);assert.deepEqual(first.far,[true,false,true,false]);
    await press("Save in-flight battle");await press("Advance 45 turns");const end=await read();
    assert.deepEqual(end.far,[false,true,true,false]);assert.equal(end.credits,1012);
    await press("Reload in fresh battle");assert.deepEqual(await read(),first);await press("Advance 45 turns");assert.deepEqual(await read(),end);
    await page.evaluate(()=>(window as any).closeImpactVision());assert.deepEqual(errors,[]);
    console.log("PASS: 10 authored offline Chromium skirmishes, human/AI/ally/observer/defeat controls, actual map-state changes, area and ordinary impact, credit/label ordering, strict midflight restore. No external requests or page errors.",browser.version(),JSON.stringify({rows,gone,first,end}));
}finally{await browser.close();}
