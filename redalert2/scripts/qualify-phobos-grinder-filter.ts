import assert from "node:assert/strict";
import {chromium} from "playwright";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-grinder-filter.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",err=>errors.push(err.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4231";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        return url.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountGrinder==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountGrinder(c),cfg);
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const read=()=>page.evaluate(()=>(window as any).grinderRead());
    const cursor=()=>page.evaluate(()=>(window as any).grinderCursor());
    const finish=()=>page.evaluate(()=>(window as any).grinderFinish());
    const observations=[];
    const verify=(cfg:any,accepted:boolean,bought:any,end:any)=>{
        assert.equal(end.targetPresent,true);assert.equal(end.present,!accepted);assert.equal(end.credits,bought.credits+(accepted?bought.paid/2:0));
        assert.deepEqual(end.events.sold,accepted?[bought.id]:[]);assert.deepEqual(end.events.recycle,accepted?[bought.id]:[]);
        assert.equal(end.plan,accepted&&!!cfg.reverse);assert.deepEqual(end.events.plans,accepted&&cfg.reverse?["type","anything"]:[]);
    };
    for(const [cfg,allow] of [[{},true],[{allow:"SCOUT"},true],[{allow:"TRACK"},false],[{allow:"SCOUT",deny:"SCOUT"},false],[{owner:"no"},false],
        [{owner:"false",allow:"SCOUT"},false],[{stock:true,allow:"TRACK",deny:"SCOUT",owner:"no"},true],[{stock:true,npatch:true,deny:"SCOUT"},true],
        [{npatch:true,allow:"TRACK"},false],[{allow:" scout,SCOUT "},true],[{allow:"UNKNOWN"},true],[{allow:"RECYCLER"},true],
        [{owner:"maybe"},true],[{type:"TRACK"},true],[{type:"TRACK",deny:"TRACK"},false],[{type:"TRACK",allow:"TRACK"},true],
        [{reverse:true,allow:"SCOUT"},true],[{reverse:true,deny:"SCOUT"},false],[{type:"TRACK",reverse:true,allow:"TRACK"},true],[{enemy:true},false],
    ] as const){
        const start=await mount(cfg);await press("Buy unit");const bought=await read();assert.equal(start.credits-bought.credits,bought.paid);
        assert.equal(bought.paid,(cfg as any).type==="TRACK"?240:200);const c=await cursor();
        assert.equal(c.valid,!(cfg as any).enemy);if(!(cfg as any).enemy){assert.equal(c.allowed,allow);assert.equal(c.pointer,allow?"Occupy":"NoOccupy");}
        await press("Enter grinder");const end=await finish();verify(cfg,allow,bought,end);assert.deepEqual(end.events.entry,allow?[bought.id]:[]);
        observations.push({cfg,c,bought,end});
    }
    const stale=[];
    for(const [cfg,allow] of [[{allow:"SCOUT",reverse:true},true],[{deny:"SCOUT",reverse:true},false],[{type:"TRACK",allow:"SCOUT",reverse:true},false],
        [{owner:"no",reverse:true},false],[{stock:true,deny:"SCOUT",reverse:true},true]] as const){
        await mount(cfg);await press("Buy unit");const bought=await read();await press("Inject stale contact task");
        assert.equal(await page.evaluate(()=>(window as any).grinderStaleEligibility),allow);const end=await finish();
        verify(cfg,allow,bought,end);assert.equal(end.moved,true);assert.deepEqual(end.events.entry,allow?[bought.id]:[]);
        if(!allow){assert.equal(end.sawInside,true);assert.equal(end.inside,false);}stale.push({cfg,bought,end});
    }
    const transfers=[];
    for(const mode of ["transferDuringApproach","transferOnEntry"] as const){
        const cfg={allow:"SCOUT",reverse:true,[mode]:true};await mount(cfg);await press("Buy unit");const bought=await read();
        assert.equal(bought.owner,"Lead");assert.equal((await cursor()).allowed,true);await press("Enter grinder");const end=await finish();
        verify(cfg,false,bought,end);assert.equal(end.owner,"Guard");assert.equal(end.moved,true);assert.equal(end.inside,false);
        assert.equal(end.events.owner.length,1);assert.equal(end.events.owner[0].house,"Guard");assert.deepEqual(end.events.entry,mode==="transferOnEntry"?[bought.id]:[]);
        transfers.push({mode,bought,end});
    }
    await page.evaluate(()=>(window as any).closeGrinder());assert.deepEqual(errors,[]);
    console.log(JSON.stringify({pass:true,worlds:observations.length+stale.length+transfers.length,chromium:browser.version(),observations,stale,transfers}));
}finally{await browser.close();}
