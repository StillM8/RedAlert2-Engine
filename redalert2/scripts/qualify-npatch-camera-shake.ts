import {chromium} from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-camera-shake.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));const script=await b.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-gpu-sandbox"]});
try{const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountCameraShake==="function");
    const f=[5,-3],i=[-7,4];const cases:Array<[any,number[][]]>=[
      [{mode:"both",view:"both"},[f,i]],[{mode:"both",view:"source"},[f,i]],[{mode:"both",view:"target"},[i]],[{mode:"both",view:"neither"},[i]],
      [{mode:"localImpact",view:"source"},[]],[{mode:"localImpact",view:"target"},[i]],
      [{mode:"destruction",view:"target",hp:128,threshold:64},[[9,9]]],[{mode:"destruction",view:"target",hp:256,threshold:64},[[12,12]]],
      [{mode:"destruction",view:"target",hp:64,threshold:64},[]],[{mode:"destruction",view:"neither"},[]],[{mode:"destruction",threshold:-1},[]],
      [{mode:"animation"},[i,i]],[{edition:"none",mode:"both"},[]],[{mode:"wrongSection"},[]],[{mode:"both",reducedMotion:true},[]],
      [{mode:"storm",view:"neither"},[i]],[{mode:"storm",view:"neither",superLocal:true},[]],[{mode:"dominator",view:"target",superLocal:true},[i]],[{mode:"dominator",view:"neither",superLocal:true},[]]];
    for(const [args,xy] of cases){await page.evaluate(v=>(window as any).mountCameraShake(v),args);await page.getByRole("button").click();assert.deepEqual(errors,[]);
        const s=await page.evaluate(()=>(window as any).readCameraShake());assert.deepEqual(s.frames.map((p:any)=>p.red),xy);assert.deepEqual(s.frames.map((p:any)=>p.matrix),xy);
        for(const p of s.frames)assert.deepEqual(p.green,[0,0]);assert.deepEqual(s.expire,[0,0]);assert.deepEqual(s.last,s.initial);
        if(args.mode==="storm"||args.mode==="dominator"){assert.equal(s.game.hp,97);assert.equal(s.game.impacts[0].wh,"SuperPulse");}
        else if(args.mode==="destruction")assert.equal(s.game.losses,1);else assert.equal(s.game.shots.length,1);
        console.log("PASS",JSON.stringify(args),JSON.stringify(s.frames.map((p:any)=>[p.i,p.red,p.green])));}
    await page.evaluate(()=>(window as any).disposeCameraShake());console.log("PASS Chromium",browser.version(),cases.length,"authored F10 gameplay/GPU camera cases, steady UI, no page errors/external requests");
}finally{await browser.close();}
