// Independent authored same-version old/current marker admission. Supply exact
// pre-change browser fixture bundles built from the previous source tree (not a
// previous packaged/served app). No commercial media or public services.
import assert from "node:assert/strict";
import {chromium,type BrowserContext,type Page} from "playwright";
const oldSkirmish=process.env.RA2_OLD_SKIRMISH_BUNDLE,oldLan=process.env.RA2_OLD_LAN_BUNDLE;
if(!oldSkirmish||!oldLan)throw Error("Supply exact previous skirmish and LAN fixture bundles");
const build=async(file:string)=>{
    const compiled=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/"+file],target:"browser",
        define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
    if(!compiled.success)throw Error(compiled.logs.map(l=>l.message).join("\n"));
    return compiled.outputs.find(x=>x.path.endsWith(".js"))!.text();
};
const bundles:Record<string,string>={
    "old-skirmish":await Bun.file(oldSkirmish).text(),"new-skirmish":await build("skirmish-prepared-replay.browser.ts"),
    "old-lan":await Bun.file(oldLan).text(),"new-lan":await build("lan-prepared-content.browser.ts"),
};
const origin="http://127.0.0.1:4629",browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const external:string[]=[],pageErrors:string[]=[];
async function context(){
    const ctx=await browser.newContext({serviceWorkers:"block"});
    await ctx.route("**/*",r=>{
        const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.href);return r.abort();}
        if(u.pathname.endsWith(".js")){
            const key=u.pathname.slice(1,-3);if(!bundles[key]){external.push(u.href);return r.abort();}
            return r.fulfill({contentType:"application/javascript",body:bundles[key]});
        }
        if(u.pathname==="/favicon.ico")return r.fulfill({status:204,body:""});
        const key=u.searchParams.get("bundle")!;
        if(u.pathname!=="/"||!bundles[key]){external.push(u.href);return r.abort();}
        return r.fulfill({contentType:"text/html",body:'<!doctype html><script src="/'+key+'.js" type="module"></script>'});
    });
    await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});return ctx;
}
async function page<T>(ctx:BrowserContext,key:string,fn:(p:Page)=>Promise<T>):Promise<T>{
    const p=await ctx.newPage();p.on("pageerror",e=>pageErrors.push(String(e)));
    try{
        await p.goto(origin+"/?bundle="+key);
        await p.waitForFunction(key=>typeof (window as any)[key]==="function",key.endsWith("lan")?"prepareLanPeer":"recordSkirmish");
        return await fn(p);
    }finally{await p.close();}
}
const seen:any[]=[];
try {
    for(const creator of ["old","new"])for(const mode of [1,2]){
        const key=creator+"-skirmish",other=creator==="old"?"new-skirmish":"old-skirmish",ctx=await context();
        try{
            // Genuine new GameScreen records in both modes; the legacy shell
            // selector witness is a separately labelled header clone, not a
            // claimed genuine historic on-disk legacy save.
            const s:any=await page(ctx,key,p=>p.evaluate(mode=>(window as any).recordSkirmish(mode,mode===1),mode));
            const policy=mode===1?"coastal-v2":null;
            assert.equal(s.marker,"prepared-v1");assert.equal(s.navalPolicy,policy);assert.equal(s.terminalPolicy,policy);
            assert.equal(s.recorded,s.actual+(policy?"|ordinary-naval-ai-"+policy:""));assert.equal(s.terminalIdentity,s.recorded);
            assert.equal(s.mode,mode);assert.equal(s.terminalMode,mode);assert.equal(s.background.modHash,s.recorded);
            assert.equal(s.engineVersion,s.terminalEngineVersion);assert.equal(s.engineVersion,s.background.engineVersion);
            assert.equal(s.savedTick,54);assert(s.outcome.ended);assert.equal(s.rows.length,s.outcome.tick-s.savedTick);assert.deepEqual(s.errors,[]);
            const ids=[s.saveId,s.background.replayId,s.terminalId];
            if(mode===2)ids.push(s.legacyId);
            const proof=(runtime:string)=>page(ctx,runtime,p=>p.evaluate(ids=>(window as any).readSkirmishRecordProof(ids),ids));
            const before=await proof(key);
            assert(before.slice(0,3).every((r:any)=>r.policy===policy&&r.prepared==="prepared-v1"&&r.contentIdentity===s.recorded&&r.mapDigest===s.mapDigest));
            if(mode===2)assert.equal(before[3].contentIdentity,s.shell);
            seen.push({creator,mode,policy,raw:s.actual,shell:s.shell,engineVersion:s.engineVersion,mapDigest:s.mapDigest});
            console.log("AI_PACK_BROWSER_CREATOR",JSON.stringify({...seen.at(-1),recorded:s.recorded,records:before.map((r:any)=>({
                bytes:r.bytes,sha256:r.sha256,engineVersion:r.engineVersion,contentIdentity:r.contentIdentity,finishedTick:r.finishedTick,
                mapDigest:r.mapDigest,prepared:r.prepared,policy:r.policy}))}));
            for(const runtime of [other,key]){
                for(const [kind,id] of [["load",s.saveId],["direct-load",s.saveId],["viewer",s.terminalId],
                    ["direct-viewer",s.terminalId],["background",s.background.replayId]]){
                    const r:any=await page(ctx,runtime,p=>p.evaluate(async ({kind,id,marker})=>{
                        const w=window as any;if(marker)w.writeBackgroundMarker(marker);
                        const result=await w.openSkirmishRecord({kind,id});
                        return {...result,markerPresent:w.hasSkirmishBackgroundMarker()};
                    },{kind,id,marker:kind==="background"?s.background:undefined}));
                    const same=runtime===key;
                    assert.equal(r.current===s.actual,same);
                    if(!same){
                        assert.equal(r.restored,null);assert.deepEqual(r.admissions,[]);assert.equal(r.lateDisposed,0);
                        if(kind==="background"){assert(!r.routed);assert(!r.markerPresent);}
                        else assert(r.errors.flat().some((e:string)=>e==="GUI:ReplayModMismatch"||e.includes("Skirmish replay content identity differs")));
                    }else{
                        assert(r.routed&&r.finished);assert.deepEqual(r.errors,[]);assert.deepEqual(r.admissions,[s.actual]);
                        assert.equal(r.navalPolicy,policy);
                        if(kind.includes("viewer")){assert.equal(r.restored.tick,0);assert.deepEqual(r.rows.slice(s.savedTick),s.rows);}
                        else {assert.deepEqual(r.restored,s.savedState);assert.deepEqual(r.rows,s.rows);}
                        assert.deepEqual(r.rows.at(-1),s.outcome);
                    }
                    console.log("AI_PACK_BROWSER_ADMISSION",JSON.stringify({creator,runtime,mode,kind,matching:same,raw:r.current,policy,
                        errors:r.errors,admissions:r.admissions,routed:r.routed,restored:r.restored,finished:r.finished,marker:r.markerPresent,
                        terminal:r.rows.at(-1)}));
                }
                if(mode===2){
                    const legacy:any=await page(ctx,runtime,p=>p.evaluate(id=>(window as any).openSkirmishRecord({kind:"selector-only",id}),s.legacyId));
                    assert.equal(legacy.routed,runtime===key);assert.deepEqual(legacy.admissions,[]);
                    assert.deepEqual(legacy.errors,runtime===key?[]:[["GUI:ReplayModMismatch"]]);
                    console.log("AI_PACK_BROWSER_LEGACY_HEADER_CONTROL",JSON.stringify({creator,runtime,shell:legacy.shell,routed:legacy.routed,admissions:legacy.admissions,errors:legacy.errors}));
                }
                // Compare the exact OPFS record contents after wrong-runtime
                // refusal, including original header fields and byte SHA.
                if(runtime!==key)assert.deepEqual(await proof(runtime),before);
            }
        }finally{await ctx.close();}
    }
    assert(seen.every(r=>r.engineVersion===seen[0].engineVersion&&r.mapDigest===seen[0].mapDigest));
    assert.equal(seen[0].raw,seen[1].raw);assert.equal(seen[2].raw,seen[3].raw);assert.notEqual(seen[0].raw,seen[2].raw);
    assert.equal(seen[0].shell,seen[1].shell);assert.equal(seen[2].shell,seen[3].shell);assert.notEqual(seen[0].shell,seen[2].shell);
    // Both independently compiled production runtimes derive their actual
    // prepared identities from identical authored mounted data. Exercise
    // each runtime's genuine room state machine with same and mixed pairs.
    const ctx=await context();try{
        const peers:Record<string,any>={};
        for(const key of ["old-lan","new-lan"]){
            const peer=await page(ctx,key,p=>p.evaluate(()=>(window as any).prepareLanPeer(67)));peers[key]=peer;
            assert.equal(peer.after,peer.baseEffective+"|lan-order-selection-ordered-v1");assert.equal(peer.effective,peer.after);
            assert.deepEqual(peer.errors,[]);console.log("AI_PACK_BROWSER_LAN_IDENTITY",JSON.stringify({key,...peer}));
        }
        assert.notEqual(peers["old-lan"].baseEffective,peers["new-lan"].baseEffective);
        for(const key of ["old-lan","new-lan"]){
            const other=key==="old-lan"?"new-lan":"old-lan";
            for(const match of [true,false]){
                const ids=[peers[key].after,peers[match?key:other].after];
                const room:any=await page(ctx,key,p=>p.evaluate(ids=>(window as any).launchPreparedRoom(ids),ids));
                assert.equal(room.canStart,match);assert.equal(room.launches.length,match?2:0);
                if(match)assert(room.launches.every((l:any)=>l.identity===ids[0]&&l.policy==="ordered-v1"&&l.seed===l.timestamp));
                else assert.equal(room.guest,null);
                console.log("AI_PACK_BROWSER_LAN_ROOM",JSON.stringify({key,match,room}));
            }
        }
    }finally{await ctx.close();}
    assert.deepEqual(external,[]);assert.deepEqual(pageErrors,[]);
    console.log("PASS exact previous/current implicit-profile marker, genuine prepared OPFS records (bare/coastal-v2), legacy-header selector and actual authored LAN room admission",browser.version());
}finally{await browser.close();}
