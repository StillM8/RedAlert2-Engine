import assert from "node:assert/strict";
import { chromium } from "playwright";

const url = new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000");
if (!["127.0.0.1","localhost","[::1]"].includes(url.hostname)) throw Error("Require a local game server");
const browser = await chromium.launch({executablePath:process.env.RA2_CHROMIUM || undefined});
try {
    const context=await browser.newContext({serviceWorkers:"block",ignoreHTTPSErrors:true});
    const errors:string[]=[];
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin!==url.origin){errors.push(u.origin);return route.abort();}
        if(u.pathname==="/__ares_mass_select")return route.fulfill({contentType:"text/html",body:"<!doctype html><title>Authored pack selection</title>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*",socket=>{
        if(new URL(socket.url()).host!==url.host){errors.push(socket.url());socket.close();}
        else socket.connectToServer();
    });
    const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
    await page.goto(url.origin+"/__ares_mass_select");
    const result=await page.evaluate(async()=>{
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        return (await load("/src/test/helpers/AresMassSelectSkirmish.ts")).massSelectSkirmish();
    });
    const selected=(...names:string[])=>({accepted:true,selected:names.sort(),overlayRemoved:true});
    for(const name of ["PACKED","WIDE","STATIC"])assert.deepEqual(result.single[name],selected(name));
    for(const name of ["LOCKED","BIG","HOUSE","HIDDEN","ENEMY"])assert.deepEqual(result.single[name],{accepted:false,selected:[],overlayRemoved:true});
    assert.deepEqual(result.all,selected("PACKED","WIDE","STATIC","MECHANIC"));assert.deepEqual(result.reversed,result.all);
    assert.deepEqual(result.infantry,selected("MECHANIC"));assert.deepEqual(result.added,selected("MECHANIC","PACKED"));
    assert.deepEqual(result.ignored,{accepted:false,selected:["MECHANIC","PACKED"],overlayRemoved:true});
    assert.deepEqual(result.converted,["PACKED","WIDE"]);
    assert.deepEqual(result.remained,["BIG","ENEMY","HIDDEN","HOUSE","LOCKED","STATIC"]);
    assert.deepEqual(result.vehicles.map((v:any)=>[v.source,v.spawned]).sort(),[["PACKED",true],["WIDE",true]]);
    assert.deepEqual(result.morphed.map((m:any)=>[m.from,m.to,m.owner]).sort(),[["PACKED","VAN","Blue"],["WIDE","VAN","Blue"]]);
    assert.deepEqual(result.explicitClick,["LOCKED"]);assert.deepEqual(errors,[]);
    console.log("PASS authored selection: one- and mixed-hit boxes, reverse/shift, group move unpack, explicit click.",JSON.stringify(result));
} finally {await browser.close();}
