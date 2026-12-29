import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/player-ground-garrison.browser.ts"],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!bundle.success)throw Error(bundle.logs.map(e=>e.message).join("\n"));
const js=await bundle.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
let paired=0;
try{
    async function fresh(rank:string){
        const page=await browser.newPage({serviceWorkers:"block"});page.on("pageerror",e=>errors.push(e.message));
        await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});
        await page.routeWebSocket("**/*",r=>{requests.push("websocket");r.close();});
        await page.setContent("<title>Garrison entry checkpoint</title><body></body>");await page.addScriptTag({type:"module",content:js});
        const click=(label:string)=>page.getByRole("button",{name:label,exact:true}).click({timeout:45000}),
            read=async()=>JSON.parse(await page.locator("output").textContent()||"null"),
            tick=async(n:number)=>{await click("Tick "+n);return await read();};
        await click(rank);return {page,click,read,tick,save:page.getByRole("textbox",{name:"Saved battle"})};
    }
    for(const rank of ["Regular","Elite"])for(const tick of [1,2,8,30,35]){
        const a=await fresh(rank);await a.click("Order infantry to garrison");const pending=(await a.tick(tick)).at(-1);
        assert.equal(pending.order,"player-ground-enter-garrison");assert.equal(pending.parent,true);assert.equal(pending.child,true);
        assert.deepEqual(pending.last,tick===35?{rx:24,ry:22}:null);assert.deepEqual(pending.battle.roster.occupantObjectIds,[]);
        if(tick!==1){assert.ok(pending.waypoint>=0);assert.ok(pending.reservations.every((i:number)=>i>=0));}
        await a.click("Save battle");const saved=await a.save.inputValue(),middle=await a.tick(45);
        const held=middle.at(-1);assert.deepEqual(held.battle.roster.occupantObjectIds,[5]);assert.equal(held.battle.owner,"Lead");assert.equal(held.actor.limbo,true);
        assert.equal(held.actor.inTransport,false);assert.equal(held.battle.people[0].hp,100);assert.equal(held.battle.people[1].spawned,true);assert.equal(held.battle.roster.temporaryOccupation,false);
        const entered=middle.find((v:any)=>!v.battle.people[0].spawned).battle.tick;
        await a.click("Evacuate");const tail=await a.tick(110);assert.equal(tail.at(-1).battle.people[0].hp,100);
        assert.deepEqual(tail.at(-1).battle.roster.occupantObjectIds,[]);assert.equal(tail.at(-1).actor.occupied,true);await a.page.close();
        const c=await fresh(rank);await c.save.fill(saved);await c.click("Load battle");const load=await c.read();
        assert.equal(load.redraws,0);assert.deepEqual(load.entered,[]);assert.deepEqual(load.view,pending);assert.deepEqual(load.repeat,pending);
        assert.deepEqual(await c.tick(45),middle);await c.click("Evacuate");assert.deepEqual(await c.tick(110),tail);paired+=middle.length+tail.length;await c.page.close();
        console.log("PASS",rank,tick,"entry tick",entered,"evac",tail.at(-1).actor.tile,"paired ticks",middle.length+tail.length);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"10 fresh paired garrison replays, continuation ticks",paired,"no page errors or network");
}finally{await browser.close();}
