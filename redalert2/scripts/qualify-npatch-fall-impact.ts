import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-fall-impact.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runFallImpact==="function");
    for(const [kind,balloon] of [["aircraft",false],["vehicle",false],["vehicle",true],["infantry",false],["infantry",true]] as const){
        let previous;
        for(const edition of ["extended-169","none"]){
            const r=await page.evaluate(a=>(window as any).runFallImpact(...a),[edition,kind,balloon]),{before,crash,death,after}=r;
            assert.equal(before.zone,1);assert(before.elevation>0);assert.equal(before.witnessHp,100);
            assert(crash.present);assert(crash.elevation>0);assert.equal(crash.witnessHp,100);assert.deepEqual(crash.impacts,[]);
            assert(death.destroyed);assert.equal(death.present,false);assert.equal(death.elevation,0);assert.equal(death.zone,0);
            assert.deepEqual(after.events.map((e:any)=>e.event),["shot","crash","effect","destroy","witness"]);
            const [shot,fall,effect,destroy,witness]=after.events;
            assert(effect.tick>fall.tick);assert(fall.tick>=shot.tick);assert.equal(effect.tick,destroy.tick);assert.equal(effect.tick,witness.tick);assert(destroy.attributed);
            assert.equal(death.witnessHp,80);assert.equal(after.witnessHp,80);
            assert.deepEqual(after.impacts,[{tick:effect.tick,elevation:0,cell:death.tile,house:"Amber"}]);
            assert.deepEqual(after.events,death.events);assert.equal(after.tick-death.tick,45);
            if(previous)assert.deepEqual(r,previous);previous=r;
            console.log(JSON.stringify({edition,kind,balloon,events:after.events,impact:after.impacts,witnessHp:after.witnessHp}));
        }
    }
    for(const kind of ["aircraft","vehicle","infantry"]){
        const r=await page.evaluate(k=>(window as any).runFallImpact("extended-169",k,false,3),kind);
        assert.equal(r.before.zone,1);assert.equal(r.crash,undefined);assert.equal(r.after.hp,7);assert.equal(r.after.destroyed,false);
        assert.deepEqual(r.after.events.map((e:any)=>e.event),["shot"]);assert.deepEqual(r.after.impacts,[]);assert.equal(r.after.witnessHp,100);
        console.log(JSON.stringify({kind,nonlethal:r.after}));
    }
    assert.deepEqual(errors,[]);console.log("13 offline Chromium ground-impact matches passed; no page errors, sockets or external requests");
} finally {await browser.close();}
