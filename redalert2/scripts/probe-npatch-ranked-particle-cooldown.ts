import {chromium} from "playwright";
import assert from "node:assert/strict";
import {rankedControls,authoredAttachments,checkNonParticleRankControl,observeCurrentB59Gap} from "@/test/helpers/NpatchRankedParticleCooldownEvidence";
import type {AuthoredRank,RankedAttachment,runRankedParticleCooldownProbe} from "@/test/helpers/NpatchRankedParticleCooldownProbe";
type Run=(stock:boolean,rank:AuthoredRank,attachment:RankedAttachment,bonus:boolean)=>Promise<ReturnType<typeof runRankedParticleCooldownProbe>>;
async function probe(run:Run){
    let scenarios=0,matchedTicks=0,gaps=0;
    for(const c of rankedControls){
        const base=await run(c.stock,c.rank,"none",c.bonus);scenarios++;
        checkNonParticleRankControl(c,base);
        console.log(JSON.stringify({control:c,meta:base.meta,shots:base.shots,after:base.after}));
        if(!c.bonus)continue;
        for(const attachment of authoredAttachments){
            const r=await run(c.stock,c.rank,attachment,true);scenarios++;
            const gap=observeCurrentB59Gap(base,r,attachment);gaps++;matchedTicks+=gap.matchedTicks;
            console.log(JSON.stringify({diagnostic:c,attachment,classification:gap.classification,meta:r.meta,
                shots:r.shots,records:r.records,after:r.after,matchedTicks:gap.matchedTicks}));
        }
    }
    assert.equal(scenarios,34);assert.equal(gaps,24);assert.equal(matchedTicks,4512);
    return {scenarios,gaps,matchedTicks};
}
if(process.argv.includes("--bun")){
    const {runRankedParticleCooldownProbe}=await import("@/test/helpers/NpatchRankedParticleCooldownProbe");
    const r=await probe(async(...args)=>runRankedParticleCooldownProbe(...args));
    console.log(`B59 remains UNQUALIFIED: ${r.scenarios} genuine Bun games, ${r.gaps} attachment-gap diagnostics, ${r.matchedTicks} matched ordinary-control ticks; no weapon-attached particle lifecycle`);
}else{
    const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-ranked-particle-cooldown-probe.browser.ts"],target:"browser",
        define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
    if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
    const body=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
    try{
        const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[],origin="http://127.0.0.1:4487";
        page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
        await page.route("**/*",r=>{
            const url=r.request().url();
            if(url===origin+"/bundle.js")return r.fulfill({contentType:"text/javascript",body});
            if(url===origin+"/")return r.fulfill({contentType:"text/html",body:'<!doctype html><script type="module" src="/bundle.js"></script>'});
            errors.push("unexpected resource: "+url);return r.abort();
        });
        await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
        await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runRankedParticleCooldownProbe==="function");
        const r=await probe((stock,rank,attachment,bonus)=>page.evaluate(([s,n,a,b])=>(window as any).runRankedParticleCooldownProbe(s,n,a,b),
            [stock,rank,attachment,bonus]));
        assert.deepEqual(errors,[]);
        console.log(`B59 remains UNQUALIFIED: ${r.scenarios} offline Chromium games, ${r.gaps} attachment-gap diagnostics, ${r.matchedTicks} matched ordinary-control ticks; no weapon-attached particle lifecycle, no external resource/socket/page error`);
    }finally{await browser.close();}
}
