import assert from "node:assert/strict";
import { chromium, type Page } from "playwright";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/skirmish-production-sidebar.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(x=>x.message).join("\n"));
const js=await built.outputs.find(o=>o.path.endsWith(".js"))!.text(),origin="http://127.0.0.1:4624";
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const ctx=await browser.newContext({serviceWorkers:"block",viewport:{width:1280,height:720}}),external:string[]=[],errors:string[]=[];
    await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.href);return r.abort();}
        return u.pathname==="/app.js"?r.fulfill({contentType:"application/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script src="/app.js" type="module"></script>'});});
    await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
    const open=async(stock:boolean)=>{
        const page=await ctx.newPage();page.on("pageerror",e=>errors.push(String(e)));
        await page.goto(origin);await page.waitForFunction(()=>typeof (window as any).mountProductionSidebar==="function");
        await page.evaluate(stock=>{(window as any).scenario=(window as any).mountProductionSidebar(stock);},stock);
        return page;
    };
    const read=(p:Page)=>p.evaluate(()=>(window as any).scenario.read());
    async function click(p:Page,name:string,modifier?:"Shift"|"Control"){
        const point=await p.evaluate(name=>(window as any).scenario.point(name),name);
        if(modifier)await p.keyboard.down(modifier);
        try{await p.mouse.click(point.x,point.y);}
        finally{if(modifier)await p.keyboard.up(modifier);}
    }
    for(const stock of [true,false]){
        const a=await open(stock);
        try{
            await a.evaluate(()=>(window as any).scenario.capture("SCOUT"));
            let state=await read(a);assert.equal(state.subject,"Blue");assert(!state.sidebar.some((o:any)=>o.name==="SCOUT"));
            await a.evaluate(()=>(window as any).scenario.capture("WORKER"));state=await read(a);
            assert.equal(state.subject,"Amber");assert(state.sidebar.some((o:any)=>o.name==="SCOUT"&&!o.disabled));
            await click(a,"SCOUT");await a.evaluate(()=>(window as any).scenario.waitPaid(1));
            const paid=await read(a);assert.equal(paid.credits,900);assert.equal(paid.produced[0].name,"SCOUT");
            await a.evaluate(()=>(window as any).scenario.win());
            const end=await read(a);assert(end.victor);
            console.log("PASS ownership → visible build choice → actual clicked paid delivery → victory",JSON.stringify({stock,owners:end.owners,paid:paid.produced,credits:paid.credits,victoryTick:end.tick}));
        }finally{await a.close();}
        const p=await open(stock);
        try{
            await click(p,"WORKER","Shift");
            await p.evaluate(()=>(window as any).scenario.setCtrl(true));await click(p,"EXTRA");
            let state=await read(p);assert.deepEqual(state.queue.map((o:any)=>[o.name,o.quantity]),[["WORKER",5],["EXTRA",1]]);
            await p.evaluate(()=>(window as any).scenario.setCtrl(false));await click(p,"SCOUT","Control");
            state=await read(p);assert.deepEqual(state.queue.map((o:any)=>[o.name,o.quantity]),[["WORKER",1],["SCOUT",1],["WORKER",4],["EXTRA",1]]);
            await p.evaluate(()=>(window as any).scenario.waitPaid(2));
            const paid=await read(p);assert.deepEqual(paid.produced.map((o:any)=>o.name),["WORKER","SCOUT"]);
            console.log("PASS real Shift/Ctrl pointer production orders",JSON.stringify({stock,queue:state.queue,paid:paid.produced}));
        }finally{await p.close();}
    }
    assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    console.log("PASS 4 offline Chromium skirmish production scenarios",browser.version());
}finally{await browser.close();}
