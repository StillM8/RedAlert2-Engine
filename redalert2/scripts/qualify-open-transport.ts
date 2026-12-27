// Local browser acceptance using actual boarding/attacking/unloading match actions.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import type {OpenTransportCase} from "../src/test/helpers/OpenTransportScenario";
const origin=new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000").origin;
if(!["localhost","127.0.0.1","[::1]"].includes(new URL(origin).hostname)) throw Error("Require loopback");
const cases:Array<[OpenTransportCase,string,number,number]>=[
    ["default","RiderPrimary",20,1],["primary-bonus","RiderPrimary",30,1],
    ["secondary-bonus","RiderSecondary",60,1],["elite-secondary","RiderEliteSecondary",90,1],
    ["no-multiplier","RiderSecondary",40,1],["audited-global","RiderSecondary",110,1],
    ["missing-secondary","OwnShot",10,0],["closed-transport","OwnShot",10,0],["unsafe-secondary","OwnShot",10,0],
];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--renderer-process-limit=1"]});
try{
    const context=await browser.newContext({serviceWorkers:"block",ignoreHTTPSErrors:true});
    let external=0,errors=0,firstProblem="";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());
        if(u.origin!==origin){external++;firstProblem ||= u.origin;return r.abort();}
        if(u.pathname==="/__open_transport_gate")return r.fulfill({contentType:"text/html",body:"<!doctype html><title>Transport weapon gate</title><h1>Transport fire</h1><main></main><output></output>"});
        return r.continue();
    });
    await context.routeWebSocket("**/*",s=>{if(new URL(s.url()).host!==new URL(origin).host){external++;firstProblem ||= s.url();s.close();}else s.connectToServer();});
    const page=await context.newPage();page.on("pageerror",e=>{errors++;firstProblem ||= e.message;});
    await page.goto(origin+"/__open_transport_gate");
    await page.evaluate(async()=>{
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {startOpenTransportScenario,startExtendedTransportScenario}=await load("/src/test/helpers/OpenTransportScenario.ts");
        const w=window as any, wrapper=document.querySelector("main")!, output=document.querySelector("output")!;
        let game:any;
        w.mount=(name:OpenTransportCase,edition?:"none"|"extended-169")=>{
            game?.dispose();game=edition===undefined?startOpenTransportScenario(name):startExtendedTransportScenario(edition);
            wrapper.replaceChildren();
            const draw=()=>{const state={...game.read(),experience:game.readExperience()};output.textContent=JSON.stringify(state);return state;};
            const button=(title:string,action:()=>void)=>{const b=document.createElement("button");b.textContent=title;b.onclick=()=>{action();draw();};wrapper.append(b);};
            button("Board carrier",()=>{game.board();game.step(100);});
            button("Attack target",()=>{const before=game.read().hp;game.attack();for(let i=0;i<100&&game.read().hp===before;i++)game.step(1);});
            button("Unload carrier",()=>{game.evacuate();game.step(100);});
            if (edition!==undefined) button("Wait for next hit",()=>{const before=game.read().hitPoints;for(let i=0;i<110&&game.read().hitPoints===before;i++)game.step(1);});
            w.read=()=>JSON.parse(output.textContent!);
            return draw();
        };
        w.shutdown=()=>game?.dispose();
    });
    const read=()=>page.evaluate(()=>(window as any).read());
    for(const [name,weapon,damage,armed] of cases) {
        const initial=await page.evaluate(c=>(window as any).mount(c),name);assert.equal(initial.weapon,"OwnShot");
        await page.getByRole("button",{name:"Board carrier"}).click();
        const loaded=await read();assert.equal(loaded.passengers,1,name);assert.equal(loaded.weapon,weapon,name);assert.equal(loaded.armedRiders,armed,name);
        await page.getByRole("button",{name:"Attack target"}).click();
        const hit=await read();assert.equal(hit.hp,loaded.hp-damage/10,name+" actual simulated damage");
        await page.getByRole("button",{name:"Unload carrier"}).click();const empty=await read();
        assert.equal(empty.passengers,0,name);assert.equal(empty.weapon,"OwnShot",name);assert.equal(empty.armedRiders,0,name);
        if(armed){
            await page.getByRole("button",{name:"Attack target"}).click();assert.equal((await read()).hp,empty.hp-1,name+" unmodified own weapon damage");
        }
        assert.equal(errors+external,0,firstProblem);
        console.log("PASS",name,JSON.stringify({weapon,damage,targetHealth:hit.hp}));
    }
    for (const edition of ["none","extended-169"] as const) {
        await page.evaluate(e=>(window as any).mount("secondary-bonus",e),edition);
        await page.getByRole("button",{name:"Board carrier"}).click();
        const loaded=await read();assert.equal(loaded.passengers,1);assert.equal(loaded.range,8);assert.equal(loaded.hitPoints,200);
        await page.getByRole("button",{name:"Attack target"}).click();
        assert.equal((await read()).hitPoints,100);
        await page.getByRole("button",{name:"Wait for next hit"}).click();
        const destroyed=await read();assert.equal(destroyed.hitPoints,0);
        assert.deepEqual(destroyed.experience,edition==="none"?{rider:0,van:11}:{rider:11,van:0});
        assert.equal(errors+external,0,firstProblem);
        console.log("PASS mixed transport",edition,JSON.stringify({range:loaded.range,hits:[200,100,0],experience:destroyed.experience}));
    }
    await page.evaluate(()=>(window as any).shutdown());assert.equal(errors+external,0,firstProblem);
    console.log("PASS Chromium",browser.version(),"11 authored transport battles, actual damage and mixed-rule kill XP, no page errors or external requests");
}finally{await browser.close();}
