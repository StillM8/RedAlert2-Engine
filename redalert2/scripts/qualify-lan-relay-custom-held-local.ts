/** Exact-source authored test-only extension. Two actual Chromium contexts,
 * actual local relay/WebSocket, actual room + React waiting UI. No owner
 * data, custom bot execution, live public peer, real game assets or media. */
import assert from "node:assert/strict";
import {chromium,type Browser} from "playwright";
import {startLanRelay} from "./lan-relay";
import {LAN_CUSTOM_AI_BLOCK_REASON} from "../src/game/gameopts/LanAiPolicy";
import {AiDifficulty} from "../src/game/gameopts/GameOpts";
import {SlotType} from "../src/network/gameopt/SlotInfo";
// Synthetic portable fixture identity, like qualify-lan-relay.ts. Real
// exact source provenance is verified outside this reusable runner.
const buildId=`portable:${"3".repeat(40)}`;
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/lan-relay-custom-held-local.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"',"__RA2_TAURI_BUILD__":"false",
        "__RA2_LOCAL_RELAY_BUILD_ID__":JSON.stringify(buildId)}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=await built.outputs.find(o=>o.path.endsWith(".js"))!.text();
const web=Bun.serve({hostname:"127.0.0.1",port:0,fetch(req){return new URL(req.url).pathname==="/app.js"?
    new Response(js,{headers:{"content-type":"application/javascript"}}):
    new Response('<!doctype html><main id="app"></main><aside id="sidebar"></aside><script src="/app.js" type="module"></script>',{headers:{"content-type":"text/html"}});}});
