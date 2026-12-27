import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/player-ground-boarding.browser.ts"],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!bundle.success)throw Error(bundle.logs.map(e=>e.message).join("\n"));
const js=await bundle.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
let paired=0;
try{
    async function fresh(profile:string){
        const page=await browser.newPage({serviceWorkers:"block"});page.on("pageerror",e=>errors.push(e.message));
        await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});
        await page.routeWebSocket("**/*",r=>{requests.push("websocket");r.close();});
        await page.setContent("<title>Boarding and unloading checkpoint</title><body></body>");
        await page.addScriptTag({type:"module",content:js});
        const click=(label:string)=>page.getByRole("button",{name:label,exact:true}).click({timeout:45000}),
            read=async()=>JSON.parse(await page.locator("output").textContent()||"null"),
            tick=async(n:number)=>{await click("Tick "+n);return await read();};
        await click(profile);
        return {page,click,read,tick,save:page.getByRole("textbox",{name:"Saved battle"})};
    }
    for(const profile of ["Stock","Extensions"])for(const tick of [1,2,8,25,46]){
        const a=await fresh(profile);await a.click("Order rider to board");const pending=(await a.tick(tick)).at(-1);
        assert.equal(pending.task,"player-ground-enter-transport");assert.equal(pending.parent,true);assert.equal(pending.child,true);
        assert.deepEqual(pending.cargo.ordinary.loadQueueUnitIds,[4]);assert.deepEqual(pending.cargo.ordinary.heldUnitIds,[]);
        if(tick!==1){assert.ok(pending.waypoint>=0);assert.ok(pending.reservations.every((i:number)=>i>=0));}
        await a.click("Save battle");const saved=await a.save.inputValue(),middle=await a.tick(51);
        assert.equal(middle.find((m:any)=>!m.cargo.rider.spawned).tick,47);assert.deepEqual(middle.at(-1).cargo.ordinary.heldUnitIds,[4]);
        await a.click("Unload");const tail=await a.tick(81);assert.deepEqual(tail.at(-1).cargo.rider.tile,[23,23]);assert.equal(tail.at(-1).cargo.rider.hp,100);
        assert.deepEqual(tail.at(-1).cargo.ordinary.heldUnitIds,[]);await a.page.close();
        const c=await fresh(profile);await c.save.fill(saved);await c.click("Load battle");const load=await c.read();
        assert.equal(load.redraws,0);assert.deepEqual(load.boarded,[]);assert.deepEqual(load.view,pending);assert.deepEqual(load.repeat,pending);
        assert.deepEqual(await c.tick(51),middle);await c.click("Unload");assert.deepEqual(await c.tick(81),tail);paired+=middle.length+tail.length;await c.page.close();
        console.log("PASS",profile,tick,"rider boarded 47; unload",tail.at(-1).cargo.rider.tile,"paired ticks",middle.length+tail.length);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"10 paired fresh replay cases, continuation ticks",paired,"no network or page errors");
}finally{await browser.close();}
