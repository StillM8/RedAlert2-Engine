import {chromium} from "playwright";
import assert from "node:assert/strict";
import type {SabotageOwnershipOptions} from "../src/test/helpers/NpatchSabotageOwnershipIncoming";
import {OrderType} from "../src/game/order/OrderType";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-sabotage-ownership-incoming.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runSabotageOwnership==="function");
    for(const edition of ["extended-169","none"] as const)for(const kind of ["capture","garrison","hostile","force-friendly","ordinary-capture","force-capture","attack-move-capture"] as const){
        const opts:SabotageOwnershipOptions={edition,kind},r=await page.evaluate(o=>(window as any).runSabotageOwnership(o),opts),{actor,helper,building}=r.initial;
        const capture=kind==="capture"||kind==="ordinary-capture"||kind==="force-capture"||kind==="attack-move-capture",garrison=kind==="garrison",force=kind==="force-friendly"||kind==="force-capture",ordinary=kind==="ordinary-capture";
        const preserve=ordinary||(edition==="extended-169"&&!force&&(capture||garrison));
        assert(building.present&&!building.dead&&building.hp===200&&!building.charged);
        assert.equal(building.owner,garrison?"@@NEUTRAL@@":kind==="force-friendly"?"Blue":"Amber");
        assert.deepEqual(r.initial.events,[]);assert.deepEqual(r.initial.chargeTicks,[]);
        assert.deepEqual(r.clicks,[{orderType:force?OrderType.ForceAttack:kind==="attack-move-capture"?OrderType.AttackMove:OrderType.Attack,id:building.id}]);
        assert.equal(r.begun.actor.task,ordinary?"AttackTask":"PlantC4Task");
        if(!ordinary){
            assert.equal(r.descriptor.type,"unclassified-task");assert.equal(r.activeRestoreError,"Error: Cannot restore unit order task unclassified-task");assert(r.activeUnchanged);
            if(edition==="extended-169"){
                assert.equal(r.descriptor.kind,"npatch-plant-c4");assert.equal(r.descriptor.targetId,building.id);assert.equal(r.descriptor.forceAttack,force);
            }else assert(!("kind" in r.descriptor)&&!("forceAttack" in r.descriptor));
        }else assert.equal(r.activeRestoreError,null);
        assert.equal(r.begun.building.owner,building.owner);assert.deepEqual(r.begun.chargeTicks,[]);assert.deepEqual(r.begun.shots,[]);
        if(capture||garrison){
            const c=r.changed;assert(c);assert.equal(c.building.id,building.id);assert.equal(c.building.owner,"Blue");assert(c.building.hp===200&&c.building.present&&!c.building.dead&&!c.building.charged);
            assert.equal(c.actor.task,ordinary?"AttackTask":"PlantC4Task");
            assert.deepEqual(c.actorInside,[]);assert.deepEqual(c.chargeTicks,[]);assert.deepEqual(c.shots,[]);
            assert.deepEqual(c.events,[{kind:"entry",tick:c.tick-1,source:helper.id,owner:building.owner},
                garrison?{kind:"garrison",tick:c.tick-1,owner:"Blue"}:{kind:"capture",tick:c.tick-1,oldOwner:building.owner,owner:"Blue"}]);
            assert.deepEqual(c.building.roster,garrison?[helper.id]:[]);assert.equal(c.helper.id,helper.id);assert.equal(c.helper.owner,"Blue");assert.equal(c.helper.owned,garrison);
            assert(!c.helper.spawned&&c.helper.hp===100&&!c.helper.dead);
        }else assert.equal(r.changed,null);
        const a=r.after,op=a.actor,b=a.building,h=a.helper;
        assert.equal(op.id,actor.id);assert.equal(op.owner,"Blue");assert(op.owned&&op.spawned&&op.hp===100&&!op.dead&&op.task===null);assert.notDeepEqual(op.at,[25,22]);
        assert.deepEqual(a.shots,[]);
        if(preserve){
            assert.equal(b.id,building.id);assert.equal(b.owner,"Blue");assert(b.hp===200&&b.present&&!b.dead&&!b.charged);
            assert.deepEqual(b.roster,garrison?[helper.id]:[]);assert.deepEqual(a.chargeTicks,[]);assert.deepEqual(a.events,r.changed.events);
            assert.equal(h.id,helper.id);assert.equal(h.owner,"Blue");assert.equal(h.owned,garrison);assert(!h.spawned&&h.hp===100&&!h.dead);
            if(!ordinary)assert(a.actorInside.length>0&&a.actorInside[0]>r.changed.tick&&a.actorInside.at(-1)<a.tick);
        }else{
            assert.equal(b.id,building.id);assert.equal(b.owner,(capture||garrison||kind==="force-friendly")?"Blue":"Amber");
            assert(b.hp===0&&!b.present&&b.dead&&!b.charged);assert.deepEqual(b.roster,[]);assert(a.chargeTicks.length>0&&a.actorInside.length>0);
            if(r.changed)assert(a.chargeTicks[0]>r.changed.tick);
            const death=a.events.filter((e:any)=>e.kind==="destroy"&&e.id===building.id);assert.equal(death.length,1);
            assert.equal(death[0].targetOwner,b.owner);assert.equal(death[0].by,"Blue");assert.equal(death[0].source,actor.id);
            assert(death[0].tick>=a.chargeTicks[0]);assert(a.events.some((e:any)=>e.kind==="entry"&&e.source===actor.id));
            assert.equal(h.id,helper.id);
            if(garrison){assert(!h.owned&&!h.spawned&&h.hp===0&&h.dead);assert(a.events.some((e:any)=>e.kind==="destroy"&&e.id===helper.id&&e.by==="Blue"&&e.source===actor.id));}
            else{assert.equal(h.owned,!capture);assert.equal(h.spawned,!capture);assert(h.hp===100&&!h.dead);}
        }
        assert.deepEqual(r.followUp.at,[21,23]);assert.equal(r.followUp.id,actor.id);assert.equal(r.followUp.task,null);
        console.log(JSON.stringify({opts,...r}));
    }
    for(const edition of ["extended-169","none"] as const)for(const kind of ["ally-transfer","hostile-transfer","destroyed"] as const){
        const opts:SabotageOwnershipOptions={edition,kind},r=await page.evaluate(o=>(window as any).runSabotageOwnership(o),opts);
        const b=r.after.building,deaths=r.after.events.filter((e:any)=>e.kind==="destroy"&&e.id===b.id);
        assert.deepEqual(r.clicks,[{orderType:OrderType.Attack,id:b.id}]);
        assert.equal(r.begun.building.owner,"Amber");assert.equal(r.changed.actor.task,"PlantC4Task");
        assert.deepEqual(r.changed.actorInside,[]);assert.deepEqual(r.changed.chargeTicks,[]);
        assert.equal(r.followUp.id,r.initial.actor.id);assert(r.followUp.owned&&r.followUp.spawned&&!r.followUp.dead&&r.followUp.hp===100);
        assert.equal(r.followUp.task,null);assert.deepEqual(r.followUp.at,[21,23]);
        if(kind==="destroyed"){
            assert(!r.changed.building.present&&r.changed.building.dead&&!b.present&&b.dead);
            assert.deepEqual(r.after.chargeTicks,[]);assert.deepEqual(r.after.events,r.changed.events);
            assert.equal(deaths.length,1);assert.equal(deaths[0].source,null);
        }else{
            assert.equal(r.changed.building.owner,"Azure");assert.equal(r.changed.building.hp,200);
            if(kind==="ally-transfer"&&edition==="extended-169"){
                assert.equal(b.hp,200);assert(b.present&&!b.dead&&!b.charged);
                assert.deepEqual(r.after.chargeTicks,[]);assert.deepEqual(r.after.events,[]);
            }else{
                assert(!b.present&&b.dead&&b.hp===0);assert(r.after.chargeTicks[0]>r.changed.tick);
                assert.equal(deaths.length,1);assert.equal(deaths[0].source,r.initial.actor.id);assert.equal(deaths[0].targetOwner,"Azure");
            }
        }
        console.log(JSON.stringify({opts,...r}));
    }
    assert.deepEqual(errors,[]);
    console.log("20 offline Chromium authored sabotage ownership scenarios passed, including active task refusal and profile force descriptors; no page errors, sockets or external requests");
}finally{await browser.close();}
