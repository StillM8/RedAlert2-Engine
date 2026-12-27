import assert from "node:assert/strict";
import {chromium} from "playwright";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-ground-dock-repair.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",err=>errors.push(err.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4229";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        return url.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountGroundRepair==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountGroundRepair(c),cfg);
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const read=()=>page.evaluate(()=>(window as any).groundRepairRead());
    const trace=(n:number)=>page.evaluate(t=>(window as any).groundRepairTrace(t),n);
    const cases=[];
    for(const [cfg,step,fee,period] of [[{},25,12,10],[{discount:false},25,12,10],[{npatch:true},25,12,10],
        [{stock:true},10,2,19],[{npatch:true,stock:true},10,2,19],[{authored:false},10,2,19],[{secondary:true},10,2,19],
        [{credits:120,useCost:"no"},25,0,10],[{credits:120,depotTags:"Units.UseRepairCost=no"},10,0,19],[{credits:120,useCost:"no",stock:true},0,0,0],[{credits:120},0,0,0],[{credits:125},0,0,0],
        [{percent:"0"},25,1,10],[{percent:"60%"},25,12,10],[{step:"30",percent:"0.5",rate:"0.02"},30,12,19],
        [{step:"20",percent:"0.25",rate:"0.03"},20,4,28],[{depotTags:"Units.RepairStep=25"},25,10,19],
        [{step:"-5"},10,4,10],[{step:"-5",percent:"bad",rate:"bad",useCost:"maybe"},10,2,19],
    ] as const){
        const initial=await mount(cfg);await press("Buy vehicle");const paid=await read();
        assert.equal(paid.price,(cfg as any).discount===false?240:120);assert.equal(initial.credits-paid.credits,paid.price);assert.equal(paid.health,300);
        await press("Damage test vehicle");const damaged=await read();assert.equal(damaged.health,200);assert.equal(damaged.credits,paid.credits);
        await press("Dock for repairs");const docked=await read();assert.equal(docked.docked,true);assert.deepEqual(docked.cell,docked.dock);
        const rows=await trace(260),changes=rows.filter((row:any,i:number)=>row.health>(i?rows[i-1].health:docked.health)),end=rows.at(-1);
        if(!step){assert.deepEqual(changes,[]);assert.equal(end.health,200);assert.equal(end.credits,paid.credits);assert.equal(end.docked,true);}
        else{
            const count=Math.ceil(100/step);
            assert.deepEqual(changes.map((r:any)=>r.health),Array.from({length:count},(_,i)=>Math.min(300,200+step*(i+1))));
            assert.deepEqual(changes.map((r:any)=>r.credits),Array.from({length:count},(_,i)=>paid.credits-fee*(i+1)));
            assert.deepEqual(changes.map((r:any)=>r.tick-docked.tick),Array.from({length:count},(_,i)=>1+period*i));
            assert.ok(changes.every((r:any)=>r.docked&&r.cell.join()===r.dock.join()));assert.equal(end.health,300);
            assert.equal(end.credits,paid.credits-fee*count);assert.equal(end.docked,false);assert.notDeepEqual(end.cell,end.dock);
        }
        cases.push({cfg,paid,damaged,docked,changes,end});
    }
    await page.evaluate(()=>(window as any).closeGroundRepair());assert.deepEqual(errors,[]);
    console.log(JSON.stringify({pass:true,worlds:cases.length,chromium:browser.version(),cases}));
}finally{await browser.close();}
