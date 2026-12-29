import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundled=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-decloak-damage.browser.ts"],target:"browser",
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountDecloakDamage==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountDecloakDamage(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readDecloakDamage());
    const events=()=>page.evaluate(()=>(window as any).decloakDamageEvents());
    const ready=()=>page.evaluate(()=>(window as any).decloakWaitReady());
    const impact=(n=1)=>page.evaluate(x=>(window as any).decloakWaitImpact(x),n);
    const trace=(n:number)=>page.evaluate(x=>(window as any).decloakDamageTrace(x),n);
    const airborne=()=>page.evaluate(()=>(window as any).decloakWaitAirborne());
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const hit=()=>press("Force fire at target cell");
    const cloakEvents=(e:any)=>e.cloak.filter((x:any)=>x.name==="HIDDEN").map((x:any)=>x.active);
    const matrix:any[]=[];
    for(const [cfg,cloak,hp,shield] of [
        [{flag:"no"},true,460,null],[{flag:"yes"},false,460,null],[{},false,460,null],[{flag:"invalid"},false,460,null],
        [{flag:"no",stock:true},false,460,null],[{flag:"no",stock:true,npatch:true},false,460,null],[{flag:"no",npatch:true},true,460,null],
        [{flag:"yes",damage:0},true,500,null],[{flag:"no",damage:0},true,500,null],[{flag:"yes",verses:0},true,500,null],
        [{flag:"yes",shield:true},true,500,40],[{flag:"no",shield:true},true,500,40],[{flag:"no",silentFire:true},true,460,null],
        [{flag:"no",sonar:true},true,460,null],
    ] as const){
        await mount(cfg);const before=await ready();assert.equal(before.tick,36);assert.equal(before.cloak.active,true);assert.equal(before.firingCloak.active,true);
        await hit();const after=await impact(),e=await events();
        assert.deepEqual(e.shots.map((x:any)=>x.name),["Strike"]);assert.equal(after.hp,hp);assert.equal(after.shield,shield);
        assert.equal(after.cloak.active,cloak);assert.equal(after.cloak.cooldownTicks,cloak?0:36);assert.deepEqual(cloakEvents(e),cloak?[true]:[true,false]);
        assert.deepEqual(e.damage.map((x:any)=>x.amount),hp===500?[]:[40]);assert.equal(after.firingCloak.active,!!(cfg as any).silentFire);
        assert.equal(after.sonar,!!(cfg as any).sonar);
        let sonarExpiry=null;
        if((cfg as any).sonar){sonarExpiry=(await trace(65))[64];assert.equal(sonarExpiry.sonar,false);assert.equal(sonarExpiry.cloak.active,true);}
        matrix.push({cfg,before,after,events:e,sonarExpiry});
    }
    const early:any[]=[];
    for(const flag of ["yes","no"]){
        await mount({flag});const before=(await trace(8))[7];assert.equal(before.cloak.active,false);assert.equal(before.cloak.cooldownTicks,28);
        await hit();const after=await impact();assert.equal(after.hp,460);assert.equal(after.cloak.active,false);
        assert.equal(after.cloak.cooldownTicks,flag==="yes"?36:36-after.tick);
        const natural=await page.evaluate(()=>(window as any).decloakWaitCloak());assert.equal(natural.tick,flag==="yes"?after.tick+36:36);
        early.push({flag,before,after,natural});
    }
    await mount({flag:"no",followup:true});await ready();await hit();const first=await impact();assert.equal(first.cloak.active,true);assert.equal(first.hp,460);
    await press("Force fire ordinary followup");const followup=await impact(2),followEvents=await events();assert.equal(followup.hp,420);
    assert.equal(followup.cloak.active,false);assert.equal(followup.cloak.cooldownTicks,36);assert.deepEqual(followEvents.shots.map((x:any)=>x.name),["Strike","OrdinaryStrike"]);assert.deepEqual(cloakEvents(followEvents),[true,false]);
    await mount({flag:"no",sensor:true});await ready();await hit();const beforeSensor=await impact();assert.equal(beforeSensor.cloak.active,true);assert.equal(beforeSensor.hp,460);
    await press("Move sensor into range");const sensor=await page.evaluate(()=>(window as any).decloakWaitSensor()),sensorEvents=await events();
    assert.equal(sensor.hp,460);assert.equal(sensor.cloak.active,false);assert.equal(sensorEvents.shots.length,1);assert.deepEqual(cloakEvents(sensorEvents),[true,false]);
    const checkpoints:any[]=[];
    for(const flag of ["yes","no"]){
        await mount({flag,delay:true});await ready();await hit();const before=await airborne();
        assert.equal(before.cloak.active,true);assert.equal(before.hp,500);assert.equal(before.firingCloak.active,false);
        await press("Save battle");const rows=await trace(95),e=await events(),hitRow=rows.find((x:any)=>x.hp===460),last=rows[94];
        assert.ok(hitRow);assert.equal(hitRow.cloak.active,flag==="no");assert.equal(last.hp,460);assert.equal(last.cloak.active,true);
        assert.deepEqual(cloakEvents(e),flag==="yes"?[true,false,true]:[true]);
        await press("Load fresh battle");assert.deepEqual(await read(),before);assert.deepEqual(await trace(95),rows);
        const restored=await events();assert.deepEqual(restored.damage,e.damage);assert.deepEqual(restored.impacts,e.impacts);
        assert.deepEqual(restored.cloak.filter((x:any)=>x.tick>=before.tick),e.cloak.filter((x:any)=>x.tick>=before.tick));
        checkpoints.push({flag,before,hitRow,last,events:e});
    }
    const pulses:any[]=[];
    for(const flag of ["yes","no"]){
        await mount({flag,sw:true});await ready();await press("Launch damage pulse");
        const after=await page.evaluate(()=>(window as any).decloakWaitBodyDamage()),e=await events();
        assert.equal(after.hp,460);assert.equal(after.cloak.active,flag==="no");assert.equal(after.cloak.cooldownTicks,flag==="yes"?36:0);
        assert.equal(after.firingCloak.active,true);assert.deepEqual(e.shots,[]);assert.deepEqual(cloakEvents(e),flag==="yes"?[true,false]:[true]);pulses.push({flag,after,events:e});
    }
    await page.evaluate(()=>(window as any).closeDecloakDamage());assert.deepEqual(errors,[]);
    console.log("PASS: 22 authored offline Chromium battles: naturally cloaked units, forced tile shots, actual HP/zero/absorbed damage, preserved or reset cloak cooldown, firing/ordinary followup/sensor/sonar controls, two exact airborne continuations and standalone generic-warhead superweapon. No external requests or page errors.",browser.version(),JSON.stringify({matrix,early,first,followup,followEvents,beforeSensor,sensor,sensorEvents,checkpoints,pulses}));
} finally {await browser.close();}
