import assert from "node:assert/strict";
import { chromium,type Page } from "playwright";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/skirmish-prepared-replay.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=await built.outputs.find(x=>x.path.endsWith(".js"))!.text(),origin="http://127.0.0.1:4625";
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const ctx=await browser.newContext({serviceWorkers:"block"}),external:string[]=[],pageErrors:string[]=[];
    await ctx.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.href);return r.abort();}
        return r.fulfill(u.pathname==="/app.js"?{contentType:"application/javascript",body:js}:{contentType:"text/html",body:'<!doctype html><script src="/app.js" type="module"></script>'});
    });
    await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
    async function page(){
        const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("console",m=>{if(m.type()==="error")console.log("page:",m.text().slice(0,400));});
        await p.goto(origin);await p.waitForFunction(()=>typeof (window as any).recordSkirmish==="function");return p;
    }
    const creator=await page();
    const s=await creator.evaluate(()=>(window as any).recordSkirmish());await creator.close();
    console.log("Recorded",JSON.stringify({shell:s.shell,actual:s.actual,recorded:s.recorded,marker:s.marker,
        savedState:s.savedState,savedTick:s.savedTick,background:s.background,terminalId:s.terminalId,outcome:s.outcome,archive:s.archive,errors:s.errors}));
    assert.notEqual(s.shell,s.actual);assert.equal(s.recorded,s.actual);assert.equal(s.marker,"prepared-v1");assert.equal(s.background.modHash,s.actual);
    assert.equal(s.savedState.mechanic[0][1],67);assert(s.outcome.ended);assert(s.archive);assert.deepEqual(s.errors,[]);
    const open=async(c:any)=>{
        const p=await page();try{return await p.evaluate(c=>(window as any).openSkirmishRecord(c),c);}finally{await p.close();}
    };
    // Automatic resume first: it consumes its marker during normal launch.
    for(const [kind,id] of [["background",s.background.replayId],["load",s.saveId]]){
        const r=await open({kind,id});
        console.log("Cold",kind,JSON.stringify({routed:r.routed,restored:r.restored,ended:r.rows.at(-1),errors:r.errors,admissions:r.admissions}));
        assert(r.routed);assert.deepEqual(r.restored,s.savedState);assert.deepEqual(r.rows,s.rows);assert(r.finished);assert.deepEqual(r.errors,[]);
        assert.deepEqual(r.admissions,[s.actual]);
    }
    const viewed=await open({kind:"viewer",id:s.terminalId});
    console.log("Viewed",JSON.stringify({routed:viewed.routed,finished:viewed.finished,final:viewed.rows.at(-1),errors:viewed.errors,admissions:viewed.admissions}));
    assert(viewed.routed);assert(viewed.finished);assert.deepEqual(viewed.rows.at(-1),s.outcome);
    assert.deepEqual(viewed.rows.slice(s.savedTick),s.rows);assert.deepEqual(viewed.errors,[]);
    assert.deepEqual(viewed.admissions,[s.actual]);
    for(const c of [
        {kind:"load",id:s.saveId,strength:73},
        {kind:"viewer",id:s.terminalId,strength:73},
        {kind:"direct-viewer",id:s.terminalId,strength:73},
        {kind:"direct-viewer",id:s.terminalId,changedMap:true},
        {kind:"load",id:s.saveId,changedMap:true},
    ]){
        const r=await open(c);
        console.log("Rejected",JSON.stringify({c,routed:r.routed,restored:r.restored,errors:r.errors,admissions:r.admissions}));
        assert.equal(r.restored,null);assert.deepEqual(r.admissions,[]);assert(r.errors.length>0);
    }
    // Old unmarked records retain the earlier raw/shell viewer admission;
    // they are not upgraded by resemblance to a one-human local skirmish.
    const legacy=await open({kind:"selector-only",id:s.legacyId});
    assert(legacy.routed);assert.equal(legacy.current,legacy.shell);
    assert.deepEqual(legacy.admissions,[]);assert.deepEqual(legacy.errors,[]);
    assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);
    console.log("PASS fresh-page skirmish manual save, automatic resume, replay and fail-closed content/map admission",browser.version());
}finally{await browser.close();}
