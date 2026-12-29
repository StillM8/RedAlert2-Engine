import assert from "node:assert/strict";
import {chromium} from "playwright";

const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-result-banner.browser.ts"],target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--disable-gpu-sandbox"]});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push("external");return r.abort();}
        return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:script}):u.pathname==="/"?r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'}):r.abort();});
    await page.routeWebSocket("**/*",s=>{errors.push("websocket");s.close();});
    await page.goto(origin);await page.waitForFunction(()=>typeof(window as any).runAresResultBanner==="function");
    const allCases=[
        ["stock",false,"complete"],["stock",true,"complete"],["campaign",false,"complete"],["campaign",true,"complete"],
        ["lan",false,"complete"],["lan",true,"complete"],["stock",false,"default"],["campaign",true,"default"],
        ["stock",true,"missing-palette"],["lan",false,"missing-image"],["campaign",false,"missing-image"],
        ["lan",true,"short-three"],["campaign",false,"short-one"],["campaign",true,"short-three"],["stock",true,"short-one"],["lan",true,"valid-five"],
    ] as const;
    const cases=process.argv.includes("--short-only")?allCases.filter(([, ,m])=>m.startsWith("short-")||m==="valid-five"):allCases;
    let failures=0;
    for(const [kind,lose,mode] of cases){
        try{
            const s=await page.evaluate(async ([k,l,m])=>await (window as any).runAresResultBanner(k,l,m),[kind,lose,mode]);
            const expectedFrame=(kind==="campaign"?0:2)+(lose?1:0),expectedColor=expectedFrame+(mode==="complete"||mode==="valid-five"?0:4);
            const count=Array(8).fill(0);count[expectedColor]=384;
            assert.deepEqual(errors,[]);assert.equal(s.victory,!lose);assert.equal(s.campaign,kind==="campaign");
            assert.equal(s.campaignState,kind==="campaign");assert.equal(s.left,kind==="lan"?1:0);
            assert.deepEqual(s.removed,{count:Array(8).fill(0),bounds:[48,32,-1,-1],error:0});
            assert.deepEqual(s.buttons,kind==="campaign"?lose?["GUI:Retry","GUI:Return"]:["GUI:NextMission"]:["GUI:Continue"]);
            assert.deepEqual(s.next,kind==="campaign"?{screen:1,map:lose?"beacon.map":"river.map"}:null);
            assert.deepEqual(s.back,kind==="campaign"?null:{screen:1,params:{}});
            assert.deepEqual(s.active,{count,bounds:[12,8,35,23],error:0},JSON.stringify(s));
            assert.equal(s.renderedFrame,expectedFrame);
            console.log("PASS",JSON.stringify(s));
        }catch(e){failures++;console.error("FAIL",kind,lose,mode,String(e));}
    }
    console.log("RESULT",cases.length-failures,"pass",failures,"fail",browser.version());
    if(failures)process.exitCode=1;
}finally{await browser.close();}
