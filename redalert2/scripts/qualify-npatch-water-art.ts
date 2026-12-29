import { chromium } from "playwright";
import assert from "node:assert/strict";
import type { WaterArtCase } from "../src/test/helpers/NpatchWaterArt";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-water-art.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--enable-unsafe-swiftshader"]});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runWaterArt==="function");
    for(const edition of ["extended-169","none"] as const)
        for(const kind of ["enabled","disabled","omitted","simple-deployer","missing-image","missing-type","shp-alt","hover"] as WaterArtCase[]){
            const r=await page.evaluate(o=>(window as any).runWaterArt(o.edition,o.kind),{edition,kind});
            const enabled=edition==="extended-169"&&(kind==="enabled"||kind==="hover");
            assert.deepEqual(r.creates,enabled?["dry","wet"]:["dry"]);
            assert(r.states.every((s:any)=>s.unchanged));
            for(const pixel of r.pixels){
                const alt=enabled&&(pixel.label==="surface"||pixel.label==="surface-again");
                assert.deepEqual(pixel.rgba,alt?[0,255,0,255]:[255,0,0,255],JSON.stringify({edition,kind,pixel}));
            }
            if(kind==="hover")assert(r.states[0].height>0);
            console.log(JSON.stringify({edition,kind,...r}));
        }
    assert.deepEqual(errors,[]);
    console.log("16 offline Chromium water-art scenes passed; center GPU pixels match body visibility, no page errors, external requests or sockets");
}finally{await browser.close();}
