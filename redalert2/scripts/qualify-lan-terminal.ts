/** Real WebSocket + two independent authored games; production terminal
 * GameScreen lifecycle seam, not a full visual or retail qualification. */
import assert from "node:assert/strict";
import {chromium} from "playwright";
import {startLanRelay} from "./lan-relay";
const buildId=`portable:${"4".repeat(40)}`;
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/lan-terminal.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"',"__RA2_TAURI_BUILD__":"false","__RA2_LOCAL_RELAY_BUILD_ID__":JSON.stringify(buildId)}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=await built.outputs.find(o=>o.path.endsWith(".js"))!.text();
const web=Bun.serve({hostname:"127.0.0.1",port:0,fetch(req){
    if(new URL(req.url).pathname==="/app.js")return new Response(js,{headers:{"content-type":"application/javascript"}});
    return new Response('<!doctype html><script src="/app.js" type="module"></script>',{headers:{"content-type":"text/html"}});
}});
const origin=`http://127.0.0.1:${web.port}`,relay=startLanRelay({buildId,listen:"127.0.0.1",port:0,origins:[origin]});
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const errors:string[]=[],external:string[]=[],sockets:string[][]=[[],[]];
    const contexts=await Promise.all([0,1].map(()=>browser.newContext({serviceWorkers:"block"})));
    const pages=await Promise.all(contexts.map(async(ctx,i)=>{
        await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.origin);return r.abort();}return r.continue();});
        const p=await ctx.newPage();p.on("pageerror",e=>errors.push(String(e)));p.on("websocket",s=>sockets[i].push(s.url()));
        await p.goto(origin);await p.waitForFunction(()=>typeof (window as any).initTerminalRelay==="function");
        await p.evaluate(host=>(window as any).initTerminalRelay(host),i===0);return p;
    }));
    const [host,guest]=pages;
    const call=(p:typeof host,method:string,args:any[]=[])=>p.evaluate(({method,args})=>(window as any).terminalRelay[method](...args),{method,args});
    const until=(p:typeof host,condition:string)=>p.waitForFunction(condition,undefined,{timeout:10000});
    await call(host,"connect",[relay.hostCode]);await call(guest,"connect",[relay.guestCode]);
    await until(host,"window.terminalRelay.lobby().canStart");
    await call(guest,"configureGuest");await until(host,"window.terminalRelay.lobby().gameOpts.humanPlayers[1]?.teamId===1");
    await call(host,"launch");const admission=await Promise.all(pages.map(p=>call(p,"create")));
    assert.equal(admission[0].gameId,admission[1].gameId);
    await Promise.all(pages.map(p=>call(p,"loaded")));
    const initial=await Promise.all(pages.map(p=>call(p,"advance",[3])));
    assert.equal(initial[0].hash,initial[1].hash);await call(guest,"observe");
    let first:any,delayed:any,terminalTick=0;
    for(let i=0;i<60;i++){
        // Guest submits first while host has no input for this turn. This
        // intentionally leaves a genuine pending guest turn, never a fake tick.
        const t=(await call(guest,"state")).tick;
        assert.equal(await call(guest,"attempt"),false);
        await host.waitForFunction(t=>{const m=(window as any).terminalRelay.state().match;return m.batchPeerIdsByTick[t]?.length===1;},t,{timeout:10000});
        assert.equal(await call(host,"attempt"),true);
        first=await call(host,"state");
        if(first.status===2){
            terminalTick=t;
            // Baseline disconnect or candidate early terminal marker must reach
            // the *still lagged* guest before it consumes its real final turn.
            await until(guest,"!window.terminalRelay.state().mesh.isInRoom||window.terminalRelay.state().received.includes('lan-game-terminal')");
            await new Promise(r=>setTimeout(r,500));delayed=await call(guest,"state");break;
        }
        await guest.waitForFunction(t=>{const m=(window as any).terminalRelay.state().match;return m.batchPeerIdsByTick[t]?.length===2;},t,{timeout:10000});
        assert.equal(await call(guest,"attempt"),true);
        const other=await call(guest,"state");assert.equal(first.hash,other.hash);
    }
    assert(first?.status===2&&delayed&&terminalTick>=3,"Host must genuinely finish while guest has unconsumed final turn");
    assert.equal(delayed.tick,terminalTick);assert.notEqual(delayed.status,2);
    await call(guest,"attempt");const second=await call(guest,"state");
    console.log(JSON.stringify({terminalTick,host:{status:first.status,hash:first.hash,house:first.house,replay:first.replay},
        delayedGuest:{tick:delayed.tick,meshInRoom:delayed.mesh.isInRoom,suspected:delayed.match.suspectedDropPeerIds,buffered:delayed.match.batchPeerIdsByTick[terminalTick],received:delayed.received},
        guest:{status:second.status,hash:second.hash,house:second.house,replay:second.replay}},null,2));
    assert.equal(first.status,2);assert.equal(second.status,2);
    assert.equal(first.hash,second.hash,"Delayed terminal peer must not gain a false DropPlayer");
    assert.deepEqual(first.house,second.house);assert.deepEqual(first.replay,second.replay);
    assert.equal(first.replay.end,terminalTick+1);
    assert.deepEqual(first.replay.checkpoints.map((cp:any)=>cp.tick),[0,terminalTick+1]);
    assert.equal(first.replay.checkpoints.at(-1).hash,first.hash);
    assert.equal(first.house[0].defeated,false);assert(first.house[0].live.length>0);
    assert(first.house[1].defeated&&first.house[1].resigned&&first.house[1].observer);assert.equal(first.house[1].live.length,0);
    assert.deepEqual(first.replay.actions.map((a:any)=>[a.playerId,a.actionType,a.data]),[[1,2,[]]]);
    assert.equal(delayed.mesh.isInRoom,true);assert.deepEqual(delayed.match.suspectedDropPeerIds,[]);
    await Promise.all(pages.map(p=>until(p,"window.terminalRelay.state().route?.score===true&&!window.terminalRelay.state().mesh.isInRoom")));
    const finished=await Promise.all(pages.map(p=>call(p,"state")));
    assert.deepEqual(finished.map(f=>f.route.defeated),[false,true]);
    assert.deepEqual(finished.map(f=>f.notices),[[],[]]);
    assert.deepEqual(external,[]);assert.deepEqual(errors,[]);assert.deepEqual(sockets.map(s=>s.length),[1,1]);
    await Promise.all(pages.map(p=>call(p,"dispose")));
    console.log("PASS two real WebSocket authored terminal worlds, delayed final consume, identical outcome/replay, ordinary Score route and transport close; no full visual or retail claim.");
}finally{await browser.close();relay.close();web.stop(true);}
