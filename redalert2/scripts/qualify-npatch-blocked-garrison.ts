import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-blocked-garrison.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runBlockedGarrison==="function");
    for(const edition of ["extended-169","none"] as const)for(const owned of [false,true]){
        const opts={edition,owned},r=await page.evaluate(o=>(window as any).runBlockedGarrison(o),opts);
        const ids=r.entered.people.map((p:any)=>p.id),state=r.entered.occupation;
        assert.equal(ids.length,2);assert.equal(new Set(ids).size,2);
        assert.deepEqual(r.entered.exits.filter((e:any)=>!e.obstacles.length).map((e:any)=>e.at),[[24,22]]);
        assert.deepEqual(state.occupantObjectIds,ids);assert.equal(state.temporaryOccupation,!owned);
        if(!owned)assert.equal(state.trueOwnerPlayerIndex,r.entered.originalOwnerIndex);
        assert.equal(r.entered.owner,"Blue");assert.deepEqual(r.closed.blocker.at,[24,22]);
        assert.deepEqual(r.closed.exits.find((e:any)=>e.at[0]===24&&e.at[1]===22)?.obstacles,[r.closed.blocker.id]);
        for(const s of [r.closed,r.first,r.second,r.retained,r.opened]){
            assert.deepEqual(s.people,r.entered.people);assert.deepEqual(s.occupation,state);
            assert.equal(s.owner,"Blue");assert.equal(s.hp,1000);assert.deepEqual(s.deaths,[]);assert.deepEqual(s.releases,[]);
        }
        for(const s of [r.closed,r.first,r.second,r.retained])assert(s.exits.every((e:any)=>e.obstacles.length>0));
        assert.deepEqual(r.first.attempts,[r.closed.tick]);assert.deepEqual(r.second.attempts,[r.closed.tick,r.first.tick]);
        assert.deepEqual(r.retained.attempts,r.second.attempts);assert.equal(r.retained.tick-r.second.tick,60);
        assert.deepEqual(r.opened.blocker.at,[26,24]);assert.deepEqual(r.opened.exits.filter((e:any)=>!e.obstacles.length).map((e:any)=>e.at),[[24,22]]);
        assert.deepEqual(r.evacuated.occupation.occupantObjectIds,[]);assert.equal(r.evacuated.occupation.temporaryOccupation,false);
        assert.equal(r.evacuated.owner,r.entered.originalOwner);assert.deepEqual(r.evacuated.people.map((p:any)=>p.id),ids);
        assert(r.evacuated.people.every((p:any)=>p.spawned&&!p.dead&&p.owned&&p.hp===100&&p.at.join(",")!=="23,22"));
        assert.equal(new Set(r.evacuated.people.map((p:any)=>p.at.join(","))).size,2);
        assert.deepEqual(r.evacuated.attempts,[...r.second.attempts,r.opened.tick]);assert.deepEqual(r.evacuated.deaths,[]);
        assert.deepEqual(r.evacuated.releases,ids.map((id:number)=>({id,tick:r.opened.tick,at:[24,22]})));
        assert.deepEqual(r.reentered.people,r.entered.people);assert.deepEqual(r.reentered.occupation,state);
        assert.equal(r.reentered.owner,"Blue");assert.deepEqual(r.reentered.deaths,[]);assert.deepEqual(r.reentered.releases,r.evacuated.releases);
        console.log(JSON.stringify({opts,...r}));
    }
    const r=await page.evaluate(()=>(window as any).rebindBlockedGarrison());
    assert.equal(r.pre.occupation.occupantObjectIds.length,2);assert(r.pre.exits.every((e:any)=>e.obstacles.length>0));
    assert.equal(r.pre.attempts.length,1);assert.equal(r.after.attempts.length,3);assert.deepEqual(r.after.occupation.occupantObjectIds,[]);
    assert.equal(r.after.owner,r.pre.originalOwner);assert.deepEqual(r.after.people.map((p:any)=>p.id),r.pre.people.map((p:any)=>p.id));
    assert(r.after.people.every((p:any)=>p.spawned&&!p.dead&&p.owned&&p.hp===100));assert.deepEqual(r.pre.releases,[]);assert.deepEqual(r.after.deaths,[]);
    assert.deepEqual(r.after.releases,r.pre.people.map((p:any)=>({id:p.id,tick:r.after.attempts[2],at:[24,22]})));
    assert.equal(r.compared,r.after.tick-r.pre.tick);assert(r.compared>100);assert(r.equal);
    console.log(JSON.stringify({rebind:r}));assert.deepEqual(errors,[]);
    console.log("5 offline Chromium authored blocked-garrison scenarios passed, including "+r.compared+" strict continuation hashes; no page errors, sockets or external requests");
}finally{await browser.close();}
