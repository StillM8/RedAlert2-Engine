import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-impact-wallet.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(log=>log.message).join("\n"));const bundle=await build.outputs[0].text();
const b=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const p=await b.newPage({serviceWorkers:"block"}),errors:string[]=[];p.on("pageerror",e=>errors.push(e.message));
 const origin="http://127.0.0.1:4000";
 await p.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external request");return r.abort();}
 return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:bundle}):r.fulfill({contentType:"text/html",body:'<body><script type="module" src="/bundle.js"></script></body>'});});
 await p.routeWebSocket("**/*",s=>{errors.push("unexpected websocket");s.close();});
 await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).mountWallet==="function");
 const mount=(config:Record<string,unknown>)=>p.evaluate(c=>(window as any).mountWallet(c),config);
 const press=(name:string)=>p.getByRole("button",{name,exact:true}).click();
 const read=()=>p.evaluate(()=>(window as any).walletRead());
 for(const [config,credits,hp] of [[{amount:"+125"},225,3980],[{amount:"-100"},0,3980],[{amount:"-101"},100,4000],[{edition:"none",amount:"-101"},100,3980],[{},100,3980],[{amount:"25",spread:true},125,3980]] as const){
  await mount(config);await press("Order ledger shot");await press("Advance 100 turns");const s=await read();assert.equal(s.credits,credits);assert.equal(s.hp,hp);
 }
 await mount({amount:"-90",fireUp:8,secondaryAmount:-25});await press("Order ledger shot");await press("Advance one turn");await press("Order second shot");await press("Advance 100 turns");assert.equal((await read()).credits,75);assert.equal((await read()).hp,3999);
 await mount({amount:"-60",delayed:true});await press("Order ledger shot");await press("Advance one turn");const fired=await read();assert.equal(fired.shots,1);assert.equal(fired.credits,100);await press("Save battle");await press("Advance 100 turns");const end=await read();assert.equal(end.credits,40);assert.equal(end.hp,3980);await press("Load into fresh battle");assert.deepEqual(await read(),fired);await press("Advance 100 turns");assert.deepEqual(await read(),end);
 await mount({amount:"75",delayed:true,capture:true});await press("Order ledger shot");await press("Advance one turn");await press("Select firing unit");await press("Advance 100 turns");const switched=await read();assert.equal(switched.enemy,75);assert.equal(switched.credits,100);
 assert.deepEqual(errors,[]);console.log("PASS: 9 authored Chromium campaigns, actual player orders, one partial-flight checkpoint, mission changes firer owner. No external requests or page errors.",b.version());
}finally{await b.close();}
