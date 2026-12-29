import assert from "node:assert/strict";
import {chromium} from "playwright";
const origin="http://127.0.0.1:4000";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-harvester-no-refinery.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const code=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await ctx.route("**/*",route=>{
        const url=new URL(route.request().url());
        if(url.origin===origin&&url.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:code});
        if(url.origin===origin&&url.pathname==="/ore")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored ore wait</title><script type="module" src="/bundle.js"></script>'});
        errors.push(url.toString());return route.abort();
    });
    await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/ore");await page.waitForFunction(()=>typeof(window as any).runHarvesterNoRefinery==="function");
    const data=await page.evaluate(()=>(window as any).runHarvesterNoRefinery());
    // wait stock, visible bails, status, end tick, credit, end stock/status, capture, reserve, real dock
    type Trace=[number,number,number,number,number,number,number,number|null,number|null,number|null];
    const late:Trace=[2,7,4,694,1050,0,2,446,520,663],hold:Trace=[2,7,4,1500,1000,2,4,null,null,null];
    const expected:Record<string,Trace>={
        "auto-late":late,"explicit-late":late,"owned-auto":[0,7,2,232,1050,0,2,null,58,201],
        "auto-no-refinery":hold,"enemy-no-refinery":hold,
        "partial-late":[1,0,4,694,1025,0,1,446,520,663],"partial-no-refinery":[1,0,4,1500,1000,1,4,null,null,null],
        "depleted-empty-late":[0,0,1,1000,1000,0,1,446,null,null],"no-ore":[0,0,1,1500,1000,0,1,null,null,null],
        "manual-stop":[2,7,4,1000,1000,2,0,448,null,null],"manual-stop-resume":[2,7,4,1175,1050,0,2,448,1001,1144],
        "manual-stop-active":[1,8,0,1000,1000,1,0,446,null,null],
        "chrono-late":[2,7,4,559,1050,0,2,446,520,528],"gem-late":[2,7,4,694,1100,0,2,446,520,663],
        "slave-control":[1,8,0,1500,1000,1,0,null,null,null],
    };
    assert.equal(data.length,Object.keys(expected).length);assert.equal(new Set(data.map((x:any)=>x.mode)).size,data.length);
    const match=(actual:any,subset:any)=>assert.deepEqual(Object.fromEntries(Object.keys(subset).map(k=>[k,actual[k]])),subset);
    for(const r of data){
        const [stock,bails,status,tick,credit,endStock,endStatus,capture,reserve,dock]=expected[r.mode];
        assert.equal(r.eligible,r.mode!=="slave-control");assert.equal(r.teleporter,r.mode==="chrono-late");
        match(r.start,{tick:0,credit:1000,stock:0,cargo:{ore:0,gems:0},bails:r.mode.startsWith("partial")?2:r.mode==="no-ore"?0:r.mode==="depleted-empty-late"?1:9,ownRefineries:r.owned?1:0,hp:1000});
        match(r.waiting,{tick:r.owned?232:400,stock,bails,status,owner:r.owned?"Blue":r.mode==="enemy-no-refinery"?"Amber":"@@NEUTRAL@@",credit:r.owned?1050:1000,reserved:false,docked:false,hp:1000,ownRefineries:r.owned?1:0,orePresent:bails>0});
        assert.deepEqual(r.waiting.cargo,{ore:r.mode==="gem-late"?0:stock,gems:r.mode==="gem-late"?2:0});
        if(!r.owned)assert.equal(r.waiting.task,null);
        match(r.end,{tick,credit,stock:endStock,bails,status:endStatus,reserved:false,docked:false,ownRefineries:r.owned||r.recover?1:0,hp:1000,engineerLive:!r.recover,orePresent:bails>0});
        assert.deepEqual(r.capture,capture===null?null:{tick:capture,owner:"Blue"});
        const reserved=r.transitions.find((x:any)=>x.reserved),docked=r.transitions.find((x:any)=>x.docked),payments=r.transitions.filter((x:any)=>x.credit>1000);
        assert.equal(reserved?.tick??null,reserve);assert.equal(docked?.tick??null,dock);
        assert.ok(r.transitions.every((x:any)=>x.stock>=0&&x.stock<=2&&x.bails>=0&&x.hp===1000));
        assert.ok(r.transitions.filter((x:any)=>!x.ownRefineries).every((x:any)=>!x.reserved&&!x.docked&&x.credit===1000));
        assert.ok(r.transitions.filter((x:any)=>x.docked).every((x:any)=>x.reserved&&x.owner==="Blue"&&x.credit===1000&&x.stock>0));
        if(credit>1000){
            assert.deepEqual(payments,[r.paid]);match(r.paid,{tick,owner:"Blue",stock:0,cargo:{ore:0,gems:0},cell:[28,29],credit});
            assert.deepEqual(docked.cell,[28,29]);assert.equal(credit-1000,docked.cargo.ore*25+docked.cargo.gems*50);
        }else{assert.equal(r.paid,null);assert.deepEqual(payments,[]);}
        if(r.mode.startsWith("manual-stop"))match(r.stopped,{stock:r.mode==="manual-stop-active"?1:2,status:0,credit:1000,task:null});
        if(r.mode==="manual-stop-resume")match(r.beforeResume,{tick:1000,stock:2,status:0,owner:"Blue",credit:1000,task:null});
        if(r.mode==="chrono-late"){
            match(r.jump.before,{tick:520,cell:[31,25],reserved:true});match(r.jump.after,{tick:521,cell:[28,29],reserved:true});
        }else assert.equal(r.jump,null);
        console.log("PASS actual no-refinery",r.mode,{waiting:[stock,bails,status],capture,reserve,dock,end:[tick,credit,endStock,endStatus]});
    }
    const a=data.find((r:any)=>r.mode==="auto-late"),b=data.find((r:any)=>r.mode==="explicit-late");
    assert.deepEqual(a.transitions,b.transitions);assert.deepEqual(a.paid,b.paid);assert.deepEqual(a.waiting,b.waiting);
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"15 actual authored harvester worlds, automatic recovery matches explicit trace; no phantom payment, no unexpected requests or page errors");
}finally{await browser.close();}
