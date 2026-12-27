import {chromium} from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-impact-ripple.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-gpu-sandbox"]});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});page.on("pageerror",e=>{errors.push(e.message);console.error(e.stack);});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});await page.goto(origin);
    await page.waitForFunction(()=>typeof(window as any).mountImpactRipple==="function");
    const cases:Array<[string,string,string,boolean,number]>=[
      ["extended-169","yes","ordinary",false,1],["extended-169","yes","ordinary",true,1],["extended-169","yes","animation",false,1],["extended-169","no","animation",false,0],
      ["none","yes","ordinary",false,0],["extended-169","missing","ordinary",false,0],["extended-169","yes","particle",false,0],["extended-169","yes","legacy",false,0]];
    for(const [edition,flag,mode,edge,count] of cases){
        await page.evaluate(a=>(window as any).mountImpactRipple(a),[edition,flag,mode,edge]);await page.getByRole("button").click();
        const s=await page.evaluate(()=>(window as any).readImpactRipple());assert.deepEqual(errors,[]);assert.equal(s.frames.length,count);assert.equal(s.rings.length,count);
        assert.ok(s.state.hp[4]<1000);if(mode==="animation")assert.ok(s.impacts.filter((i:any)=>i.wh==="GlowWH").length>0);
        if(mode==="legacy")assert.ok(s.anims.some((a:any)=>a.name==="IONRING"&&a.radius===4));
        for(const f of s.frames){assert.ok(f.early.changed>0 && f.mid.changed>0,JSON.stringify(f));assert.ok(f.mid.max>f.early.max&&f.mid.min>f.early.min,JSON.stringify(f));
            assert.equal(f.early.foreign+f.mid.foreign+f.early.outside+f.mid.outside,0);assert.equal(f.end.changed,0);assert.equal(f.removed,1);}
        console.log("PASS",edition,flag,mode,edge,JSON.stringify(s.frames));
    }
    await page.evaluate(()=>(window as any).disposeImpactRipple());console.log("PASS Chromium",browser.version(),"8 offline F17 scenes; ordinary impacts/real damage and GPU framebuffer displacement, no page errors/external requests");
}finally{await browser.close();}
