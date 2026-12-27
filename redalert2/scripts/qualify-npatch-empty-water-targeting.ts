import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-empty-water-targeting.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    const origin="http://127.0.0.1:4481";
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        errors.push("unexpected resource: "+url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runEmptyWaterTargeting==="function");
    const run=(stock:boolean,mode:number,kind:string,route:string)=>page.evaluate(([s,m,k,r])=>(window as any).runEmptyWaterTargeting(s,m,k,r),[stock,mode,kind,route]);
    const checkActual=(r:any)=>{
        const water=r.kind.includes("water")||r.kind==="occupied-cell";
        assert.equal(r.actorMode,r.navalMode);assert.deepEqual([r.actorZone,r.shipZone,r.landZone],[0,2,0]);
        assert.equal(r.actualCell.terrain,water?9:13);assert.equal(r.actualCell.landType,water?7:0);
        assert.equal(r.actualCell.shrouded,false);
        assert.deepEqual(r.actualCell.occupants,r.kind==="occupied-cell"?[r.ids.ship]:r.ids.target?[r.ids.target]:[]);
        assert.deepEqual(r.selected,[r.ids.actor]);assert.equal(r.before.actorHp,300);assert.equal(r.after.actorHp,300);
        assert.equal(r.before.shipHp,500);assert.equal(r.before.landHp,500);assert.equal(r.hashes.length,65);
    };
    const checkWire=(r:any,order:number)=>{
        assert.deepEqual(r.wire.map((a:any)=>a.type),[8,9]);assert.equal(r.wire[1].bytes[0],order);
        assert.deepEqual(r.queued.map((a:any)=>a.type),[8,9]);assert.equal(r.recorded.length,1);
        assert.equal(r.recorded[0].print,r.wire[1].print);
    };
    let scenarios=0,hashComparisons=0;
    for(const stock of [false,true]){
        for(const kind of ["empty-water","water-unit","water-unit-force","occupied-cell"]){
            const raw=await run(stock,6,kind,"wire"),move=await run(stock,6,kind,"move-wire");
            const ui=kind==="occupied-cell"?null:await run(stock,6,kind,"ui");
            const samples=[raw,move,...(ui?[ui]:[])];scenarios+=samples.length;
            for(const r of samples){
                checkActual(r);assert.equal(r.attackAdmitted,false);assert.deepEqual(r.shots,[]);
                assert(!r.tasks.some((t:string[])=>t.includes("AttackTask")));assert(r.tasks.some((t:string[])=>t.includes("MoveTask")));
                assert.deepEqual([r.after.shipHp,r.after.landHp],[500,500]);
            }
            checkWire(raw,raw.orderType);checkWire(move,0);assert.deepEqual(raw.hashes,move.hashes);hashComparisons+=65;
            if(ui){
                assert.equal(ui.pointer,31);assert.deepEqual(ui.emitted,[{type:0,at:ui.actualCell.at,targetId:ui.ids.target,terminal:false}]);
                assert.equal(ui.recorded[0].print,move.recorded[0].print);assert.deepEqual(ui.hashes,move.hashes);hashComparisons+=65;
            }
            if(kind==="empty-water"){
                const idle=await run(stock,6,kind,"idle");scenarios++;checkActual(idle);
                assert.deepEqual(idle.recorded,[]);assert.deepEqual(idle.shots,[]);assert.deepEqual(idle.after.actorAt,idle.before.actorAt);
                assert.notDeepEqual(raw.after.actorAt,raw.before.actorAt);assert.notDeepEqual(raw.hashes,idle.hashes);
            }
            console.log(JSON.stringify({stock,kind,mode:6,cell:raw.actualCell,wire:raw.wire,move:move.wire,pointer:ui?.pointer,after:raw.after,shots:raw.shots}));
        }
        for(const [mode,kind] of [[6,"land-unit"],[6,"empty-land"],[5,"empty-water"],[5,"water-unit"],[5,"water-unit-force"],[5,"occupied-cell"]] as const){
            const wire=await run(stock,mode,kind,"wire"),ui=kind==="occupied-cell"?null:await run(stock,mode,kind,"ui");
            const samples=[wire,...(ui?[ui]:[])];scenarios+=samples.length;
            for(const r of samples){
                checkActual(r);assert.equal(r.attackAdmitted,true);assert(r.tasks.some((t:string[])=>t.includes("AttackTask")));
                assert.deepEqual(r.shots,[{tick:mode===5?46:42,weapon:"GAMEPROBE",targetId:r.ids.target,at:r.actualCell.at}]);
                assert.equal(r.after.shipHp,r.ids.target===r.ids.ship?490:500);
                assert.equal(r.after.landHp,r.ids.target===r.ids.land?490:500);
            }
            checkWire(wire,wire.orderType);
            if(ui){
                assert.equal(ui.pointer,53);assert.deepEqual(ui.emitted,[{type:ui.orderType,at:ui.actualCell.at,targetId:ui.ids.target,terminal:!ui.ids.target}]);
                assert.equal(ui.recorded[0].print,wire.recorded[0].print);assert.deepEqual(ui.hashes,wire.hashes);hashComparisons+=65;
            }
            console.log(JSON.stringify({stock,kind,mode,cell:wire.actualCell,wire:wire.wire,pointer:ui?.pointer,after:wire.after,shots:wire.shots}));
        }
    }
    assert.equal(scenarios,46);assert.equal(hashComparisons,1560);assert.deepEqual(errors,[]);
    console.log(`${scenarios} offline Chromium #169/stock authored targeting scenarios, ${hashComparisons} matching per-tick hashes, no external resource/socket/page error`);
}finally{await browser.close();}
