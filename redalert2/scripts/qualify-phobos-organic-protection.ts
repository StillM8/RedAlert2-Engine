import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundled=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-organic-protection.browser.ts"],target:"browser",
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountOrganicProtection==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountOrganicProtection(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readOrganicProtection());
    const events=()=>page.evaluate(()=>(window as any).organicProtectionEvents());
    const trace=(n:number)=>page.evaluate(x=>(window as any).organicProtectionTrace(x),n);
    const impact=()=>page.evaluate(()=>(window as any).organicProtectionWaitImpact());
    const airborne=()=>page.evaluate(()=>(window as any).organicProtectionWaitAirborne());
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const cases=[
    ["IC default kills current organic HP",{partial:true},"kill",1,true],
    ["IC global ignore",{ironGlobal:"ignore"},"ignore",null,false],
    ["IC global invulnerable",{ironGlobal:"invulnerable"},"invulnerable",null,false],
    ["IC type invulnerable overrides kill",{ironGlobal:"kill",ironType:"invulnerable"},"invulnerable",null,false],
    ["IC type ignore overrides invulnerable",{ironGlobal:"invulnerable",ironType:"ignore"},"ignore",null,false],
    ["IC type kill overrides ignore",{ironGlobal:"ignore",ironType:"kill"},"kill",1,true],
    ["IC global kill warhead defaults to selected global",{ironKillGlobal:"GlobalKill",partial:true},"kill",2,true],
    ["IC type kill warhead takes precedence",{ironKillGlobal:"GlobalKill",ironKillType:"TypeKill",partial:true},"kill",3,true],
    ["IC organic vehicle protect",{target:"organicVehicle",ironGlobal:"invulnerable"},"invulnerable",null,false],
    ["IC organic vehicle ignore",{target:"organicVehicle",ironType:"ignore"},"ignore",null,false],
    ["IC organic vehicle default kill",{target:"organicVehicle",partial:true},"kill",null,true],
    ["IC kill disposition bypasses an actual named shield pool",{target:"organicVehicle",partial:true,shield:true},"kill",null,true],
    ["IC nonorganic early bypass",{target:"mechanical",ironGlobal:"kill",ironType:"ignore"},"invulnerable",null,false],
    ["IC stock ignores config",{stock:true,ironGlobal:"invulnerable"},"kill",1,false],
    ["IC NPatch-only ignores config",{stock:true,npatch:true,ironGlobal:"ignore"},"kill",1,false],
    ["IC combined selected profile",{npatch:true,ironGlobal:"invulnerable"},"invulnerable",null,false],
    ["FS default kills organic under unit-target filter",{kind:"force",partial:true},"kill",1,true],
    ["FS global invulnerable",{kind:"force",forceGlobal:"invulnerable",ironGlobal:"ignore"},"invulnerable",null,false],
    ["FS global ignore",{kind:"force",forceGlobal:"ignore",ironGlobal:"invulnerable"},"ignore",null,false],
    ["FS type invulnerable overrides kill",{kind:"force",forceGlobal:"kill",forceType:"invulnerable"},"invulnerable",null,false],
    ["FS type ignore overrides invulnerable",{kind:"force",forceGlobal:"invulnerable",forceType:"ignore"},"ignore",null,false],
    ["FS type kill overrides ignore and uses own global warhead",{kind:"force",forceGlobal:"ignore",forceType:"kill",forceKillGlobal:"GlobalKill",ironKillGlobal:"TypeKill"},"kill",2,true],
    ["FS type kill warhead takes precedence",{kind:"force",forceKillGlobal:"GlobalKill",forceKillType:"TypeKill",partial:true},"kill",3,true],
    ["FS organic vehicle ignore",{kind:"force",target:"organicVehicle",forceType:"ignore"},"ignore",null,false],
    ["FS organic vehicle default kill",{kind:"force",target:"organicVehicle",partial:true},"kill",null,true],
    ["FS organic vehicle protect",{kind:"force",target:"organicVehicle",forceType:"invulnerable"},"invulnerable",null,false],
    ["FS nonorganic bypass",{kind:"force",target:"mechanical",forceType:"kill"},"invulnerable",null,false],
    ["FS stock existing authored unit route unchanged",{kind:"force",stock:true,forceGlobal:"kill"},"invulnerable",null,false],
    ["FS building-only filter still excludes infantry",{kind:"force",buildingFilter:true,forceGlobal:"kill"},"ignore",null,false],
    ["FS owner filter still excludes enemy infantry",{kind:"force",enemy:true,forceGlobal:"kill"},"ignore",null,false],
] as const;
    const matrix:any[]=[];
    for(const [name,cfg,effect,death,bodyKill] of cases){
        const before=await mount(cfg);assert.equal(before.hp,(cfg as any).partial?250:500);assert.equal(before.active,false);assert.equal(before.shield,(cfg as any).shield?80:null);
        await press("Activate protection superweapon");const after=(await trace(2))[1],e=await events();
        assert.equal(e.launches.length,1);
        let hit=null;
        if(effect==="kill"){
            assert.equal(after.destroyed,true);assert.equal(after.present,false);assert.equal(after.hp,0);assert.equal(after.active,false);
            assert.equal(e.deaths.length,1);assert.equal(e.deaths[0].death,death);assert.equal(e.deaths[0].source,"Lead");
            assert.deepEqual(e.damage.map((x:any)=>[x.amount,x.source]),bodyKill?[[before.hp,"Lead"]]:[]);
        }else{
            assert.equal(after.present,true);assert.equal(after.destroyed,false);assert.equal(after.hp,before.hp);assert.equal(after.active,effect==="invulnerable");
            if(effect==="invulnerable")assert.equal(after.protection.source,(cfg as any).kind==="force"?"force-shield":"iron-curtain");
            assert.deepEqual(e.damage,[]);assert.deepEqual(e.deaths,[]);
            await press("Fire at protected target");hit=await impact();assert.equal((await events()).shots.length,1);
            assert.equal(hit.hp,effect==="invulnerable"?before.hp:before.hp-40);
        }
        matrix.push({name,cfg,before,after,events:e,hit});
    }
    const checkpoints:any[]=[];
    for(const kind of ["iron","force"]){
        await mount({kind,ironType:"invulnerable",forceType:"invulnerable",delay:true,duration:90});
        await press("Activate protection superweapon");assert.equal((await trace(2))[1].active,true);
        await press("Fire at protected target");const before=await airborne();
        assert.equal(before.hp,500);assert.equal(before.active,true);assert.equal(before.protection.source,kind==="iron"?"iron-curtain":"force-shield");
        await press("Save battle");const rows=await trace(105),e=await events(),last=rows[104];
        assert.equal(last.hp,500);assert.equal(last.active,false);assert.equal(e.impacts.length,1);assert.deepEqual(e.damage,[]);
        await press("Fire at protected target");const second=await trace(70),finalEvents=await events();
        assert.equal(second[69].hp,460);assert.equal(finalEvents.impacts.length,2);
        await press("Load fresh battle");assert.deepEqual(await read(),before);assert.deepEqual(await trace(105),rows);
        assert.deepEqual((await events()).impacts.filter((x:any)=>x>=before.tick),e.impacts.filter((x:any)=>x>=before.tick));
        await press("Fire at protected target");assert.deepEqual(await trace(70),second);assert.deepEqual((await events()).damage,finalEvents.damage);
        checkpoints.push({kind,before,last,secondLast:second[69],events:finalEvents});
    }
    await page.evaluate(()=>(window as any).closeOrganicProtection());assert.deepEqual(errors,[]);
    console.log("PASS: 32 authored offline Chromium battles: actual organic IC/FS global and per-type disposition, full current HP direct selected kill warhead, nonorganic/stock/filter/shield controls, ordinary damage and strict timed protection/expiry continuation. No external requests or page errors.",browser.version(),JSON.stringify({matrix,checkpoints}));
} finally {await browser.close();}
