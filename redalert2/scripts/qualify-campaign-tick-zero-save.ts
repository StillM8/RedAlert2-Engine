import {chromium} from "playwright";
import assert from "node:assert/strict";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-replay-admission.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=built.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const bundle=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],blocked:string[]=[];
    const origin="http://127.0.0.1:4434";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){blocked.push(u.href);return r.abort();}
        if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:bundle});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Zero tick campaign checkpoint</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));
    await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).runTickZeroCheckpoint==="function");
    const r=await p.evaluate(()=>(window as any).runTickZeroCheckpoint());
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
    assert.deepEqual(r.meta,{tick:0,records:[],pending:null,selection:{selected:[],groups:[[4,[r.actor]]]},world:true,extension:true});
    assert.equal(r.before.tick,0);assert.deepEqual(r.before.selection,{selected:[],groups:[]});
    assert.equal(r.resumeTurns,1);assert.deepEqual(r.restored,r.zero);
    const {records,...zero}=r.zero;assert.deepEqual(r.viewer,{...zero,local:null,finished:true});
    assert.deepEqual(r.rows,r.coldRows);assert.equal(r.rows[0].tick,1);assert.equal(r.rows.at(-1).tick,8);
    assert.deepEqual(r.rows.at(-1).records.map((a:any)=>a.slice(0,3)),[[0,0,16]]);
    for(const e of r.rejected){
        assert.match(e.error,/Unsupported (?:world state|extension state snapshot) version: 987654/);
        assert.equal(e.errorState,true);assert.equal(e.next,false);assert.deepEqual(e.before,e.after);assert.equal(e.before.tick,0);
    }
    console.log("PASS zero-tick explicit campaign OPFS manual save/resume/viewer, 8 matched live ticks and 2 atomic malformed envelope refusals",browser.version());
    console.log(JSON.stringify({...r,externalRequests:blocked.length,pageErrors:errors.length},null,2));
}finally{await browser.close();}
