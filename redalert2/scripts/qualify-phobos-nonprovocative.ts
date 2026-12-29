import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundled=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-nonprovocative.browser.ts"],target:"browser",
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountNonprovocative==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountNonprovocative(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readNonprovocative());
    const events=()=>page.evaluate(()=>(window as any).nonprovocativeEvents());
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const trace=(n:number)=>page.evaluate(x=>(window as any).nonprovocativeTrace(x),n);
    const damaged=(n=1)=>page.evaluate(x=>(window as any).nonprovocativeWaitDamage(x),n);
    const airborne=()=>page.evaluate(()=>(window as any).nonprovocativeWaitAirborne());
    const matrix:any[]=[];
    for(const [cfg,silent] of [
        [{flag:"yes"},true],[{flag:"no"},false],[{},false],[{flag:"invalid"},false],
        [{flag:"yes",stock:true},false],[{flag:"yes",stock:true,npatch:true},false],[{flag:"yes",npatch:true},true],
        [{kind:"building",flag:"yes"},true],[{kind:"building"},false],
        [{kind:"miner",flag:"yes"},true],[{kind:"miner",flag:"no"},false],
        [{flag:"yes",trigger:38},true],[{flag:"no",trigger:38},false],
        [{kind:"building",flag:"yes",trigger:44},true],[{kind:"building",flag:"no",trigger:44},false],
        [{kind:"building",flag:"yes",trigger:38},true],
    ] as const){
        await mount(cfg);const before=(await trace(2))[1];assert.deepEqual(before.hp,[500,500]);assert.equal(before.observed,false);
        await press("Fire player shot");await damaged();const after=(await trace(35))[34],e=await events();
        const kind=(cfg as any).kind??"defender",response=kind==="defender"&&!silent,alert=kind==="building"?3:kind==="miner"?4:null;
        assert.deepEqual(after.hp,[response?475:500,460]);assert.deepEqual(e.shots.map((x:any)=>x.name),response?["Strike","Response"]:["Strike"]);
        assert.deepEqual(e.damage.map((x:any)=>x.amount),[40]);assert.equal(e.attacked.length,silent?0:1);
        assert.equal(after.observed,(cfg as any).trigger===38||!silent);
        assert.deepEqual(e.radar.map((x:any)=>x.type),silent||alert===null?[]:[alert]);matrix.push({cfg,before,after,events:e});
    }
    await mount({flag:"no",retaliate:false});await press("Fire player shot");await damaged();const retaliationOff=(await trace(35))[34],offEvents=await events();
    assert.deepEqual(retaliationOff.hp,[500,460]);assert.deepEqual(offEvents.shots.map((x:any)=>x.name),["Strike"]);assert.equal(offEvents.attacked.length,1);assert.equal(retaliationOff.observed,true);
    await mount({flag:"yes",followup:true});await press("Fire player shot");await damaged();const firstSilent=(await trace(20))[19];
    assert.deepEqual(firstSilent.hp,[500,460]);assert.equal(firstSilent.observed,false);assert.deepEqual((await events()).attacked,[]);
    await press("Fire ordinary followup");await damaged(2);const followup=(await trace(35))[34],followEvents=await events();
    assert.deepEqual(followup.hp,[500,420]);assert.equal(followup.ordinaryHP,475);assert.equal(followup.observed,true);
    assert.deepEqual(followEvents.shots.map((x:any)=>x.name),["Strike","OrdinaryStrike","Response"]);assert.equal(followEvents.attacked.length,1);
    await mount({flag:"no",kind:"miner",malicious:"no"});await press("Fire player shot");await damaged();const malicious=(await trace(2))[1],malEvents=await events();
    assert.deepEqual(malicious.hp,[500,460]);assert.equal(malicious.observed,true);assert.equal(malEvents.attacked.length,1);assert.deepEqual(malEvents.radar,[]);
    const checkpoints:any[]=[];
    for(const kind of ["defender","building"])for(const flag of ["yes","no"]){
        await mount({kind,flag,delay:true});await press("Fire player shot");const before=await airborne();
        assert.deepEqual(before.hp,[500,500]);assert.equal(before.observed,false);
        await press("Save battle");const rows=await trace(70),e=await events(),last=rows[69];
        assert.deepEqual(last.hp,[flag==="yes"||kind==="building"?500:475,460]);assert.equal(last.observed,flag==="no");
        assert.equal(e.attacked.length,flag==="yes"?0:1);assert.deepEqual(e.radar.map((x:any)=>x.type),kind==="building"&&flag==="no"?[3]:[]);
        await press("Load fresh battle");assert.deepEqual(await read(),before);assert.deepEqual(await trace(70),rows);
        const restored=await events();assert.deepEqual(restored.damage,e.damage);assert.deepEqual(restored.attacked,e.attacked);assert.deepEqual(restored.radar,e.radar);
        checkpoints.push({kind,flag,before,last,events:e});
    }
    const sonic:any[]=[];
    for(const flag of ["yes","no"]){
        await page.evaluate(f=>(window as any).mountSonicNonprovocative(f),flag);await press("Infect vehicle");
        const before=await page.evaluate(()=>(window as any).sonicWaitInfected());
        assert.equal(before.infested,true);assert.equal(before.droneSpawned,false);assert.equal(before.hostHP,492);
        await press("Fire sonic cleanup");const after=await page.evaluate(()=>(window as any).sonicWaitFree());
        assert.equal(after.hostHP,482);assert.equal(after.infested,false);assert.equal(after.moveDisabled,false);assert.equal(after.droneSpawned,true);assert.equal(after.droned,false);
        sonic.push({flag,before,after});
    }
    await page.evaluate(()=>(window as any).closeNonprovocative());assert.deepEqual(errors,[]);
    console.log("PASS: 25 authored offline Chromium battles: actual hostile orders, HP and retaliation, actual attacked-by-any/house and first-damage map triggers, radar signals, stock/profile and independent Malicious, normal followup, strict four airborne continuations, and actual sonic parasite hit cleanup. No external requests or page errors.",browser.version(),JSON.stringify({matrix,retaliationOff,offEvents,firstSilent,followup,followEvents,malicious,malEvents,checkpoints,sonic}));
} finally {await browser.close();}
