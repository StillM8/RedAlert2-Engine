// Synthetic, fully offline Chromium gate. Uses GameScreen.saveGame + real
// ReplayManager, filesystem storage and OPFS, then cold solo replay catch-up.
import {chromium,type Page} from "playwright";
import assert from "node:assert/strict";

const bundled=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/campaign-pending-owner-save.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundled.success) throw Error(bundled.logs.map(l=>l.message).join("\n"));
const js=bundled.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const script=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try {
    const context=await browser.newContext({serviceWorkers:"block"}), errors:string[]=[], blocked:string[]=[];
    const origin="http://127.0.0.1:4426";
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin!==origin){blocked.push(u.origin);return route.abort();}
        if(u.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:script});
        return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored transfer test</title><script type="module" src="/bundle.js"></script>'});
    });
    await context.routeWebSocket("**/*",r=>{blocked.push(r.url());r.close();});
    const mount=async(name:string,nickname:string,collision:boolean)=>{
        const page=await context.newPage();
        page.on("pageerror",e=>errors.push(String(e)));
        page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
        await page.goto(origin);
        await page.waitForFunction(()=>typeof(window as any).mountPendingOwnerSave==="function");
        await page.evaluate(([name,nickname,collision])=>(window as any).mountPendingOwnerSave(name,nickname,collision),[name,nickname,collision] as const);
        return page;
    };
    const read=(p:Page)=>p.evaluate(()=>(window as any).readPendingOwner());
    const step=(p:Page,n:number)=>p.evaluate(n=>(window as any).stepPendingOwner(n),n);
    const save=async(p:Page,tick:number)=>{
        await p.getByRole("button",{name:"Save mission"}).click();
        await p.waitForFunction(t=>(window as any).saved?.tick===t,tick);
        return p.evaluate(()=>(window as any).saved);
    };
    const load=async(p:Page,tick:number)=>{
        await p.getByRole("button",{name:"Load mission"}).click();
        await p.waitForFunction(t=>(window as any).loaded?.tick===t,tick);
        return p.evaluate(()=>(window as any).loaded);
    };
    for(const [nickname,collision] of [["Commander",false],["Guard",true]] as const) {
    const name=collision?"pending-owner-collision":"pending-owner";
    const live=await mount(name,nickname,collision);
    const before=(await step(live,3)).at(-1);
    assert.deepEqual(before.owners,["Lead","Lead","Lead"]);
    assert.equal(before.localHouse,"Lead");
    assert.equal(before.localDisplay,nickname);
    if(collision) {
        assert.deepEqual(before.authoredPlayers,[[0,"Lead","Guard"],[1,"Guard","Guard"],[2,"Support","Support"]]);
        assert.deepEqual(before.authoredObjectOwners.map((row:any)=>[row[1],row[2]]),[
            ["DEPOT",1],["MECHANIC",0],["MECHANIC",0],["MECHANIC",0],["MECHANIC",2]]);
        assert.deepEqual(before.authoredAlliances,[[0,[]],[1,[2]],[2,[1]]]);
    }
    await live.getByRole("button",{name:"Select both couriers"}).click();
    assert.deepEqual(await read(live),before,"UI-only selection must not simulate before the turn");
    const mid=(await step(live,1)).at(-1);
    const [control,first,second]=mid.ids, [lead,guard]=mid.playerSlots;
    assert.equal(mid.localHouse,"Lead");assert.notEqual(mid.localDisplay,mid.localHouse);
    assert.equal(mid.tick,4);assert.deepEqual(mid.owners,["Lead","Guard","Guard"]);
    assert.deepEqual(mid.roster,[["Lead",[1]],["Guard",[2,3]]]);
    assert.deepEqual(mid.flags,[true,true]);assert.equal(mid.followUp,false);
    assert.equal(mid.pendingCount,2);assert.deepEqual(mid.proof,{version:1,tick:4,events:[
        [39,first,mid.types[1],"MECHANIC",lead,guard],
        [39,second,mid.types[2],"MECHANIC",lead,guard],
    ]});
    assert.deepEqual(mid.ownershipEvents,[[3,first,lead,guard],[3,second,lead,guard]]);
    const meta=await save(live,4);
    assert(meta.keep&&meta.world&&meta.extension&&meta.bytes>0);
    assert.equal(meta.manifestCount,1);assert.deepEqual(meta.records,[[3,lead,16,first],[3,lead,16,second]]);
    assert.deepEqual(meta.proof,mid.proof);assert.equal(meta.pendingCount,2);
    assert.deepEqual(meta.toasts,["Game saved"]);
    const cold=await mount(name,nickname,collision);
    assert.deepEqual(await load(cold,4),mid);
    const next=(await step(live,1)).at(-1);
    assert.deepEqual((await step(cold,1)).at(-1),next);
    assert.equal(next.tick,5);assert.deepEqual(next.owners,["Lead","Lead","Guard"]);
    assert.deepEqual(next.roster,[["Lead",[1,2]],["Guard",[3]]]);assert.equal(next.followUp,true);
    const completedEvents=[[3,first,lead,guard],[3,second,lead,guard],[4,first,guard,lead]];
    assert.deepEqual(next.ownershipEvents,completedEvents);
    assert.equal(next.pendingCount,1);
    assert.deepEqual(next.proof,{version:1,tick:5,events:[[39,first,mid.types[1],"MECHANIC",guard,lead]]});
    const secondMeta=await save(cold,5);
    assert(secondMeta.keep&&secondMeta.world&&secondMeta.extension&&secondMeta.bytes>0);
    assert.equal(secondMeta.manifestCount,2);assert.deepEqual(secondMeta.records,meta.records);
    assert.deepEqual(secondMeta.proof,next.proof);assert.equal(secondMeta.pendingCount,1);
    const again=await mount(name,nickname,collision);
    assert.deepEqual(await load(again,5),next);
    const rows=await step(live,5);
    assert.deepEqual(await step(cold,5),rows);assert.deepEqual(await step(again,5),rows);
    assert(rows.every((row:any)=>row.followUp&&row.ownershipEvents.length===3&&row.pendingCount===0));
    assert.deepEqual(rows.at(-1).ownershipEvents,completedEvents);
    assert.equal(rows.at(-1).ids[0],control);
    assert.deepEqual(errors,[]);assert.deepEqual(blocked,[]);
    console.log("PASS",nickname,"immediate authored solo ownership checkpoint at ticks 4 and 5 via shipping GameScreen.saveGame, ReplayManager, OPFS and real cold replay catch-up",browser.version());
    console.log(JSON.stringify({meta,secondMeta,mid,next,final:rows.at(-1),sameTrajectoryTicks:5,externalRequests:blocked.length,pageErrors:errors.length},null,2));
    for(const page of [live,cold,again]){await page.evaluate(()=>(window as any).closePendingOwner());await page.close();}
    }
}finally{await browser.close();}
