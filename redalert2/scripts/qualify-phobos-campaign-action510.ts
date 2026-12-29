import assert from "node:assert/strict";
import {chromium} from "playwright";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-campaign-action510.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",err=>errors.push(err.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4233";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        return url.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountAction510==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountAction510(c),cfg);
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const read=()=>page.evaluate(()=>(window as any).action510Read());
    const cursor=()=>page.evaluate(()=>(window as any).action510Cursor());
    const trace=(n:number)=>page.evaluate(t=>(window as any).action510Trace(t),n);
    const save=(slot:string)=>page.evaluate(s=>(window as any).action510Save(s),slot);
    const load=(slot:string,only=false)=>page.evaluate(([s,o])=>(window as any).action510Load(s,o),[slot,only] as const);
    const bad=(kind:string)=>page.evaluate(k=>(window as any).action510Bad(k),kind);
    const project=({morphs,...s}:any)=>s;
    const observations=[];
    for(const [input,initial,enabled,marker] of [
        [{mapFlag:"no",action:1},false,true,true],[{mapFlag:"no",action:-7,actionOwner:"Guard"},false,true,true],
        [{mapFlag:"no",action:2147483647},false,true,true],[{mapFlag:"no",action:-2147483648},false,true,true],
        [{mapFlag:"yes",action:0,actionOwner:"Guard"},true,false,true],[{mapFlag:"no",action:0},false,false,true],
        [{mapFlag:"yes",action:""},true,false,true],[{mapFlag:"yes",action:"oops"},true,true,true],[{mapFlag:"no",action:2147483648},false,false,true],
        [{stock:true,mapFlag:"no",action:1},false,false,false],[{stock:true,npatch:true,mapFlag:"yes",legacy:true,action:0},true,true,false],
        [{npatch:true,mapFlag:"yes",action:0,actionOwner:"Guard"},true,false,true],
        [{skirmish:true,legacy:false,action:1},false,false,false],[{skirmish:true,legacy:true,action:0},true,true,false],
        [{mapFlag:"no",action:1,ordinaryOnly:true,actionOwner:"Guard"},false,false,true],
    ] as const){
        const cfg={...input,actionDelay:20};await mount(cfg);await press("Buy MCV");const paid=await read();assert.equal(paid.wallet,500);
        await press("Drive and deploy");const yard=await read();assert.ok(yard.tick<300);assert.equal(yard.repacks,initial);assert.equal(yard.launchRepacks,initial);assert.equal(yard.actionFlag,false);
        const after=(await trace(305-yard.tick)).at(-1);assert.equal(after.repacks,enabled);assert.equal(after.launchRepacks,initial);assert.equal(after.actionFlag,marker);assert.equal((await cursor()).valid,enabled);
        await press("Pack and move");const moved=await read();assert.equal(moved.wallet,500);assert.equal(moved.paid,500);assert.equal(moved.health,500);
        assert.equal(moved.form,enabled?"PACKER":"HUB");assert.deepEqual(moved.cell,enabled?[24,23]:[20,18]);observations.push({cfg,initial,enabled,marker,yard,after,moved});
    }
    const cfg={mapFlag:"no",action:-7,actionOwner:"Guard",actionDelay:20,secondAction:0,secondOwner:"Lead",secondDelay:40,event510:true};
    const start=await mount(cfg);assert.equal(start.eventFlag,true);await press("Buy MCV");await press("Drive and deploy");const yard=await read();
    assert.equal((await cursor()).valid,false);await press("Issue pack move");await trace(305-yard.tick);const enabled=await read();
    assert.equal(enabled.form,"HUB");assert.equal(enabled.repacks,true);assert.equal(enabled.launchRepacks,false);assert.equal(enabled.actionFlag,true);assert.equal(enabled.secondFlag,false);await save("enabled");
    async function whole(saveDisabled=false){
        await press("Issue pack move");const path=await trace(260);assert.equal(path.at(-1).form,"PACKER");assert.deepEqual(path.at(-1).cell,[24,23]);
        await press("Issue redeploy");const deployment=await trace(40);const disabled=deployment.at(-1);assert.equal(disabled.tick,605);assert.equal(disabled.form,"HUB");
        assert.equal(disabled.repacks,false);assert.equal(disabled.launchRepacks,false);assert.equal(disabled.secondFlag,true);assert.equal((await cursor()).valid,false);
        if(saveDisabled)await save("disabled");
        await press("Issue second move");const blocked=await trace(100);assert.equal(blocked.at(-1).form,"HUB");assert.deepEqual(blocked.at(-1).cell,[24,23]);
        return {path:path.map(project),deployment:deployment.map(project),blocked:blocked.map(project)};
    }
    const hot=await whole(true);assert.deepEqual(project(await load("enabled")),project(enabled));assert.deepEqual(await whole(),hot);
    const disabled=await load("disabled");assert.deepEqual(project(disabled),hot.deployment.at(-1));
    await press("Issue second move");assert.deepEqual((await trace(100)).map(project),hot.blocked);
    assert.deepEqual(project(await load("enabled",true)),project(enabled));
    const malformed=[];
    for(const name of ["missing world witness","missing extension witness","coherent forged false bit","initial mismatch","extension-only forged false","malformed bool","unknown key","unsupported version","missing entire world checkpoint","missing entire extension checkpoint"]){
        const r=await bad(name);assert.match(r.error,/Phobos campaign redeploy/);assert.equal(r.unchanged,true);assert.deepEqual(r.state,project(enabled));malformed.push({name,error:r.error});
    }
    await mount({stock:true});await press("Buy MCV");await press("Drive and deploy");const stock=await bad("forged stock");
    assert.match(stock.error,/Incompatible Phobos campaign redeploy profile/);assert.equal(stock.unchanged,true);
    const worlds=await page.evaluate(()=>(window as any).action510WorldCount());await page.evaluate(()=>(window as any).closeAction510());assert.deepEqual(errors,[]);
    console.log(JSON.stringify({pass:true,worlds,strictTicks:500,malformedCases:malformed.length+1,chromium:browser.version(),observations,cycle:{enabled,disabled,path:hot.path.at(-1),blocked:hot.blocked.at(-1)},malformed,stock}));
}finally{await browser.close();}
