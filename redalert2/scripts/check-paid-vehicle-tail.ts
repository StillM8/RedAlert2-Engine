import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/paid-vehicle-tail.browser.ts"],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!bundle.success)throw Error(bundle.logs.map(e=>e.message).join("\n"));
const js=await bundle.outputs[0].text(),errors:string[]=[],requests:string[]=[];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
let paired=0;
try{
    async function fresh(){
        const page=await browser.newPage({serviceWorkers:"block"});page.on("pageerror",e=>errors.push(e.message));
        await page.route("**/*",r=>{requests.push(r.request().url());return r.abort();});await page.routeWebSocket("**/*",r=>{requests.push("websocket");r.close();});
        await page.setContent("<title>Paid tracked vehicle held/released tail checkpoint</title><body></body>");await page.addScriptTag({type:"module",content:js});
        const click=(label:string)=>page.getByRole("button",{name:label,exact:true}).click({timeout:45000}),
            read=async()=>JSON.parse(await page.locator("output").textContent()||"null"),
            advance=async(n:number)=>{await click("Offset "+n);return await read();};
        await click("Begin");return {page,click,read,advance,save:page.getByRole("textbox",{name:"Saved battle"})};
    }
    for(const number of [1,2])for(const offset of [11,12,13,15,18,20]){
        const a=await fresh();await a.click("First paid delivery");if(number===2)await a.click("Second paid delivery");
        const birth=(await a.read()).tick;assert.equal(birth,number===1?66:240);
        await a.advance(offset);await a.click("Read");const pending=await a.read(),id=number===1?6:7,task=pending.unit.task;
        const receipt={version:1,factory:3,member:id,price:75,tick:birth+11,rally:{rx:25,ry:22}};
        assert.equal(task.type,"paid-vehicle-default-postclear-exit");assert.equal(pending.unit.inside,false);
        assert.equal(task.phase,offset===11?"held-outside":"released-idle");assert.deepEqual(task.releaseReceipt,offset===11?null:receipt);
        assert.equal(task.delivery.member,offset===11?id:null);assert.equal(pending.factory.status,offset===11?1:0);
        if(offset===11)assert.equal(pending.factory.delivering,id);else assert.equal(pending.factory.delivering,undefined);
        assert.equal(pending.unit.move.locomotorKind,"drive");assert.deepEqual(pending.unit.reservations,[]);assert.equal(pending.unit.waypoint,0);
        assert.equal(task.rampWasEmpty,true);assert.equal(task.rampBlockersPushed,true);assert.equal(task.checkRampTiles,null);
        assert.equal(pending.unit.move.locomotorState.distanceTravelled,130+13*(offset-11));
        assert.equal(pending.unit.move.locomotorState.totalDistanceToTravel,256);
        assert.equal(pending.unit.move.pathIdentity.waypointReservationIndex,-1);
        assert.equal(pending.credits,1000-number*75);assert.equal(pending.built,number);
        await a.click("Save battle");const saved=await a.save.inputValue(),middle=await a.advance(21),done=middle.at(-1);
        for(const v of middle){assert.equal(v.factory.status,0);assert.equal(v.factory.delivering,undefined);if(v.unit.task)assert.deepEqual(v.unit.task.releaseReceipt,receipt);}
        assert.equal(done.unit.task,undefined);assert.equal(done.unit.move.moveState,0);assert.equal(done.unit.hp,100);
        await a.click("Next paid ticket");const tail=await a.read();assert.equal(tail.next,number===1?240:412);assert.equal(tail.final.credits,1000-75*(number+1));assert.equal(tail.final.built,number+1);
        assert.deepEqual(tail.final.all.map((o:any)=>o.id),number===1?[6,7]:[6,7,8]);assert.equal(tail.final.unit.task,undefined);
        assert.equal(tail.final.factory.status,0);await a.page.close();
        const c=await fresh();await c.save.fill(saved);await c.click("Load battle");const load=await c.read();
        assert.equal(load.redraws,0);assert.deepEqual(load.view,pending);assert.deepEqual(load.repeat,pending);
        assert.deepEqual(await c.advance(21),middle);await c.click("Next paid ticket");assert.deepEqual(await c.read(),tail);
        paired+=middle.length+tail.rows.length;await c.page.close();
        console.log("PASS ticket",number,"offset",offset,"phase",task.phase,"settled",birth+21,"future",tail.next,"bank",tail.final.credits,"paired ticks",middle.length+tail.rows.length);
    }
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"12 fresh paired held/released tracked vehicle-tail exits, continuation ticks",paired,"no page errors or network");
}finally{await browser.close();}
