/** Authored UX gate, no original game files and no external requests.
 * RA2_CHROMIUM=/path/to/chromium bun scripts/check-profile-shell.ts */
import assert from "node:assert/strict";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { packages, packMix } from "./fixtures/profile-shell-art";
const served=process.argv.includes("--served-mix");
const malformed=process.argv.includes("--malformed-optional");
const here=(s:string)=>fileURLToPath(new URL(s,import.meta.url));
const build=await Bun.build({entrypoints:[here("fixtures/profile-shell.browser.ts")],target:"browser",format:"esm",
    define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!build.success)throw new Error(build.logs.join("\n"));
const js=await build.outputs[0].text();
const html=`<!doctype html><style>body{margin:0}#shell{display:flex;width:48px;height:8px;background:#161616}
#shell>div,#backdrop canvas{width:16px;height:8px;image-rendering:pixelated;background-size:100% 100%}
#backdrop canvas{display:block}#dialog{background-image:var(--res-dlg-bgn)}#optional{background-image:var(--res-cue-i)}</style>
<div id="shell"><div id="backdrop"></div><div id="dialog"></div><div id="optional"></div></div>
<div id="actions"></div><div id="list"></div><script type="module" src="/fixture.js"></script>`;
const origin="http://127.0.0.1:19877";
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try {
    const context=await browser.newContext({serviceWorkers:"block",deviceScaleFactor:1,viewport:{width:800,height:600}});
    const external:string[]=[], errors:string[]=[];
    let archiveReads=0;
    await context.route("**/*",r=>{
        const url=new URL(r.request().url());
        if(url.origin!==origin){external.push(url.origin);return r.abort();}
        if(url.pathname==="/fixture.js")return r.fulfill({contentType:"text/javascript",body:js});
        if(url.pathname==="/7zz.wasm")return r.fulfill({contentType:"application/wasm",path:here("../public/7zz.wasm")});
        if(served && url.pathname==="/config.ini")return r.fulfill({contentType:"text/plain",body:"[General]\ngameResHttpBaseUrl="+origin+"/served/\n"});
        if(served && url.pathname==="/served/manifest.json")return r.fulfill({json:{files:["language.mix","multi.mix","ra2.mix","langmd.mix","multimd.mix","ra2md.mix","expandmd95.mix"]}});
        if(served && url.pathname==="/served/expandmd95.mix"){archiveReads++;return r.fulfill({contentType:"application/octet-stream",body:Buffer.from(packMix(packages.stock))});}
        if(url.pathname==="/config.ini")return r.fulfill({status:404,body:""});
        if(url.pathname==="/")return r.fulfill({contentType:"text/html",body:html});
        return r.abort();
    });
    const page=await context.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
    if(process.env.RA2_PROFILE_VERBOSE)page.on("console",e=>console.log(e.type(),e.text()));
    const initialUrl = new URL(origin);
    if(served)initialUrl.searchParams.set("source","served");
    if(malformed)initialUrl.searchParams.set("optional","malformed");
    await page.goto(initialUrl.href);
    async function ready() {
        await page.waitForFunction(()=>!!(window as any).profileEvidence||document.body.dataset.error);
        assert.equal(await page.locator("body").getAttribute("data-error"),null);
    }
    await ready();
    const results:any[]=[], crops:Buffer[]=[];
    const expectations={
        stock:{selected:"builtin:yr",mainFile:"mnscrnl.shp",owners:["stock","stock","stock","stock"],optional:false,
            pixels:[[200,12,4],[160,80,12],[4,176,32],[44,88,132],[22,22,22]]},
        A:{selected:"mod:color-a",mainFile:"mnscrnlmd.shp",owners:["A","A","stock","A"],optional:true,
            pixels:[[16,20,240],[4,8,12],[240,16,140],[32,32,32],[66,55,44]]},
        B:{selected:"mod:color-b",mainFile:"mnscrnl.shp",owners:["stock","B","B","stock"],optional:false,
            pixels:[[80,168,16],[32,60,128],[20,24,144],[44,88,132],[22,22,22]]},
    };
    async function observe(id:keyof typeof expectations){
        await ready();
        const ev=await page.evaluate(()=>(window as any).profileEvidence);
        await page.evaluate(async()=>{
            for(const name of ["dialog","optional"]){
                const css=getComputedStyle(document.getElementById(name)!).backgroundImage;
                if(css!=="none"){
                    const img=new Image();img.src=css.match(/^url\(["']?(.*?)["']?\)$/)![1];await img.decode();
                }
            }
        });
        const crop=await page.locator("#shell").screenshot();
        const pixels=await page.evaluate(async bytes=>{
            const bitmap=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:"image/png"}));
            const c=document.createElement("canvas");c.width=bitmap.width;c.height=bitmap.height;
            const ctx=c.getContext("2d")!;ctx.drawImage(bitmap,0,0);bitmap.close();
            return [3,12,19,28,36].map(x=>Array.from(ctx.getImageData(x,4,1,1).data).slice(0,3));
        },[...crop]);
        const result={...ev,pixels};assert.deepEqual(result,expectations[id]);
        results.push(result);crops.push(crop);
        if(malformed){
            // Wait one turn for the decoder rejection event, which would
            // otherwise be masked by the caught synchronous decode error.
            const rejections = await page.evaluate(async()=>{
                await new Promise(r=>setTimeout(r,20));
                return (window as any).profileRejections;
            });
            assert.deepEqual(rejections,[],JSON.stringify({profile:id,rejections}));
        }
    }
    await observe("stock");
    for(const id of ["A","B"]){
        await page.evaluate(i=>{(window as any).nextPackage=i}, id);
        await page.getByRole("button",{name:"GUI:ImportMod",exact:true}).click();
        await page.locator(".mod-name").filter({hasText:"Palette "+id}).waitFor({timeout:6000}).catch(async e=>{throw new Error(String(e)+"; "+await page.locator("body").innerText()+"; "+JSON.stringify(await page.evaluate(()=>({...document.body.dataset}))))});
    }
    for(const id of ["A","B","stock","A"] as const) {
        const label=id==="stock"?"Yuri's Revenge":"Palette "+id;
        await page.locator(".mod-name").filter({hasText:label}).click();
        await Promise.all([page.waitForURL(url=>url.searchParams.get("content")===expectations[id].selected),
            page.getByRole("button",{name:"GUI:LoadMod",exact:true}).click()]);
        await observe(id);
    }
    assert.ok(crops[0].equals(crops[3]) && crops[1].equals(crops[4]),"Stock/A crop not recovered byte-for-byte");
    let malformedSameDocument: {current:string;restored:boolean} | undefined;
    if(malformed){
        malformedSameDocument=await page.evaluate(()=>(window as any).replaceOptionalWithMalformed());
        assert.deepEqual(malformedSameDocument,{current:"",restored:true});
        assert.deepEqual(await page.evaluate(async()=>{
            await new Promise(r=>setTimeout(r,20));
            return (window as any).profileRejections;
        }),[]);
    }
    const cleared=await page.evaluate(()=>(window as any).dropLooseShell());
    assert.deepEqual(cleared,["",""]); assert.deepEqual(errors,[]); assert.deepEqual(external,[]);
    if(served)assert.ok(archiveReads>=5,"All cold documents must mount the served archive");
    console.log(JSON.stringify({mode:served?"served-mix":"opfs-loose",malformedOptional:malformed,archiveReads,chromium:browser.version(),profiles:results,stockAndAReenteredPixelIdentical:true,
        sameDocumentCssCleared:true,malformedSameDocument,pageErrors:errors.length,externalRequests:external.length},null,2));
} finally {await browser.close();}
