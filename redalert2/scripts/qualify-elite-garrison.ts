// Headless local browser, using real skirmish orders and weapon/projectile damage.
import assert from "node:assert/strict";
import {chromium} from "playwright";
import type {OccupyCase} from "../src/test/helpers/EliteOccupyScenario";
const origin=new URL(process.env.RA2_PLAYTEST_URL ?? "http://127.0.0.1:4000").origin;
if(!["localhost","127.0.0.1","[::1]"].includes(new URL(origin).hostname)) throw Error("Require loopback");
const cases:Array<[OccupyCase,number,string|null,number]>=[
    ["rookie",0,"RookieShot",20],["veteran",1,"RookieShot",20],["elite",2,"EliteShot",50],
    ["elite-fallback",2,"RookieShot",20],["mixed-case",2,"EliteShot",50],["promoted",2,"EliteShot",50],["reset",0,"RookieShot",20],["denied",0,null,0],
];
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined,args:["--renderer-process-limit=1"]});
try{
    const context=await browser.newContext({serviceWorkers:"block",ignoreHTTPSErrors:true});
    let external=0,errors=0,firstProblem="";
    await context.route("**/*",r=>{
        const u=new URL(r.request().url());
        if(u.origin!==origin){external++;firstProblem ||= u.origin;return r.abort();}
        if(u.pathname==="/__elite_occupy_gate")return r.fulfill({contentType:"text/html",body:"<!doctype html><title>Garrison rank gate</title><h1>Garrison combat</h1><main></main><output></output>"});
        return r.continue();
    });
    await context.routeWebSocket("**/*",s=>{if(new URL(s.url()).host!==new URL(origin).host){external++;firstProblem ||= s.url();s.close();}else s.connectToServer();});
    const page=await context.newPage();page.on("pageerror",e=>{errors++;firstProblem ||= e.message;});
    await page.goto(origin+"/__elite_occupy_gate");
    await page.evaluate(async()=>{
        const load=(p:string)=>import(p);
        (await load("/@react-refresh")).injectIntoGlobalHook(window);
        Object.assign(window,{$RefreshReg$:()=>{},$RefreshSig$:()=>((x:unknown)=>x)});
        await load("/src/setupThreeGlobal.ts");
        const {startEliteOccupyScenario}=await load("/src/test/helpers/EliteOccupyScenario.ts");
        const w=window as any, wrapper=document.querySelector("main")!, output=document.querySelector("output")!;
        let game:any;
        w.mount=(name:OccupyCase)=>{
            game?.dispose();game=startEliteOccupyScenario(name);
            wrapper.replaceChildren();
            const draw=()=>{const state=game.read();output.textContent=JSON.stringify(state);return state;};
            const button=(title:string,action:()=>void)=>{const b=document.createElement("button");b.textContent=title;b.onclick=()=>{action();draw();};wrapper.append(b);};
            button("Enter shelter",()=>{game.occupy();game.step(50);});
            button("Change rank",()=>{game.applyRank();game.step(1);});
            button("Attack target",()=>{const before=game.read().hp;game.attack();for(let i=0;i<50&&game.read().hp===before;i++)game.step(1);});
            button("Evacuate shelter",()=>{game.evacuate();game.step(15);});
            w.read=()=>JSON.parse(output.textContent!);
            return draw();
        };
        w.shutdown=()=>game?.dispose();
    });
    const read=()=>page.evaluate(()=>(window as any).read());
    for(const [name,rank,weapon,damage] of cases) {
        await page.evaluate(c=>(window as any).mount(c),name);
        await page.getByRole("button",{name:"Enter shelter"}).click();
        const entered=await read();
        assert.equal(entered.occupants,name==="denied"?0:1,name);
        if(name==="reset")assert.equal(entered.weapon,"EliteShot");
        if(name==="promoted")assert.equal(entered.weapon,"RookieShot");
        await page.getByRole("button",{name:"Change rank"}).click();
        const armed=await read();
        assert.equal(armed.rank,rank,name);assert.equal(armed.weapon,weapon,name);assert.equal(armed.damage,damage,name);
        await page.getByRole("button",{name:"Attack target"}).click();
        const hit=await read();assert.equal(hit.hp,armed.hp-damage/10,name+" applied actual damage");
        if(name!=="denied"){
            await page.getByRole("button",{name:"Evacuate shelter"}).click();const empty=await read();
            assert.equal(empty.occupants,0,name);assert.equal(empty.weapon,null,name);
            await page.getByRole("button",{name:"Attack target"}).click();assert.equal((await read()).hp,empty.hp,name+" unarmed");
        }
        assert.equal(errors+external,0,firstProblem);
        console.log("PASS",name,JSON.stringify({rank,weapon,damage,targetHealth:hit.hp}));
    }
    await page.evaluate(()=>(window as any).shutdown());assert.equal(errors+external,0,firstProblem);
    console.log("PASS Chromium",browser.version(),"8 authored skirmishes, actual attack damage, no page errors or external requests");
}finally{await browser.close();}
