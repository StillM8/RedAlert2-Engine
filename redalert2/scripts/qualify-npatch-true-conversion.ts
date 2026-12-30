import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-true-conversion.browser.ts"],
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
    await page.waitForFunction(()=>typeof(window as any).mountConversion==="function");
    const read=()=>page.evaluate(()=>(window as any).readConversion());
    const select=()=>page.getByRole("button",{name:"Select vehicle and create group",exact:true}).click();
    const deploy=()=>page.getByRole("button",{name:"Deploy selected vehicle",exact:true}).click();
    const attack=()=>page.getByRole("button",{name:"Attack target building",exact:true}).click();
    const mount=async(args:readonly any[])=>{
        const initial=await page.evaluate(a=>(window as any).mountConversion(a),args);
        assert.equal(initial.type,"VAN");assert.equal(initial.hp,100);
        assert.equal(initial.targetAvailable,false);assert.equal(initial.targetPrereq,false);
        await select();
        const before=await read();
        assert.deepEqual(before.selected,[before.id]);assert.deepEqual(before.group,[before.id]);
        await deploy();
        const after=await read();
        assert.equal(after.owner,before.owner);assert.equal(after.credits,before.credits);
        assert.equal(after.purchase,before.purchase);assert.equal(after.health,before.health);
        assert.equal(after.direction,before.direction);assert.deepEqual(after.world,before.world);
        assert.deepEqual(after.selected,[after.id]);assert.deepEqual(after.group,[after.id]);
        assert.deepEqual(after.owned.slice().sort(),before.owned.map((id:number)=>id===before.id?after.id:id).sort());
        return {before,after};
    };
    const first=await mount(["extended-169",true]);
    assert.equal(first.after.type,"ALTFORM");assert.equal(first.after.hp,200);
    assert.notEqual(first.after.id,first.before.id);
    assert.equal(first.after.firstPresent,false);assert.equal(first.after.firstDisposed,true);
    assert.equal(first.after.firstReplacedBy,first.after.id);
    assert.equal(first.after.weapon,"TestNew");
    assert.equal(first.after.deployEvents[0].sound,"TestForwardSound");
    await deploy();assert.equal((await read()).type,"ALTFORM");
    await attack();
    const shot=await read();
    assert.equal(shot.targetHp,987);assert.equal(shot.shots[0].weapon,"TestNew");
    console.log("PASS one-way conversion",JSON.stringify({before:first.before,after:first.after,shot:shot.shots[0],hp:shot.targetHp}));
    const alternate=await mount(["extended-169",true,true,"ALTFORM",true,"","",true]);
    assert.equal(alternate.after.rank,2);assert.equal(alternate.after.xp,alternate.before.xp);
    assert.equal(alternate.after.weapon,"TestNewElite");
    await deploy();
    const reverse=await read();
    assert.equal(reverse.type,"VAN");assert.equal(reverse.rank,2);assert.equal(reverse.hp,100);
    assert.equal(reverse.purchase,alternate.before.purchase);assert.equal(reverse.credits,alternate.before.credits);
    assert.deepEqual(reverse.selected,[reverse.id]);assert.deepEqual(reverse.group,[reverse.id]);
    assert.deepEqual(reverse.deployEvents.map((e:any)=>e.sound),["TestForwardSound","TestBackSound"]);
    console.log("PASS reciprocal elite conversion", JSON.stringify({forms:reverse.forms,sounds:reverse.deployEvents,rank:reverse.rank}));
    for(const args of [["none",true],["extended-169",false],["extended-169",undefined],["extended-169",true,false,"ALTFORM",false]] as const){
        const {before,after}=await mount(args);
        assert.equal(after.id,before.id);assert.equal(after.type,"VAN");assert.equal(after.deployed,true);
        assert.deepEqual(after.forms,[]);
    }
    console.log("PASS stock/non-#169, explicitly false, omitted and non-simple deployer controls");
    for(const target of ["UNREGISTERED","DEPOT",""]){
        const {before,after}=await mount(["extended-169",true,false,target]);
        assert.equal(after.id,before.id);assert.equal(after.type,"VAN");assert.equal(after.deployed,false);
        assert.equal(after.denials.length,1);assert.equal(after.denials[0].code,"UNRESOLVED_DEPLOY_TARGET");
    }
    for(const [source,target] of [["DeployingAnim=TESTANIM",""],["DeployingFacing=8",""],["","SpeedType=Float"],["Passengers=1",""]]){
        const {before,after}=await mount(["extended-169",true,false,"ALTFORM",true,source,target]);
        assert.equal(after.id,before.id);assert.equal(after.type,"VAN");assert.equal(after.deployed,false);
        assert.deepEqual(after.forms,[]);assert.equal(after.denials.length,1);
    }
    console.log("PASS malformed destination and deliberately unsupported state/facing/animation controls");
    const mixedPlain=await mount(["extended-169",true,false,"ALTFORM",true,"","",false,"empty"]);
    assert.equal(mixedPlain.after.type,"ALTFORM");assert.equal(mixedPlain.after.namedEffects,null);
    const mixedGuard=await mount(["extended-169",true,false,"ALTFORM",true,"","",false,"active"]);
    assert.equal(mixedGuard.before.namedEffects.times[0].online,true);
    assert.equal(mixedGuard.after.id,mixedGuard.before.id);assert.equal(mixedGuard.after.type,"VAN");
    assert.deepEqual(mixedGuard.after.forms,[]);assert.equal(mixedGuard.after.denials.length,1);
    assert.deepEqual(mixedGuard.after.namedEffects,mixedGuard.before.namedEffects);
    console.log("PASS explicit mixed profiles: empty Phobos allows ordinary bounded conversion; active powered named effect refuses unsafe transfer with source preserved");
    await page.evaluate(()=>(window as any).shutdownConversion());
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"15 authored true-conversion matches; zero page errors or external requests.");
}finally{await browser.close();}
