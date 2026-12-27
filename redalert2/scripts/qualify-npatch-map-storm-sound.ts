import {chromium} from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-map-storm-sound.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-gpu-sandbox"]});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):u.pathname==="/"?r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'}):r.abort();});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runMapStormSound==="function");
    const cases=["map-only","layered","inherited","stock","absent","wrong-section","dual","canonical-only","disabled","multiple"] as const;
    let failed=0;
    for(const mode of cases){
        try{
            const [a,silent]=await page.evaluate(m=>[(window as any).runMapStormSound(m,true),(window as any).runMapStormSound(m,false)],mode);
            console.log("TRACE",JSON.stringify({a,silent}));
            const expected=mode==="map-only"||mode==="layered"?["MapBolt"]:mode==="inherited"?["ExtraBolt"]:
                mode==="dual"?["CanonicalBolt"]:mode==="multiple"?["MapBolt","MapBoltTwo"]:["GlobalBolt"];
            assert.deepEqual(errors,[]);assert.equal(a.rule.name,"MAP_STORM");assert.equal(a.rule.index,1);assert.equal(a.rule.type,"LightningStorm");assert.equal(a.rule.aresPresent,mode==="dual"||mode==="canonical-only");
            assert.equal(a.before.events,0);
            const activation=a.events.filter((e:any)=>e.kind==="activate"),manifest=a.events.filter((e:any)=>e.kind==="manifest"),strikes=a.events.filter((e:any)=>e.kind==="strike");
            assert.equal(activation.length,1);assert.equal(activation[0].source,"MAP_STORM");assert.equal(activation[0].owner,"Blue");
            assert.equal(manifest.length,1);assert.equal(strikes.length,3);assert.equal(a.finalHp,285);
            assert.deepEqual(a.sounds.filter((e:any)=>e.kind==="manifest").map((e:any)=>e.name),["GlobalIntro"]);
            const sounds=a.sounds.filter((e:any)=>e.kind==="strike");
            assert.equal(sounds.length,strikes.length);assert.deepEqual(sounds.map((e:any)=>e.tick),strikes.map((e:any)=>e.tick));
            assert.deepEqual(sounds.map((e:any)=>e.position),strikes.map((e:any)=>e.position));
            assert.ok(sounds.every((e:any)=>expected.includes(e.name)&&e.channel==="Effect"&&e.source==="Blue"&&e.volume===1&&e.loops===0),JSON.stringify(sounds));
            if(expected[0]!=="GlobalBolt")assert.ok(strikes.every((s:any)=>JSON.stringify(s.authored)===JSON.stringify(expected)));
            assert.equal(a.fxCalls.filter((f:any)=>f.name==="ProbeCloud").length,3);assert.equal(a.fxCalls.filter((f:any)=>f.name==="ProbeBolt").length,3);
            assert.deepEqual(silent.fxCalls,[]);assert.deepEqual(silent.sounds,[]);assert.deepEqual(a.events,silent.events);assert.deepEqual(a.hashes,silent.hashes);assert.deepEqual(a.hitPoints,silent.hitPoints);
            console.log("PASS",mode,"map storm",activation[0].tick,"strike ticks",strikes.map((e:any)=>e.tick),"names",sounds.map((e:any)=>e.name),"hashes",a.hashes.length);
        }catch(e){failed++;console.error("FAIL",mode,String(e));}
    }
    console.log("RESULT",cases.length-failed,"pass",failed,"fail",browser.version(),"symbolic no media");
    if(failed)process.exitCode=1;
}finally{await browser.close();}
