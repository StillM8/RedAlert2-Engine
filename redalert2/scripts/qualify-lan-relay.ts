import assert from "node:assert/strict";
import { chromium } from "playwright";
import {startLanRelay} from "./lan-relay";
import {LAN_RELAY_BUILD_MISMATCH} from "./lan-relay-protocol";
import {authoredLanFile} from "../src/test/helpers/LanMapRoom";
import {MapDigest} from "../src/engine/MapDigest";
const buildId=`portable:${"1".repeat(40)}`,otherBuildId=`portable:${"2".repeat(40)}`;
async function compile(id:string){
    const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/lan-relay.browser.ts"],target:"browser",
        define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"',"__RA2_TAURI_BUILD__":"false",
            "__RA2_LOCAL_RELAY_BUILD_ID__":JSON.stringify(id)}});
    if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
    return await built.outputs.find(o=>o.path.endsWith(".js"))!.text();
}
const [js,wrongJs]=await Promise.all([compile(buildId),compile(otherBuildId)]);
const web=Bun.serve({hostname:"127.0.0.1",port:0,fetch(req){
    const path=new URL(req.url).pathname;
    if(path==="/app.js" || path==="/other.js")return new Response(path==="/app.js"?js:wrongJs,{headers:{"content-type":"application/javascript"}});
    return new Response(`<!doctype html><main id="app"></main><aside id="sidebar"></aside><script src="${path==="/other"?"/other.js":"/app.js"}" type="module"></script>`,{headers:{"content-type":"text/html"}});
}});
const origin=`http://127.0.0.1:${web.port}`,relay=startLanRelay({buildId,listen:"127.0.0.1",port:0,origins:[origin]});
const relayOrigin=`ws://127.0.0.1:${relay.server.port}/lan`;
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined, args:["--disable-dev-shm-usage","--disable-background-networking"]});
try{
    const contexts=await Promise.all([0,1].map(()=>browser.newContext({serviceWorkers:"block"})));
    const errors:string[]=[],external:string[]=[],socketUrls:string[][]=[[],[]];
    const pages=await Promise.all(contexts.map(async(ctx,i)=>{
        await ctx.route("**/*",route=>{
            const u=new URL(route.request().url());if(u.origin!==origin||/\.(mix|mp3|wav|ogg|aud|bik|vqa|mid|midi)$/i.test(u.pathname)){external.push(u.origin);return route.abort();}return route.continue();
        });
        await ctx.routeWebSocket(url=>url.toString()!==relayOrigin,ws=>{external.push(ws.url());ws.close();});
        await ctx.addInitScript(()=>{
            (window as any).__privateRelayAttempts={rtc:0,media:0};
            if (typeof RTCPeerConnection !== "undefined") window.RTCPeerConnection=class {
                constructor(){(window as any).__privateRelayAttempts.rtc++;throw Error("RTC forbidden in relay qualification");}
            } as any;
            HTMLMediaElement.prototype.play=function(){(window as any).__privateRelayAttempts.media++;
                return Promise.reject(Error("Media disabled in relay qualification"));};
        });
        const p=await ctx.newPage();p.on("pageerror",e=>errors.push(String(e)));p.on("websocket",ws=>socketUrls[i].push(ws.url()));
        await p.goto(i===0?origin:origin+"/other");await p.waitForFunction(()=>typeof (window as any).setupRelayFixture==="function");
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
    // Guest uses identical authored content but a different compiled build id.
    // The actual modal must reject it before either client sees a guest roster.
    await connect(guest,relay.guestCode);
    await guest.getByRole("alert").getByText(LAN_RELAY_BUILD_MISMATCH,{exact:true}).waitFor();
    assert.equal((await snapshot(host)).mesh.members.length,1);
    assert.equal((await snapshot(guest)).mesh.isInRoom,false);
    await call(guest,"dispose");
    // Updating to the exact same compiled identity restores the normal route.
    await guest.goto(origin);await guest.waitForFunction(()=>typeof (window as any).setupRelayFixture==="function");
    await guest.evaluate(()=>(window as any).setupRelayFixture(false));

    // Two independent clients may enter an identical name, e.g. copied
    // preferences on another machine. Authenticate via the actual profile
    // entry input and Local Relay modal, not an injected socket envelope.
    const conflictMessage="This player name is already in use in the room. Choose a different Player Name and reconnect.";
    const nameInput=guest.locator("[data-lan-input=self-name]");
    await nameInput.fill("Blue");await nameInput.press("Enter");
    await connect(guest,relay.guestCode);
    await guest.waitForFunction(msg=>window.document.querySelector('[role="alert"]')?.textContent===msg ||
        (window as any).relayFixture.snapshot().mesh.isInRoom,conflictMessage,{timeout:15000});
    const conflict=await snapshot(guest);
    if(conflict.mesh.isInRoom) {
        await until(host,"window.relayFixture.snapshot().canStart");
        assert(await host.getByRole("button",{name:"Start Game",exact:true}).isEnabled());
        let launchRefusal="";
        try{await call(host,"begin");}catch(e){launchRefusal=String(e);}
        assert(launchRefusal.includes("Invalid canonical LAN hash or launch seed marker"));
        console.log("Duplicate-name RED witness: admitted independent peers", (await snapshot(host)).mesh.members.map((m:any)=>m.name),
            "with map verified and visible Start enabled, but the actual startGame rejected the ambiguous name roster.");
    }
    assert.equal(conflict.mesh.isInRoom,false,"duplicate exact player name must be rejected before admission");
    await guest.getByRole("alert").getByText(conflictMessage,{exact:true}).waitFor();
    assert.equal((await snapshot(host)).mesh.members.length,1);
    assert.equal((await snapshot(host)).canStart,false);
    await guest.locator(".lan-dialog-close").click();
    await nameInput.fill("Amber");await nameInput.press("Enter");
    await connect(guest,relay.guestCode);
    await until(host,"window.relayFixture.snapshot().canStart");
    await until(guest,"window.relayFixture.snapshot().isRoomActive");
    const first=await Promise.all(pages.map(snapshot));
    const expectedFirst=MapDigest.compute(authoredLanFile("a.map","first",true));
    assert(first.every(r=>r.digest===expectedFirst));
    // The same browser leaves before start; the host must remove the old
    // seat/verification, disable Start, release the old name, and allow the
    // exact guest identity to rejoin through the modal with fresh map sync.
    const guestPeerId=first[1].mesh.self.id;
    await call(guest,"leave");
    await until(host,"window.relayFixture.snapshot().mesh.members.length===1&&!window.relayFixture.snapshot().canStart");
    assert(await host.getByRole("button",{name:"Start Game",exact:true}).isDisabled());
    await until(guest,"!window.relayFixture.snapshot().mesh.isInRoom");
    await connect(guest,relay.guestCode);
    await until(host,"window.relayFixture.snapshot().canStart");
    await until(guest,"window.relayFixture.snapshot().isRoomActive&&window.relayFixture.snapshot().transfer.every(t=>t.status==='complete')");
    const rejoined=await Promise.all(pages.map(snapshot));
    assert(rejoined.every(r=>r.digest===expectedFirst&&r.transfer.every(t=>t.status==="complete")));
    assert.equal(rejoined[1].mesh.self.id,guestPeerId);
    assert.equal(rejoined[0].mesh.members.filter((m:any)=>m.name==="Amber").length,1);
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
    const activity=await Promise.all(pages.map(p=>p.evaluate(()=>(window as any).__privateRelayAttempts)));
    assert.deepEqual(activity,[{rtc:0,media:0},{rtc:0,media:0}]);
    assert.deepEqual(socketUrls.map(urls=>urls.length),[1,4]); assert(socketUrls.every(urls=>urls.every(url=>url===relayOrigin)));assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    console.log(JSON.stringify({browser:browser.version(),separateContexts:contexts.length,transport:"actual localhost WebSocket",
        firstDigest:expectedFirst,selectedDigest:expectedSecond,launch:launched,matchedTicks:played[0].hashes.length,finalHash:played[0].hashes.at(-1),
        positions:played[0].positions,mismatchedBuildRejectedBeforeRoster:true,duplicateNameRejectedBeforeRoster:true,renamedGuestRejoined:true,prestartLeaveAndSamePeerRejoin:true,zeroWebRtcOrMediaAttempts:true,actualSocketConnections:socketUrls.map(x=>x.length),externalRequests:external.length,pageErrors:errors.length},null,2));
    console.log("PASS 2 independent Chromium clients, different compiled build rejected, matching update and distinct name join, exact transferred map, real lockstep commands, host disconnect");
}finally{await browser.close();relay.close();web.stop(true);}
