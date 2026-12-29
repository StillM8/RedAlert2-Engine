import {chromium} from "playwright";
import assert from "node:assert/strict";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-campaign-superweapon.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(l=>l.message).join("\n"));
const script=await build.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const url=new URL(r.request().url());
        if(url.origin!==origin){errors.push("external");return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        if(url.pathname!=="/"){errors.push("unexpected path");return r.abort();}
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runB76CampaignSequence==="function");
    for(const edition of ["extended-169","none"]){
        const {preferenceBefore,preferenceAfter,serialized,mapFile,launch,off,played,againOff,on}=await page.evaluate(e=>(window as any).runB76CampaignSequence(e),edition);
        assert.equal(preferenceBefore,false);assert.equal(preferenceAfter,serialized);assert.equal(mapFile,"sample.map");
        assert.deepEqual(launch,{superWeapons:true,isCampaign:true});
        assert.equal(off.campaign,false);assert.equal(off.option,false);assert.deepEqual(off.pre,{names:["CONTROL"],shroud:[true,true]});
        assert.deepEqual(off.ready,{CONTROL:2});assert.deepEqual(off.afterSurvey.shroud,[true,true]);assert.deepEqual(off.afterSurvey.events,[]);
        assert.deepEqual(off.afterControl.shroud,[true,false]);assert.deepEqual(off.afterControl.events,[{name:"CONTROL",at:[30,33],owner:"Blue"}]);
        assert.equal(played.campaign,true);assert.equal(played.option,true);assert.deepEqual(played.pre,{names:["CONTROL","SURVEY"],shroud:[true,true]});
        assert.deepEqual(played.ready,{SURVEY:2,CONTROL:2});assert.deepEqual(played.afterSurvey.shroud,[false,true]);
        assert.equal(played.afterSurvey.state.SURVEY,0);assert.deepEqual(played.afterSurvey.events,[{name:"SURVEY",at:[33,30],owner:played.owner}]);
        assert.deepEqual(played.afterControl.shroud,[false,false]);assert.deepEqual(played.afterControl.events,[
            {name:"SURVEY",at:[33,30],owner:played.owner},{name:"CONTROL",at:[30,33],owner:played.owner}]);
        assert.deepEqual(againOff,off);
        assert.deepEqual(on.pre.names,["CONTROL","SURVEY"]);assert.deepEqual(on.afterSurvey.shroud,[false,true]);assert.deepEqual(on.afterControl.shroud,[false,false]);
        console.log(JSON.stringify({edition,off,played,againOff,on}));
    }
    assert.deepEqual(errors,[]);
    console.log("8 authored Chromium worlds through campaign-menu handoff and skirmish controls passed without external requests, sockets or page errors");
}finally{await browser.close();}
