// Real Application layout, HomeScreen/MainMenu/ModSelScreen, DOM inputs and WebGL.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { fileURLToPath } from "node:url";
import { readFileSync } from "node:fs";
const here=(s:string)=>fileURLToPath(new URL(s,import.meta.url));
const build=await Bun.build({entrypoints:[here("fixtures/menu-fullscreen.browser.ts")],format:"esm",target:"browser",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!build.success)throw new Error(build.logs.join("\n"));
const js=await build.outputs[0].text();
const css=readFileSync(here("../public/css/main-legacy.css"),"utf8");
const origin="http://127.0.0.1:19775",errors:string[]=[],external:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--enable-unsafe-swiftshader","--use-gl=angle","--use-angle=swiftshader","--mute-audio","--disable-dev-shm-usage"]});
try{
    const results:any[]=[];
    for(const touch of [false,true]){
        const context=await browser.newContext({serviceWorkers:"block",viewport:{width:740,height:550},screen:{width:740,height:550},hasTouch:touch,deviceScaleFactor:1});
        try{
            await context.route("**/*",r=>{
                const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.origin);return r.abort()}
                if(u.pathname==="/")return r.fulfill({contentType:"text/html",body:'<!doctype html><link rel="stylesheet" href="/css/main.css"><div id="ra2web-root"></div><script type="module" src="/fixture.js"></script>'});
                if(u.pathname==="/fixture.js")return r.fulfill({contentType:"text/javascript",body:js});
                if(u.pathname==="/css/main.css")return r.fulfill({contentType:"text/css",body:css});
                return r.fulfill({status:404,body:""});
            });
            const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
            if(process.env.RA2_MENU_VERBOSE)page.on("console",e=>console.log(e.type(),e.text().slice(0,300)));
            await page.goto(origin+"/");
            await page.waitForFunction(()=>typeof (window as any).menuState==="function"||document.body.dataset.error,{},{timeout:10000});
            assert.equal(await page.locator("body").getAttribute("data-error"),null);
            const mods=page.getByRole("button",{name:"Mods",exact:true});await mods.waitFor({timeout:12000});
            async function observe(label:string){
                const state=await page.evaluate(()=> (window as any).menuState());
                const button=state.route==="Home"?page.getByRole("button",{name:"Mods",exact:true}):page.getByRole("button",{name:"Back",exact:true});
                const b=await button.boundingBox();assert.ok(b);
                const visible=await button.evaluate(el=>{const r=el.getBoundingClientRect();return r.left>=0&&r.top>=0&&r.right<=window.innerWidth+0.1&&r.bottom<=window.innerHeight+0.1});
                assert.ok(state.logical[0]>=800&&state.logical[1]>=600,JSON.stringify({label,state,b,visible}));
                assert.ok(visible,JSON.stringify({label,state,b}));
                assert.equal(state.error,0);
                // Screenshot of the actual indexed status strip, at a point
                // inside the original logical 800×600 menu after scaling.
                const sample=await page.locator("canvas").first().evaluate((el,{origin,scale})=>{
                    const r=el.getBoundingClientRect();
                    return {x:Math.floor(r.left+(origin[0]+20)*scale),y:Math.floor(r.top+(origin[1]+580)*scale)};
                },state);
                const image=await page.screenshot();
                const pixel=await page.evaluate(async ({bytes,sample})=>{
                    const bitmap=await createImageBitmap(new Blob([new Uint8Array(bytes)],{type:"image/png"}));
                    const c=document.createElement("canvas");c.width=bitmap.width;c.height=bitmap.height;
                    const ctx=c.getContext("2d")!;ctx.drawImage(bitmap,0,0);bitmap.close();
                    return Array.from(ctx.getImageData(sample.x,sample.y,1,1).data).slice(0,3);
                },{bytes:[...image],sample});
                assert.ok(pixel.every((v,i)=>Math.abs(v-[220,44,28][i])<=4),JSON.stringify({label,state,sample,pixel}));
                results.push({touch,label,state,sample,pixel,buttonLabel:await button.innerText(),box:b,visible});
            }
            await observe("small-fullscreen");
            // Resizing the display changes the menu origin, not its fixed
            // logical geometry. Keep the focused/interactive node and its
            // finished animation, then use the original route action.
            if(!touch){
                for(let i=0;i<20;i++){
                    if(await page.evaluate(()=>document.activeElement?.textContent)==="Mods")break;
                    await page.keyboard.press("Tab");
                }
                assert.equal(await page.evaluate(()=>document.activeElement?.textContent),"Mods");
            }
            await page.waitForFunction(()=>!(window as any).menuState().sidebarAnimating);
            await mods.evaluate(el=>{(window as any).beforeResizeButton=el});
            await page.setViewportSize({width:1140,height:760});
            const preserved=await page.evaluate(()=>{
                const old=(window as any).beforeResizeButton as HTMLElement;
                (window as any).menuResize(true);
                return {connected:old.isConnected,focused:document.activeElement===old,
                    animating:(window as any).menuState().sidebarAnimating};
            });
            assert.equal(preserved.connected,true,JSON.stringify({touch,preserved}));
            assert.equal(preserved.animating,false,JSON.stringify({touch,preserved}));
            if(!touch)assert.equal(preserved.focused,true,JSON.stringify({touch,preserved}));
            assert.ok(await mods.evaluate(el=>el===(window as any).beforeResizeButton));
            results.push({touch,label:"resize-node-preserved",preserved});
            // Restore the small display while the same button remains active.
            await page.setViewportSize({width:740,height:550});await page.evaluate(()=>(window as any).menuResize(true));
            if(touch)await mods.tap();else {
                assert.equal(await page.evaluate(()=>document.activeElement?.textContent),"Mods");
                await page.keyboard.press("Enter");
            }
            await page.waitForFunction(()=> (window as any).menuState().route==="ModSelection");
            const back=page.getByRole("button",{name:"Back",exact:true});await back.waitFor({timeout:12000});
            await observe("small-mods");
            await page.setViewportSize({width:1140,height:760});await page.evaluate(()=>(window as any).menuResize(true));
            await back.waitFor({timeout:12000});await observe("larger-mods");
            if(touch)await back.tap();else await back.click();
            await page.waitForFunction(()=> (window as any).menuState().route==="Home");await mods.waitFor({timeout:12000});
            await page.setViewportSize(touch?{width:390,height:844}:{width:740,height:550});await page.evaluate(()=>(window as any).menuResize(true));
            await mods.waitFor({timeout:12000});await observe("resized-return-home");
            if(!touch)assert.deepEqual(await page.evaluate(()=>(window as any).gameSize()),[740,550],"Fullscreen in-match logical dimensions unchanged");
        }finally{await context.close()}
    }
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log(JSON.stringify({chromium:browser.version(),results,pageErrors:0,externalRequests:0},null,2));
}finally{await browser.close()}
