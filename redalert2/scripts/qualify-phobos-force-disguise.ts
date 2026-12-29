import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundled=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-force-disguise.browser.ts"],target:"browser",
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
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountForceDisguise==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountForceDisguise(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readForceDisguise());
    const events=()=>page.evaluate(()=>(window as any).forceDisguiseEvents());
    const trace=(n:number)=>page.evaluate(x=>(window as any).forceDisguiseTrace(x),n);
    const cleared=()=>page.evaluate(()=>(window as any).forceDisguiseWaitClear());
    const airborne=()=>page.evaluate(()=>(window as any).forceDisguiseWaitAirborne());
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const matrix:any[]=[];
    for(const [cfg,weapon,hp] of [
        [{slot:"1"},"Alternate",460],[{slot:"+1"},"Alternate",460],[{slot:"0"},"Main",490],
        [{},"Main",490],[{slot:"-1"},"Main",490],[{slot:"invalid"},"Main",490],
        [{slot:"1",stock:true},"Main",490],[{slot:"1",stock:true,npatch:true},"Main",490],[{slot:"1",npatch:true},"Alternate",460],
        [{slot:"1",plain:true},"Main",490],[{slot:"1",blocked:true},null,500],[{slot:"-1",blocked:true},"Main",490],
        [{slot:"0",blockedPrimary:true},null,500],[{slot:"-1",blockedPrimary:true},"Alternate",460],
    ] as const){
        await mount(cfg);const before=(await trace(2))[1],plain=!!(cfg as any).plain;assert.equal(before.hp,500);
        assert.equal(before.disguise,!plain);assert.equal(before.detected,!plain);assert.equal(before.appearance,plain?null:"FACE");
        await press("Attack target");const after=(await trace(60))[59],e=await events();assert.equal(after.hp,hp);
        assert.deepEqual(e.shots.map((s:any)=>s.name),weapon?[weapon]:[]);assert.deepEqual(e.damage.map((x:any)=>x.amount),weapon?[500-hp]:[]);
        assert.equal(after.disguise,weapon?false:!plain);matrix.push({cfg,before,after,events:e});
    }
    await mount({slot:"1"});assert.equal((await trace(2))[1].disguise,true);await press("Remove disguise");const clear=await cleared(),clearEvents=await events();
    assert.equal(clear.hp,500);assert.deepEqual(clearEvents.shots.map((x:any)=>x.name),["RemoveLook"]);assert.deepEqual(clearEvents.impacts,["RemoveWH"]);
    await press("Attack target");const afterClear=(await trace(60))[59],afterClearEvents=await events();
    assert.equal(afterClear.hp,490);assert.deepEqual(afterClearEvents.shots.map((x:any)=>x.name),["RemoveLook","Main"]);
    await mount({slot:"1"});assert.equal((await trace(2))[1].disguise,true);await press("Attack target");const hit=(await trace(60))[59];
    assert.equal(hit.hp,460);assert.equal(hit.disguise,false);await press("Attack target");const followup=(await trace(60))[59],followEvents=await events();
    assert.equal(followup.hp,450);assert.deepEqual(followEvents.shots.map((x:any)=>x.name),["Alternate","Main"]);
    await mount({slot:"1",delay:true});await trace(2);await press("Attack target");const before=await airborne();
    assert.equal(before.hp,500);assert.equal(before.disguise,true);assert.deepEqual(before.projectiles.map((x:any)=>x.name),["ShotB"]);
    assert.deepEqual((await events()).shots.map((x:any)=>x.name),["Alternate"]);await press("Save battle");
    const rows=await trace(70),e=await events();assert.equal(rows[69].hp,460);assert.equal(rows[69].disguise,false);
    await press("Attack target");const second=await trace(55);assert.equal(second[54].hp,450);
    await press("Load fresh battle");assert.deepEqual(await read(),before);assert.deepEqual(await trace(70),rows);
    const restored=await events();assert.deepEqual(restored.damage,e.damage);assert.deepEqual(restored.impacts,e.impacts);
    await press("Attack target");assert.deepEqual(await trace(55),second);
    const finalEvents=await events();assert.deepEqual(finalEvents.shots.filter((x:any)=>x.tick>=before.tick).map((x:any)=>x.name),["Main"]);
    await page.evaluate(()=>(window as any).closeForceDisguise());assert.deepEqual(errors,[]);
    console.log("PASS: 17 authored offline Chromium battles: actual detected logical disguise, ordinary 0/1 weapon slot selection, armor legality/no alternate shot, stock/profile/plain, zero-damage remove, ordinary followup and strict 70+55 airborne continuation. No external requests or page errors.",browser.version(),JSON.stringify({matrix,clear,clearEvents,afterClear,afterClearEvents,hit,followup,followEvents,checkpoint:{before,last:rows[69],secondLast:second[54],events:finalEvents}}));
} finally {await browser.close();}
