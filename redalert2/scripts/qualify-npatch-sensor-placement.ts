/** Real paid sensor construction and PlacementMode/Grid geometry on authored content. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-sensor-placement.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const origin="http://127.0.0.1:4413",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
  return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runSensorPlacement==="function");
 for(const [edition,array,armed,plain] of [["extended-169",true,true,false],["extended-169",true,false,false],["extended-169",true,false,true],["none",true,true,false],["extended-169",false,true,false]] as const){
    const r=await page.evaluate(o=>(window as any).runSensorPlacement(o[0],o[1],o[2],true,o[3]),[edition,array,armed,plain]);
    const radius=edition==="extended-169"&&array?4:2;
    assert.equal(r.existingRadius,radius);assert.equal(r.existingGeometry,radius);assert.equal(r.near.radius,radius);assert.equal(r.near.model.radius,radius);
    assert.equal(r.near.existing,radius===4);assert.equal(r.far.existing,false);
    assert.equal(r.far.model.radius,radius);assert.equal(r.build.model.radius,radius);
    assert.deepEqual(r.near.model.center,[28.5,21.5]);assert.deepEqual(r.far.model.center,[30.5,19.5]);
    assert.deepEqual(r.canceled,{visible:false,ring:null,existing:false});assert(r.previewUnchanged);
    assert.equal(r.paid,100);assert.equal(r.credits,900);assert.deepEqual(r.placementEvents,[{name:"DETECTOR",x:23,y:21}]);
    assert.deepEqual([r.placed.x,r.placed.y,r.placed.status,r.placed.hp,r.placed.value],[23,21,1,200,100]);
    console.log("PASS sensor placement",JSON.stringify(r));
 }
 assert.deepEqual(errors,[]);console.log("PASS",browser.version(),"five actual paid placement and geometry cases, no external requests or sockets");
}finally{await browser.close();}
