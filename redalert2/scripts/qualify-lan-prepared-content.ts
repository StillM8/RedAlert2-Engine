// Offline browser: actual lazy-content entry, two rooms, two GameScreens and
// lockstep; mismatches must be refused before an affected game is admitted.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/lan-prepared-content.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(x=>x.message).join("\n"));
const js=await built.outputs.find(x=>x.path.endsWith(".js"))!.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4501",errors:string[]=[];
try{
    const ctx=await browser.newContext({serviceWorkers:"block"});
    ctx.on("page",p=>p.on("pageerror",e=>errors.push(String(e))));
    await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push(u.origin);return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><title>LAN prepared content</title><script type="module" src="/bundle.js"></script>'});});
    await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const p=await ctx.newPage();await p.goto(origin);
    const peers=[];for(const strength of [67,67,81])peers.push(await p.evaluate(s=>(window as any).prepareLanPeer(s),strength));
    console.log(JSON.stringify({peers}));
    const same=await p.evaluate(identities=>(window as any).launchPreparedRoom(identities),[peers[0].after,peers[1].after]);
    const different=await p.evaluate(identities=>(window as any).launchPreparedRoom(identities),[peers[0].after,peers[2].after]);
    console.log(JSON.stringify({same,different}));
    // Collect the actual baseline result before assertions so the stale shell
    // admission and real prepared match checks have an observable receipt.
    const matches=[];
    for(const variant of ["same","wrong-map","wrong-content","missing-identity","late-content"]){
        try{matches.push(await p.evaluate(v=>(window as any).runPreparedLanGame(v),variant));}
        catch(error){matches.push({variant,error:String(error)});}
        console.log(JSON.stringify(matches.at(-1)));
    }
    assert.equal(peers[0].shell,peers[2].shell);assert.notEqual(peers[0].effective,peers[2].effective);
    for(const peer of peers){assert.equal(peer.before,peer.shell);assert.notEqual(peer.shell,peer.effective);assert.equal(peer.after,peer.effective);assert.deepEqual(peer.errors,[]);}
    assert.equal(same.canStart,true);assert.equal(same.launches.length,2);assert.equal(same.launches[0].gameId,same.launches[1].gameId);
    assert.equal(same.host,same.guest);assert.equal(different.canStart,false);assert.equal(different.guest,null);assert.deepEqual(different.launches,[]);
    const good=matches[0];
    assert.deepEqual(good.errors,[]);assert.deepEqual(good.admissions.map((a:any)=>a.local),["Blue","Amber"]);
    assert(good.admissions.every((a:any)=>a.admitted&&a.replayIdentity===good.finalIdentity));
    assert.equal(good.hashes.length,10);for(const [i,row] of good.hashes.entries()){assert.equal(row[0][0],i+1);assert.deepEqual(row[0],row[1]);}
    for(const bad of matches.slice(1)){
        assert.equal(bad.admissions[0].admitted,false,bad.variant);assert.equal(bad.errors.length,1,bad.variant);
        assert.deepEqual(bad.admissions[0].counts,bad.variant==="late-content"?{created:1,disposed:1}:{created:0,disposed:0});
    }
    assert.deepEqual(errors,[]);console.log("PASS finalized LAN entry identity, two-peer actual GameScreen lockstep and final mismatch refusals",browser.version());
    await ctx.close();
}finally{await browser.close();}
