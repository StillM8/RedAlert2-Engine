import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/player-engineer-repair.browser.ts"],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!bundle.success)throw Error(bundle.logs.map(e=>e.message).join("\n"));
const js=await bundle.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
let paired=0;
try{
    async function fresh(mode:string){
        const page=await browser.newPage({serviceWorkers:"block"});page.on("pageerror",e=>errors.push(e.message));
        await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});await page.routeWebSocket("**/*",r=>{requests.push("websocket");r.close();});
        await page.setContent("<title>Engineer repair checkpoint</title><body></body>");await page.addScriptTag({type:"module",content:js});
        const click=(label:string)=>page.getByRole("button",{name:label,exact:true}).click({timeout:45000}),
            read=async()=>JSON.parse(await page.locator("output").textContent()||"null"),
            tick=async(n:number)=>{await click("Tick "+n);return await read();};
        await click(mode);return {page,click,read,tick,save:page.getByRole("textbox",{name:"Saved battle"})};
    }
    for(const mode of ["Default","Explicit"])for(const tick of [1,2,8,30,35]){
        const a=await fresh(mode);await a.click("Order engineer to repair");const pending=(await a.tick(tick)).at(-1);
        assert.equal(pending.order,"player-engineer-repair");assert.equal(pending.parent,true);assert.equal(pending.inside,true);
        assert.deepEqual(pending.last,tick===35?{rx:24,ry:22}:null);assert.equal(pending.hp,100);assert.equal(pending.owned,true);
        if(tick!==1){assert.ok(pending.waypoint>=0);assert.ok(pending.reservations.every((i:number)=>i>=0));}
        await a.click("Save battle");const saved=await a.save.inputValue(),middle=await a.tick(50),done=middle.at(-1);
        assert.equal(done.hp,200);assert.equal(done.credits,10);assert.equal(done.present,false);assert.equal(done.owned,false);
        assert.equal(done.actorLimbo,false);assert.equal(done.occupied,false);
        assert.equal(middle.find((v:any)=>!v.present).tick,40);
        const tail=await a.tick(100);assert.equal(tail.at(-1).hp,200);assert.equal(tail.at(-1).credits,10);await a.page.close();
        const c=await fresh(mode);await c.save.fill(saved);await c.click("Load battle");const load=await c.read();
        assert.equal(load.redraws,0);assert.deepEqual(load.events,[]);assert.deepEqual(load.view,pending);assert.deepEqual(load.repeat,pending);
        assert.deepEqual(await c.tick(50),middle);assert.deepEqual(await c.tick(100),tail);paired+=middle.length+tail.length;await c.page.close();
        console.log("PASS",mode,tick,"repair/t40 consumption","HP",done.hp,"wallet",done.credits,"paired ticks",middle.length+tail.length);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"10 fresh paired engineer repair replays, continuation ticks",paired,"no page errors or network");
}finally{await browser.close();}
