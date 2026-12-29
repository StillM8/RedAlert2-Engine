// Fresh-page authored ordinary shots, no proprietary material or remote services.
import {chromium} from "playwright";
import assert from "node:assert/strict";
import {fileURLToPath} from "node:url";
const pack=await Bun.build({entrypoints:[fileURLToPath(new URL("fixtures/burst-effect-checkpoint.browser.ts",import.meta.url))],target:"browser",format:"esm",define:{"process.env.NODE_ENV":JSON.stringify("production")}});
if(!pack.success)throw Error(pack.logs.join("\n"));
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--mute-audio","--disable-dev-shm-usage"]});
try{
    const code=await pack.outputs[0].text(),errors:string[]=[],requests:string[]=[];
    const boot=async()=>{const page=await browser.newPage();page.on("pageerror",error=>errors.push(error.message));
        await page.route("**/*",route=>{requests.push(route.request().url());return route.abort();});await page.setContent("<title>Burst effect checkpoint</title><body></body>");await page.addScriptTag({type:"module",content:code});
        return{page,click:(name:string)=>page.getByRole("button",{name,exact:true}).click({timeout:15000}),state:async()=>JSON.parse(await page.locator("output").innerText()),
            trace:async()=>JSON.parse(await page.locator("#trace").innerText()),shots:async()=>JSON.parse(await page.locator("#shots").innerText()),origins:async()=>JSON.parse(await page.locator("#origins").innerText()),save:page.getByRole("textbox",{name:"Saved burst battle"})};};
    const live=await boot();await live.click("Start authored burst");const initial=await live.state();assert.equal(initial.hp,3980);assert.equal(initial.weapon.burstsLeft,4);assert.equal(initial.weapon.cooldownTicks,11);assert.equal((await live.shots())[0].cooldown,12);assert.equal(initial.phase.times.length,1);
    await live.click("Save burst");const saved=await live.save.inputValue();await live.click("Continue without orders");const baseline=await live.trace(),firing=await live.shots();await live.page.close();
    const cold=await boot();await cold.save.fill(saved);await cold.click("Load burst");assert.deepEqual(await cold.state(),initial);await cold.click("Continue without orders");assert.deepEqual(await cold.trace(),baseline);await cold.page.close();
    const control=await boot();await control.click("Start precision control");assert.deepEqual(await control.state(),initial);await control.click("Continue without orders");assert.deepEqual(await control.trace(),baseline);assert.deepEqual(await control.shots(),firing);
    assert.equal(baseline.length,83);assert(firing.length>=6);assert.equal(new Set(firing.slice(1).map((s:any,i:number)=>s.tick-firing[i].tick)).size,1);assert.equal(firing[1].tick-firing[0].tick,12);
    assert(baseline.every((row:any)=>row.phase.times.length===1));assert(baseline.at(-1).hp<3900);assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium",browser.version(),"83 identical post-save and precision-control trace rows, one timed effect refreshed by real burst shots every 12 ticks, no extra order or external requests. Firing ticks",firing.map((s:any)=>s.tick),"final HP",baseline.at(-1).hp);
    await control.page.close();
    const alt=await boot();await alt.click("Start alternate burst");const altInitial=await alt.state(),prior=await alt.origins();
    assert.equal(altInitial.hp,3920);assert.equal(altInitial.weapon.burstIndex,3);assert.equal(altInitial.weapon.burstsLeft,1);assert.equal(prior.length,4);
    await alt.click("Save burst");const altSaved=await alt.save.inputValue();await alt.click("Continue alternate without orders");
    const altTrace=await alt.trace(),altFiring=await alt.shots(),altOrigins=await alt.origins();await alt.page.close();
    const altCold=await boot();await altCold.save.fill(altSaved);await altCold.click("Load alternate burst");
    assert.deepEqual(await altCold.state(),altInitial);assert.deepEqual(await altCold.origins(),prior);
    await altCold.click("Continue alternate without orders");assert.deepEqual(await altCold.trace(),altTrace);assert.deepEqual(await altCold.origins(),altOrigins);await altCold.page.close();
    const altControl=await boot();await altControl.click("Start alternate precision control");assert.deepEqual(await altControl.state(),altInitial);
    await altControl.click("Continue alternate without orders");assert.deepEqual(await altControl.trace(),altTrace);assert.deepEqual(await altControl.shots(),altFiring);assert.deepEqual(await altControl.origins(),altOrigins);
    await altControl.page.close();assert.equal(altTrace.length,60);assert(altOrigins.length>=9);
    assert.equal(new Set(altOrigins.slice(0,5).map((o:any)=>o.origin.join(","))).size,5);assert.deepEqual(altOrigins[0].origin,altOrigins[5].origin);
    const [f,l,h]=[64,48,28],offsets=[[18,10,4],[45,-75,14],[-8,31,26],[30,-50,-10],[0,99,50]];
    for(const [i,s] of altOrigins.entries()){
        const [af,al,ah]=offsets[i%5],angle=Math.floor(s.facing)*Math.PI/180;
        const expected=[s.source[0]+(l+al)*Math.cos(angle)-(f+af)*Math.sin(angle),s.source[1]+h+ah,s.source[2]-((l+al)*Math.sin(angle)+(f+af)*Math.cos(angle))];
        for(let a=0;a<3;a++)assert(Math.abs(s.origin[a]-expected[a])<0.75);
    }
    assert.deepEqual(altFiring.slice(1).map((s:any,i:number)=>s.tick-altFiring[i].tick),Array(altFiring.length-1).fill(12));
    assert(altTrace.every((row:any)=>row.phase.times.length===1));assert.equal(altTrace.at(-1).hp,4000-20*altOrigins.length);
    assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);
    console.log("PASS Chromium mixed alternate-flh burst",JSON.stringify({rows:altTrace.length,emissions:altOrigins.length,ticks:altFiring.map((s:any)=>s.tick),fiveDistinctOrigins:altOrigins.slice(0,5).map((s:any)=>s.origin),renewedOrigin:altOrigins[5].origin,finalHp:altTrace.at(-1).hp,allColdAndPrecisionRowsAndOriginsExact:true}));
}finally{await browser.close();}
