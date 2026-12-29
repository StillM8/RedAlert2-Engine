/** Local asset-free Chromium qualification of actual paid plant, ordinary
 * attributed damage and paid wrench repair, using the shared game fixture. */
import assert from "node:assert/strict";
import {chromium} from "playwright";
import type {PowerHealthMode} from "@/test/helpers/OrdinaryPaidPowerHealthScenario";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ordinary-paid-power-health.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(l=>l.message).join("\n"));
const body=await built.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[],external:string[]=[],sockets:string[]=[];
    const origin="http://127.0.0.1:4249";
    page.on("pageerror",e=>errors.push(e.message));
    page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.route("**/*",r=>{
        const url=r.request().url();
        if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
        if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
        external.push(url);return r.abort();
    });
    await page.routeWebSocket("**/*",s=>{sockets.push(s.url());s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runPaidPowerHealth==="function");
    const modes:PowerHealthMode[]=["positive","negative","lethal","emp","rounding","capture","warp","warp-negative","warp-emp","warp-lethal","warp-capture","warp-neutral"];
    let samples=0;
    const observations:Record<string,unknown>={};
    for(const mode of modes){
        const [r,repeat]=await page.evaluate(m=>{
            const run=(window as any).runPaidPowerHealth;return [run(m),run(m)];
        },mode);
        assert.deepEqual(repeat,r,`${mode} repeat determinism`);samples+=r.hashes.length;
        const health=r.events.filter((e:any)=>e.kind==="health"),power=r.events.filter((e:any)=>e.kind==="power");
        if(mode==="positive"){
            assert.deepEqual(health.map((e:any)=>[e.hp,e.nominal,e.power,e.drain]),[[140,105,1105,0],[160,120,1120,0],[180,135,1135,0],[200,150,1150,0]]);
            assert.deepEqual(r.events.map((e:any)=>e.kind),["fire","power","health","damage","power","health","power","health","power","health"]);
            assert.equal(r.final.bank,770);
        }else if(mode==="negative"){
            assert.deepEqual(health.map((e:any)=>[e.hp,e.power,e.drain]),[[140,1000,60],[160,1000,60],[180,1000,60],[200,1000,60]]);
            assert.deepEqual(r.events.map((e:any)=>e.kind),["fire","health","damage","health","health","health"]);
        }else if(mode==="lethal"){
            assert.equal(r.final.nominal,null);assert.equal(r.final.power,1000);assert.equal(r.final.dead,true);assert.equal(r.final.spawned,false);
            assert.deepEqual(r.events.map((e:any)=>e.kind),["fire","health","damage","destroy","power"]);
        }else if(mode==="emp"){
            assert.equal(r.damaged.hp,140);assert.equal(r.damaged.nominal,105);assert.equal(r.damaged.emp,true);assert.equal(r.damaged.power,1150);
            assert.ok(r.empTimeline.filter((e:any)=>e.emp).every((e:any)=>e.power===1000&&e.nominal===105));
            assert.equal(r.expired.power,1105);assert.equal(r.expired.emp,false);assert.equal(r.expired.nominal,105);
            assert.equal(r.final.bank,770);assert.equal(r.final.power,1150);
        }else if(mode==="rounding"){
            assert.deepEqual(health.map((e:any)=>[e.hp,e.nominal,e.power]),[[199,150,1150],[200,150,1150]]);
            assert.deepEqual(power,[]);
        }else if(mode==="capture"){
            assert.equal(r.damaged.power,1060);assert.deepEqual(power.map((e:any)=>e.power),[1060,1000]);
            assert.equal(r.final.owner,"Amber");assert.equal(r.final.amberNominal,60);assert.equal(r.final.amberPower,1060);
            assert.deepEqual(r.amberPowerEvents.map((e:any)=>e.power),[1060]);
        }else if(mode==="warp"){
            assert.equal(r.warped.warped,true);assert.equal(r.warped.nominal,null);assert.equal(r.warped.power,1000);
            assert.equal(r.unwarped.warped,false);assert.equal(r.unwarped.nominal,105);assert.equal(r.unwarped.power,1105);
            assert.deepEqual(power.map((e:any)=>e.power),[1105,1000,1105,1120,1135,1150]);
        }else if(mode==="warp-negative"){
            for(const item of [r.warped,r.unwarped]){
                assert.equal(item.hp,140);assert.equal(item.power,1000);assert.equal(item.drain,60);assert.equal(item.nominal,null);
            }
            assert.equal(r.warped.warped,true);assert.equal(r.unwarped.warped,false);assert.deepEqual(power,[]);
        }else if(mode==="warp-emp"){
            assert.equal(r.warped.warped,true);assert.equal(r.warped.nominal,null);assert.equal(r.warped.emp,true);assert.equal(r.warped.power,1000);
            assert.equal(r.unwarped.warped,false);assert.equal(r.unwarped.nominal,105);assert.equal(r.unwarped.emp,true);assert.equal(r.unwarped.power,1000);
            assert.equal(r.expired.emp,false);assert.equal(r.expired.nominal,105);assert.equal(r.expired.power,1105);
            assert.deepEqual(power.map((e:any)=>e.power),[1000,1105,1120,1135,1150]);
        }else if(mode==="warp-lethal"){
            assert.equal(r.warped.warped,true);assert.equal(r.warped.nominal,null);assert.equal(r.warped.power,1000);
            assert.equal(r.final.hp,0);assert.equal(r.final.dead,true);assert.equal(r.final.spawned,false);
            assert.equal(r.final.power,1000);assert.equal(r.final.nominal,null);
            assert.deepEqual(power.map((e:any)=>e.power),[1105,1000]);
        }else if(mode==="warp-capture"){
            assert.equal(r.warped.warped,true);assert.equal(r.warped.nominal,null);assert.equal(r.warped.power,1000);
            assert.equal(r.unwarped.warped,false);assert.equal(r.unwarped.nominal,60);assert.equal(r.unwarped.power,1060);
            assert.deepEqual(power.map((e:any)=>e.power),[1060,1000,1060,1000]);
            assert.deepEqual(r.amberPowerEvents.map((e:any)=>e.power),[1060]);
        }else if(mode==="warp-neutral"){
            for(const item of [r.initial,r.warped,r.unwarped]){
                assert.equal(item.neutral,true);assert.equal(item.neutralNominal,null);assert.equal(item.hp,200);
                assert.equal(item.power,1000);assert.equal(item.amberPower,1000);assert.equal(item.amberNominal,null);
            }
            assert.equal(r.warped.warped,true);assert.equal(r.unwarped.warped,false);
            assert.equal(r.final.neutral,false);assert.equal(r.final.neutralNominal,null);assert.equal(r.final.hp,200);
            assert.equal(r.final.power,1000);assert.equal(r.final.amberPower,1150);assert.equal(r.final.amberNominal,150);
            assert.deepEqual(power,[]);assert.deepEqual(r.amberPowerEvents.map((e:any)=>e.power),[1150]);
        }
        observations[mode]={initial:r.initial,damaged:r.damaged,expired:r.expired,warped:r.warped,unwarped:r.unwarped,final:r.final,powerEvents:power};
    }
    assert.deepEqual(errors,[]);assert.deepEqual(external,[]);assert.deepEqual(sockets,[]);
    console.log(JSON.stringify({pass:true,chromium:browser.version(),cases:modes.length,exactRepeatSamples:samples,observations,errors,external,sockets}));
}finally{await browser.close();}
