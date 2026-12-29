import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-ai-cloak-target.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runAiCloakTarget==="function");
    for(const weapon of ["LightningStorm","MultiMissile"]){
        for(const mode of ["hidden","revealed","uncloaked","hidden-only"]){
            let previous;
            for(const edition of ["extended-169","none"]){
                const r=await page.evaluate(a=>(window as any).runAiCloakTarget(...a),[edition,weapon,mode]);
                assert(r.before.botIsAi);assert.deepEqual(r.before.highCell,[29,19]);assert.deepEqual(r.afterMove.highCell,[29,23]);assert.equal(r.before.highId,r.afterMove.highId);
                assert.equal(r.before.highShrouded,false);assert.equal(r.afterMove.highShrouded,false);assert(r.afterMove.visible.includes(r.before.highId));
                assert.equal(r.before.highCloaked,mode!=="uncloaked");assert.equal(r.afterMove.highCloaked,mode==="hidden"||mode==="hidden-only");
                if(mode==="revealed")assert.deepEqual(r.afterMove.cloaks.map((e:any)=>e.cloaked),[true,false]);
                if(mode==="hidden-only"){
                    assert(r.after.visibleStates.every((s:any)=>s.cloaked));assert.equal(r.after.status,2);assert.equal(r.after.tick-r.afterMove.tick,2000);
                    assert.deepEqual(r.after.launches,[]);assert.deepEqual(r.after.impacts,[]);assert.deepEqual(r.after.hp,[100,null]);
                }else{
                    const expected=mode==="hidden"?r.afterMove.lowCell:r.afterMove.highCell;
                    assert.equal(r.after.launches.length,1);assert.equal(r.after.impacts.length,1);
                    assert.deepEqual(r.after.launches[0].cell,expected);assert.deepEqual(r.after.impacts[0].cell,expected);
                    assert.equal(r.after.launches[0].cloaked,mode==="hidden");assert.equal(r.after.launches[0].name,"PROBE");
                    assert.equal(r.after.impacts[0].wh,"EFFECTWH");assert.deepEqual(r.after.hp,mode==="hidden"?[100,69]:[69,100]);
                }
                if(previous)assert.deepEqual(r,previous);previous=r;
                console.log(JSON.stringify({edition,weapon,mode,cloaks:r.after.cloaks,launches:r.after.launches,impacts:r.after.impacts,hp:r.after.hp,visibleStates:r.after.visibleStates,status:r.after.status,tick:r.after.tick}));
            }
        }
    }
    assert.deepEqual(errors,[]);console.log("16 offline Chromium offensive targeting matches passed; no page errors, sockets or external requests");
} finally {await browser.close();}
