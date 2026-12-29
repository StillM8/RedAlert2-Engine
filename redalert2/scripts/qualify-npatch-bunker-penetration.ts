import { chromium } from "playwright";
import assert from "node:assert/strict";
const b=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/npatch-bunker-penetration.browser.ts"],
    target:"browser",define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!b.success)throw Error(b.logs.map(l=>l.message).join("\n"));
const script=await b.outputs[0].text();
const browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const page=await browser.newPage({serviceWorkers:"block"}),errors:string[]=[];
    page.on("pageerror",e=>errors.push(e.message));
    const origin="http://127.0.0.1:4000";
    await page.route("**/*",r=>{
        const url=new URL(r.request().url());
        if(url.origin!==origin){errors.push("external");return r.abort();}
        if(url.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:script});
        return r.fulfill({contentType:"text/html",body:'<!doctype html><body><script type="module" src="/bundle.js"></script></body>'});
    });
    await page.routeWebSocket("**/*",r=>{errors.push("unexpected websocket");r.close();});
    await page.goto(origin);
    await page.waitForFunction(()=>typeof(window as any).mountBunker==="function");
    const cases=[
        [["extended-169",3,4],2,995],
        [["extended-169",3,-4],0,995],
        [["extended-169",3,3],3,995],
        [["extended-169",3,-3],3,995],
        [["extended-169",3,2],3,995],
        [["extended-169",undefined,undefined],3,995],
        [["none",3,4],3,995],
        [["extended-169",-1,undefined],2,995],
        [["extended-169",1,-5,true],3,995],
        [["extended-169",3,4,false,true],0,980],
        [["extended-169",3,4,false,false,true],3,1000],
        [["extended-169",3,-4,false,false,false,true],0,995],
        [["extended-169",3,4,false,false,false,false,"exposed"],2,990],
        [["extended-169",3,4,false,false,false,false,"shielded"],3,1000],
        [["extended-169",3,4,false,false,false,false,"pulse"],3,1000],
    ] as const;
    for(const [args,remaining,hp] of cases){
        // mount creates a normal match and performs three actual ordered
        // infantry entries; it doesn't inject the occupancy list.
        const before=await page.evaluate(a=>(window as any).mountBunker(a),args);
        assert.equal(before.hp,1000);
        assert.deepEqual(before.occupants,before.entryIds);
        assert.deepEqual(before.alive,before.entryIds);
        await page.getByRole("button",{name:"Engage occupied building",exact:true}).click();
        const after=await page.evaluate(()=>(window as any).readBunker());
        assert.equal(after.shots.length,1);
        assert.equal(after.hp,hp);
        assert.deepEqual(after.occupants,before.entryIds.slice(0,remaining));
        assert.deepEqual(after.alive,after.occupants);
        assert.deepEqual(after.ownerLedger,after.occupants);
        assert.equal(after.deaths.length,3-remaining);
        assert.ok(after.deaths.every((d:any)=>d.attributed&&d.tick===after.shots[0]));
        if(args[4])assert.deepEqual(after.deaths.map((d:any)=>d.id),before.entryIds.slice().reverse());
        if(args[3])assert.ok(before.batteryPower>0);
        if(args[6]){
            assert.equal(before.originalNeutral,true);
            assert.equal(before.owner,"Amber");
            assert.equal(before.temporary,true);
            assert.equal(after.owner,before.originalOwner);
            assert.equal(after.temporary,false);
        }
        if(args[7] === "exposed" || args[7] === "shielded"){
            assert.deepEqual(after.effect?.external?.map((e:any)=>e.name),["ExposeBunker"]);
            assert.equal(after.shield,args[7] === "shielded" ? 20 : null);
        }else if(args[7] === "pulse"){
            assert.equal(after.shield,30);
            assert.equal(after.effect?.external,undefined);
            assert.ok(after.emp>0);
        }
        console.log("PASS occupied building penetration",JSON.stringify({args,entries:before.entryIds,
            remaining:after.occupants,actualDeaths:after.deaths,hp:after.hp,owner:after.owner,shield:after.shield,effect:after.effect,emp:after.emp}));
    }
    await page.evaluate(()=>(window as any).shutdownBunker());
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"15 authored bunker matches; zero external requests or page errors.");
}finally{await browser.close();}
