import {chromium} from "playwright";
import assert from "node:assert/strict";
import {aresWaterImageCases,expectedAresWaterImage,runAresWaterImageVisual} from "../src/test/helpers/AresWaterImageVisual";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-waterimage-visual.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--enable-unsafe-swiftshader"]});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[],external:string[]=[],sockets:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4277";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.origin);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:js});
        if(u.pathname!=="/"){errors.push("unexpected local path "+u.pathname);return r.abort();}
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{sockets.push("socket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runAresWaterImageVisual==="function");
    for(const kind of aresWaterImageCases){
        const {pixels,...r}=await page.evaluate(k=>(window as any).runAresWaterImageVisual(k),kind) as ReturnType<typeof runAresWaterImageVisual>&{pixels:{label:string;rgba:number[]}[]};
        assert.deepEqual(r,runAresWaterImageVisual(kind));const mode=expectedAresWaterImage(kind),enabled=mode!=="none";
        assert.deepEqual(r.creates,enabled?[{resource:"dry",hva:"dry-hva"},{resource:"wet",hva:kind==="alt-nohva"?null:"wet-hva"}]:[{resource:"dry",hva:"dry-hva"}]);
        assert(r.states.every(s=>s.unchanged));assert(r.metadata.rulesUnchanged&&r.metadata.artUnchanged);
        assert.deepEqual(pixels.map(p=>p.label),r.states.map(s=>s.label));
        for(const sample of pixels){const wet=enabled&&(sample.label==="surface"||sample.label==="surface-again"||(mode==="npatch"&&sample.label==="ground-over-water"));
            assert.deepEqual(sample.rgba,wet?[0,255,0,255]:[255,0,0,255]);}
        console.log(JSON.stringify({kind,mode,...r,pixels}));
    }
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(sockets,[]);await page.close();
    console.log(JSON.stringify({pass:true,cases:aresWaterImageCases.length,chromium:browser.version(),errors,external,sockets}));
}finally{await browser.close();}
