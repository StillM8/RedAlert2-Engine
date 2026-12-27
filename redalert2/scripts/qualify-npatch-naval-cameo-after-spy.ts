import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-naval-cameo-after-spy.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    const origin="http://127.0.0.1:4479";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runNavalCameoAfterSpy==="function");
    for(const stock of [false,true])for(const explicitNaval of [false,true]){
        const r=await page.evaluate(([s,n])=>(window as any).runNavalCameoAfterSpy(s,n),[stock,explicitNaval]);
        assert.equal(r.browser,true);assert.equal(r.paid,600);assert.equal(r.noticeCount,1);
        assert.equal(r.notice.source,r.spyId);assert.equal(r.notice.target,r.targetId);
        assert.equal(r.notice.sourceOwner,"Blue");assert.equal(r.notice.targetOwner,"Amber");
        assert.equal(r.targetOwner,"Amber");assert.equal(r.targetAlive,true);
        const pre=[0,1,0,1],post=[1,1,Number(explicitNaval),1],enemy=[0,0,0,1];
        assert.deepEqual(r.pre.map((u:any)=>u.rank),pre);assert.deepEqual(r.post.map((u:any)=>u.rank),post);
        const factoryIds=[r.factoryIds[0],r.factoryIds[0],r.factoryIds[1],r.factoryIds[1]];
        for(const births of [r.pre,r.post]){
            assert.deepEqual(births.map((u:any)=>u.value),[75,75,75,75]);
            assert.deepEqual(births.map((u:any)=>u.deliveringFactoryId),factoryIds);
            assert.deepEqual(births.map((u:any)=>u.terrain),[13,13,9,9]);
            assert(births.every((u:any)=>u.paid&&u.owner==="Blue"));
        }
        assert.equal(new Set([...r.pre,...r.post].map(u=>u.id)).size,8);
        const check=(sample:any,ranks:number[],flags:boolean[])=>{
            assert.deepEqual(sample.local.flags,flags);assert.deepEqual(sample.enemy.flags,[false,false]);
            assert.deepEqual(sample.local.country,["LANDRANK","SEARANK"]);assert.deepEqual(sample.enemy.country,["SEARANK"]);
            for(const [side,expected] of [[sample.local,ranks],[sample.enemy,enemy]] as const){
                assert.deepEqual(side.images.map((i:any)=>i.queue),[3,3,5,5]);
                assert.deepEqual(side.images.map((i:any)=>Number(i.alternate)),expected);
                assert.deepEqual(side.images.map((i:any)=>i.frame),expected.map((v:number,i:number)=>2*i+v));
                assert.deepEqual(side.images.map((i:any)=>i.pixel),expected.map((v:number,i:number)=>2*i+v+1));
                assert(side.images.every((i:any)=>i.mesh&&i.visible));
            }
        };
        for(const sample of [r.initial,r.beforeSpy])check(sample,pre,[false,false]);
        for(const sample of [r.notice.read,r.afterSpy,r.final])check(sample,post,[true,explicitNaval]);
        assert.deepEqual(r.beforeSpy.enemy,r.final.enemy);
        if(!explicitNaval)assert.deepEqual(r.beforeSpy.local.images.slice(2),r.final.local.images.slice(2));
        console.log(JSON.stringify({stock,explicitNaval,spyTick:r.notice.tick,paid:r.paid,pre:r.pre,post:r.post,initial:r.initial,afterSpy:r.afterSpy}));
    }
    assert.deepEqual(errors,[]);
    console.log("4 offline #169/stock naval cameo scenarios; 32 real paid deliveries with synthetic SHP mesh frames; no page errors, external resources or sockets");
}finally{await browser.close();}
