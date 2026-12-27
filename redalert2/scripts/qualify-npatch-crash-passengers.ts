import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-crash-passengers.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const url=new URL(r.request().url());
        if(url.origin!==origin){errors.push("external");return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        if(url.pathname!=="/"){errors.push("unexpected path");return r.abort();}
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runB29CrashPassengers==="function");
    for(const edition of ["extended-169","none"])
    for(const kind of ["grounded","fall","grounded-noexplode","fall-noexplode","grounded-explodes","fall-explodes","grounded-uncrashable","immediate","chance100","chance100-explodes","chance0","grounded-chance100","grounded-chance0","ordinary-ground","other-jumpjet"]){
        const r=await page.evaluate(o=>(window as any).runB29CrashPassengers(o.edition,o.kind),{edition,kind}),
            id=r.initial.carrier.id,ids=r.initial.riders.map(u=>u.id),air=!kind.startsWith("grounded")&&kind!=="ordinary-ground";
        assert.deepEqual(r.initial.riders.map(u=>u.hp),[100,75]);assert.deepEqual(r.boarded.carrier.cargo,ids);
        assert(r.boarded.riders.every(u=>u.limbo&&!u.spawned&&!u.dead&&!u.registered));
        assert.equal(r.preHit.carrier.zone,air?1:0);assert(air?r.preHit.carrier.elevation>=400:r.preHit.carrier.elevation===0);
        const death=r.events.filter(e=>e.kind==="destroy"&&e.id===id),effects=r.events.filter(e=>e.kind==="carrier-effect"),crashes=r.events.filter(e=>e.kind==="crash");
        assert.equal(death.length,1);assert(death[0].attributed);assert(kind==="immediate"?death[0].elevation>0:death[0].elevation===0);
        assert.equal(effects.length,air&&kind!=="immediate"?1:0);assert.equal(crashes.length,effects.length);
        if(effects.length)assert.equal(effects[0].tick,death[0].tick);
        assert(r.atDeath.carrier.dead&&!r.settled.carrier.registered);assert.deepEqual(r.atDeath.carrier.cargo,[]);
        const selectedGround=edition==="extended-169"&&["grounded","fall","grounded-noexplode","fall-noexplode","grounded-uncrashable"].includes(kind);
        const survive=kind==="ordinary-ground"||kind.includes("chance100")||selectedGround;
        assert.deepEqual(r.settled.riders.map(u=>u.id),ids);
        assert.deepEqual(r.preHit.score,{vehicleKills:0,infantryKills:0,vehicleLosses:0,infantryLosses:0,points:0});
        assert.deepEqual(r.settled.score,{vehicleKills:1,infantryKills:survive?0:2,vehicleLosses:1,infantryLosses:survive?0:2,points:survive?10:16});
        assert.deepEqual(r.finalScore,r.settled.score);
        const leaves=r.events.filter(e=>e.kind==="leave"),riderDeaths=r.events.filter(e=>e.kind==="destroy"&&ids.includes(e.id));
        if(survive){
            assert.deepEqual(r.settled.riders.map(u=>u.hp),[100,75]);
            assert(r.settled.riders.every(u=>!u.limbo&&u.spawned&&!u.dead&&u.registered&&u.owned&&u.zone===0&&u.owner==="Blue"));
            assert.equal(leaves.length,1);
            if(kind.includes("chance100")&&air){assert(leaves[0].tick<death[0].tick);assert(leaves[0].carrier.elevation>0);}
            else {assert.equal(leaves[0].tick,death[0].tick);assert.equal(leaves[0].carrier.zone,0);}
            assert.deepEqual(r.moveChecks.map(u=>[u.id,u.hp,u.at]),[[ids[0],100,[20,21]],[ids[1],75,[20,24]]]);
            assert.deepEqual(riderDeaths,[]);
        }else{
            assert(r.settled.riders.every(u=>u.dead&&!u.spawned&&!u.registered&&!u.owned));assert.deepEqual(r.moveChecks,[]);
            assert.deepEqual(leaves,[]);assert.equal(riderDeaths.length,2);assert(riderDeaths.every(e=>e.attributed));
        }
        console.log(JSON.stringify(r));
    }
    assert.deepEqual(errors,[]);
    console.log("30 actual authored Chromium grounded/falling transport passenger scenarios passed; no external requests, sockets or errors");
}finally{await browser.close();}
