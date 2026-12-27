import {chromium} from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-no-manual-move.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountNoManualMove==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountNoManualMove(c),cfg);
    const read=()=>page.evaluate(()=>(window as any).readNoManualMove());
    const cursor=(ids:number[],force=false,minimap=false)=>page.evaluate(({ids,force,minimap})=>(window as any).noManualMoveCursor(ids,force,minimap),{ids,force,minimap});
    const event=()=>page.evaluate(()=>(window as any).noManualMoveEvent);
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const trace=(n:number)=>page.evaluate(x=>(window as any).noManualMoveTrace(x),n);
    const until=(i:number,cell:string)=>page.evaluate(({i,cell})=>(window as any).noManualMoveUntil(i,cell),{i,cell});
    const moved=(i:number,pos:number[])=>page.evaluate(({i,pos})=>(window as any).noManualMoveUntilChanged(i,pos.join(",")),{i,pos});
    const damage=(n:number)=>page.evaluate(x=>(window as any).noManualMoveTraceUntilDamage(x),n);
    const rows:any[]=[];
    for(const [cfg,allowed] of [[{tag:"yes"},false],[{tag:"yes",stock:true},true],[{tag:"no"},true],[{},true],[{tag:"invalid"},true]] as const){
        await mount(cfg);const before=await read();await press("Click tank movement");const ui=await event();
        assert.equal(ui.pointer,allowed?"Move":"NoMove");assert.ok(ui.delivered);
        if(!allowed)assert.equal(ui.delivered.feedback,ui.feedbackNone);
        const after=allowed?await until(0,"24,25"):(await trace(100))[99];
        assert.deepEqual(after.subjects[0].cell,allowed?[24,25]:before.subjects[0].cell);
        if(!allowed)assert.deepEqual(after.subjects[0].pos,before.subjects[0].pos);rows.push({cfg,before,ui,after});
    }
    for(const force of [false,true]){
        await mount({tag:"yes"});const before=await read();
        assert.equal((await cursor([1],force)).pointer,"NoMove");assert.equal((await cursor([1],force,true)).pointer,"NoActionMini");
        await press(force?"Force move ground infantry":"Move ground infantry");const after=(await trace(100))[99];
        assert.deepEqual(after.subjects[1],before.subjects[1]);rows.push({force,before,after});
    }
    await mount({tag:"yes"});const mixedBefore=await read();assert.equal((await cursor([0,1,2])).pointer,"Move");
    await press("Click mixed movement");const mixed=(await trace(220))[219];assert.deepEqual(mixed.subjects.slice(0,2),mixedBefore.subjects.slice(0,2));assert.deepEqual(mixed.subjects[2].cell,[24,25]);
    const chaseRows:any[]=[];
    for(const index of [0,1]){
        await mount({tag:"yes"});const before=await read();
        await press(index?"Force move infantry to enemy":"Move tank to enemy");const blocked=(await trace(70))[69];
        assert.deepEqual(blocked.subjects[index].pos,before.subjects[index].pos);assert.equal(blocked.enemy.hp,4000);
        await press(index?"Attack with infantry":"Attack with tank");const hitRows=await damage(450),hit=hitRows.at(-1);
        assert.equal(hit.enemy.hp,3975);assert.notDeepEqual(hit.subjects[index].pos,before.subjects[index].pos);chaseRows.push({index,before,blocked,hit});
    }
    await mount({tag:"yes"});await press("Train locked infantry to rally");const rally=await read();
    assert.equal(rally.credits,840);assert.deepEqual(rally.rally,[22,18]);assert.deepEqual(rally.produced[0].cell,[22,18]);
    await press("Manually move produced unit");const paid=(await trace(100))[99];assert.deepEqual(paid.produced[0].pos,rally.produced[0].pos);
    const queueRows:any[]=[];
    for(const force of [false,true]){
        await mount({tag:"yes"});const before=await read();await press(force?"Queue locked force move":"Queue locked move");const blocked=(await trace(30))[29];
        assert.deepEqual(blocked.subjects.slice(0,2),before.subjects.slice(0,2));
        await press(force?"Queue free force move":"Queue free move");const free=await moved(2,before.subjects[2].pos);
        assert.notEqual(free.subjects[2].waypointPath,null);assert.deepEqual(free.subjects.slice(0,2),before.subjects.slice(0,2));queueRows.push({force,blocked,free});
    }
    await mount({tag:"yes",stock:true});const stock=await read();assert.equal((await cursor([1],true)).pointer,"Move");assert.equal((await cursor([1],true,true)).pointer,"MoveMini");
    await press("Force move ground infantry");const stockMoved=await until(1,"24,25");assert.notDeepEqual(stockMoved.subjects[1].pos,stock.subjects[1].pos);
    await mount({tag:"yes"});const original=await read();await press("Click mixed movement");const checkpoint=await moved(2,original.subjects[2].pos);
    assert.deepEqual(checkpoint.subjects.slice(0,2),original.subjects.slice(0,2));await press("Save battle");const slides=await trace(180);
    assert.deepEqual(slides[179].subjects[2].cell,[24,25]);assert.deepEqual(slides[179].subjects.slice(0,2),original.subjects.slice(0,2));
    await press("Force move both locked units");const second=await trace(30);assert.deepEqual(second[29].subjects.slice(0,2),original.subjects.slice(0,2));
    await press("Load fresh battle");assert.deepEqual(await read(),checkpoint);assert.deepEqual(await trace(180),slides);
    await press("Force move both locked units");assert.deepEqual(await trace(30),second);
    await mount({tag:"yes"});const attackStart=await read();await press("Attack with tank");const chasing=await moved(0,attackStart.subjects[0].pos);
    assert.equal(chasing.enemy.hp,4000);assert.ok(chasing.subjects[0].taskTypes.includes("attack"));
    await press("Override pursuit with manual move");const pursuing=await read();assert.ok(pursuing.subjects[0].taskTypes.includes("attack"));
    await press("Save battle");const hit=await damage(450);assert.equal(hit.at(-1).enemy.hp,3975);
    await press("Load fresh battle");assert.deepEqual(await read(),pursuing);assert.deepEqual(await damage(450),hit);
    await page.evaluate(()=>(window as any).closeNoManualMove());assert.deepEqual(errors,[]);
    console.log("PASS: 16 authored offline Chromium campaigns: stock/false/omitted controls, normal/forced cursor and real orders, mixed selection, queued actions, legitimate vehicle and infantry attacks, paid factory exit/rally, strict mixed-motion and ongoing pursuit checkpoints. No external requests or page errors.",browser.version(),JSON.stringify({rows,mixed,chaseRows,rally,paid,queueRows,stockMoved,checkpoint,mixedEnd:second[29],pursuing,pursuitEnd:hit.at(-1),pursuitRows:hit.length}));
}finally{await browser.close();}
