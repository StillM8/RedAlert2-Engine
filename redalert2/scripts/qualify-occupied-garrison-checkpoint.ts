import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundled=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/occupied-garrison-checkpoint.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundled.success)throw Error(bundled.logs.map(l=>l.message).join("\n"));
const script=await bundled.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.stack??e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountOccupiedGarrison==="function");
    const mount=(c:any)=>page.evaluate(c=>(window as any).mountOccupiedGarrison(c),c);
    const read=()=>page.evaluate(()=>(window as any).readOccupiedGarrison());
    const events=()=>page.evaluate(()=>(window as any).occupiedGarrisonEvents());
    const checkpoint=()=>page.evaluate(()=>(window as any).occupiedGarrisonCheckpoint());
    const press=async(label:string)=>{
        await page.getByRole("button",{name:label,exact:true}).click();
        // A failed restore can leave an exact pre-mutation snapshot but a
        // halted turn manager. Surface the actual page exception first.
        await page.evaluate(()=>true);
        if(errors.length)throw Error(label+": "+errors.join("\n"));
    };
    const trace=(n:number)=>page.evaluate(n=>(window as any).occupiedGarrisonTrace(n),n);
    const damaged=(hp:number)=>page.evaluate(hp=>(window as any).occupiedGarrisonWaitDamage(hp),hp);
    const results:any[]=[];
    for(const [label,neutral,elite,order,post,weapon,damage] of [
        ["neutral rookie after shot",true,false,[0,1],true,"UrbanShot",40],
        ["owned reversed entrants",false,false,[1,0],true,"OtherShot",20],
        ["neutral elite after shot",true,true,[0,1],true,"EliteShot",60],
        ["owned before first shot",false,false,[0,1],false,"UrbanShot",40]
    ] as const){
        await mount({neutral,elite,order});await press("Enter garrison");
        const held=await read();assert.equal(held.people[0].rank,elite?2:0);assert.deepEqual(held.roster.occupantObjectIds,order.map(i=>held.people[i].id));
        assert.equal(held.armed.weapons[0].name,weapon);
        await press("Fire standard building");assert.equal((await read()).hp,985);
        if(post){await press("Fire garrison primary");assert.equal((await damaged(985)).hp,985-damage);}
        const saved=await read(),full=await checkpoint(),cooldown=saved.armed.weapons[0].state.cooldownTicks;
        assert.equal(saved.attack.attackState,0);assert.equal(cooldown,post?29:0);
        assert.equal(saved.standard.weapons[0].name,"StandardShot");assert(saved.standard.weapons[0].state.cooldownTicks>0);
        await press("Save settled battle");
        await press("Fire garrison primary");const rows=await trace(80),event=await events();
        const future=event.at(-1);assert.equal(future.weapon,weapon);assert(future.tick>=saved.tick+cooldown);
        assert.equal(rows.at(-1).read.hp,saved.hp-damage);
        await press("Load fresh battle");assert.deepEqual(await read(),saved);assert.deepEqual(await checkpoint(),full);
        await press("Fire garrison primary");const restoredRows=await trace(80);
        if(errors.length)throw Error("Continuation: "+errors.join("\n"));
        assert.equal(restoredRows[0].read.tick,saved.tick+1);
        assert.deepEqual(restoredRows,rows);assert.deepEqual(await events(),event);
        await press("Evacuate garrison");const after=await read();assert.deepEqual(after.roster.occupantObjectIds,[]);
        assert.deepEqual(after.armed.weapons,[null,null,null]);assert(after.people.every((p:any)=>p.spawned&&p.own&&p.hp===100));
        assert.equal(after.owner,neutral?"@@NEUTRAL@@":"Lead");
        results.push({label,weapon,tick:saved.tick,cooldown,future,damage,after:after.hp,matched:80});
    }
    await page.evaluate(()=>(window as any).closeOccupiedGarrison());assert.deepEqual(errors,[]);
    console.log("PASS: four authored offline Chromium settled ordinary garrison cold saves, 320 matching continuation ticks. Actual entrant-derived primary/rank and independent standard weapon, cooldown and damage, real evacuation. No external requests/errors.",browser.version(),JSON.stringify(results));
}finally{await browser.close();}
