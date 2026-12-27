import assert from "node:assert/strict";
import {chromium} from "playwright";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-campaign-redeploy.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",err=>errors.push(err.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4232";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        return url.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountRedeploy==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountRedeploy(c),cfg);
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const read=()=>page.evaluate(()=>(window as any).redeployRead());
    const cursor=()=>page.evaluate(()=>(window as any).redeployCursor());
    const trace=(n:number)=>page.evaluate(t=>(window as any).redeployTrace(t),n);
    const observations=[];
    for(const [cfg,enabled] of [[{mapFlag:"yes"},true],[{mapFlag:"yes",rulesFlag:"no"},true],[{mapFlag:"no",legacy:true,rulesFlag:"yes"},false],
        [{rulesFlag:"yes"},true],[{rulesFlag:"no",legacy:true},false],[{legacy:true},false],[{},false],
        [{mapFlag:"bad",rulesFlag:"yes"},true],[{rulesFlag:"bad",legacy:true},false],[{mapFlag:"yonder"},true],[{mapFlag:"nonsense",rulesFlag:"yes",legacy:true},false],
        [{mapFlag:"on",rulesFlag:"no"},false],[{rulesFlag:"Tvalue"},true],[{mapFlag:"",rulesFlag:"yes"},true],
        [{stock:true,mapFlag:"yes"},false],[{stock:true,mapFlag:"no",legacy:true},true],[{stock:true,npatch:true,rulesFlag:"yes"},false],
        [{npatch:true,mapFlag:"yes"},true],[{skirmish:true,mapFlag:"yes"},false],[{skirmish:true,rulesFlag:"yes"},false],
        [{skirmish:true,mapFlag:"no",legacy:true},true],[{skirmish:true,stock:true,mapFlag:"no",legacy:true},true],
    ] as const){
        const start=await mount(cfg);assert.equal(start.campaign,!(cfg as any).skirmish);assert.equal(start.repacks,enabled);
        await press("Buy MCV");const paid=await read();assert.equal(start.wallet-paid.wallet,500);assert.equal(paid.paid,500);
        await press("Drive and deploy");const yard=await read();assert.equal(yard.form,"HUB");assert.equal(yard.paid,500);assert.equal(yard.health,500);assert.deepEqual(yard.cell,[20,18]);
        const c=await cursor();assert.equal(c.valid,enabled);await press("Pack and move");const after=await read();
        assert.equal(after.wallet,500);assert.equal(after.paid,500);assert.equal(after.health,500);
        let end=after;if(enabled){assert.equal(after.form,"PACKER");assert.deepEqual(after.cell,[24,23]);assert.notEqual(after.id,yard.id);
            await press("Redeploy");end=await read();assert.equal(end.form,"HUB");assert.deepEqual(end.cell,[24,23]);assert.notEqual(end.id,after.id);assert.equal(end.wallet,500);assert.equal(end.paid,500);assert.equal(end.health,500);
            assert.deepEqual(end.morphs.map((m:any)=>[m.from,m.to]),[["PACKER","HUB"],["HUB","PACKER"],["PACKER","HUB"]]);
        }else{assert.equal(after.form,"HUB");assert.deepEqual(after.cell,[20,18]);assert.equal(after.id,yard.id);assert.deepEqual(after.morphs,yard.morphs);}
        observations.push({cfg,enabled,paid,yard,c,after,end});
    }
    await mount({mapFlag:"yes",damage:true});await press("Buy MCV");await press("Damage test MCV");const damaged=await read();assert.equal(damaged.health,400);
    await press("Drive and deploy");const repeat=[];
    for(const [label,cell] of [["Pack and move",[24,23]],["Pack and move again",[21,25]]] as const){
        await press(label);const mobile=await read();assert.equal(mobile.form,"PACKER");assert.deepEqual(mobile.cell,cell);assert.equal(mobile.health,400);assert.equal(mobile.paid,500);
        await press("Redeploy");const yard=await read();assert.equal(yard.form,"HUB");assert.deepEqual(yard.cell,cell);assert.equal(yard.health,400);assert.equal(yard.paid,500);assert.equal(yard.wallet,500);repeat.push({mobile,yard});
    }
    assert.equal(repeat.at(-1).yard.morphs.length,5);assert.ok(repeat.at(-1).yard.morphs.every((m:any)=>m.health===400&&m.paid===500));
    const cold=[];
    const project=({morphs,...state}:any)=>state;
    for(const [cfg,enabled] of [[{mapFlag:"yes"},true],[{mapFlag:"no",legacy:true},false]] as const){
        await mount(cfg);await press("Buy MCV");await press("Drive and deploy");const saved=await read();await press("Save settled yard");
        async function continuation(){await press("Issue pack move");const moves=await trace(260);const end=moves.at(-1);assert.equal(end.form,enabled?"PACKER":"HUB");
            const deployment=[];if(enabled){await press("Issue deploy");deployment.push(...await trace(20));assert.equal(deployment.at(-1).form,"HUB");assert.deepEqual(deployment.at(-1).cell,[24,23]);}
            return [...moves,...deployment].map(project);}
        const hot=await continuation();await press("Load fresh yard");assert.deepEqual(project(await read()),project(saved));assert.deepEqual(await continuation(),hot);
        cold.push({cfg,saved,ticks:hot.length,end:hot.at(-1)});
    }
    await page.evaluate(()=>(window as any).closeRedeploy());assert.deepEqual(errors,[]);
    console.log(JSON.stringify({pass:true,worlds:27,strictTicks:540,chromium:browser.version(),observations,damaged,repeat,cold}));
}finally{await browser.close();}
