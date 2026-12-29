import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-scatter.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{
        const url=new URL(r.request().url());
        if(url.origin!==origin){errors.push("external");return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});
    });
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);
    await page.waitForFunction(()=>typeof(window as any).mountScatter==="function");
    const trace=async(args:readonly any[])=>{
        const initial=await page.evaluate(a=>(window as any).mountScatter(a),args);
        assert.deepEqual(initial.hp,[2000,2000,2000,2000]);assert.deepEqual(initial.impacts,[]);
        await page.getByRole("button",{name:"Engage scatter target",exact:true}).click();
        const after=await page.evaluate(()=>(window as any).readScatter());
        assert.equal(after.impacts.length,args[6]?24:12);
        assert.ok(after.hp.some((h:number)=>h<2000));
        return after;
    };
    const local=await trace(["extended-169",.45,2]);
    const equivalent=await trace(["none",undefined,.45]);
    assert.deepEqual(local,equivalent);
    const wide=await trace(["none",undefined,2]);
    assert.notDeepEqual(local.impacts,wide.impacts);
    assert.notDeepEqual(local.hp,wide.hp);
    console.log("PASS local radius exact equivalent",JSON.stringify({local:local.hp,wide:wide.hp,
        firstLocal:local.impacts[0],firstWide:wide.impacts[0]}));
    const zero=await trace(["extended-169",0,2]);
    const outside=await trace(["none",.45,2]);
    assert.deepEqual(zero,wide);assert.deepEqual(outside,wide);
    for(const [inaccurate,flak] of [[true,false],[false,true]]){
        const blocked=await trace(["extended-169",.45,2,inaccurate,flak]);
        const baseline=await trace(["none",undefined,2,inaccurate,flak]);
        assert.deepEqual(blocked,baseline);
    }
    console.log("PASS zero/out-of-edition and both prerequisite controls");
    const arcing=await trace(["extended-169",.75,2,true,true,"arcing"]);
    const arcReference=await trace(["none",undefined,.75,true,true,"arcing"]);
    assert.deepEqual(arcing,arcReference);
    console.log("PASS fractional arcing equivalent",JSON.stringify({hp:arcing.hp,first:arcing.impacts[0]}));
    const peer=await trace(["extended-169",.45,2,true,true,"inviso",true]);
    const peerBaseline=await trace(["none",undefined,2,true,true,"inviso",true]);
    const locations=(state:any,source:string)=>state.impacts.filter((e:any)=>e.source===source)
        .map((e:any)=>({tick:e.tick,tile:e.tile,position:e.position}));
    assert.equal(locations(peer,"OTHER").length,12);
    assert.deepEqual(locations(peer,"OTHER"),locations(peerBaseline,"OTHER"));
    assert.notDeepEqual(locations(peer,"VAN"),locations(peerBaseline,"VAN"));
    console.log("PASS per-projectile isolation across concurrent authored shooters",
        JSON.stringify({peer:locations(peer,"OTHER")[0],local:locations(peer,"VAN")[0]}));
    await page.evaluate(()=>(window as any).shutdownScatter());
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"13 authored scatter matches; zero external requests or page errors.");
}finally{await browser.close();}
