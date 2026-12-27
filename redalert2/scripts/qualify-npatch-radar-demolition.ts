/** #169 B25 actual authored radar control and group command lifecycle. */
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {PointerType} from "@/engine/type/PointerType";
import {OrderType} from "@/game/order/OrderType";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-radar-demolition.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const origin="http://127.0.0.1:4414",ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
 await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
  return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});});
 await ctx.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
 const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
 await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runRadarDemolition==="function");
 const run=(edition:string,kind:string)=>page.evaluate(v=>(window as any).runRadarDemolition(...v),[edition,kind]);
 for(const kind of ["ordinary","force","attack-move","mixed","mixed-reverse","friendly-force"]){
    const r=await run("extended-169",kind);
    assert.equal(r.pointer,PointerType.Mini);assert.equal(r.executed,false);assert.deepEqual(r.orders,[]);
    assert.deepEqual(r.pans,[{x:25,y:22}]);assert.equal(r.begun.actorTask,null);assert.equal(r.after.destroyed,false);
    assert.equal(r.after.hp,r.before.hp);assert.deepEqual(r.after.charges,[]);assert.deepEqual(r.after.events,[]);assert.deepEqual(r.after.shots,[]);
    console.log("PASS rejected shared radar command",JSON.stringify(r));
 }
 for(const [edition,kind] of [["none","ordinary"],["none","force"],["none","attack-move"],["extended-169","battlefield"]]){
    const r=await run(edition,kind);
    assert.equal(r.pointer,PointerType.C4);assert.equal(r.executed,true);assert.deepEqual(r.pans,[]);
    assert.equal(r.orders[0].type,kind==="force"?OrderType.ForceAttack:kind==="attack-move"?OrderType.AttackMove:OrderType.Attack);
    assert.equal(r.begun.actorTask,"PlantC4Task");assert.equal(r.after.destroyed,true);assert(r.after.charges.length>0);
    assert.equal(r.after.events.filter((x:any)=>x.kind==="destroy").length,1);
    console.log("PASS unaffected legacy command",JSON.stringify(r));
 }
 for(const kind of ["gun","unit","move"]){
    const r=await run("extended-169",kind);
    assert.equal(r.executed,true);assert.deepEqual(r.pans,[]);assert.equal(r.orders[0].type,kind==="move"?OrderType.Move:OrderType.Attack);
    assert.equal(r.after.destroyed,false);assert.deepEqual(r.after.charges,[]);
    if(kind==="gun")assert(r.after.hp<r.before.hp);
    else if(kind==="unit")assert(r.after.unitHp<r.before.unitHp);
    else assert.deepEqual(r.after.actorAt,[22,20]);
    console.log("PASS unaffected ordinary command",JSON.stringify(r));
 }
 for(const kind of ["force-move","friendly-occupy","neutral-occupy","friendly-repair"]){
    const r=await run("extended-169",kind);
    assert.equal(r.executed,true);assert.deepEqual(r.pans,[]);
    assert.equal(r.orders[0].type,kind==="force-move"?OrderType.ForceMove:kind==="friendly-repair"?OrderType.Repair:OrderType.Occupy);
    assert.equal(r.after.destroyed,false);assert.deepEqual(r.after.charges,[]);
    if(kind==="friendly-occupy"||kind==="neutral-occupy")assert.deepEqual(r.after.cargo,[r.ids.actor]);
    if(kind==="friendly-repair")assert.equal(r.after.hp,1000);
    console.log("PASS valid alternate radar command",JSON.stringify(r));
 }
 assert.deepEqual(errors,[]);console.log("PASS",browser.version(),"17 authored radar/battlefield cases, no external requests or sockets");
}finally{await browser.close();}
