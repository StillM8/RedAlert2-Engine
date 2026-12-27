import {chromium} from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-animation-combat.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[],missingDiagnostics:string[]=[];page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()!=="error")return;const msg=m.text();
        if(msg.startsWith('[Diag] Unknown warhead "AbsentWH". hasSection=false.'))missingDiagnostics.push(msg);else errors.push(msg);});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});await page.goto(origin);
    await page.waitForFunction(()=>typeof(window as any).mountAnimationCombat==="function");
    const cases:Array<[any[],string|null,number,number,number]>=[
      [["extended-169","INVISO"],"GlobalWH",72,0,0],[["extended-169","PROBEGLOW"],"GlobalWH",72,0,0],
      [["none","INVISO"],"LegacyWH",90,0,0],[["none","PROBEGLOW"],"GlobalWH",72,0,0],
      [["extended-169","INVISO","named"],"CustomWH",84,0,0],[["extended-169","PROBEGLOW","missing"],null,96,0,0],
      [["extended-169","INVISO","emp"],"PulseWH",96,0,0],[["extended-169","PROBEGLOW","named",8],"CustomWH",0,0,1],
      [["none","PROBEGLOW","named",8],"CustomWH",0,1,1],[["extended-169","PROBEGLOW","named",8,12],"CustomWH",0,1,1],
      [["extended-169","INVISO","default",8,4,true],"GlobalWH",0,0,1]];
    for(const [args,wh,hp,kills,losses] of cases){
        const countBefore=missingDiagnostics.length;
        await page.evaluate(a=>(window as any).mountAnimationCombat(a),args);await page.getByRole("button",{name:"Fire",exact:true}).click();
        const s=await page.evaluate(()=>(window as any).readAnimationCombat());assert.deepEqual(errors,[]);assert.equal(missingDiagnostics.length-countBefore,args[2]==="missing"?2:0);assert.equal(s.shots.length,1);assert.equal(s.hp,hp);assert.equal(s.kills,kills);assert.equal(s.losses,losses);
        assert.equal(s.score,75*kills);const after=s.impacts.slice(1);if(wh){assert.ok(after.length>0);assert.ok(after.every((i:any)=>i.wh===wh));}else assert.equal(after.length,0);
        if(wh==="PulseWH"){assert.ok(after.every((i:any)=>i.pulse===12));assert.equal(s.pulse,0);}
        if(args[5]===true)assert.deepEqual(s.neighbors,[200,176]);
        console.log("PASS",JSON.stringify({args,wh,hp,kills,losses,score:s.score,xp:s.xp,impacts:s.impacts.map((i:any)=>[i.tick,i.wh,i.hp,i.pulse])}));
    }
    await page.evaluate(()=>(window as any).mountAnimationCombat(["extended-169","INVISO","default",20]));
    await page.getByRole("button",{name:"Resume after first animation tick"}).click();
    const r=await page.evaluate(()=>(window as any).readAnimationCombat());assert.deepEqual(errors,[]);assert.equal(r.before.hp,4);assert.equal(r.active,1);assert.equal(r.after.hp,0);assert.equal(r.after.kills,0);assert.equal(r.after.losses,1);assert.equal(r.equal,45);
    console.log("PASS Chromium",browser.version(),"11 authored live single orders plus strict mid-animation restore and 45 subsequent matching turns; no external requests/page errors; only expected nonexistent-warhead diagnostics");
}finally{await browser.close();}
