import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-impact-airburst.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{
        const url=new URL(r.request().url());
        if(url.origin!==origin){errors.push("external");return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});
    });
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);
    await page.waitForFunction(()=>typeof(window as any).mountImpactAirburst==="function");
    const fire=async(args:readonly any[])=>{
        const before=await page.evaluate(a=>(window as any).mountImpactAirburst(a),args);
        const initial=Array(9).fill(1000);if(args[8])initial[4]=18;
        assert.deepEqual(before.hp,initial);assert.deepEqual(before.trace,[]);
        await page.getByRole("button",{name:"Fire at selected target",exact:true}).click();
        const s=await page.evaluate(()=>(window as any).readImpactAirburst());
        assert.equal(s.shots.length,1);assert.equal(s.shots[0].weapon,"ParentWeapon");
        assert.equal(s.liveProjectiles,0);
        assert.ok(s.trace.every((e:any)=>e.owner==="Blue"&&e.source===before.source));
        return s;
    };
    const impacts=(s:any)=>s.trace.filter((e:any)=>e.kind==="impact");
    const children=(s:any)=>s.trace.filter((e:any)=>e.kind==="spawn"&&e.weapon==="ChildWeapon");
    const verifySingle=(s:any)=>{
        assert.equal(s.hp[4],982);assert.equal(children(s).length,1);
        assert.deepEqual(impacts(s).map((e:any)=>e.warhead),["ParentWH","ChildWH"]);
        const [parent,child]=impacts(s);
        assert.deepEqual(children(s)[0].origin,parent.position);
        assert.deepEqual(child.position,parent.position);
        assert.ok(children(s)[0].tick>=parent.tick&&child.tick>=parent.tick);
        assert.ok(s.hp.every((h:number,i:number)=>i===4||h===1000));
    };
    const one=await fire(["extended-169"]);verifySingle(one);
    const vehicle=await fire(["extended-169",1,"normal",false,false,true]);verifySingle(vehicle);
    assert.equal(children(vehicle)[0].targetId,vehicle.center);
    const arc=await fire(["extended-169",1,"normal",false,true]);verifySingle(arc);
    assert.ok(impacts(arc)[0].tick>arc.trace[0].tick);
    console.log("PASS distinct parent/vertical child damage, direct unit and actual arcing flight",JSON.stringify({one:one.trace,arc:arc.trace}));
    let four:any;
    for(const count of [4,9,12]){
        const s=await fire(["extended-169",count,"normal",false,false,false,false,5]);
        const parent=impacts(s).find((e:any)=>e.warhead==="ParentWH");
        const hits=impacts(s).filter((e:any)=>e.warhead==="ChildWH");
        assert.equal(children(s).length,count);assert.equal(hits.length,count);
        assert.ok(children(s).every((c:any)=>c.origin.join(",")===parent.position.join(",")));
        assert.ok(hits.every((h:any)=>Math.abs(h.tile[0]-parent.tile[0])<=1&&Math.abs(h.tile[1]-parent.tile[1])<=1));
        if(count>=9)assert.equal(new Set(hits.map((h:any)=>h.tile.join(","))).size,9);
        assert.deepEqual(s.hp,s.cells.map(([x,y]:number[],i:number)=>1000-(i===4?11:0)-
            7*hits.filter((h:any)=>h.tile[0]===x&&h.tile[1]===y).length));
        if(count===4)four=s;
        console.log("PASS count and 3x3 cell scope",JSON.stringify({count,hits:hits.map((h:any)=>h.tile),hp:s.hp}));
    }
    assert.deepEqual(await fire(["extended-169",4,"normal",false,false,false,false,5]),four);
    const nested=await fire(["extended-169",1,"nested"]);
    assert.equal(nested.hp[4],979);
    assert.deepEqual(impacts(nested).map((e:any)=>e.warhead),["ParentWH","ChildWH","GrandWH"]);
    for(const args of [["extended-169",1,"cycle"],["extended-169",1,"missing"],["extended-169",257],
        ["extended-169",4,"normal",false,false,false,true],["extended-169",64,"nestedHuge",false,false,false,false],
        ["none",1],["extended-169",0],["extended-169",1,"none"]] as const){
        const s=await fire(args);assert.equal(s.hp[4],989);assert.equal(children(s).length,0);
        assert.deepEqual(impacts(s).map((e:any)=>e.warhead),["ParentWH"]);
    }
    console.log("PASS nested ordinary damage and safe invalid/cyclic/oversized/mixed/stock controls");
    const stock=await fire(["none",1,"normal",true]),held=await fire(["extended-169",1,"normal",true]);
    assert.deepEqual(held.trace,stock.trace);assert.deepEqual(held.hp,stock.hp);assert.equal(held.hp[4],993);
    const kill=await fire(["extended-169",1,"normal",false,false,true,true,.5,true]);
    assert.equal(kill.hp[4],0);assert.equal(kill.deaths.length,1);
    assert.deepEqual(kill.deaths[0],{tick:impacts(kill)[1].tick,target:kill.center,source:kill.source,owner:"Blue",weapon:"ChildWeapon"});
    assert.equal(kill.xp,50);
    const liveStock=await fire(["none",1,"normal",false,false,true,true,.5,true]);
    assert.equal(liveStock.hp[4],7);assert.deepEqual(liveStock.deaths,[]);assert.equal(liveStock.xp,0);
    console.log("PASS pre-existing Airburst=yes path and child kill attribution",JSON.stringify({kill:kill.deaths,xp:kill.xp}));
    const ordinaryMixed=await fire(["extended-169",1,"normal",false,false,false,true,.5,false,"ordinary"]);
    const [parentMixed,childMixed]=impacts(ordinaryMixed);
    assert.equal(parentMixed.centerState.hp,989);assert.equal(parentMixed.centerState.effect.external,undefined);
    assert.equal(childMixed.centerState.hp,975);assert.deepEqual(childMixed.centerState.effect.external.map((e:any)=>e.name),["ChildExposure"]);
    assert.equal(ordinaryMixed.hp[4],975);assert.deepEqual(children(ordinaryMixed)[0].origin,parentMixed.position);
    const mixedShield=await fire(["extended-169",1,"normal",false,false,false,true,.5,false,"shield"]);
    assert.equal(impacts(mixedShield)[0].centerState.shield,19);assert.equal(impacts(mixedShield)[1].centerState.shield,5);
    assert.equal(mixedShield.hp[4],1000);assert.deepEqual(mixedShield.centerState.effect.external.map((e:any)=>e.name),["ChildExposure"]);
    const mixedPulse=await fire(["extended-169",1,"normal",false,false,false,true,.5,false,"pulse"]);
    assert.equal(impacts(mixedPulse)[0].centerState.shield,19);assert.equal(impacts(mixedPulse)[1].centerState.shield,19);
    assert.equal(impacts(mixedPulse)[1].centerState.emp,7);assert.equal(mixedPulse.hp[4],1000);assert.equal(mixedPulse.centerState.effect.external,undefined);
    assert.deepEqual(mixedPulse.hp.filter((h:number,i:number)=>i!==4&&h!==1000),[]);
    console.log("PASS mixed independent impact-child armor, shield and legacy status-only",JSON.stringify({ordinary:impacts(ordinaryMixed),shield:impacts(mixedShield),pulse:impacts(mixedPulse)}));
    await page.evaluate(()=>(window as any).shutdownImpactAirburst());
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"23 authored impact child matches; zero page errors or external requests.");
}finally{await browser.close();}
