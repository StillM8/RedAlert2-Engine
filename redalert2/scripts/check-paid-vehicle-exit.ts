import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/paid-vehicle-exit.browser.ts"],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!bundle.success)throw Error(bundle.logs.map(e=>e.message).join("\n"));
const js=await bundle.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
let paired=0;
try{
    async function fresh(){
        const page=await browser.newPage({serviceWorkers:"block"});page.on("pageerror",e=>errors.push(e.message));
        await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});await page.routeWebSocket("**/*",r=>{requests.push("websocket");r.close();});
        await page.setContent("<title>Paid vehicle moving exit checkpoint</title><body></body>");await page.addScriptTag({type:"module",content:js});
        const click=(label:string)=>page.getByRole("button",{name:label,exact:true}).click({timeout:45000}),
            read=async()=>JSON.parse(await page.locator("output").textContent()||"null"),
            advance=async(n:number)=>{await click("Offset "+n);return await read();};
        await click("Begin");return {page,click,read,advance,save:page.getByRole("textbox",{name:"Saved battle"})};
    }
    for(const number of [1,2])for(const offset of [2,3,5,8,10]){
        const a=await fresh();await a.click("First paid delivery");if(number===2)await a.click("Second paid delivery");
        const birth=(await a.read()).tick;assert.equal(birth,number===1?66:240);
        await a.advance(offset);await a.click("Read");const pending=await a.read(),id=number===1?6:7;
        assert.equal(pending.unit.task.type,"paid-vehicle-default-moving-exit");assert.equal(pending.unit.inside,true);
        assert.equal(pending.unit.task.rampWasEmpty,true);assert.equal(pending.unit.task.rampBlockersPushed,true);assert.equal(pending.unit.task.checkRampTiles,null);
        assert.equal(pending.unit.move.locomotorKind,"drive");assert.equal(pending.unit.id,id);assert.equal(pending.unit.purchaseValue,75);
        assert.equal(pending.credits,1000-75*number);assert.equal(pending.built,number);assert.equal(pending.factory.status,1);assert.equal(pending.factory.delivering,id);
        assert.equal(pending.unit.waypoint,0);assert.deepEqual(pending.unit.reservations,[0]);
        await a.click("Save battle");const saved=await a.save.inputValue(),middle=await a.advance(30),done=middle.at(-1);
        assert.equal(middle.find((v:any)=>!v.unit.inside).tick,birth+11);assert.equal(middle.find((v:any)=>!v.factory.status).tick,birth+12);
        assert.equal(middle.find((v:any)=>!v.unit.task).tick,birth+21);assert.deepEqual(done.unit.tile,[25,22]);assert.equal(done.unit.hp,100);
        assert.equal(done.credits,1000-75*number);assert.equal(done.built,number);assert.equal(done.births.length,number);
        assert.deepEqual(done.all.map((o:any)=>o.id),number===1?[6]:[6,7]);
        await a.click("Move delivered vehicle");const tail=await a.advance(150);assert.deepEqual(tail.at(-1).unit.tile,[22,24]);await a.page.close();
        const c=await fresh();await c.save.fill(saved);await c.click("Load battle");const load=await c.read();
        assert.equal(load.redraws,0);assert.deepEqual(load.view,pending);assert.deepEqual(load.repeat,pending);
        assert.deepEqual(await c.advance(30),middle);await c.click("Move delivered vehicle");assert.deepEqual(await c.advance(150),tail);
        paired+=middle.length+tail.length;await c.page.close();
        console.log("PASS ticket",number,"offset",offset,"birth",birth,"settled",birth+21,"bank",done.credits,"IDs",done.all.map((o:any)=>o.id),"paired ticks",middle.length+tail.length);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"10 fresh paired paid vehicle exits, continuation ticks",paired,"no page errors or network");
}finally{await browser.close();}