const origin=`http://127.0.0.1:${web.port}`;
let relay:ReturnType<typeof startLanRelay>|undefined,browser:Browser|undefined;
try {
    relay=startLanRelay({buildId,listen:"127.0.0.1",port:0,origins:[origin]});
    const relayOrigin=`ws://127.0.0.1:${relay.server.port}/lan`;
    browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,timeout:30000});
    const contexts=await Promise.all([0,1].map(()=>browser!.newContext({serviceWorkers:"block"})));
    const errors:string[]=[],external:string[]=[],sockets:number[]=[0,0];
    const pages=await Promise.all(contexts.map(async(ctx,i)=>{
        await ctx.route("**/*",r=>{if(new URL(r.request().url()).origin!==origin){external.push("unexpected HTTP");return r.abort();}return r.continue();});
        await ctx.routeWebSocket("**/*",ws=>{if(ws.url()!==relayOrigin){external.push("unexpected WS");ws.close();}else{++sockets[i];ws.connectToServer();}});
        await ctx.addInitScript(()=>{const w=window as any,rtc=w.RTCPeerConnection;if(typeof rtc==="function")w.RTCPeerConnection=new Proxy(rtc,{construct(){throw Error("Unexpected RTC in authored relay-only qualification");}});});
        const p=await ctx.newPage();p.setDefaultTimeout(20000);p.setDefaultNavigationTimeout(20000);p.on("pageerror",e=>errors.push(String(e)));
        await p.goto(origin);await p.waitForFunction(()=>typeof (window as any).setupRelayFixture==="function");
        await p.evaluate(host=>{(window as any).setupRelayFixture(host);},i===0);
        return p;
    }));
    const [host,guest]=pages;
    const snap=(p:typeof host)=>p.evaluate(()=>(window as any).relayFixture.snapshot());
    const call=(p:typeof host,method:string,args:any[]=[])=>p.evaluate(({method,args})=>(window as any).relayFixture[method](...args),{method,args});
    const until=(p:typeof host,fn:string)=>p.waitForFunction(fn,undefined,{timeout:20000,polling:100}).then(h=>h.dispose());
    const connect=async(p:typeof host,code:string)=>{
        await p.getByRole("button",{name:"Local Relay",exact:true}).click();
        await p.locator("[data-lan-input=relay-code]").fill(code);
        await p.locator("[data-lan-action=connect-relay]").click();
    };
    const proof=await call(host,"fixtureProof");assert.notEqual(proof.a,proof.guestWrong);assert.notEqual(proof.a,proof.b);
    await connect(host,relay.hostCode);await until(host,"window.relayFixture.snapshot().mesh.transport==='relay'");
    await connect(guest,relay.guestCode);
    await until(guest,"window.relayFixture.snapshot().isRoomActive");
    await until(host,"window.relayFixture.snapshot().transfer.some(t=>t.name==='Amber'&&t.status==='error')");
    const first=await Promise.all(pages.map(snap));assert(first.every(r=>r.mesh.transport==="relay"&&r.map==="a.map"&&r.reason===LAN_CUSTOM_AI_BLOCK_REASON));
    assert.equal(first[0].digest,proof.a);assert.equal(first[1].localReady,false);assert.equal(first[1].digest,undefined);
    assert(!first[1].received.includes("map-offer")&&!first[1].received.includes("map-chunk"));
    assert(first[0].receivedAcks.some((e:any)=>e.from===first[1].mesh.self.id&&e.selectionId===first[0].selectionId&&e.digest===proof.a&&e.ok===false));
    assert.equal(first[0].canStart,false);assert.equal(first[1].launched,false);
    assert(await host.getByRole("button",{name:"Start Game",exact:true}).isDisabled());
    assert(await call(host,"tryStart")===LAN_CUSTOM_AI_BLOCK_REASON);
    await call(host,"showStartReason");assert((await snap(host)).notices.at(-1)===LAN_CUSTOM_AI_BLOCK_REASON);
    await host.getByText("Custom AI unsupported",{exact:true}).waitFor();
    await guest.getByText("Custom AI unsupported",{exact:true}).waitFor();
    console.log("PASS wrong same-name official map bytes (no transfer) and held persisted unsupported AI fail closed over actual relay");
    await call(guest,"chooseGuest");
    await until(host,"window.relayFixture.snapshot().gameOpts.humanPlayers[1]?.colorId===3");
    const changed=await call(host,"changeMap");assert(changed.changed&&changed.blocked);
    await until(guest,"window.relayFixture.snapshot().map==='b.map'&&window.relayFixture.snapshot().localReady&&window.relayFixture.snapshot().heldB>0");
    await until(host,"window.relayFixture.snapshot().map==='b.map'");
    const second=await Promise.all(pages.map(snap));assert(second.every(r=>r.digest===proof.b&&r.reason===LAN_CUSTOM_AI_BLOCK_REASON));
    assert(second.every(r=>r.gameOpts.aiPlayers[2]?.customBotId===proof.heldBot&&r.slotsInfo[2]?.customBotId===proof.heldBot));
    assert.equal(second[0].gameOpts.credits,4500);assert.deepEqual(second[0].gameOpts.humanPlayers[1],second[1].gameOpts.humanPlayers[1]);
    assert.equal(second[0].gameOpts.humanPlayers[1].colorId,3);assert.equal(second[0].selectionId,second[1].selectionId);assert.notEqual(first[0].selectionId,second[0].selectionId);
    const held=host.locator(".player-name .select-value").filter({hasText:`Custom: ${proof.heldBot} (LAN unsupported)`});
    await held.waitFor();await held.click();
    const heldOption=host.locator(".player-name .select-layer .option").filter({hasText:`Custom: ${proof.heldBot} (LAN unsupported)`});
    await heldOption.waitFor();assert(await heldOption.evaluate(e=>e.classList.contains("disabled")));
    assert.equal(await host.locator(".player-name .select-layer .option").filter({hasText:"GUI:AICustom"}).count(),0);
    // Actual visible normal Close selection leaves stale ID in Pregame's
    // inactive slot structure; production room serialization must strip it.
    await host.locator(".player-name .select-layer .option").getByText("GUI:Closed",{exact:true}).click();
    await until(host,"!window.relayFixture.snapshot().gameOpts.aiPlayers[2]&&window.relayFixture.snapshot().reason===undefined");
    await until(guest,"!window.relayFixture.snapshot().gameOpts.aiPlayers[2]&&window.relayFixture.snapshot().reason===undefined");
    const closed=await Promise.all(pages.map(snap));
    assert(closed.every(r=>r.slotsInfo[2].type===SlotType.Closed&&!Object.prototype.hasOwnProperty.call(r.slotsInfo[2],"customBotId")));
    assert.equal(closed[0].canStart,false);assert(await host.getByRole("button",{name:"Start Game",exact:true}).isDisabled());
    // Fabricate only one adversarial stale old-A acknowledgement across the
    // real established WS. No accepted exact B completion has been sent yet.
    const staleAck={from:first[1].mesh.self.id,selectionId:first[0].selectionId,digest:proof.a,ok:true};
    const isStale=(x:any)=>Object.entries(staleAck).every(([k,v])=>x[k]===v);
    assert(!closed[0].receivedAcks.some(isStale));
    await call(guest,"sendStale",[first[0].selectionId]);
    // A read-only host-side app-message witness, not a timing guess:
    // the exact stale positive envelope must actually reach the host.
    await host.waitForFunction(expected=>(window as any).relayFixture.snapshot().receivedAcks.some((x:any)=>
        Object.entries(expected).every(([k,v])=>x[k]===v)),staleAck,{timeout:20000,polling:100}).then(h=>h.dispose());
    const stale=await snap(host);assert(stale.receivedAcks.some(isStale));
    assert.equal(stale.canStart,false);assert(stale.transfer.some((t:any)=>t.name==="Amber"&&t.status!=="complete"));
    assert.equal(stale.reason,undefined);assert.equal(stale.digest,proof.b);assert.equal(stale.selectionId,second[0].selectionId);
    assert(await host.getByRole("button",{name:"Start Game",exact:true}).isDisabled());
    assert(await call(guest,"releaseB")>0);
    await until(host,"window.relayFixture.snapshot().canStart");
    await until(guest,"window.relayFixture.snapshot().transfer.every(t=>t.status==='complete')");
    const ready=await Promise.all(pages.map(snap));assert(ready.every(r=>r.digest===proof.b&&r.transfer.every((t:any)=>t.status==="complete")));
    assert(await host.getByRole("button",{name:"Start Game",exact:true}).isEnabled());
    // Actual user-visible built-in selection from the same previously
    // closed slot; no custom ID is recreated, exact map still selected.
    const slot=host.locator(".player-slots > .player-slot").nth(3).locator(".player-name .select-value");
    await slot.waitFor();await slot.click();
    await host.locator(".player-name .select-layer .option").getByText("GUI:AIDummy",{exact:true}).click();
    await until(host,`window.relayFixture.snapshot().gameOpts.aiPlayers[2]?.difficulty===${AiDifficulty.Medium}&&window.relayFixture.snapshot().canStart`);
    await until(guest,`window.relayFixture.snapshot().gameOpts.aiPlayers[2]?.difficulty===${AiDifficulty.Medium}`);
    const recovered=await Promise.all(pages.map(snap));
    assert(recovered.every(r=>r.reason===undefined&&r.digest===proof.b&&!Object.prototype.hasOwnProperty.call(r.slotsInfo[2],"customBotId")&&!Object.prototype.hasOwnProperty.call(r.gameOpts.aiPlayers[2],"customBotId")));
    await host.getByRole("button",{name:"Start Game",exact:true}).click();
    await Promise.all(pages.map(p=>until(p,"window.relayFixture.snapshot().launched")));
    const launch=await Promise.all(pages.map(p=>call(p,"launchSummary")));
    assert.equal(launch[0].gameId,launch[1].gameId);assert.equal(launch[0].roomId,launch[1].roomId);
    assert(launch.every(d=>d.selectionId===second[0].selectionId&&d.digest===proof.b&&d.mapName==="b.map"&&d.ai.difficulty===AiDifficulty.Medium&&d.credits===4500));
    assert.deepEqual(launch[0].humans,launch[1].humans);
    assert.deepEqual(launch.map(d=>d.localName),["Blue","Amber"]);
    await call(host,"leave");await until(guest,"!window.relayFixture.snapshot().mesh.isInRoom");
    await Promise.all(pages.map(p=>call(p,"dispose")));
    assert.deepEqual(sockets,[1,1]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log(JSON.stringify({buildIdentityConvention:"synthetic portable fixture",browser:browser.version(),separateContexts:2,transport:"actual localhost WebSocket",
        wrongOfficial:{expected:proof.a,guest:proof.guestWrong,rejected:true},selectedB:proof.b,newSelection:true,
        heldCustomPreserved:true,disabledHeldUi:true,actualClosedSlotStripsIdBoth:true,
        staleOldAPositiveReceiptObserved:true,staleOldAWhileExactBAckHeldRejected:true,actualBAckBothSettledThenEnablesStart:true,actualBuiltInRecovery:true,
        sameLaunchDescriptor:true,actualSockets:sockets,external:0,pageErrors:0},null,2));
    console.log("PASS actual relay wrong map/held custom AI/real picker-return/closed stale ID/stale old completion/actual built-in launch");
}finally{
    // Stop relay/web even if Chromium launch or close fails.
    try{await browser?.close();}finally{try{relay?.close();}finally{web.stop(true);}}
}
