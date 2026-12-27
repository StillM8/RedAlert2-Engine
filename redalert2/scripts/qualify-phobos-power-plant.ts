import assert from "node:assert/strict";
import {chromium} from "playwright";
const bundle=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/phobos-power-plant.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!bundle.success)throw Error(bundle.logs.map(l=>l.message).join("\n"));
const js=await bundle.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",err=>errors.push(err.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4227";
    await page.route("**/*",r=>{const url=new URL(r.request().url());if(url.origin!==origin){errors.push("external "+url);return r.abort();}
        return url.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).mountPlants==="function");
    const mount=(cfg:Record<string,unknown>)=>page.evaluate(c=>(window as any).mountPlants(c),cfg);
    const press=(label:string)=>page.getByRole("button",{name:label,exact:true}).click();
    const step=(n:number)=>page.evaluate(t=>(window as any).stepPlants(t),n);
    const trace=(n:number)=>page.evaluate(t=>(window as any).tracePlants(t),n);
    const read=()=>page.evaluate(()=>(window as any).readPlants());
    const wait=(name:string)=>page.evaluate(t=>(window as any).waitPlants(t),name);
    const observations=[];
    for(const [cfg,power,enemy] of [
        [{},180,101],[{stock:true},122,101],[{stock:true,npatch:true},122,101],[{npatch:true},180,101],
        [{local:2,different:true},500,101],[{secondPlant:true},339,101],[{damaged:true},105,101],
        [{local:0,enemy:true},122,159],[{targets:"other,PLANT,plant"},198,101],[{factor:"0",amount:"6"},27,101],
        [{targets:"NOTREAL"},122,101],[{amount:"bad",factor:"bad"},122,101],
    ] as const){
        const before=await mount(cfg);assert.equal(before.power,power);assert.equal(before.enemy,enemy);assert.equal(before.low,power<150);
        await press("Train worker");const paid=await step(30);assert.equal(paid.infantry.spent,power<150?34:69);
        const delivery=await wait("worker");assert.equal(delivery.tick,power<150?436:220);assert.equal(delivery.credits,1500);
        observations.push({cfg,power,enemy,spent:paid.infantry.spent,delivered:delivery.tick});
    }
    const baseline=await mount({local:0,enemy:true});await press("Buy amplifier");const paid=await wait("paid");assert.equal(paid.credits,1900);assert.equal(paid.power,122);
    await press("Place amplifier");const placed=await wait("placed");assert.equal(placed.amps.length,1);assert.equal(placed.power,180);
    await press("Train worker");const saved=await step(20);assert.ok(saved.infantry.spent>0);await press("Save");
    async function continuation(){await press("Sell amplifier");const sale=await trace(15);assert.equal(sale.at(-1).power,122);assert.equal(sale.at(-1).amps.length,0);
        await press("Capture amplifier");const transfer=await trace(80);assert.equal(transfer.at(-1).enemy,101);assert.equal(transfer.at(-1).power,180);
        const finish=await trace(200);assert.equal(finish.at(-1).credits,1450);assert.equal(finish.at(-1).workers.length,1);return {sale,transfer,finish};}
    const hot=await continuation();
    assert.deepEqual(await page.evaluate(()=>(window as any).plantEvents()),[{what:"appear",power:180,enemy:159},{what:"leave",power:122,enemy:159},{what:"capture",power:180,enemy:101}]);
    await press("Load");assert.deepEqual(await read(),saved);assert.deepEqual(await continuation(),hot);
    const demolition=await mount({demolition:true});assert.equal(demolition.power,180);await press("Train worker");await step(20);
    await press("Demolish amplifier");const loss=await wait("fallen");assert.equal(loss.low,true);assert.equal(loss.enemy,101);
    const deliver=await wait("worker");assert.equal(deliver.credits,1500);await page.evaluate(()=>(window as any).closePlants());assert.deepEqual(errors,[]);
    console.log(JSON.stringify({pass:true,worlds:15,strictTicks:295,chromium:browser.version(),observations,
        cycle:{start:baseline,paid,placed,saved,sold:hot.sale.at(-1),captured:hot.transfer.at(-1),delivered:hot.finish.at(-1)},loss,deliver}));
}finally{await browser.close();}
