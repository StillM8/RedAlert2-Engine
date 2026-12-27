import assert from "node:assert/strict";
import {chromium} from "playwright";
const origin="http://127.0.0.1:4000";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-country-ai-powerplants.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const code=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
  const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
  await ctx.route("**/*",route=>{
    const url=new URL(route.request().url());
    if(url.origin===origin&&url.pathname==="/bundle.js")return route.fulfill({contentType:"text/javascript",body:code});
    if(url.origin===origin&&url.pathname==="/powerplants")return route.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored AI powerplant choices</title><script type="module" src="/bundle.js"></script>'});
    errors.push(url.toString());return route.abort();
  });
  await ctx.routeWebSocket("**/*",socket=>{errors.push(socket.url());socket.close();});
  const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  await page.goto(origin+"/powerplants");await page.waitForFunction(()=>typeof(window as any).runCountryPower==="function");
  const {ordinary,plans,multi}=await page.evaluate(()=>(window as any).runCountryPower());
  assert.equal(ordinary.length,17);assert.equal(new Set(ordinary.map((r:any)=>r.name)).size,17);
  const standard=[[67,21,23,1900,200],[127,24,20,1800,400],[196,24,26,1700,600]];
  for(const {name,want,result:r} of ordinary){
    assert.equal(r.initial.ai,true);assert.equal(r.initial.country,"Ochre");assert.deepEqual(r.initial.power,{total:0,drain:300,low:true});
    assert.ok(r.initial.available.includes("MODGEN"));assert.ok(!r.initial.available.includes("LOCKEDGEN"));assert.ok(!r.initial.available.includes("FOREIGNGEN"));
    const count=want===null?0:3;assert.deepEqual(r.placements.map((p:any)=>p.name),want===null?[]:[want,want,want]);
    assert.equal(r.bank,2000-count*100);assert.deepEqual(r.power,{total:count*200,drain:300,low:count===0});assert.equal(r.queue,0);
    assert.equal(r.orders.filter((c:string)=>c.includes("Add to queue ")).length,count);assert.equal(r.orders.filter((c:string)=>c.includes("Place building ")).length,count);assert.ok(!r.orders.some((c:string)=>c.includes("Cancel")));
    if(want!==null)assert.deepEqual(r.placements.map((p:any)=>[p.tick,p.x,p.y,p.bank,p.power]),standard);
    if(name==="human-manual")assert.deepEqual(r.human,{available:["FOREIGNGEN","MODGEN","NAPOWR"],before:2000,after:1900,ready:554,placed:555,id:8,name:"NAPOWR",owner:"Blue",at:[20,15],power:200,drain:300,queue:0});
    console.log("PASS actual country power",name,{p:r.placements.map((p:any)=>[p.name,p.tick]),bank:r.bank,power:r.power,human:r.human});
  }
  assert.equal(plans.length,2);
  for(const {name,result:r,stockCount} of plans){
    assert.deepEqual(r.placements.map((p:any)=>p.name),["MODGEN","MODGEN","MODGEN",...Array(stockCount).fill("NAPOWR")]);
    assert.equal(r.bank,1700-stockCount*100);assert.equal(r.power.total,600+stockCount*200);assert.equal(r.power.low,false);assert.equal(r.queue,0);
    console.log("PASS actual independent country power plan",name,{p:r.placements.map((p:any)=>[p.name,p.tick]),bank:r.bank,power:r.power});
  }
  assert.equal(multi.length,2);assert.deepEqual(multi[0],multi[1]);assert.equal(multi[0].bank,1700);assert.equal(multi[0].placements.length,3);
  assert.deepEqual(errors,[]);console.log("PASS Chromium",browser.version(),"21 actual authored AI/human worlds, deterministic eligible order, no unexpected requests/socket or page errors");
}finally{await browser.close();}
