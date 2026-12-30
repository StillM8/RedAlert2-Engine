// Exact independently compiled previous/current source, actual campaign
// GameScreen/Replay/OPFS admission and recorded simulation only. No assets.
import assert from "node:assert/strict";
import {chromium,type BrowserContext,type Page} from "playwright";
const old=process.env.RA2_OLD_CAMPAIGN_BUNDLE;
if(!old)throw Error("Supply the exact previous authored campaign bundle");
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/stock-team-timed-guard-identity.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(x=>x.message).join("\n"));
const bundles:Record<string,string>={old:await Bun.file(old).text(),new:await built.outputs.find(x=>x.path.endsWith(".js"))!.text()};
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4638",outside:string[]=[],errors:string[]=[];
async function page<T>(ctx:BrowserContext,key:string,fn:(p:Page)=>Promise<T>){
    const p=await ctx.newPage();p.on("pageerror",e=>errors.push(String(e)));
    try{await p.goto(origin+"/?runtime="+key);await p.waitForFunction(()=>typeof(window as any).recordStockTeamTimedGuard==="function");return await fn(p);}
    finally{await p.close();}
}
// Independently reverse the final engine-version bytes from the observed
// old standard CRC32 and reappend the new marker then the same bytes. This
// test does not use the candidate Engine's CRC implementation to predict it.
function appendGuardMarker(identity:string,engineVersion:string):string{
    const [hex,...tail]=identity.split(".");
    const table=Array.from({length:256},(_,i)=>{let c=i;for(let bit=0;bit<8;bit++)c=((c>>>1)^((c&1)?0xedb88320:0))>>>0;return c;});
    const version=engineVersion.split(".").slice(0,2).join(".");
    let c=(parseInt(hex,16)^0xffffffff)>>>0;
    for(const b of [...new TextEncoder().encode(version)].reverse()){
        const possible=table.flatMap((value,i)=>(value>>>24)===(c>>>24)?[i]:[]);
        assert.equal(possible.length,1);const i=possible[0];
        c=(((c^table[i])<<8)|(i^b))>>>0;
    }
    for(const b of new TextEncoder().encode("|stock-team-timed-guard-script-v1"+version))c=((c>>>8)^table[(c&255)^b])>>>0;
    return [((c^0xffffffff)>>>0).toString(16),...tail].join(".");
}
const identities:any[]=[];
try{
    for(const creator of ["old","new"]){
        const other=creator==="old"?"new":"old",ctx=await browser.newContext({serviceWorkers:"block"});
        try{
            await ctx.route("**/*",r=>{
                const u=new URL(r.request().url());if(u.origin!==origin){outside.push(u.href);return r.abort();}
                if(u.pathname==="/favicon.ico")return r.fulfill({status:204,body:""});
                if(u.pathname.endsWith(".js")){
                    const key=u.pathname.slice(1,-3);if(!bundles[key]){outside.push(u.href);return r.abort();}
                    return r.fulfill({contentType:"application/javascript",body:bundles[key]});
                }
                const key=u.searchParams.get("runtime")!;
                if(u.pathname!=="/"||!bundles[key]){outside.push(u.href);return r.abort();}
                return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/'+key+'.js"></script>'});
            });await ctx.routeWebSocket("**/*",r=>{outside.push(r.url());r.close();});
            const s:any=await page(ctx,creator,p=>p.evaluate(delivery=>(window as any).recordStockTeamTimedGuard(delivery),creator==="new"));
            assert.equal(s.marker,true);assert.equal(s.recorded,s.identity);assert.equal(s.background.modHash,s.identity);
            assert.deepEqual(s.errors,[]);assert.deepEqual(s.admissions,[s.identity]);assert.deepEqual(s.loadAttempts,[s.identity]);
            if(creator==="new"){
                assert.equal(s.savedState.actor.idle,true);assert.deepEqual(s.savedState.actor.point,[21,20]);assert.equal(s.savedState.actor.ordinaryGuard,true);
                assert.equal(s.savedState.turnaround,true);assert.equal(s.savedState.returned,false);
                assert.equal(s.savedState.team.scripts[0].pc,2);assert.equal(s.savedState.team.scripts[0].lastOrderTick,null);
                const first=s.allRows.find((row:any)=>row.team.scripts?.[0]?.pc===1&&row.team.scripts[0].lastOrderTick!==null);
                assert(first);const T=first.team.scripts[0].lastOrderTick;
                assert.equal(first.tick,T+1);assert.equal(s.savedState.tick,T+31);
                for(const row of s.allRows.filter((row:any)=>row.tick>=T+1&&row.tick<=T+30)){
                    assert.equal(row.team.scripts[0].pc,1);assert.equal(row.team.scripts[0].lastOrderTick,T);
                    assert.deepEqual(row.actor.point,[21,20]);assert.equal(row.actor.id,s.savedState.actor.id);assert.equal(row.actor.hp,s.savedState.actor.hp);
                    assert(row.actor.ordinaryGuard&&row.actor.idle);assert.deepEqual(row.actor.tasks,[]);assert(!row.returned&&!row.ended);
                }
                const dispatch=s.allRows[T+32];assert.equal(dispatch.team.scripts[0].pc,2);assert.equal(dispatch.team.scripts[0].lastOrderTick,T+31);
                assert.deepEqual(dispatch.actor.tasks,["MoveTask"]);assert.deepEqual(dispatch.actor.point,[21,20]);
                assert.deepEqual(s.outcome.result,{victory:true,scripted:true,next:"ridge.map"});
                assert.equal(s.outcome.actor.id,s.savedState.actor.id);assert.equal(s.outcome.actor.hp,s.savedState.actor.hp);
                assert.deepEqual(s.outcome.actor.point,[24,21]);assert.equal(s.outcome.returned,true);
            }else{
                assert.equal(s.outcome.tick,350);assert.equal(s.outcome.result,null);assert.equal(s.outcome.turnaround,false);assert.equal(s.outcome.returned,false);
                assert.deepEqual(s.outcome.actor.point,[19,19]);assert.equal(s.outcome.actor.idle,true);assert.equal(s.outcome.actor.ordinaryGuard,true);
            }
            const ids=[s.saveId,s.background.replayId,s.recordingId];
            const proof=(key:string)=>page(ctx,key,p=>p.evaluate(ids=>(window as any).readStockTeamRecordProof(ids),ids));
            const before:any=await proof(creator);
            assert(before.every((entry:any)=>entry.marker===true&&entry.identity===s.identity&&entry.engineVersion===s.engineVersion&&entry.mapDigest===s.mapDigest));
            assert(before.every((entry:any)=>entry.actions.some((action:any)=>action[1]===16)));
            assert(before.every((entry:any)=>entry.actions.every((action:any)=>action[1]===16)));
            identities.push({creator,raw:s.identity,shell:s.shell,engineVersion:s.engineVersion,mapDigest:s.mapDigest});
            console.log("STOCK_TEAM_GUARD_BROWSER_CREATOR",JSON.stringify({...identities.at(-1),saved:s.savedState,frontier:s.outcome,records:before}));
            for(const key of [other,creator])for(const [kind,id] of [["load",s.saveId],["direct-load",s.saveId],["viewer",s.recordingId],
                ["direct-viewer",s.recordingId],["background",s.background.replayId]]){
                const r:any=await page(ctx,key,p=>p.evaluate(async ({kind,id,marker,frontier})=>{
                    const w=window as any;if(marker)w.writeStockTeamBackground(marker);return w.openStockTeamRecord({kind,id,frontier});
                },{kind,id,marker:kind==="background"?s.background:undefined,frontier:s.outcome.tick}));
                const matching=key===creator;
                assert.equal(r.current===s.identity,matching);
                if(matching){
                    assert(r.routed&&r.finished);assert.deepEqual(r.errors,[]);assert.deepEqual(r.admissions,[s.identity]);assert.deepEqual(r.loadAttempts,[s.identity]);
                    if(kind.includes("viewer")){assert.deepEqual(r.restored,s.allRows[0]);assert.deepEqual(r.rows,s.allRows.slice(1));}
                    else{assert.deepEqual(r.restored,s.savedState);assert.deepEqual(r.rows,s.rows);}
                }else{
                    assert.equal(r.restored,null);assert.deepEqual(r.admissions,[]);assert.deepEqual(r.loadAttempts,[]);assert(!r.finished);assert.deepEqual(r.rows,[]);
                    if(kind==="background"){assert(!r.routed);assert(!r.markerPresent);}
                    else assert(r.errors.flat().some((e:string)=>e==="GUI:ReplayModMismatch"||e.includes("Campaign replay content identity differs")));
                }
                console.log("STOCK_TEAM_GUARD_BROWSER_ADMISSION",JSON.stringify({creator,key,kind,matching,identity:r.current,routed:r.routed,
                    admissions:r.admissions,loadAttempts:r.loadAttempts,finished:r.finished,errors:r.errors,restored:r.restored,frontier:r.rows.at(-1),markerPresent:r.markerPresent}));
                assert.deepEqual(await proof(key),before);
            }
        }finally{await ctx.close();}
    }
    assert.equal(identities[0].engineVersion,identities[1].engineVersion);assert.equal(identities[0].mapDigest,identities[1].mapDigest);
    assert.notEqual(identities[0].raw,identities[1].raw);assert.notEqual(identities[0].shell,identities[1].shell);
    assert.equal(identities[1].raw,appendGuardMarker(identities[0].raw,identities[0].engineVersion));
    assert.equal(identities[1].shell,appendGuardMarker(identities[0].shell,identities[0].engineVersion));
    assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
    console.log("PASS actual previous/current campaign OPFS manual/background/replay identity admission, settled actual timed ordinary Guard and record-only two-waypoint continuation",browser.version());
}finally{await browser.close();}
