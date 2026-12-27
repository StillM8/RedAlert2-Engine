// Asset-free isolated browser gate using production GameScreen save and OPFS ReplayManager.
import {chromium} from "playwright";
import assert from "node:assert/strict";
const bundled=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/player-boarding-save.browser.ts"],target:"browser",
 define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundled.success)throw Error(bundled.logs.map(l=>l.message).join("\n"));
const js=bundled.outputs.find(x=>x.path.endsWith(".js"));assert(js);
const script=await js.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const context=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[],origin="http://127.0.0.1:4411";
 await context.route("**/*",r=>{
  const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external "+u.origin);return r.abort();}
  if(u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
  return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
 });
 await context.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
 const page=async(name:string)=>{
  const p=await context.newPage();p.on("pageerror",e=>errors.push(String(e)));p.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
  await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).mountBoarding==="function");
  await p.evaluate(n=>(window as any).mountBoarding(n),name);return p;
 };
 for(const tick of [1,2,8,25,46]){
  const name="boarding-"+tick,p=await page(name);
  await p.getByRole("button",{name:"Board carrier"}).click();
  const saved=(await p.evaluate(n=>(window as any).boardingTrace(n),tick)).at(-1);
  assert(saved.cargo.rider.spawned);assert.deepEqual(saved.cargo.ordinary.loadQueueUnitIds,[saved.cargo.rider.id]);
  await p.getByRole("button",{name:"Save boarding"}).click();
  await p.waitForFunction(()=>!!(window as any).saved);
  const meta=await p.evaluate(()=>(window as any).saved);
  assert.equal(meta.tick,tick);assert(meta.checkpoint&&meta.extension&&meta.actions>0&&meta.keep);
  const cold=await page(name);await cold.getByRole("button",{name:"Load boarding"}).click();await cold.waitForFunction(()=>!!(window as any).loaded);
  assert.deepEqual(await cold.evaluate(()=>(window as any).readBoarding()),saved);
  const trajectory=async(p:any)=>p.evaluate(()=>(window as any).boardingTrace(65));
  const rows=await trajectory(p);assert.deepEqual(await trajectory(cold),rows);
  const last=rows.at(-1);assert.deepEqual(last.cargo.ordinary.heldUnitIds,[saved.cargo.rider.id]);assert.equal(last.cargo.rider.spawned,false);
  for(const s of [p,cold])await s.getByRole("button",{name:"Unload carrier"}).click();
  const unloaded=await p.evaluate(()=>(window as any).readBoarding());assert.deepEqual(await cold.evaluate(()=>(window as any).readBoarding()),unloaded);
  assert(unloaded.cargo.rider.spawned&&unloaded.cargo.ordinary.heldUnitIds.length===0);
  await p.evaluate(()=>(window as any).closeBoarding());await cold.evaluate(()=>(window as any).closeBoarding());
  await p.close();await cold.close();
  console.log("PASS",tick,JSON.stringify({meta,matchedTicks:65,finalHash:unloaded.hash}));
 }
 assert.deepEqual(errors,[]);console.log("PASS shipping save + OPFS ReplayManager five cold restores",browser.version());
}finally{await browser.close();}
