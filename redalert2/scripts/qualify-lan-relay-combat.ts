import assert from "node:assert/strict";
import {chromium} from "playwright";
import {startLanRelay} from "./lan-relay";
// Authored fixture identity, not a distributed/retail source proof.
const buildId=`portable:${"3".repeat(40)}`;
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/lan-relay-combat.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","process.env.NODE_ENV":'"production"',"__RA2_TAURI_BUILD__":"false",
        "__RA2_LOCAL_RELAY_BUILD_ID__":JSON.stringify(buildId)}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const js=await built.outputs.find(o=>o.path.endsWith(".js"))!.text();
const web=Bun.serve({hostname:"127.0.0.1",port:0,fetch(req){
    if(new URL(req.url).pathname==="/app.js")return new Response(js,{headers:{"content-type":"application/javascript"}});
    return new Response('<!doctype html><main id="production"></main><script src="/app.js" type="module"></script>',{headers:{"content-type":"text/html"}});
}});
const origin=`http://127.0.0.1:${web.port}`,relay=startLanRelay({buildId,listen:"127.0.0.1",port:0,origins:[origin]});
const relayUrl=`ws://127.0.0.1:${relay.server.port}/lan`;
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const contexts=await Promise.all([0,1].map(()=>browser.newContext({serviceWorkers:"block"})));
    const errors:string[]=[],external:string[]=[],sockets:string[][]=[[],[]];
    const pages=await Promise.all(contexts.map(async(ctx,i)=>{
        await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.origin);return r.abort();}return r.continue();});
        const p=await ctx.newPage();p.on("pageerror",e=>errors.push(String(e)));p.on("websocket",s=>sockets[i].push(s.url()));
        await p.goto(origin);await p.waitForFunction(()=>typeof (window as any).initCombatRelay==="function");
        await p.evaluate(asHost=>{(window as any).initCombatRelay(asHost);},i===0);return p;
    }));
    const [blue,amber]=pages;
    const call=(p:typeof blue,method:string,args:any[]=[])=>p.evaluate(({method,args})=>(window as any).combatRelay[method](...args),{method,args});
    const until=(p:typeof blue,fn:string)=>p.waitForFunction(fn,undefined,{timeout:15000});
    await call(blue,"connect",[relay.hostCode]);await call(amber,"connect",[relay.guestCode]);
    await until(blue,"window.combatRelay.state().canStart");
    await call(amber,"configureGuest");
    await until(blue,"window.combatRelay.state().gameOpts.humanPlayers[1]?.teamId===1");
    const roomStates=await Promise.all(pages.map(p=>call(p,"state")));
    assert(roomStates.every(s=>s.mesh.transport==="relay"&&s.mesh.directPeerCount===1));assert.equal(roomStates[0].digest,roomStates[1].digest);
    assert(roomStates[1].received.includes("map-chunk"));
    await call(blue,"launch");
    const admission=await Promise.all(pages.map(p=>call(p,"create")));
    assert.equal(admission[0].roomId,admission[1].roomId);assert.equal(admission[0].selection,admission[1].selection);
    assert.equal(admission[0].gameId,admission[1].gameId);assert(admission.every(a=>a.digest===roomStates[0].digest&&a.waterCells===56));
    assert.deepEqual(admission.map(a=>a.local),["Blue","Amber"]);
    assert.deepEqual(admission[0].humanOptions.map((p:any)=>[p.name,p.teamId]),[["Blue",0],["Amber",1]]);
    await Promise.all(pages.map(p=>call(p,"loaded")));
    let matched=0,state:any;const milestones:any[]=[];
    const side=(i:number)=>state.sides[i],unit=(i:number,name:string)=>side(i).objects.find((o:any)=>o.name===name);
    const mark=(label:string)=>{milestones.push({label,tick:state.tick,hash:state.hash,credits:state.sides.map((s:any)=>s.credits),
        units:state.sides.map((s:any)=>s.objects.filter((o:any)=>["RANGER","TRACKER","SKIFF","WING","DEPOT"].includes(o.name)).map((o:any)=>({name:o.name,hp:o.hp,armor:o.armor,cell:o.cell,zone:o.zone,docked:o.docked})))});
        console.log(label,state.tick,state.hash);};
    async function step(n:number){
        const res=await Promise.all(pages.map(p=>call(p,"advance",[n])));
        assert.deepEqual(res[0].hashes,res[1].hashes,"independent world hash divergence");
        assert.deepEqual(res[0].state,res[1].state,"independent observed gameplay divergence");
        matched+=res[0].hashes.length;state=res[0].state;return state;
    }
    async function waitTicks(predicate:()=>boolean,max:number,label:string){
        for(let i=0;i<max&&!predicate()&&!state.ended;i+=10)await step(10);
        assert(predicate(),label+" at "+state.tick);
    }
    async function order(p:typeof blue,op:string,...args:any[]){await call(p,op,args);}
    async function attackOne(p:typeof blue,actor:string,targetOwner:string,target:string,sideIndex:number){
        const start=unit(sideIndex,target).hp;
        await order(p,"attack",actor,targetOwner,target);
        await waitTicks(()=>unit(sideIndex,target)?.hp<start,180,"ordinary damage "+actor+" -> "+target);
        await order(p,"stop",actor);await step(12);
        return start-unit(sideIndex,target).hp;
    }
    await step(3);
    const products=["RANGER","TRACKER","SKIFF","WING"],prices=[100,220,240,300];
    await Promise.all(pages.map(async p=>{for(const type of products)await p.getByRole("button",{name:type,exact:true}).click();}));
    await waitTicks(()=>state.births.length===8,400,"eight paid deliveries");
    await step(85); // let each normal factory exit and ship rally complete
    for(let i=0;i<2;i++){
        assert.equal(side(i).credits,1140);
        for(let j=0;j<products.length;j++){
            const o=state.births.find((b:any)=>b.owner===side(i).name&&b.name===products[j]);
            assert.equal(o?.price,prices[j],"paid price "+products[j]);
            assert(unit(i,products[j]));
        }
        assert(unit(i,"WING").docked);assert.equal(unit(i,"SKIFF").zone,2);
    }
    mark("Eight paid mixed-force units on two teams");
    const damageInfantry=await attackOne(blue,"TRACKER","Amber","RANGER",1);
    await step(45);const damageHeavy=await attackOne(blue,"TRACKER","Amber","TRACKER",1);
    assert.equal(damageInfantry,30);assert.equal(damageHeavy,15);assert.equal(unit(1,"RANGER").hp,70);assert.equal(unit(1,"TRACKER").hp,165);
    mark("Ordinary tank combat applies light/none versus heavy armor");
    await Promise.all([order(blue,"move","SKIFF",23,24),order(amber,"move","SKIFF",26,24)]);
    await waitTicks(()=>unit(0,"SKIFF").cell.join()==="23,24"&&unit(1,"SKIFF").cell.join()==="26,24",150,"both actual water movements");
    await step(20);
    await Promise.all([order(blue,"attack","SKIFF","Amber","SKIFF"),order(amber,"attack","SKIFF","Blue","SKIFF")]);
    await waitTicks(()=>unit(0,"SKIFF").hp<160&&unit(1,"SKIFF").hp<160,150,"reciprocal naval combat");
    await Promise.all([order(blue,"stop","SKIFF"),order(amber,"stop","SKIFF")]);await step(10);
    assert.equal(unit(0,"SKIFF").hp,120);assert.equal(unit(1,"SKIFF").hp,120);mark("Two human ships exchange ordinary fire");
    const beforeRepair=side(0).credits;
    await order(blue,"dock","SKIFF","DOCK");
    await waitTicks(()=>unit(0,"SKIFF").hp===160&&state.repair.some((r:any)=>r.kind==="finish"&&r.name==="SKIFF"),400,"real paid dock repair");
    assert(side(0).credits<beforeRepair);assert.equal(beforeRepair-side(0).credits,12);mark("Damaged ship docks and pays for full repair");
    await order(blue,"attack","WING","Amber","DEPOT");
    await waitTicks(()=>unit(1,"DEPOT").hp<180&&unit(0,"WING").zone===1,250,"paid aircraft launches and attacks");
    const airDamage=180-unit(1,"DEPOT").hp;assert(airDamage>=25);mark("Paid aircraft deals air-to-ground damage");
    const aa=await attackOne(amber,"TRACKER","Blue","WING",0);assert.equal(aa,30);mark("Opponent ground attack damages airborne aircraft");
    const airToAir=await attackOne(amber,"WING","Blue","WING",0);assert.equal(airToAir,25);
    const flightHit=state.damage.find((e:any)=>e.sourceOwner==="Amber"&&e.source==="WING"&&e.target==="WING");
    assert.equal(flightHit?.sourceZone,1);assert.equal(flightHit?.targetZone,1);mark("Paid opponent aircraft launches and damages airborne aircraft");
    await order(amber,"dock","WING","FIELD");
    await order(blue,"dock","WING","FIELD");
    await waitTicks(()=>!!unit(0,"WING").docked&&unit(0,"WING").zone===0,250,"ordinary return to airport");mark("Damaged aircraft returns to its airport");
    await order(blue,"move","SKIFF",23,24);await waitTicks(()=>unit(0,"SKIFF").cell.join()==="23,24",150,"repair exit water move");
    const crossSea=await attackOne(blue,"SKIFF","Amber","DEPOT",1),crossLand=await attackOne(amber,"TRACKER","Blue","SKIFF",0);
    assert.equal(crossSea,40);assert.equal(crossLand,30);mark("Naval-to-land and land-to-naval ordinary damage");
    // Actual authored opposing assets are eliminated by ordinary orders from
    // the paid army. Each target remains live until the engine destroys it.
    const targets=["RANGER","TRACKER","WING","SKIFF","VAN","DEPOT","GARAGE","FIELD","YARD","DOCK"];
    for(const target of targets){
        if(state.ended)break;if(!unit(1,target))continue;
        const attackers=target==="WING"?["TRACKER","SKIFF"]:target==="SKIFF"?["TRACKER","SKIFF","WING"]:["TRACKER","SKIFF","RANGER","WING"];
        for(const actor of attackers)if(unit(0,actor))await order(blue,"attack",actor,"Amber",target);
        await waitTicks(()=>!unit(1,target),1250,"actual opposing object destruction "+target);
    }
    await waitTicks(()=>state.ended,150,"authoritative match outcome");
    assert.equal(side(0).defeated,false);assert.equal(side(1).defeated,true);assert.equal(side(1).objects.length,0);
    mark("Actual two-human match ends with Blue victory");
    const final=await Promise.all(pages.map(p=>call(p,"state")));
    assert(final.every(f=>f.received.includes("lan-game-turn")));
    await Promise.all(pages.map(p=>call(p,"dispose")));
    assert(sockets.every(s=>s.length===1&&s[0]===relayUrl));assert.deepEqual(external,[]);assert.deepEqual(errors,[]);
    console.log(JSON.stringify({browser:browser.version(),transport:"real local WebSocket",distinctBrowserContexts:contexts.length,admission,matchedTicks:matched,finalHash:state.hash,
        paid:state.births,armorDamage:[damageInfantry,damageHeavy],repair:state.repair,crossDamage:[crossSea,crossLand,aa,airToAir],milestones,losses:state.losses,
        result:state.sides.map((s:any)=>({name:s.name,defeated:s.defeated,remaining:s.objects.length})),externalRequests:external.length,pageErrors:errors.length},null,2));
    console.log("PASS real two-peer relay mixed-force production, combat, repair, and complete match");
}finally{await browser.close();relay.close();web.stop(true);}
