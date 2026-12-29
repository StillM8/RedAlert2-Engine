import assert from "node:assert/strict";
import {chromium} from "playwright";
const origin="http://127.0.0.1:4000";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-low-power-degrade.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const code=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await ctx.route("**/*",route=>{
        const url=new URL(route.request().url());
        if(url.origin===origin&&url.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:code});
        if(url.origin===origin&&url.pathname==="/degrade")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored low-power degradation</title><script type="module" src="/bundle.js"></script>'});
        errors.push(url.toString());return route.abort();
    });
    await ctx.routeWebSocket("**/*",socket=>{errors.push(socket.url());socket.close();});
    const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/degrade");await page.waitForFunction(()=>typeof(window as any).runAresLowPowerDegrade==="function");
    const data=await page.evaluate(()=>(window as any).runAresLowPowerDegrade()) as Record<string,any>;
    assert.equal(Object.keys(data).length,16);
    for(const key of ["fractions","percent","default-yellow"]){
        const r=data[key], first=r.samples.find((s:any)=>s.tick===15).subjects, f=r.final.subjects;
        assert.deepEqual([r.initial.blue.power,r.initial.blue.drain,r.initial.blue.low],[100,530,true]);
        assert.deepEqual([r.initial.amber.power,r.initial.amber.drain,r.initial.amber.low],[1100,530,false]);
        assert.deepEqual([first["Blue:GEN"].hp,first["Blue:LOAD"].hp,first["Blue:ZERO"].hp],[91,83,91]);
        const normal=key==="default-yellow"?46:55;
        assert.deepEqual([f["Blue:GEN"].hp,f["Blue:LOAD"].hp,f["Blue:ZERO"].hp,f["Blue:CUSTOM"].hp,f["Blue:FULL"].hp,f["Blue:ZEROAMT"].hp],[normal,49,normal,61,100,100]);
        assert.ok(["Amber:GEN","Amber:LOAD","Amber:ZERO","Amber:CUSTOM"].every(name=>f[name].hp===100));
        assert.equal(r.damage.every((e:any)=>e.source===null&&e.sourcePlayer===null),true);
        assert.deepEqual(r.deaths,[]);assert.deepEqual(r.defeats,[]);
    }
    assert.deepEqual(data.fractions,data.percent);
    assert.deepEqual(data.disabled,data.absent);assert.deepEqual(data.disabled.damage,[]);
    assert.equal(data.disabled.final.subjects["Blue:GEN"].hp,100);assert.equal(data.disabled.final.subjects["Blue:LOAD"].hp,100);
    const zero=data["zero-amounts"].final.subjects;
    assert.ok(["Blue:GEN","Blue:LOAD","Blue:ZERO","Blue:FULL","Blue:ZEROAMT"].every(name=>zero[name].hp===100));assert.equal(zero["Blue:CUSTOM"].hp,61);
    for(const key of ["purchase-sale-yes","purchase-sale-no"]){
        const r=data[key],p=r.recovery;
        assert.deepEqual([p.bankBefore,p.ready,p.placed,p.available,p.queueSize,p.sellRefund],[2000,84,85,true,0,50]);
        assert.deepEqual([p.normal.blue.power,p.normal.blue.drain,p.normal.blue.low,p.normal.blue.credits],[1000,500,false,1900]);
        assert.equal(p.afterNormal.subjects["Blue:WATCH"].hp,p.normal.subjects["Blue:WATCH"].hp);
        assert.deepEqual([p.afterSale.blue.power,p.afterSale.blue.drain,p.afterSale.blue.low,p.afterSale.blue.credits,p.afterSale.tick],[0,500,true,1950,146]);
        assert.deepEqual([p.normal.subjects["Blue:WATCH"].hp,p.afterLow.subjects["Blue:WATCH"].hp,p.afterLow.tick],
            key==="purchase-sale-yes"?[965,937,206]:[1000,1000,206]);
    }
    for(const key of ["type-zero","global-zero","last-false","last-true"]){
        const r=data[key],f=r.final.subjects["Blue:FRAIL"];
        assert.deepEqual(r.damage.map((e:any)=>[e.tick,e.hp,e.amount,e.source,e.sourcePlayer]),[[14,28,17,null,null],[29,11,17,null,null],[44,0,17,null,null]]);
        assert.equal(r.deaths.length,1);assert.deepEqual(r.deaths[0],{tick:44,name:"Blue:FRAIL",id:f.id,source:null,sourcePlayer:null,incidental:false});
        assert.deepEqual(f,{id:f.id,hp:null,owned:false,registered:false,spawned:false,destroyed:true,occupied:false});
        assert.deepEqual([r.final.blue.power,r.final.blue.kills,r.final.blue.losses,r.final.blue.score,r.final.blue.credits],[0,0,1,0,2000]);
        assert.deepEqual([r.final.amber.kills,r.final.amber.score,r.final.amber.credits,r.final.amber.defeated],[0,0,2000,false]);
        if(key.startsWith("last")){
            assert.deepEqual(r.initial.blue.owned,["FRAIL"]);assert.deepEqual(r.final.blue.owned,[]);
            assert.deepEqual([r.final.blue.drain,r.final.blue.defeated,r.final.tick,r.final.status],[0,true,48,2]);
            assert.deepEqual(r.defeats,[{tick:47,name:"Blue"}]);
        }else{
            assert.equal(r.final.blue.drain,500);assert.equal(r.final.subjects["Blue:ZEROAMT"].hp,100);
            assert.equal(r.final.blue.defeated,false);assert.deepEqual(r.defeats,[]);
        }
    }
    assert.equal(data["frail-default"].final.subjects["Blue:FRAIL"].hp,11);assert.deepEqual(data["frail-default"].deaths,[]);
    const half=data["c4-half-verses"];
    assert.deepEqual(half.damage.map((e:any)=>[e.tick,e.hp,e.amount,e.source,e.sourcePlayer]),[[14,37,8,null,null],[29,29,8,null,null],[44,21,8,null,null]]);
    assert.equal(half.final.subjects["Blue:FRAIL"].hp,21);assert.equal(half.final.subjects["Blue:ZEROAMT"].hp,100);
    for(const key of ["zero-verses","ordinary-immune"]){
        assert.equal(data[key].final.subjects["Blue:FRAIL"].hp,45);
        assert.deepEqual(data[key].damage,[]);assert.deepEqual(data[key].deaths,[]);
    }
    for(const [key,r] of Object.entries(data)){
        console.log("PASS actual degrade",key,JSON.stringify({tick:r.final.tick,
            hp:Object.fromEntries(Object.entries(r.final.subjects).map(([name,s]:any)=>[name,s.hp])),
            blue:r.final.blue,amber:r.final.amber,deaths:r.deaths,defeats:r.defeats,
            recovery:r.recovery?{ready:r.recovery.ready,placed:r.recovery.placed,sale:r.recovery.afterSale.tick}:undefined,
            damage:r.damage}));
    }
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"16 actual authored low-power worlds, real paid recovery/sale and ordinary source-less death/defeat; no unexpected requests/socket/page errors");
}finally{await browser.close();}
