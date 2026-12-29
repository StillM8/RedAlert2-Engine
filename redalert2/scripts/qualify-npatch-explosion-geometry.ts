import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-explosion-geometry.browser.ts"],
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
    await page.waitForFunction(()=>typeof(window as any).mountExplosion==="function");
    const fire=async(args:readonly any[])=>{
        const before=await page.evaluate(a=>(window as any).mountExplosion(a),args);
        assert.equal(before.air.hp,1000);assert.equal(before.witness.hp,1000);assert.equal(before.ground.hp,1000);
        assert.equal(before.air.zone,args[4]===false?0:1);
        if(args[4]!==false)assert.ok(before.air.position[1]>=300);
        await page.getByRole("button",{name:"Fire at selected target",exact:true}).click();
        const after=await page.evaluate(()=>(window as any).readExplosion());
        assert.equal(after.shots.length,1);assert.equal(after.impacts.length,1);
        assert.equal(after.shooter.hp,before.shooter.hp);
        return after.impacts[0];
    };
    function hp(i:any,obj:"air"|"witness",radius:number,hScale:number){
        const [x,y,z]=i.position,[ox,oy,oz]=i[obj].position;
        const dist=Math.hypot(x-ox,(y-oy)*hScale,z-oz)/256;
        return 1000-(dist>radius?0:Math.floor(100-80*dist/radius));
    }
    const stock=await fire(["none"]),newGround=await fire(["extended-169"]);
    assert.equal(stock.zone,0);assert.equal(newGround.zone,0);
    assert.equal(newGround.air.zone,1);assert.equal(stock.air.hp,1000);
    assert.equal(newGround.air.hp,hp(newGround,"air",8,3));
    assert.ok(newGround.air.hp<1000&&newGround.air.hp>hp(newGround,"air",8,1));
    assert.equal(newGround.witness.hp,stock.witness.hp);assert.equal(newGround.ground.hp,stock.ground.hp);
    console.log("PASS ground impact airborne reach and vertical falloff",JSON.stringify({stock,newGround}));
    const narrow=await fire(["extended-169",false,3]);
    assert.equal(narrow.air.hp,1000);assert.equal(hp(narrow,"air",3,3),1000);
    assert.ok(hp(narrow,"air",3,1)<1000&&narrow.witness.hp<1000);
    const flat=await fire(["extended-169",true]),explicitFalse=await fire(["extended-169",false]);
    assert.deepEqual(explicitFalse,newGround);
    assert.equal(flat.air.hp,1000);assert.equal(flat.witness.hp,newGround.witness.hp);
    assert.deepEqual(await fire(["none",true]),stock);
    console.log("PASS narrower vertical radius, per-warhead flat/false and outside-edition controls");
    const stockAir=await fire(["none",true,8,true]),normalAir=await fire(["extended-169",false,8,true]),flatAir=await fire(["extended-169",true,8,true]);
    for(const i of [stockAir,normalAir,flatAir])assert.equal(i.zone,1);
    assert.equal(stockAir.air.hp,900);assert.equal(normalAir.air.hp,900);assert.equal(flatAir.air.hp,1000);
    assert.equal(normalAir.witness.hp,hp(normalAir,"witness",8,3));
    assert.ok(normalAir.witness.hp>stockAir.witness.hp);
    assert.equal(flatAir.witness.hp,normalAir.witness.hp);
    console.log("PASS airborne direct hit plus altitude-scaled ground vehicle collateral",JSON.stringify({stockAir,normalAir,flatAir}));
    const landed=await fire(["extended-169",true,8,false,false]);
    assert.equal(landed.air.zone,0);assert.equal(landed.air.hp,910);
    assert.deepEqual(await fire(["none",true,8,false,false]),landed);
    const zeroGround=await fire(["extended-169",false,0]),zeroAir=await fire(["extended-169",false,0,true]),zeroFlat=await fire(["extended-169",true,0,true]);
    assert.deepEqual([zeroGround.ground.hp,zeroGround.witness.hp,zeroGround.air.hp],[900,1000,1000]);
    assert.deepEqual([zeroAir.ground.hp,zeroAir.witness.hp,zeroAir.air.hp],[1000,1000,900]);
    assert.deepEqual([zeroFlat.ground.hp,zeroFlat.witness.hp,zeroFlat.air.hp],[1000,1000,1000]);
    console.log("PASS landed and zero-spread direct-hit isolation");
    const ordinary=await fire(["extended-169",false,8,false,true,"ordinary"]);
    const armorDamage=(i:any,obj:"air"|"witness",vertical:number)=>{
        const [x,y,z]=i.position,[ox,oy,oz]=i[obj].position;
        const d=Math.hypot(x-ox,vertical*(y-oy),z-oz)/256;
        return d>8?0:Math.floor(50-40*d/8);
    };
    assert.equal(ordinary.air.hp,1000-armorDamage(ordinary,"air",3));
    assert.equal(ordinary.witness.hp,1000-armorDamage(ordinary,"witness",1));assert.equal(ordinary.ground.hp,950);
    for(const o of [ordinary.air,ordinary.witness,ordinary.ground])assert.deepEqual(o.effect.external.map((e:any)=>e.name),["BlastArmor"]);
    const mixedShield=await fire(["extended-169",false,8,false,true,"shield"]);
    assert.equal(mixedShield.air.hp,1000);assert.equal(mixedShield.air.shield,150-armorDamage(mixedShield,"air",3));
    assert.deepEqual(mixedShield.air.effect.external.map((e:any)=>e.name),["BlastArmor"]);
    const mixedFlat=await fire(["extended-169",true,8,false,true,"shield"]);
    assert.equal(mixedFlat.air.hp,1000);assert.equal(mixedFlat.air.shield,150);assert.equal(mixedFlat.air.effect.external,undefined);
    assert.equal(mixedFlat.witness.hp,mixedShield.witness.hp);assert.deepEqual(mixedFlat.witness.effect.external.map((e:any)=>e.name),["BlastArmor"]);
    const directFlat=await fire(["extended-169",true,8,true,true,"shield"]);
    assert.equal(directFlat.zone,1);assert.equal(directFlat.air.hp,1000);assert.equal(directFlat.air.shield,150);assert.equal(directFlat.air.effect.external,undefined);
    assert.equal(directFlat.witness.hp,1000-armorDamage(directFlat,"witness",3));assert.deepEqual(directFlat.witness.effect.external.map((e:any)=>e.name),["BlastArmor"]);
    const pulse=await fire(["extended-169",true,8,false,true,"pulse"]);
    assert.equal(pulse.air.hp,1000);assert.equal(pulse.air.shield,150);assert.equal(pulse.air.emp,0);
    assert.equal(pulse.witness.hp,1000);assert.equal(pulse.witness.shield,150);assert.equal(pulse.witness.emp,90);
    assert.equal(pulse.ground.hp,1000);assert.equal(pulse.ground.emp,100);
    for(const o of [pulse.air,pulse.witness,pulse.ground])assert.equal(o.effect.external,undefined);
    console.log("PASS mixed real air/ground named armor, shield and legacy status-only geometry",JSON.stringify({ordinary,mixedShield,mixedFlat,directFlat,pulse}));
    await page.evaluate(()=>(window as any).shutdownExplosion());
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"19 authored explosion geometry matches; zero page errors or external requests.");
}finally{await browser.close();}
