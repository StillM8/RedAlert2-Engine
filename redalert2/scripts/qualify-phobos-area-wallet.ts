import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-area-wallet.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(log=>log.message).join("\n"));const bundle=await build.outputs[0].text();
const b=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
 const p=await b.newPage({serviceWorkers:"block"}),errors:string[]=[];p.on("pageerror",e=>errors.push(e.message));
 const origin="http://127.0.0.1:4000";
 await p.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external request");return r.abort();}
 return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:bundle}):r.fulfill({contentType:"text/html",body:'<body><script type="module" src="/bundle.js"></script></body>'});});
 await p.routeWebSocket("**/*",s=>{errors.push("unexpected websocket");s.close();});
 await p.goto(origin);await p.waitForFunction(()=>typeof(window as any).mountAreaWallet==="function");
 for(const [amount,fee,edition,credits,hp] of [[65,-30,"0.4.0.2",135,980],[-150,0,"0.4.0.2",0,980],[300,-101,"0.4.0.2",100,1000],[65,-30,"none",70,980],[0,0,"0.4.0.2",100,980]] as const){
  const before=await p.evaluate(a=>(window as any).mountAreaWallet(a),[amount,fee,edition]);
  assert.deepEqual(before.hp,[1000,1000]);assert.equal(before.credits,100);
  await p.getByRole("button",{name:"Activate selected power",exact:true}).click();
  const after=await p.evaluate(()=>(window as any).readAreaWallet());assert.equal(after.credits,credits);assert.equal(after.enemy,0);assert.deepEqual(after.hp,[hp,hp]);
 }
 assert.deepEqual(errors,[]);console.log("PASS: 5 authored Chromium player-activated area strikes; two victims, independent launch fee, unaffordable launch and stock controls. Zero page errors or external requests.", b.version());
}finally{await b.close();}
