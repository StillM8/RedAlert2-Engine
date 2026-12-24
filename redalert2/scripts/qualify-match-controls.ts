// Standalone authored, silent campaign gate. Run from redalert2/:
// RA2_CHROMIUM=/path/to/chromium bun scripts/qualify-match-controls.ts
// No retail installation or development server needed. Compile the real engine
// modules for production and serve only this fixture on an ephemeral loopback port.
import assert from "node:assert/strict";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { build } from "vite";
import { chromium, type Page } from "playwright";
const src=path.resolve(import.meta.dir,"../src"), out=await mkdtemp(path.join(tmpdir(),"ra2-match-controls-"));
let server:ReturnType<typeof Bun.serve>|undefined;
try {
    await build({configFile:false,publicDir:false,logLevel:"warn",resolve:{alias:{"@":src},dedupe:["react","react-dom","three"]},
        define:{__RA2_TAURI_BUILD__:"false","process.env.NODE_ENV":JSON.stringify("production")},
        build:{target:"es2022",outDir:out,minify:false,lib:{entry:path.join(src,"test/helpers/BrowserMatchControls.ts"),formats:["es"],fileName:()=>"controls.js"}}});
    const html='<!doctype html><title>Relay beacon | controls gate</title><style>body{margin:16px;font:16px sans-serif}nav{position:relative;width:210px;float:left}section{position:relative;display:inline-block;width:512px}canvas{display:block}</style><main></main>';
    server=Bun.serve({hostname:"127.0.0.1",port:0,fetch(req){const name=new URL(req.url).pathname;
        if(name==="/")return new Response(html,{headers:{"Content-Type":"text/html","Content-Security-Policy":"connect-src 'self'"}});
        if(!/^\/[a-zA-Z0-9._-]+\.(js|wasm|css)$/.test(name))return new Response("Not found",{status:404});
        return new Response(Bun.file(path.join(out,name.slice(1))));
    }});
    const url=new URL(server.url);
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const failures:string[]=[], external:string[]=[], errors:string[]=[];
try{
    const ctx=await browser.newContext({viewport:{width:1024,height:768},serviceWorkers:"block",ignoreHTTPSErrors:true});
    await ctx.route("**/*",r=>{
        const dest=new URL(r.request().url());if(dest.origin!==url.origin){external.push(dest.origin);return r.abort();}
        return r.continue();
    });

    async function start(page:Page, modern:boolean){
        page.setDefaultTimeout(20000);
        page.on("websocket",ws=>{if(new URL(ws.url()).host!==url.host)external.push(ws.url());});
        page.on("pageerror",e=>{if(!errors.includes(e.message))console.error("pageerror:",e.stack);errors.push(e.message);});
        await page.goto(url.origin);
        await page.evaluate(async modern=>{
            const load=(path:string)=>import(path);
            const {mountControls}=await load("/controls.js");
            mountControls(document.querySelector("main"),modern);
        },modern);
        await page.getByRole("button",{name:"Campaign",exact:true}).click();
        await page.locator(".campaign-selection-list .list-item").first().click();
        await page.getByRole("combobox").selectOption("hard");
        await page.locator("section").getByRole("button",{name:"Start",exact:true}).click();
        const canvas=page.locator('canvas[aria-label="Relay beacon battlefield"]'); await canvas.waitFor();
        const rect=(await canvas.boundingBox())!;
        return {click:(x:number,y:number,button:"left"|"right"="left")=>page.mouse.click(rect.x+x,rect.y+y,{button}),
            drag:async(x0:number,y0:number,x1:number,y1:number,withFrames:boolean)=>{
                await page.mouse.move(rect.x+x0,rect.y+y0);await page.mouse.down();
                await page.mouse.move(rect.x+x1,rect.y+y1,{steps:4});
                if(withFrames)await page.evaluate(()=>new Promise<void>(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))));
                await page.mouse.up();
            },
            read:()=>page.evaluate(()=>(window as any).controls.read()),step:(n:number)=>page.evaluate(n=>(window as any).controls.step(n),n)};
    }
    async function check(name:string,modern:boolean,fn:(p:Page,s:Awaited<ReturnType<typeof start>>)=>Promise<void>){
        const page=await ctx.newPage();try{const s=await start(page,modern);await fn(page,s);console.log("PASS",name,JSON.stringify(await s.read()));}
        catch(e){failures.push(name+": "+String(e));console.error("FAIL",failures.at(-1));}finally{await page.close();}
    }
    await check("modern: single selection, shift group, order and actual movement",true,async(p,s)=>{
        await s.click(112,154);assert.deepEqual((await s.read()).selected,[0],"left click must select a courier when right-click orders are on");
        await p.keyboard.down("Shift");await s.click(112,102);await p.keyboard.up("Shift");assert.deepEqual((await s.read()).selected,[0,1]);
        await p.keyboard.down("Shift");await s.click(112,102);await p.keyboard.up("Shift");assert.deepEqual((await s.read()).selected,[0]);
        await p.keyboard.press("Control+1");await s.click(312,206);assert.deepEqual((await s.read()).selected,[]);
        await p.keyboard.press("1");assert.deepEqual((await s.read()).selected,[0],"hotkey must recall the actual control group");
        await s.click(162,154,"right");assert.deepEqual((await s.read()).orders,["Move"]);
        const moved=await s.step(40);assert.deepEqual(moved.tiles[0],[21,22],"real turn manager must take courier to clicked tile");assert.deepEqual(moved.tiles[1],[20,21]);
        await s.click(312,206);assert.deepEqual((await s.read()).selected,[]);assert.deepEqual((await s.read()).orders,["Move"],"left ground is not a move in modern controls");
    });
    await check("classic: empty marquee must not command the selected unit",false,async(_p,s)=>{
        await s.click(112,154);assert.deepEqual((await s.read()).selected,[0]);
        await s.drag(240,65,312,206,true);const after=await s.read();assert.deepEqual(after.orders,[],"empty marquee must not order troops to its endpoint");
        assert.deepEqual(after.selected,[0]);await s.click(162,154);assert.deepEqual((await s.read()).orders,["Move"]);
        assert.deepEqual((await s.step(40)).tiles[0],[21,22]);await s.click(112,102,"right");assert.deepEqual((await s.read()).selected,[]);
    });
    await check("modern: full marquee between animation frames",true,async(p,s)=>{
        await p.evaluate(()=>(window as any).controls.pauseFrames(true));
        await s.drag(80,76,140,186,false);
        assert.deepEqual((await s.read()).selected.sort(),[0,1],"mouseup must finish marquee even before queued move frame");
        assert.deepEqual((await s.read()).orders,[]);
        await p.evaluate(()=>(window as any).controls.pauseFrames(false));
    });
    await check("classic: screen-to-mission victory and named continuation",false,async(_p,s)=>{
        await s.step(23);await s.click(112,102);assert.deepEqual((await s.read()).selected,[1]);
        assert.equal((await s.step(20)).armed,true);
        const end=await s.step(100);assert.equal(end.tick,84);assert.equal(end.victory,true);assert.equal(end.next,"river.map");
    });
    assert.deepEqual(errors,[],"uncaught browser errors");assert.deepEqual(external,[],"non-loopback requests");
    assert.deepEqual(failures,[],"in-match controls"); console.log("Chromium",browser.version(),"no external requests, no uncaught page errors");
}finally{await browser.close();}

}finally{server?.stop(true);await rm(out,{recursive:true,force:true});}
