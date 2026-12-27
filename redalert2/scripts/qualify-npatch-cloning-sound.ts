import {chromium} from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-cloning-sound.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-gpu-sandbox"]});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):u.pathname==="/"?r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'}):r.abort();});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runCloningSound==="function");
    const cases=["authored","stock","no-key","none-key","blocked","nonclone","custom","phobos","remote"] as const;
    let failed=0;
    for(const mode of cases){
        try{
            const a=await page.evaluate(m=>(window as any).runCloningSound(m),mode);
            console.log("TRACE",JSON.stringify(a));assert.deepEqual(errors,[]);
            const paid=a.events.filter((e:any)=>e.paid),clones=a.events.filter((e:any)=>!e.paid);
            const owner=mode==="remote"?"Amber":"Blue";
            const near=mode==="remote"?["VATFOREIGN"]:mode==="nonclone"?[]:mode==="custom"?["CUSTOM"]:mode==="blocked"?["VATRIGHT"]:["VATLEFT","VATRIGHT"];
            assert.deepEqual(a.initial,{credits:1000,events:0,sounds:0});
            assert.equal(paid.length,1);assert.equal(paid[0].owner,owner);assert.equal(paid[0].source,null);
            assert.ok(a.events.every((e:any)=>e.owner===owner&&e.name==="SCOUT"&&e.spawned));
            assert.deepEqual(clones.map((e:any)=>e.near),near);assert.equal(a.credits,900);assert.equal(a.scoutCount,(mode==="remote"?1:2)+clones.length);
            assert.deepEqual(a.generated.map((e:any)=>e.id),a.events.map((e:any)=>e.id));
            const voice=a.voices.filter((v:any)=>v.name==="ProbePaidVoice");
            assert.deepEqual(voice.map((v:any)=>[v.listener,v.unit]),mode==="phobos"?[["Blue",paid[0].id]]:[]);
            const sounds=a.voices.filter((v:any)=>v.name!=="ProbePaidVoice");
            const expected=mode==="authored"||mode==="phobos"?["Blue:ProbeVatLeft:VATLEFT","Blue:ProbeVatRight:VATRIGHT","Amber:ProbeVatRight:VATRIGHT"]:
                mode==="blocked"?["Blue:ProbeVatRight:VATRIGHT","Amber:ProbeVatRight:VATRIGHT"]:mode==="remote"?["Amber:ProbeForeign:VATFOREIGN"]:[];
            assert.deepEqual(sounds.map((v:any)=>[v.listener,v.name,v.target].join(":")),expected);
            assert.ok(sounds.every((v:any)=>v.owner===owner&&v.channel==="Effect"&&v.volume===1&&v.loops===0&&clones.some((e:any)=>e.id===v.unit&&e.sourceId===v.targetId)));
            if(expected.length||process.argv.includes("--require-source"))
                assert.deepEqual(clones.map((e:any)=>e.source),near);
            console.log("PASS",mode,"paid",paid.length,"clones",clones.length,"symbolic cue count",sounds.length,"hashes",a.rows.length);
        }catch(e){failed++;console.error("FAIL",mode,String(e));}
    }
    console.log("RESULT",cases.length-failed,"pass",failed,"fail",browser.version(),"symbolic no media");
    if(failed)process.exitCode=1;
}finally{await browser.close();}
