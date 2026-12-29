import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-wallet-display.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,
    args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-gpu-sandbox"]});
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
    await page.waitForFunction(()=>typeof(window as any).mountCreditVisual==="function");
    const read=()=>page.evaluate(()=>(window as any).readCreditVisual());
    const run=async(opts:Record<string,unknown>)=>{
        await page.evaluate(o=>(window as any).mountCreditVisual(o),opts);
        const initial=await read();assert.equal(initial.red+initial.green,0);
        await page.getByRole("button",{name:"Place order",exact:true}).click();
        return await read();
    };
    const show=(p:any,positive=true)=>{assert.equal(p.children,1);assert.ok(positive?p.green>20&&p.red===0:p.red>20&&p.green===0);};
    const hidden=(p:any)=>{assert.equal(p.children,0);assert.equal(p.green+p.red,0);};
    const base=await run({});show(base);assert.equal(base.credits,125);
    assert.equal(base.frame,base.born+1);
    const advance=async(n:number)=>{await page.evaluate(x=>(window as any).advanceCreditVisual(x),n);return await read();};
    const stationary=await advance(5);assert.equal(stationary.top,base.top);
    const rising=await advance(1);assert.equal(rising.top,base.top-6);assert.equal(rising.green,base.green);
    const final=await advance(69);assert.equal(final.top,base.top-75);
    const overdue=await advance(1);assert.equal(overdue.top,base.top-76);hidden(await advance(1));
    const plus=await run({offset:"15, -7"});show(plus);assert.equal(plus.left-base.left,15);assert.equal(plus.top-base.top,-7);
    const z=await run({zoom:1.6}),zo=await run({zoom:1.6,offset:"15, -7"});show(z);show(zo);
    assert.equal(z.right-z.left,base.right-base.left);assert.equal(zo.left-z.left,15);assert.equal(zo.top-z.top,-7);
    const negative=await run({amount:"-15"});show(negative,false);assert.equal(negative.credits,85);
    const localCurrency=await run({currency:"CHITS"});show(localCurrency);assert.ok(localCurrency.right-localCurrency.left>base.right-base.left+12);
    const launch=await run({atFirer:true});show(launch);assert.ok(Math.abs(base.left-launch.left)+Math.abs(base.top-launch.top)>40);
    for(const [config,visible] of [[{viewer:"ally",houses:"team"},true],[{viewer:"ally",houses:"ally"},true],[{houses:"allies"},false],
        [{viewer:"enemy",houses:"enemy"},true],[{viewer:"enemy",houses:"team"},false],[{viewer:"owner",houses:"others"},false],
        [{covered:true},false],[{display:false},false],[{stock:true},false]] as const){
        const v=await run(config);visible?show(v):hidden(v);assert.equal(v.credits,"stock" in config?100:125);
    }
    const removed=await run({source:"removed",atFirer:true,houses:"owner"});show(removed);assert.equal(removed.sourceGone,true);
    assert.equal(removed.credits,125);assert.equal(removed.left,base.left);assert.equal(removed.top,base.top);
    const captured=await run({source:"captured",viewer:"enemy",atFirer:true,houses:"owner"});show(captured);
    assert.equal(captured.enemyCredits,25);assert.equal(captured.credits,100);assert.equal(captured.left,launch.left);assert.equal(captured.top,launch.top);
    const oldViewer=await run({source:"captured",atFirer:true,houses:"owner"});hidden(oldViewer);
    await page.evaluate(()=>(window as any).closeCreditVisual());assert.deepEqual(errors,[]);
    console.log("PASS: 19 authored Chromium campaigns, actual signed world-label GPU pixels, 5/6/75/76/expiry frames, pixel offsets at two zoom levels, location, localized currency, shroud/house/profile controls. No external requests or page errors.",browser.version(),JSON.stringify({base,stationary,rising,final,overdue,plus,z,zo,negative,localCurrency,launch}));
}finally{await browser.close();}
