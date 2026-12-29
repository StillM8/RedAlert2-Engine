import assert from "node:assert/strict";
import {chromium} from "playwright";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-deploy-unlock.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",err=>errors.push(err.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4229";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        return url.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountDeployUnlock==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountDeployUnlock(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).deployUnlockRead());
    const press=async(label:string)=>{await page.getByRole("button",{name:label,exact:true}).click();return read();};
    const cursor=(targeted=true)=>page.evaluate(t=>(window as any).deployUnlockCursor(t),targeted);
    const step=(ticks:number)=>page.evaluate(t=>(window as any).deployUnlockStep(t),ticks);
    const wait=(mode:string,value=0)=>page.evaluate(({mode,value})=>(window as any).deployUnlockWait(mode,value),{mode,value});
    const allowed={valid:true,allowed:true,pointer:"Deploy"},denied={valid:true,allowed:false,pointer:"NoDeploy"};
    const cases:any[]=[];
    const paidOk=(r:any)=>{assert.equal(r.paid,120);assert.equal(r.credits,880);assert.equal(r.hp,300);assert.equal(r.spawned,true);};
    const identity=(a:any,r:any)=>{paidOk(r);assert.equal(r.id,a.id);assert.deepEqual(r.tile,a.tile);};
    for(const [label,cfg] of [
        ["stock",{min:"1",max:"2",stock:true,addOnDeploy:"-2"}],["mixed",{min:"1",max:"2",npatch:true,addOnDeploy:"-2"}],["not-simple",{min:"1",max:"2",simple:false,addOnDeploy:"-2"}],
        ["conversion-tag",{min:"1",max:"2",conversion:true,addOnDeploy:"-2"}],["unlimited",{min:"1",max:"2",unlimited:true,addOnDeploy:"-2"}],["unset",{}],
        ["disabled",{min:"-1",max:"-2"}],["malformed",{min:"3.1",max:"invalid"}],["overflow",{min:"2147483648",max:"-2147483649"}],
        ["inclusive upper",{min:"3",max:"3"}],
    ] as const){
        await mount(cfg);const paid=await press("Buy vehicle");paidOk(paid);assert.equal(paid.ammo,label==="unlimited"?null:3);
        assert.deepEqual(await cursor(),allowed);assert.deepEqual(await cursor(false),allowed);
        const deployed=await press("Targeted deploy"),end=await press("Selected deploy");assert.equal(deployed.deployed,true);assert.equal(end.deployed,false);
        assert.equal(end.ammo,paid.ammo);assert.deepEqual(end.deployEvents.map((e:any)=>e.type),["deploy","undeploy"]);assert.deepEqual(end.denials,[]);identity(paid,end);
        cases.push({label,cfg,paid,deployed,end});
    }
    {
        await mount({min:"1",max:"2"});const paid=await press("Buy vehicle");paidOk(paid);assert.equal(paid.ammo,3);
        assert.deepEqual(await cursor(),denied);assert.deepEqual(await cursor(false),denied);
        const high1=await press("Targeted deploy"),high2=await press("Selected deploy");assert.equal(high1.denials.length,1);assert.equal(high2.denials.length,2);
        assert.equal(high2.deployed,false);assert.deepEqual(high2.deployEvents,[]);assert.deepEqual(high2.tasks,[]);
        const two=await press("Fire once");assert.equal(two.ammo,2);assert.deepEqual(await cursor(),allowed);
        const deployment=await press("Targeted deploy");assert.equal(deployment.deployed,true);
        const one=await press("Fire once");assert.equal(one.ammo,1);assert.equal(one.deployed,true);assert.deepEqual(await cursor(false),allowed);
        const lower=await press("Selected deploy"),redeploy=await press("Selected deploy");assert.equal(lower.deployed,false);assert.equal(redeploy.deployed,true);
        const zero=await press("Fire once");assert.equal(zero.ammo,0);assert.deepEqual(await cursor(false),denied);
        const keep=await press("Selected deploy");assert.equal(keep.deployed,true);assert.equal(keep.denials.length,3);assert.deepEqual(keep.tasks,[]);
        const reload=await wait("ammo",1);assert.equal(reload.deployed,true);assert.deepEqual(await cursor(),allowed);
        const end=await press("Targeted deploy");assert.equal(end.deployed,false);assert.equal(end.ammo,1);identity(paid,end);
        assert.deepEqual(end.deployEvents.map((e:any)=>e.type),["deploy","undeploy","deploy","undeploy"]);
        assert.deepEqual([two.targetHP,one.targetHP,zero.targetHP],[paid.targetHP-9,paid.targetHP-18,paid.targetHP-27]);
        cases.push({label:"real two bounds and reload",paid,high1,high2,two,deployment,one,lower,redeploy,zero,keep,reload,end});
    }
    for(const [label,cfg,ammo] of [["max zero",{max:"0"},0],["both zero",{min:"0",max:"0"},0],
        ["malformed min",{min:"bad",max:"2"},2],["negative min",{min:"-7",max:"2"},2]] as const){
        await mount(cfg);const paid=await press("Buy vehicle");assert.deepEqual(await cursor(),denied);assert.equal((await press("Targeted deploy")).deployed,false);
        const shots=[];for(let a=3;a>ammo;a--){const shot=await press("Fire once");assert.equal(shot.ammo,a-1);shots.push(shot);}
        assert.deepEqual(await cursor(),allowed);const end=await press("Targeted deploy");assert.equal(end.deployed,true);assert.equal(end.ammo,ammo);
        assert.equal(end.denials.length,1);assert.equal(end.deployEvents.length,1);identity(paid,end);cases.push({label,paid,shots,end});
    }
    for(const inverted of [false,true]){
        await mount({min:"3",max:inverted?"2":"-2"});const paid=await press("Buy vehicle");assert.deepEqual(await cursor(),inverted?denied:allowed);
        if(!inverted)assert.equal((await press("Targeted deploy")).deployed,true);
        const shot=await press("Fire once");assert.equal(shot.ammo,2);assert.deepEqual(await cursor(),denied);const end=await press("Selected deploy");
        assert.equal(end.deployed,!inverted);assert.equal(end.deployEvents.length,inverted?0:1);identity(paid,end);cases.push({label:"min and inverted",inverted,paid,shot,end});
    }
    {
        await mount({min:"1",max:"2",bunker:true,addOnDeploy:"-2"});const paid=await press("Buy vehicle"),entered=await press("Enter bunker"),exited=await press("Leave bunker");
        assert.equal(entered.bunkerOccupied,true);assert.equal(entered.spawned,false);assert.equal(exited.bunkerOccupied,false);assert.equal(exited.id,paid.id);assert.equal(exited.ammo,3);
        paidOk(exited);assert.deepEqual(exited.denials,[]);assert.deepEqual(exited.deployEvents,[]);cases.push({label:"genuine bunker release",paid,entered,exited});
    }
    {
        await mount({min:"1",max:"2",actualConversion:true,addOnDeploy:"-2"});const paid=await press("Buy vehicle");await page.getByRole("button",{name:"Convert",exact:true}).click();
        const converted=await page.evaluate(()=>(window as any).deployUnlockConverted());assert.equal(converted.sourcePresent,false);assert.equal(converted.form.name,"ALTFORM");
        assert.notEqual(converted.form.id,paid.id);assert.equal(converted.form.paid,120);assert.equal(converted.form.hp,300);assert.equal(converted.credits,880);assert.deepEqual(converted.denials,[]);
        cases.push({label:"actual Ares conversion",paid,converted});
    }
    for(const stock of [false,true]){
        await mount({min:"3",stock,addOnDeploy:"+2"});const paid=await press("Buy vehicle"),admitted=await press("Queue shot then deploy");
        assert.ok(admitted.orders.some((o:any)=>o.orderType===9&&o.queued));await wait("shots",1);const end=await wait("idle");
        assert.equal(end.ammo,2);assert.equal(end.deployed,stock);assert.equal(end.deployEvents.length,stock?1:0);assert.equal(end.targetHP,paid.targetHP-9);identity(paid,end);
        cases.push({label:"queued shot before deploy",stock,paid,admitted,end});
        await mount({max:"2",stock,addOnDeploy:"-2"});const secondPaid=await press("Buy vehicle"),shot=await press("Fire once");
        const before=await step(shot.shots[0].tick+300-4-shot.tick);assert.equal(before.ammo,2);assert.deepEqual(await cursor(),allowed);
        const waiting=await press("Queue deploy");assert.ok(waiting.tasks.includes("WaitTicksTask"));const reloaded=await wait("ammo",3);assert.equal(reloaded.deployed,false);
        const final=await wait("idle");assert.equal(final.ammo,3);assert.equal(final.deployed,stock);assert.equal(final.deployEvents.length,stock?1:0);assert.equal(final.denials.length,stock?0:1);identity(secondPaid,final);
        cases.push({label:"queued callback reload",stock,secondPaid,shot,before,waiting,reloaded,final});
    }
    {
        await mount({max:"2"});const paid=await press("Buy vehicle"),attacking=await press("Start attack");assert.ok(attacking.tasks.includes("AttackTask"));assert.equal(attacking.ammo,3);
        const direct=await press("Targeted deploy"),selected=await press("Selected deploy");assert.ok(direct.tasks.includes("AttackTask"));assert.ok(selected.tasks.includes("AttackTask"));
        assert.equal(selected.denials.length,2);await wait("shots",1);const end=await wait("idle");
        assert.equal(end.targetHP,paid.targetHP-9);assert.equal(end.ammo,2);assert.deepEqual(end.deployEvents,[]);identity(paid,end);cases.push({label:"refused direct preserves already active attack",paid,attacking,direct,selected,end});
    }
    {
        await mount({addOnDeploy:"+2",max:"2"});
        const paid=await press("Buy vehicle");assert.deepEqual(await cursor(),denied);
        const no=await press("Targeted deploy");assert.deepEqual(no.deployEvents,[]);identity(paid,no);
        const shot1=await press("Fire once"),shot2=await press("Fire once");
        const first=await press("Targeted deploy");assert.equal(first.deployed,true);assert.equal(first.ammo,3);
        assert.deepEqual(await cursor(false),denied);
        const stale=await press("Selected deploy");assert.equal(stale.deployed,true);assert.equal(stale.ammo,3);assert.equal(stale.deployEvents.length,1);
        const shot3=await press("Fire once");assert.equal(shot3.ammo,2);assert.deepEqual(await cursor(false),allowed);
        const second=await press("Selected deploy");assert.equal(second.ammo,3);assert.equal(second.deployed,false);identity(paid,second);
        assert.deepEqual([shot1.targetHP,shot2.targetHP,shot3.targetHP],[paid.targetHP-9,paid.targetHP-18,paid.targetHP-27]);
        assert.deepEqual(second.deployEvents.map((e:any)=>e.type),["deploy","undeploy"]);assert.equal(second.denials.length,2);
        cases.push({label:"signed +2 with genuine paid B42 threshold feedback",paid,no,shot1,shot2,first,stale,shot3,second});
    }
    {
        await mount({addOnDeploy:"-2"});const paid=await press("Buy vehicle");
        const first=await press("Selected deploy"),shot=await press("Fire once"),second=await press("Targeted deploy");
        assert.deepEqual([first.ammo,shot.ammo,second.ammo],[1,0,0]);assert.equal(shot.targetHP,paid.targetHP-9);
        assert.equal(first.deployed,true);assert.equal(second.deployed,false);assert.deepEqual(second.deployEvents.map((e:any)=>e.type),["deploy","undeploy"]);
        const reload=await wait("ammo",1);identity(paid,reload);assert.equal(reload.shots.length,1);
        cases.push({label:"signed -2 with actual shot and ordinary refill",paid,first,shot,second,reload});
    }
    {
        await mount({addOnDeploy:"-1",undeployDelay:12});const paid=await press("Buy vehicle"),first=await press("Targeted deploy");
        assert.equal(first.deployed,true);assert.equal(first.ammo,2);const automatic=await step(15);identity(paid,automatic);
        assert.equal(automatic.deployed,false);assert.equal(automatic.ammo,2);
        assert.deepEqual(automatic.deployEvents.map((e:any)=>e.type),["deploy"]);assert.deepEqual(automatic.denials,[]);
        cases.push({label:"ordinary timeout undeploy is not a second player toggle",paid,first,automatic});
    }
    const runs=[];
    for(const signed of [false,true]){
        const strict=await page.evaluate(selected=>(window as any).deployUnlockSettled(selected),signed);
        assert.equal(strict.before.deployed,true);assert.equal(strict.before.ammo,0);assert.deepEqual(strict.before.tasks,[]);
        assert.ok(strict.restored);assert.deepEqual(strict.blocked,denied);assert.deepEqual(strict.coldBlocked,denied);assert.ok(strict.afterRefusal);
        assert.equal(strict.hashes.length,320);assert.ok(strict.hashes.every(([a,b]:number[])=>a===b));
        assert.equal(strict.reload.ammo,1);assert.deepEqual(strict.unlocked,allowed);
        assert.ok(strict.same);assert.equal(strict.end.deployed,false);assert.equal(strict.end.ammo,signed?0:1);
        runs.push(strict);
    }
    await page.evaluate(()=>(window as any).closeDeployUnlock());assert.deepEqual(errors,[]);
    console.log(JSON.stringify({pass:true,worlds:cases.length+4,settledHashes:runs.reduce((n,r)=>n+r.hashes.length,0),chromium:browser.version(),cases,strict:runs[0],signedStrict:runs[1]}));
}finally{await browser.close();}
