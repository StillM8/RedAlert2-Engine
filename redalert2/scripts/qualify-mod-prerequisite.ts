// Local Chromium playtest using shipping match simulation and ActionsApi.
// All content is authored; no retail files, mod package or CnCNet access.
import assert from "node:assert/strict";
import { chromium } from "playwright";
import type { PrerequisiteCase } from "../src/test/helpers/PrerequisiteOverrideScenario";
const origin = new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000").origin;
if (!["localhost","127.0.0.1","[::1]"].includes(new URL(origin).hostname)) throw new Error("Require loopback");
const cases: Array<[PrerequisiteCase,boolean]> = [
    ["permit-a",true],["permit-b",true],["blocked",false],["wrong-theater",false],
    ["stolen-required",false],["stolen-acquired",true],["no-permit",false],["no-factory",false],["normal",true],
];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--renderer-process-limit=1"]});
try {
    const context=await browser.newContext({serviceWorkers:"block",ignoreHTTPSErrors:true});
    let unexpected=0, errors=0, firstProblem="";
    await context.route("**/*",route=>{
        const u=new URL(route.request().url());
        if(u.origin!==origin){unexpected++;firstProblem ||= u.origin;return route.abort();}
        if(u.pathname==="/__prerequisite_gate") return route.fulfill({contentType:"text/html",body:
            "<!doctype html><title>Prerequisite gate</title><h1>Authored production playtest</h1><main></main><output></output>"});
        return route.continue();
    });
    await context.routeWebSocket("**/*",socket=>{
        if(new URL(socket.url()).host!==new URL(origin).host){unexpected++;firstProblem ||= socket.url();socket.close();}
        else socket.connectToServer();
    });
    const page=await context.newPage();
    page.on("pageerror",err=>{errors++;firstProblem ||= err.message;});
    await page.goto(origin+"/__prerequisite_gate");
    await page.evaluate(async()=>{
        const load=(path:string)=>import(path);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {startPrerequisiteScenario}=await load("/src/test/helpers/PrerequisiteOverrideScenario.ts");
        let match:any;
        const w=window as any;
        const main=document.querySelector("main")!, output=document.querySelector("output")!;
        w.mount=(name:PrerequisiteCase)=>{
            match?.dispose();match=startPrerequisiteScenario(name);
            const draw=()=>{
                const state=match.read();
                output.textContent=JSON.stringify(state);
                return state;
            };
            main.replaceChildren();
            const build=document.createElement("button");build.textContent="Request Scout";build.onclick=()=>{match.build();match.step();draw();};
            // Request is also exercised when not normally shown in the sidebar,
            // to prove the game itself denies any stale/unavailable UI command.
            main.append(build);
            w.advance=()=>{match.step(150);return draw();};
            return draw();
        };
        w.read=()=>JSON.parse(output.textContent!);
        w.shutdown=()=>match?.dispose();
    });
    for(const [name,expected] of cases){
        const initial=await page.evaluate(n=>(window as any).mount(n),name);
        assert.equal(initial.visible,expected,name+" construction availability");
        await page.getByRole("button",{name:"Request Scout"}).click();
        const after=await page.evaluate(()=>(window as any).read());
        assert.equal(after.queued+after.produced,Number(expected),name+" actual order");
        const done=await page.evaluate(()=>(window as any).advance());
        assert.equal(done.produced,Number(expected),name+" spawned unit");
        assert.equal(errors+unexpected,0,firstProblem);
        console.log("PASS",name,JSON.stringify(done));
    }
    await page.evaluate(()=>(window as any).shutdown());
    assert.equal(errors+unexpected,0,firstProblem);
    console.log("PASS Chromium",browser.version(),"9 independent real game production scenarios, no page errors or external requests");
}finally{await browser.close();}
