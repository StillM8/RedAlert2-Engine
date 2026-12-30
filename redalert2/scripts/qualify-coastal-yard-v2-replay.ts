// Actual authored old/new same-graph policy boundary: independent old V1
// bundle from the exact base, with only this common test fixture copied.
import assert from "node:assert/strict";
import {chromium,type BrowserContext,type Page} from "playwright";
const oldPath=process.env.RA2_COASTAL_V1_BUNDLE;
if(!oldPath)throw Error("Supply independently bundled exact pre-V2 runtime fixture");
const oldJs=await Bun.file(oldPath).text();
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/skirmish-prepared-replay.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=await built.outputs.find(x=>x.path.endsWith(".js"))!.text(),origin="http://127.0.0.1:4629";
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const external:string[]=[],pageErrors:string[]=[];
const suffix=(policy:string|null)=>policy?"|ordinary-naval-ai-"+policy:"";
async function context(){
    const ctx=await browser.newContext({serviceWorkers:"block"});
    await ctx.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.href);return r.abort();}
        if(u.pathname==="/app.js"||u.pathname==="/old.js")return r.fulfill({contentType:"application/javascript",body:u.pathname==="/app.js"?js:oldJs});
        const src=u.searchParams.get("old")==="1"?"/old.js":"/app.js";
        return r.fulfill({contentType:"text/html",body:'<!doctype html><script src="'+src+'" type="module"></script>'});
    });
    await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
    return ctx;
}
async function page<T>(ctx:BrowserContext,old:boolean,fn:(p:Page)=>Promise<T>):Promise<T>{
    const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));
    try{await p.goto(origin+(old?"/?old=1":""));
        await p.waitForFunction(()=>typeof (window as any).recordSkirmish==="function");return await fn(p);}
    finally{await p.close();}
}
const seen:any[]=[];
try{
    for(const [creatorOld,mode,policy] of [[false,1,"coastal-v2"],[true,1,"coastal-v1"],[true,2,null],[false,2,null]] as [boolean,number,string|null][]){
        const ctx=await context();
        try{
            const s:any=await page(ctx,creatorOld,p=>p.evaluate(mode=>(window as any).recordSkirmish(mode,true),mode));
            assert.equal(s.marker,"prepared-v1");assert.equal(s.navalPolicy,policy);assert.equal(s.terminalPolicy,policy);
            assert.equal(s.recorded,s.actual+suffix(policy));assert.equal(s.terminalIdentity,s.recorded);
            assert.equal(s.mode,mode);assert.equal(s.terminalMode,mode);assert.equal(s.background.modHash,s.recorded);
            assert.equal(s.engineVersion,s.terminalEngineVersion);assert.equal(s.engineVersion,s.background.engineVersion);
            assert.equal(s.savedTick,54);assert(s.outcome.ended);assert.equal(s.rows.length,s.outcome.tick-s.savedTick);
            assert.deepEqual(s.errors,[]);
            const ids=[s.saveId,s.background.replayId,s.terminalId];
            const proof=(old:boolean)=>page(ctx,old,p=>p.evaluate(ids=>(window as any).readSkirmishRecordProof(ids),ids));
            const before=await proof(creatorOld);
            assert.equal(before.length,3);
            assert(before.every((r:any)=>r.policy===policy&&r.prepared==="prepared-v1"&&r.contentIdentity===s.recorded&&r.mapDigest===s.mapDigest));
            seen.push({creatorOld,mode,policy,raw:s.actual,engineVersion:s.engineVersion,mapDigest:s.mapDigest});
            console.log("Genuine creator identity",JSON.stringify({...seen.at(-1),recorded:s.recorded,records:before.map((r:any)=>({
                bytes:r.bytes,sha256:r.sha256,engineVersion:r.engineVersion,contentIdentity:r.contentIdentity,finishedTick:r.finishedTick,
                mapDigest:r.mapDigest,prepared:r.prepared,policy:r.policy,
            }))}));
            // Test the other runtime first: V2 cannot enter V1, while
            // existing genuine V1 and bare records remain compatible.
            for(const targetOld of [!creatorOld,creatorOld]){
                for(const [kind,id] of [["load",s.saveId],["direct-load",s.saveId],["viewer",s.terminalId],
                    ["direct-viewer",s.terminalId],["background",s.background.replayId]]){
                    const r:any=await page(ctx,targetOld,p=>p.evaluate(async ({kind,id,marker})=>{
                        const w=window as any;if(marker)w.writeBackgroundMarker(marker);
                        // StorageKey.BackgroundResume is the existing exact
                        // preference key, not an alternative synthetic store.
                        const beforeMarker=localStorage.getItem("_r_background_resume");
                        const result=await w.openSkirmishRecord({kind,id});
                        const afterMarker=localStorage.getItem("_r_background_resume");
                        return {...result,markerPresent:w.hasSkirmishBackgroundMarker(),
                            markerBytesUnchanged:marker!==undefined&&beforeMarker===JSON.stringify(marker)&&afterMarker===beforeMarker};
                    },{kind,id,marker:kind==="background"?s.background:undefined}));
                    assert.equal(r.current,s.actual,"base graph unchanged by policy version");
                    if(policy==="coastal-v2"&&targetOld){
                        assert.equal(r.restored,null);assert.deepEqual(r.admissions,[]);assert.equal(r.lateDisposed,0);
                        if(kind==="background"){
                            assert(!r.routed);
                            // Exact historical V1 catches the unknown policy
                            // inspection exception and retains the recovery
                            // marker, unlike a bare-CRC mismatch. That is
                            // fail-closed (no route/game) and does not
                            // destroy an otherwise valid newer save.
                            assert(r.markerPresent);
                            assert(r.markerBytesUnchanged);
                        } else assert(r.errors.flat().some((e:string)=>e.includes("Invalid ordinary naval AI policy marker")));
                        console.log("Old V1 refused V2",JSON.stringify({mode,kind,raw:r.current,errors:r.errors,admissions:r.admissions,
                            routed:r.routed,backgroundMarkerPresent:r.markerPresent,markerBytesUnchanged:r.markerBytesUnchanged}));
                    } else {
                        assert(r.routed&&r.finished);assert.deepEqual(r.errors,[]);assert.deepEqual(r.admissions,[s.actual]);
                        assert.equal(r.navalPolicy,policy);
                        if(kind.includes("viewer")){assert.equal(r.restored.tick,0);assert.deepEqual(r.rows.slice(s.savedTick),s.rows);}
                        else{assert.deepEqual(r.restored,s.savedState);assert.deepEqual(r.rows,s.rows);}
                        assert.deepEqual(r.rows.at(-1),s.outcome);
                        console.log("Policy compatibility positive",JSON.stringify({creatorOld,targetOld,mode,kind,policy,raw:r.current,rows:r.rows.length,
                            restored:r.restored,terminal:r.rows.at(-1),admissions:r.admissions}));
                    }
                }
                // Actual incompatible bytes are never rewritten by refusal.
                if(policy==="coastal-v2"&&targetOld)assert.deepEqual(await proof(targetOld),before);
            }
        }finally{await ctx.close();}
    }
    assert(seen.every(r=>r.raw===seen[0].raw&&r.engineVersion===seen[0].engineVersion&&r.mapDigest===seen[0].mapDigest));
    assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);
    console.log("PASS independent old V1/new V2 same-base graph, genuine old V1 and bare prepared compatibility, new V2 rejection on old runtime",browser.version());
}finally{await browser.close();}
