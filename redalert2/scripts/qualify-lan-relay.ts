import assert from "node:assert/strict";
import { chromium } from "playwright";
import {startLanRelay} from "./lan-relay";
import {authoredLanFile} from "../src/test/helpers/LanMapRoom";
import {MapDigest} from "../src/engine/MapDigest";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/lan-relay.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"',"__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=await built.outputs.find(o=>o.path.endsWith(".js"))!.text();
const web=Bun.serve({hostname:"127.0.0.1",port:0,fetch(req){
    if(new URL(req.url).pathname==="/app.js")return new Response(js,{headers:{"content-type":"application/javascript"}});
    return new Response('<!doctype html><main id="app"></main><aside id="sidebar"></aside><script src="/app.js" type="module"></script>',{headers:{"content-type":"text/html"}});
}});
const origin=`http://127.0.0.1:${web.port}`,relay=startLanRelay({listen:"127.0.0.1",port:0,origins:[origin]});
const relayOrigin=`ws://127.0.0.1:${relay.server.port}/lan`;
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const contexts=await Promise.all([0,1].map(()=>browser.newContext({serviceWorkers:"block"})));
    const errors:string[]=[],external:string[]=[],socketUrls:string[][]=[[],[]];
    const pages=await Promise.all(contexts.map(async(ctx,i)=>{
        await ctx.route("**/*",route=>{
            const u=new URL(route.request().url());if(u.origin!==origin){external.push(u.origin);return route.abort();}return route.continue();
        });
        const p=await ctx.newPage();p.on("pageerror",e=>errors.push(String(e)));p.on("websocket",ws=>socketUrls[i].push(ws.url()));
        await p.goto(origin);await p.waitForFunction(()=>typeof (window as any).setupRelayFixture==="function");
        await p.evaluate(asHost=>{(window as any).setupRelayFixture(asHost);},i===0);
        return p;
    }));
    const [host,guest]=pages;
    const snapshot=(p:typeof host)=>p.evaluate(()=>(window as any).relayFixture.snapshot());
    const call=(p:typeof host,method:string,args:any[]=[])=>p.evaluate(({method,args})=>(window as any).relayFixture[method](...args),{method,args});
    const until=(p:typeof host,fn:string)=>p.waitForFunction(fn,undefined,{timeout:15000});
    const connect=async(p:typeof host,code:string)=>{
        await p.getByRole("button",{name:"Local Relay",exact:true}).click();
        await p.locator("[data-lan-input=relay-code]").fill(code);
        await p.locator("[data-lan-action=connect-relay]").click();
    };
    // Actual sidebar/modal rejects a guest code when the host map is already
    // selected, without destroying the host's lobby.
    await connect(host,relay.guestCode);
    await host.getByRole("alert").getByText("Leave the current room", {exact:false}).waitFor();
    await host.locator("[data-lan-input=relay-code]").fill(relay.hostCode);
    await host.locator("[data-lan-action=connect-relay]").click();
    await until(host,"window.relayFixture.snapshot().mesh.transport === 'relay'");
    await connect(guest,relay.guestCode);
    await until(host,"window.relayFixture.snapshot().canStart");
    await until(guest,"window.relayFixture.snapshot().isRoomActive");
    const first=await Promise.all(pages.map(snapshot));
    const expectedFirst=MapDigest.compute(authoredLanFile("a.map","first",true));
    assert(first.every(r=>r.digest===expectedFirst));
    await call(guest,"chooseGuest");
    await until(host,"window.relayFixture.snapshot().gameOpts.humanPlayers[1]?.colorId === 3");
    await call(guest,"chat",["real private relay"]);
    await until(host,"window.relayFixture.snapshot().chats.some(m=>m.from==='Amber'&&m.text==='real private relay')");
    assert(await call(host,"changeMap"));
    await until(host,"window.relayFixture.snapshot().canStart");
    const second=await Promise.all(pages.map(snapshot)),expectedSecond=MapDigest.compute(authoredLanFile("b.map","second",true));
    assert(second.every(r=>r.digest===expectedSecond));assert.notEqual(expectedFirst,expectedSecond);
    assert(second.every(r=>r.mesh.transport==="relay"&&r.mesh.directPeerCount===1&&r.transfer.every((t:any)=>t.status==="complete")));
    await call(host,"begin");
    const launched=await Promise.all(pages.map(p=>call(p,"initialize")));
    assert.equal(launched[0].roomId,launched[1].roomId);assert.equal(launched[0].selectionId,launched[1].selectionId);
    assert.equal(launched[0].gameId,launched[1].gameId);
    assert(launched.every(r=>r.mapDigest===expectedSecond&&r.credits===4500&&r.ai.difficulty===1));
    assert.deepEqual(launched.map(r=>r.localName),["Blue","Amber"]);
    assert.deepEqual(launched[0].humanOptions.map((o:any)=>[o.name,o.teamId]),[["Blue",0],["Amber",0]]);
    await Promise.all(pages.map(p=>call(p,"loaded")));
    const played=await Promise.all(pages.map(p=>call(p,"run")));
    assert.equal(played[0].hashes.length,300);assert.deepEqual(played[0].hashes,played[1].hashes);
    assert.deepEqual(played[0].positions,played[1].positions);
    for(const [i,result] of launched.entries()){
        const pos=played[i].positions.find((o:any)=>o.id===result.localId).pos;
        assert.notDeepEqual(pos,result.before);
    }
    assert(played.every(r=>!r.ended&&r.received.includes("lan-game-turn")&&r.received.includes("lan-game-load-progress")));
    assert(played[1].received.includes("map-chunk")&&played[1].received.includes("start-game"));
    await call(host,"leave");
    await until(guest,"!window.relayFixture.snapshot().mesh.isInRoom");
    await Promise.all(pages.map(p=>call(p,"dispose")));
    assert(socketUrls.every(urls=>urls.length===1&&urls[0]===relayOrigin));assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    console.log(JSON.stringify({browser:browser.version(),separateContexts:contexts.length,transport:"actual localhost WebSocket",
        firstDigest:expectedFirst,selectedDigest:expectedSecond,launch:launched,matchedTicks:played[0].hashes.length,finalHash:played[0].hashes.at(-1),
        positions:played[0].positions,actualSocketConnections:socketUrls.map(x=>x.length),externalRequests:external.length,pageErrors:errors.length},null,2));
    console.log("PASS 2 independent Chromium clients, actual local relay UI, exact transferred map, real lockstep commands, host disconnect");
}finally{await browser.close();relay.close();web.stop(true);}
