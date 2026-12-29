// Authored mission, actual GameScreen selection/save/load/score; offline Chromium.
import assert from "node:assert/strict";
import { chromium } from "playwright";
const built=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/stock-team-objective-scripts.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!built.success)throw Error(built.logs.map(x=>x.message).join("\n"));
const js=await built.outputs.find(x=>x.path.endsWith(".js"))!.text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
const origin="http://127.0.0.1:4498",failures:string[]=[];
try{
    for(const program of ["cell","waypoint","alternate"] as const){
        const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
        ctx.on("page",p=>p.on("pageerror",e=>errors.push(String(e))));
        await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){errors.push(u.origin);return r.abort();}
            return u.pathname==="/bundle.js"?r.fulfill({contentType:"text/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<!doctype html><title>Stock team objective scripts</title><script type="module" src="/bundle.js"></script>'});});
        await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
        try{
            const p=await ctx.newPage();await p.goto(origin);const saved=await p.evaluate(program=>(window as any).saveTeamObjectives(program),program);await p.close();
            const cold=await ctx.newPage();await cold.goto(origin);const resumed=await cold.evaluate(({program,id})=>(window as any).resumeTeamObjectives(program,id),{program,id:saved.id});
            const final=saved.trace.at(-1),next=program==="alternate"?"river.map":"ridge.map";
            console.log(JSON.stringify({program,marker:saved.marker,boundary:saved.boundary,final,score:resumed.score,
                resumeMatches:JSON.stringify(saved.trace)===JSON.stringify(resumed.trace)}));
            assert.deepEqual(saved.boundary,resumed.boundary);
            assert.deepEqual(saved.trace,resumed.trace);
            assert.equal(saved.marker,true);assert.deepEqual(saved.records,[[0,16]]);
            assert.equal(saved.boundary.scripts[0].pc,0);assert.equal(final.scripts.length,0);
            assert.deepEqual(final.units.at(-1).point,[24,23]);assert.deepEqual(final.flags,[program==="alternate",program!=="alternate",false,false,true]);
            assert.deepEqual(final.result,{victory:true,scripted:true,next});
            assert.deepEqual(resumed.score.globals,program==="alternate"?{"8":false}:{"7":true,"8":false});
            await cold.getByRole("button",{name:"GUI:NextMission",exact:true}).click();
            const go=await cold.evaluate(()=>(window as any).nextTeamObjective());
            assert.equal(go.map,next);assert.equal(go.marker,true);assert.deepEqual(go.globals,resumed.score.globals);
            assert.deepEqual(errors,[]);console.log(JSON.stringify({program,matchedTurns:saved.trace.length,next:go}));
            await cold.close();
        }catch(e){failures.push(program+": "+String(e));}
        finally{await ctx.close();}
    }
    assert.deepEqual(failures,[]);console.log("PASS actual stock team objective reinforcement, OPFS cold continuation and mission score",browser.version());
}finally{await browser.close();}
