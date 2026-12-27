import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {FriendlySpyOptions} from "../src/test/helpers/NpatchFriendlySpy";
import {OrderType} from "../src/game/order/OrderType";
import {PointerType} from "../src/engine/type/PointerType";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-friendly-spy.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runFriendlySpy==="function");
    for(const edition of ["extended-169","none"] as const)for(const kind of ["own","allied","enemy","capture-race"] as const){
        const opts:FriendlySpyOptions={edition,kind},r=await page.evaluate(o=>(window as any).runFriendlySpy(o),opts);
        const enemy=kind==="enemy",race=kind==="capture-race",friendly=!enemy&&!race,{spy,engineer,work}=r.initial;
        assert.equal(r.initial.credits,1000);assert.equal(r.initial.hp,200);assert(!r.initial.bonus);
        assert.equal(r.initial.owner,kind==="own"?"Blue":kind==="allied"?"Azure":"Amber");assert.equal(r.initial.friendly,friendly);
        assert.deepEqual(r.initial.events,[]);assert.deepEqual(r.initial.spyInside,[]);
        for(const p of [spy,engineer])assert(p.owned&&p.spawned&&!p.dead&&p.hp===100);
        assert.deepEqual(r.input.ids,enemy?[spy.id]:[spy.id,engineer.id].sort((a,b)=>a-b));
        assert.deepEqual(r.input.clicked,[{orderType:friendly?OrderType.Repair:OrderType.Occupy,id:work}]);
        assert.equal(r.input.pointer,friendly?PointerType.RepairMove:PointerType.Occupy);
        assert.equal(r.input.early.spy.task,friendly?null:"InfiltrateBuildingTask");
        assert.equal(r.input.early.engineer.task,enemy?null:race?"CaptureBuildingTask":"RepairBuildingTask");
        assert.equal(r.contact.friendly,!enemy);assert.equal(r.contact.hp,friendly?400:200);
        assert.equal(r.contact.owner,race?"Blue":r.initial.owner);assert.equal(r.contact.bonus,enemy);
        assert.equal(r.contact.credits,1000);assert.equal(r.after.credits,1000);assert.equal(r.after.tick-r.contact.tick,150);
        assert.equal(r.after.owner,r.contact.owner);assert.equal(r.after.hp,r.contact.hp);assert.equal(r.after.bonus,enemy);
        assert.deepEqual(r.after.events,r.contact.events);
        const entry={kind:"entry",source:enemy?spy.id:engineer.id,tick:r.contact.tick-1};
        const effect=friendly?{kind:"repair",owner:"Blue",tick:r.contact.tick-1}:race?
            {kind:"capture",oldOwner:"Amber",owner:"Blue",tick:r.contact.tick-1}:
            {kind:"infiltration",source:spy.id,tick:r.contact.tick-1};
        assert.deepEqual(r.after.events,[entry,effect]);
        if(enemy){
            assert.equal(r.after.spy.id,spy.id);assert(!r.after.spy.owned&&!r.after.spy.spawned);
            assert.equal(r.after.engineer.id,engineer.id);assert(r.after.engineer.owned&&r.after.engineer.spawned&&!r.after.engineer.dead&&r.after.engineer.hp===100);
            assert(r.after.spyInside.length>0);assert.equal(r.after.spyInside.at(-1),r.contact.tick-1);assert.equal(r.raw,null);
        }else{
            assert.equal(r.after.engineer.id,engineer.id);assert(!r.after.engineer.owned&&!r.after.engineer.spawned);
            assert.equal(r.after.spy.id,spy.id);assert(r.after.spy.owned&&r.after.spy.spawned&&!r.after.spy.dead&&r.after.spy.hp===100);
            assert.equal(r.after.spy.task,null);assert.notDeepEqual(r.after.spy.at,[25,22]);
            if(race){
                assert.equal(r.contact.spy.task,"InfiltrateBuildingTask");assert.deepEqual(r.contact.spyInside,[]);
                assert(r.after.spyInside.length>0&&r.after.spyInside[0]>r.contact.tick&&r.after.spyInside.at(-1)<r.after.tick);
            }else{assert.deepEqual(r.after.spy.at,spy.at);assert.deepEqual(r.after.spyInside,[]);}
            assert(r.raw);assert.deepEqual(r.raw.spy,r.after.spy);assert.deepEqual(r.raw.spyInside,r.after.spyInside);
            assert.deepEqual(r.raw.events,r.after.events);assert.equal(r.raw.owner,r.after.owner);assert.equal(r.raw.hp,r.after.hp);
            assert(!r.raw.bonus);assert.equal(r.raw.credits,1000);
        }
        assert.equal(r.paid,160);assert.equal(r.scout.rank,enemy?1:0);assert.equal(r.scout.owner,"Blue");assert.equal(r.scout.hp,100);assert.equal(r.scout.value,160);
        assert.equal(r.produced.length,1);assert.equal(r.produced[0].id,r.scout.id);assert.equal(r.produced[0].rank,r.scout.rank);assert.equal(r.produced[0].value,160);
        console.log(JSON.stringify({opts,...r}));
    }
    assert.deepEqual(errors,[]);
    console.log("8 offline Chromium authored cooperative spy scenarios passed; no page errors, sockets or external requests");
}finally{await browser.close();}
