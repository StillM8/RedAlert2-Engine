// Exact independently compiled previous/current source, actual campaign
// GameScreen/Replay/OPFS admission and recorded simulation only. No assets.
import assert from "node:assert/strict";
import {chromium,type BrowserContext,type Page} from "playwright";
const old=process.env.RA2_OLD_CAMPAIGN_BUNDLE;
if(!old)throw Error("Supply the exact previous authored campaign bundle");
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/stock-team-infantry-deploy-identity.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(x=>x.message).join("\n"));
const bundles:Record<string,string>={old:await Bun.file(old).text(),new:await built.outputs.find(x=>x.path.endsWith(".js"))!.text()};
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4631",outside:string[]=[],errors:string[]=[];
async function page<T>(ctx:BrowserContext,key:string,fn:(p:Page)=>Promise<T>){
    const p=await ctx.newPage();p.on("pageerror",e=>errors.push(String(e)));
    try{await p.goto(origin+"/?runtime="+key);await p.waitForFunction(()=>typeof(window as any).recordStockTeamInfantryDeploy==="function");return await fn(p);}
    finally{await p.close();}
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
            const s:any=await page(ctx,creator,p=>p.evaluate(delivery=>(window as any).recordStockTeamInfantryDeploy(delivery),creator==="new"));
            assert.equal(s.marker,true);assert.equal(s.recorded,s.identity);assert.equal(s.background.modHash,s.identity);
            assert.deepEqual(s.errors,[]);assert.deepEqual(s.admissions,[s.identity]);
            if(creator==="new"){
                assert.equal(s.savedState.actor.deployed,true);assert.equal(s.savedState.actor.stance,3);
                assert.equal(s.savedState.actor.defaultWeapon,"FortifiedProbe");assert.deepEqual(s.savedState.actor.point,[21,21]);
                assert.equal(s.savedState.target.hp,33);assert.equal(s.attackTick,s.savedState.tick);
                assert.deepEqual(s.outcome.result,{victory:true,scripted:true,next:"ridge.map"});
                assert.equal(s.outcome.actor.id,s.savedState.actor.id);assert.equal(s.outcome.actor.hp,s.savedState.actor.hp);
                assert.equal(s.outcome.target,null);assert.equal(s.outcome.loss,true);
            }else{
                assert.equal(s.outcome.tick,260);assert.equal(s.outcome.result,null);assert.equal(s.outcome.objective,false);
                assert.equal(s.outcome.actor.deployed,false);assert.equal(s.outcome.actor.defaultWeapon,"WalkProbe");assert.deepEqual(s.outcome.actor.point,[19,19]);
                assert.equal(s.outcome.target.hp,33);assert.equal(s.attackTick,null);
            }
            const ids=[s.saveId,s.background.replayId,s.recordingId];
            const proof=(key:string)=>page(ctx,key,p=>p.evaluate(ids=>(window as any).readStockTeamRecordProof(ids),ids));
            const before:any=await proof(creator);
            assert(before.every((entry:any)=>entry.marker===true&&entry.identity===s.identity&&entry.engineVersion===s.engineVersion&&entry.mapDigest===s.mapDigest));
            assert(before.every((entry:any)=>entry.actions.some((action:any)=>action[1]===16)));
            if(creator==="new"){
                const rec=before.find((entry:any)=>entry.id===s.recordingId);
                assert.deepEqual(rec.actions.filter((action:any)=>action[1]===9).map((action:any)=>action[2][0]),[2]);
            }
            identities.push({creator,raw:s.identity,shell:s.shell,engineVersion:s.engineVersion,mapDigest:s.mapDigest});
            console.log("STOCK_TEAM_DEPLOY_BROWSER_CREATOR",JSON.stringify({...identities.at(-1),saved:s.savedState,frontier:s.outcome,records:before}));
            for(const key of [other,creator])for(const [kind,id] of [["load",s.saveId],["direct-load",s.saveId],["viewer",s.recordingId],
                ["direct-viewer",s.recordingId],["background",s.background.replayId]]){
                const r:any=await page(ctx,key,p=>p.evaluate(async ({kind,id,marker,frontier})=>{
                    const w=window as any;if(marker)w.writeStockTeamBackground(marker);return w.openStockTeamRecord({kind,id,frontier});
                },{kind,id,marker:kind==="background"?s.background:undefined,frontier:s.outcome.tick}));
                const matching=key===creator;
                assert.equal(r.current===s.identity,matching);
                if(matching){
                    assert(r.routed&&r.finished);assert.deepEqual(r.errors,[]);assert.deepEqual(r.admissions,[s.identity]);
                    if(kind.includes("viewer")){assert.deepEqual(r.restored,s.allRows[0]);assert.deepEqual(r.rows,s.allRows.slice(1));}
                    else{assert.deepEqual(r.restored,s.savedState);assert.deepEqual(r.rows,s.rows);}
                }else{
                    assert.equal(r.restored,null);assert.deepEqual(r.admissions,[]);assert(!r.finished);assert.deepEqual(r.rows,[]);
                    if(kind==="background"){assert(!r.routed);assert(!r.markerPresent);}
                    else assert(r.errors.flat().some((e:string)=>e==="GUI:ReplayModMismatch"||e.includes("Campaign replay content identity differs")));
                }
                console.log("STOCK_TEAM_DEPLOY_BROWSER_ADMISSION",JSON.stringify({creator,key,kind,matching,identity:r.current,routed:r.routed,
                    admissions:r.admissions,finished:r.finished,errors:r.errors,restored:r.restored,frontier:r.rows.at(-1),markerPresent:r.markerPresent}));
                if(!matching)assert.deepEqual(await proof(key),before);
            }
        }finally{await ctx.close();}
    }
    assert.equal(identities[0].engineVersion,identities[1].engineVersion);assert.equal(identities[0].mapDigest,identities[1].mapDigest);
    assert.notEqual(identities[0].raw,identities[1].raw);assert.notEqual(identities[0].shell,identities[1].shell);
    assert.deepEqual(outside,[]);assert.deepEqual(errors,[]);
    console.log("PASS actual previous/current campaign OPFS manual/background/replay identity admission, settled actual deployment and ordinary recorded combat continuation",browser.version());
}finally{await browser.close();}
