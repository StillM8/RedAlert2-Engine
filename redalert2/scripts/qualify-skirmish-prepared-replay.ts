import assert from "node:assert/strict";
import { chromium,type Page } from "playwright";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/skirmish-prepared-replay.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=await built.outputs.find(x=>x.path.endsWith(".js"))!.text(),origin="http://127.0.0.1:4625";
// Optional qualification against an independently bundled exact old runtime,
// with only this same authored fixture copied into its checkout. No old-client
// download or owner content is needed. Both pages use the same OPFS origin.
const oldJs=process.env.RA2_OLD_CLIENT_BUNDLE ? await Bun.file(process.env.RA2_OLD_CLIENT_BUNDLE).text() : undefined;
const suffix="|ordinary-naval-ai-coastal-v2";
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const ctx=await browser.newContext({serviceWorkers:"block"}),external:string[]=[],pageErrors:string[]=[];
    await ctx.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.href);return r.abort();}
        const script=u.pathname==="/app.js"?js:u.pathname==="/old.js"?oldJs:undefined;
        if(script!==undefined)return r.fulfill({contentType:"application/javascript",body:script});
        const src=u.searchParams.get("old")==="1"?"/old.js":"/app.js";
        return r.fulfill({contentType:"text/html",body:`<!doctype html><script src="${src}" type="module"></script>`});
    });
    await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
    async function page(old=false){
        const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));p.on("console",m=>{if(m.type()==="error")console.log("page:",m.text().slice(0,400));});
        await p.goto(origin+(old?"/?old=1":""));await p.waitForFunction(()=>typeof (window as any).recordSkirmish==="function");return p;
    }
    // Fresh actual GameScreen in the same authored registry: only shipped
    // Standard Battle gets the new policy, not FFA or Team Battle.
    for(const mode of [1,2,9]){
        const p=await page();const observed=await p.evaluate(id=>(window as any).probeFreshNavalPolicy(id),mode);await p.close();
        assert.equal(observed.mode,mode);assert.equal(observed.policy,mode===1?"coastal-v2":null);
        assert.equal(observed.replayPolicy,observed.policy);assert.equal(observed.recorded,observed.raw+(mode===1?suffix:""));
        assert.deepEqual(observed.errors,[]);
        console.log("Fresh actual mode policy",JSON.stringify(observed));
    }
    const creator=await page();
    const s=await creator.evaluate(()=>(window as any).recordSkirmish());await creator.close();
    console.log("Recorded",JSON.stringify({shell:s.shell,actual:s.actual,recorded:s.recorded,marker:s.marker,
        savedState:s.savedState,savedTick:s.savedTick,background:s.background,terminalId:s.terminalId,outcome:s.outcome,archive:s.archive,errors:s.errors}));
    assert.notEqual(s.shell,s.actual);assert.equal(s.recorded,s.actual+suffix);assert.equal(s.marker,"prepared-v1");assert.equal(s.background.modHash,s.recorded);
    assert.equal(s.navalPolicy,"coastal-v2");assert.equal(s.terminalPolicy,"coastal-v2");
    assert.equal(s.savedState.mechanic[0][1],67);assert(s.outcome.ended);assert(s.archive);assert.deepEqual(s.errors,[]);
    const open=async(c:any,old=false,marker?:any)=>{
        const p=await page(old);try{
            if(marker)await p.evaluate(m=>(window as any).writeBackgroundMarker(m),marker);
            return await p.evaluate(c=>(window as any).openSkirmishRecord(c),c);
        }finally{await p.close();}
    };
    if(oldJs!==undefined){
        // Real old same-version admission must reject the new suffix even
        // though its exact prepared raw graph matches this runtime. The
        // unmarked prepared record with the bare graph still plays normally.
        for(const [kind,id] of [["load",s.saveId],["viewer",s.terminalId],["direct-viewer",s.terminalId],["background",s.background.replayId]]){
            const r=await open({kind,id},true,kind==="background"?s.background:undefined);
            assert.equal(r.restored,null);assert.deepEqual(r.admissions,[]);assert.equal(r.current,s.actual);
            if(kind!=="background")assert(r.errors.flat().some((e:string)=>e==="GUI:ReplayModMismatch" || e.includes("Invalid ordinary naval AI policy marker")));else assert(!r.routed);
            console.log("Old same-version marked rejection",JSON.stringify({kind,routed:r.routed,raw:r.current,errors:r.errors}));
        }
        const oldLegacy=await open({kind:"load",id:s.preparedLegacyId},true);
        assert(oldLegacy.routed);assert.equal(oldLegacy.navalPolicy,null);assert.deepEqual(oldLegacy.restored,s.savedState);
        assert.deepEqual(oldLegacy.rows,s.rows);assert.deepEqual(oldLegacy.admissions,[s.actual]);assert.deepEqual(oldLegacy.errors,[]);
        console.log("PASS old exact same-version prepared record unchanged; marked manual/background/replay refused");
    }
    // Restore the positive marker after any old-client refusal. Its normal
    // admission consumes the marker during launch.
    for(const [kind,id] of [["background",s.background.replayId],["load",s.saveId]]){
        const r=await open({kind,id},false,kind==="background"?s.background:undefined);
        console.log("Cold",kind,JSON.stringify({routed:r.routed,restored:r.restored,ended:r.rows.at(-1),errors:r.errors,admissions:r.admissions}));
        assert(r.routed);assert.deepEqual(r.restored,s.savedState);assert.deepEqual(r.rows,s.rows);assert(r.finished);assert.deepEqual(r.errors,[]);
        assert.deepEqual(r.admissions,[s.actual]);assert.equal(r.navalPolicy,"coastal-v2");
    }
    const viewed=await open({kind:"viewer",id:s.terminalId});
    console.log("Viewed",JSON.stringify({routed:viewed.routed,finished:viewed.finished,final:viewed.rows.at(-1),errors:viewed.errors,admissions:viewed.admissions}));
    assert(viewed.routed);assert(viewed.finished);assert.deepEqual(viewed.rows.at(-1),s.outcome);
    assert.deepEqual(viewed.rows.slice(s.savedTick),s.rows);assert.deepEqual(viewed.errors,[]);
    assert.deepEqual(viewed.admissions,[s.actual]);assert.equal(viewed.navalPolicy,"coastal-v2");
    const prePolicy=await open({kind:"load",id:s.preparedLegacyId});
    assert(prePolicy.routed);assert.equal(prePolicy.navalPolicy,null);assert.deepEqual(prePolicy.restored,s.savedState);
    assert.deepEqual(prePolicy.rows,s.rows);assert.deepEqual(prePolicy.errors,[]);assert.deepEqual(prePolicy.admissions,[s.actual]);
    for(const c of [
        {kind:"load",id:s.saveId,strength:73},
        {kind:"viewer",id:s.terminalId,strength:73},
        {kind:"direct-viewer",id:s.terminalId,strength:73},
        {kind:"direct-viewer",id:s.terminalId,changedMap:true},
        {kind:"load",id:s.saveId,changedMap:true},
        {kind:"load",id:s.unknownId},
        {kind:"direct-viewer",id:s.unknownId},
        {kind:"load",id:s.markedBareId},{kind:"direct-load",id:s.markedBareId},{kind:"viewer",id:s.markedBareId},{kind:"direct-viewer",id:s.markedBareId},
        {kind:"load",id:s.unmarkedSuffixId},{kind:"direct-load",id:s.unmarkedSuffixId},{kind:"viewer",id:s.unmarkedSuffixId},{kind:"direct-viewer",id:s.unmarkedSuffixId},
        {kind:"load",id:s.mixedId},{kind:"direct-load",id:s.mixedId},{kind:"viewer",id:s.mixedId},{kind:"direct-viewer",id:s.mixedId},
        {kind:"load",id:s.v2WithV1IdentityId},{kind:"direct-load",id:s.v2WithV1IdentityId},{kind:"viewer",id:s.v2WithV1IdentityId},{kind:"direct-viewer",id:s.v2WithV1IdentityId},
        {kind:"load",id:s.v1WithV2IdentityId},{kind:"direct-load",id:s.v1WithV2IdentityId},{kind:"viewer",id:s.v1WithV2IdentityId},{kind:"direct-viewer",id:s.v1WithV2IdentityId},
    ]){
        const r=await open(c);
        console.log("Rejected",JSON.stringify({c,routed:r.routed,restored:r.restored,errors:r.errors,admissions:r.admissions}));
        assert.equal(r.restored,null);assert.deepEqual(r.admissions,[]);assert(r.errors.length>0);
    }
    for(const [kind,id] of [["direct-load",s.saveId],["direct-viewer",s.terminalId]]){
        const drift=await open({kind,id,lateContent:true});
        assert(drift.routed);assert.equal(drift.restored,null);assert.deepEqual(drift.admissions,[s.actual]);
        assert.equal(drift.lateDisposed,1);assert.notEqual(drift.current,s.actual);
        assert(drift.errors.flat().some((message:string)=>message.includes("content identity changed while constructing")));
        console.log("Rejected late prepared graph drift",JSON.stringify({kind,constructed:drift.admissions,disposed:drift.lateDisposed,current:drift.current}));
    }
    for(const [id,modHash] of [[s.markedBareBgId,s.actual],[s.unmarkedSuffixBgId,s.recorded]]){
        const rejected=await open({kind:"background",id},false,{...s.background,replayId:id,modHash});
        assert(!rejected.routed);assert.equal(rejected.restored,null);assert.deepEqual(rejected.admissions,[]);assert.equal(rejected.current,s.actual);
        console.log("Rejected mismatched policy background",JSON.stringify({id,routed:rejected.routed}));
    }
    // Old unmarked records retain the earlier raw/shell viewer admission;
    // they are not upgraded by resemblance to a one-human local skirmish.
    const legacy=await open({kind:"selector-only",id:s.legacyId});
    assert(legacy.routed);assert.equal(legacy.current,legacy.shell);
    assert.deepEqual(legacy.admissions,[]);assert.deepEqual(legacy.errors,[]);
    assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);
    console.log("PASS fresh-page skirmish manual save, automatic resume, replay and fail-closed content/map admission",browser.version());
}finally{await browser.close();}
