// Authored startup art only. No game files, no CDN and no external requests.
import assert from "node:assert/strict";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { packMix } from "./fixtures/profile-shell-art";
const manifestCase=process.argv.includes("--manifest-fallback");
const build=await Bun.build({entrypoints:[fileURLToPath(new URL("./fixtures/served-splash.browser.ts",import.meta.url))],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!build.success)throw new Error(build.logs.join("\n"));
const js=await build.outputs[0].text();
const png=(r:number,g:number,b:number)=>{
    const uint=(i:number)=>{const a=Buffer.alloc(4);a.writeUInt32BE(i>>>0);return a};
    function chunk(name:string,bytes:Buffer){
        const data=Buffer.concat([Buffer.from(name),bytes]);let crc=0xffffffff;
        for(const byte of data){crc^=byte;for(let i=0;i<8;i++)crc=(crc>>>1)^((crc&1)?0xedb88320:0);}
        return Buffer.concat([uint(bytes.length),data,uint(crc^0xffffffff)]);
    }
    const header=Buffer.concat([uint(2),uint(2),Buffer.from([8,2,0,0,0])]);
    const row=Buffer.from([0,r,g,b,r,g,b]);return Buffer.concat([Buffer.from("89504e470d0a1a0a","hex"),chunk("IHDR",header),chunk("IDAT",deflateSync(Buffer.concat([row,row]))),chunk("IEND",Buffer.alloc(0))]);
};
const origin="http://127.0.0.1:19774", base=[67,92,213], fallback=[28,32,40], external:string[]=[],errors:string[]=[];
const complete=["language.mix","multi.mix","ra2.mix","langmd.mix","multimd.mix","ra2md.mix","expandmd95.mix","GLSL.PNG"];
const cases=manifestCase?[
    {id:"manifest-null",paths:[...complete,null],rgb:[31,177,89],reads:0,archives:0},
    {id:"manifest-number",paths:[...complete,42],rgb:[31,177,89],reads:0,archives:0},
    {id:"manifest-unsafe",paths:[...complete,"../escape.mix"],rgb:[31,177,89],reads:0,archives:0},
    {id:"manifest-duplicate",paths:[...complete,"RA2.MIX"],rgb:[31,177,89],reads:0,archives:0},
    {id:"manifest-valid",paths:complete,rgb:[31,177,89],reads:0,archives:1},
]:[
    {id:"served",paths:["GLSL.PNG"],rgb:base,reads:1},
    {id:"local",paths:["GLSL.PNG"],rgb:[31,177,89],reads:0},
    {id:"mod",paths:["GLSL.PNG"],rgb:[235,128,24],reads:0},
    {id:"absent",paths:[],rgb:fallback,reads:0},
    {id:"nested",paths:["Mods/Unselected/GLSL.PNG"],rgb:fallback,reads:0},
    {id:"ambiguous",paths:["GLSL.PNG","glsl.png"],rgb:fallback,reads:0},
    {id:"missing",paths:["GLSL.PNG"],rgb:fallback,reads:1},
];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try {
    const results=[];
    for(const c of cases){
        const {id,paths,rgb,reads}=c;
        const context=await browser.newContext({serviceWorkers:"block",deviceScaleFactor:1,viewport:{width:120,height:120}});let requests=0,archiveReads=0,manifestReads=0;
        try{
            await context.route("**/*",r=>{
                const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.origin);return r.abort()}
                if(u.pathname==="/")return r.fulfill({contentType:"text/html",body:'<style>body{margin:0}#splash{width:48px;height:48px}</style><div id="splash"></div><div id="react"></div><script type="module" src="/fixture.js"></script>'});
                if(u.pathname==="/fixture.js")return r.fulfill({contentType:"text/javascript",body:js});
                if(u.pathname==="/config.ini"&&manifestCase)return r.fulfill({contentType:"text/plain",body:"[General]\ngameResHttpBaseUrl="+origin+"/base\n"});
                if(u.pathname==="/base/manifest.json"){manifestReads++;return r.fulfill({json:{files:paths}});}
                if(u.pathname==="/base/expandmd95.mix"&&manifestCase){
                    archiveReads++;return r.fulfill({contentType:"application/octet-stream",body:Buffer.from(packMix({
                        "marker.shp":Uint8Array.of(9),"served-only.shp":Uint8Array.of(13),
                    }))});
                }
                if(u.pathname==="/base/GLSL.PNG"){requests++;return id==="missing"?r.fulfill({status:404,body:""}):r.fulfill({contentType:"image/png",body:png(67,92,213)})}
                errors.push("unexpected request "+u.pathname);return r.abort();
            });
            const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
            await page.goto(origin+"/?case="+id+(manifestCase?"&content=mod:splash-a":""));
            await page.waitForFunction(()=>document.body.dataset.error || document.body.dataset.at==="post-splash" && (window as any).splashEvidence().decoded,{},{timeout:10000});
            assert.equal(await page.locator("body").getAttribute("data-error"),null,JSON.stringify({id,selection:await page.locator("body").getAttribute("data-selection"),archiveReads,manifestReads}));
            const observed=await page.evaluate(()=>(window as any).splashEvidence());
            const crop=await page.locator("#splash").screenshot();
            const pixel=await page.evaluate(async bytes=>{
                const img=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:"image/png"}));
                const c=document.createElement("canvas");c.width=img.width;c.height=img.height;const ctx=c.getContext("2d")!;
                ctx.drawImage(img,0,0);img.close();return Array.from(ctx.getImageData(24,24,1,1).data).slice(0,3);
            },[...crop]);
            assert.deepEqual({pixel,requests,activeMod:observed.activeMod},{pixel:rgb,requests:reads,activeMod:id==="mod"||manifestCase?"splash-a":null},id);
            if(manifestCase){
                const valid=id==="manifest-valid";
                assert.equal(observed.selection,"mod:splash-a");
                assert.deepEqual(observed.mountEvidence,{local:42,inherited:valid?13:null,servedFiles:valid?complete.length:0});
                assert.equal(archiveReads,(c as any).archives);
                assert.equal(manifestReads,2);
            }
            results.push({id,pixel,requests,archiveReads,manifestReads,...observed});
            await page.evaluate(()=>(window as any).finishSplash());await page.waitForFunction(()=>document.body.dataset.done==="1"||document.body.dataset.error);
            assert.equal(await page.locator("body").getAttribute("data-error"),null);
        }finally{await context.close()}
    }
    assert.deepEqual(external,[]);assert.deepEqual(errors,[]);console.log(JSON.stringify({chromium:browser.version(),results,externalRequests:0,pageErrors:0},null,2));
} finally{await browser.close()}
