import assert from "node:assert/strict";
import {chromium} from "playwright";
const origin="http://127.0.0.1:4000";
const result=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/ares-gate-passage.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!result.success)throw Error(result.logs.map(l=>l.message).join("\n"));
const code=await result.outputs[0].text(),browser=await chromium.launch({executablePath:process.env.RA2_CHROMIUM||undefined});
try{
    const ctx=await browser.newContext({serviceWorkers:"block"}),errors:string[]=[];
    await ctx.route("**/*",r=>{
        const u=new URL(r.request().url());
        if(u.origin===origin&&u.pathname==="/bundle.js")return r.fulfill({contentType:"text/javascript",body:code});
        if(u.origin===origin&&u.pathname==="/gate")return r.fulfill({contentType:"text/html",body:'<!doctype html><title>Authored ground gate</title><script type="module" src="/bundle.js"></script>'});
        errors.push(u.toString());return r.abort();
    });
    await ctx.routeWebSocket("**/*",s=>{errors.push(s.url());s.close();});
    const page=await ctx.newPage();page.on("pageerror",e=>errors.push(e.message));page.on("console",m=>{if(m.type()==="error")errors.push(m.text());});
    await page.goto(origin+"/gate");await page.waitForFunction(()=>typeof(window as any).runGatePassage==="function");
    const data=await page.evaluate(()=>(window as any).runGatePassage());
    assert.equal(data.length,15);
    for(const r of data){
        const mode=r.mode,entry=r.positions.find((x:any)=>x.cell[0]===25);
        assert.equal(r.door.present,true);assert.equal(r.door.hp,500);assert.equal(r.end.hp,200);assert.deepEqual(r.teleports,[]);
        assert.ok(r.positions.every((x:any)=>x.cell[1]===25));
        if(mode==="hostile"||mode==="infantry-hostile"){
            assert.equal(entry,undefined);assert.deepEqual(r.end.cell,[24,25]);assert.deepEqual(r.sounds,[]);
            assert.deepEqual(r.obstacles.map((x:any)=>x.name),["DOOR"]);
        }else{
            assert.ok(entry);assert.deepEqual(r.end.cell,[28,25]);assert.deepEqual(r.obstacles,[]);assert.deepEqual(r.end.state,[]);
            if(mode.startsWith("passable")){assert.equal(r.end.open,null);assert.deepEqual(r.sounds,[]);}
            else{
                assert.equal(r.end.open,false);
                if(mode==="no-sounds"){assert.deepEqual(r.sounds,[]);assert.ok(r.states.some((s:any)=>s.open));}
                else{
                    const sounds=mode==="global"?["GlobalOpen","GlobalClose"]:mode==="mixed"?["AuthoredOpen","GlobalClose"]:mode==="mixed-up"?["GlobalOpen","AuthoredClose"]:["AuthoredOpen","AuthoredClose"];
                    assert.deepEqual(r.sounds.map((e:any)=>e.key),sounds);assert.deepEqual(r.sounds.map((e:any)=>e.gate),[true,false]);
                    if(mode==="break-before"||mode==="break-late"){
                        const reform=r.boundaries.find((x:any)=>x.change==="before-reform");
                        assert.deepEqual(reform.cell,[24,25]);assert.deepEqual(reform.actors,[]);assert.equal(reform.friendly,false);
                        assert.equal(entry.t,mode==="break-before"?200:197);
                        assert.ok(r.positions.every((x:any)=>x.cell[0]!==25||x.friendly));
                        if(mode==="break-late"){
                            const before=r.boundaries.find((x:any)=>x.change==="before-break"),after=r.boundaries.find((x:any)=>x.change==="after-break-turn");
                            assert.deepEqual(before.waypoint,[25,25]);assert.deepEqual(before.reserved,[[25,25]]);
                            assert.deepEqual(after.cell,before.cell);assert.deepEqual(after.offset,before.offset);
                            assert.deepEqual(after.reserved,[]);assert.equal(after.waypoint,null);
                        }
                    }else if(mode==="break-on-cell"){
                        assert.equal(entry.friendly,true);assert.deepEqual(r.sounds.map((e:any)=>e.tick),[57,58]);
                        assert.equal(r.end.friendly,false);assert.deepEqual(r.boundaries.find((x:any)=>x.change==="after-break-turn").cell,[25,25]);
                    }else if(mode==="infantry")assert.deepEqual(r.sounds.map((e:any)=>e.tick),[55,74]);
                    else if(mode==="start-on-gate")assert.deepEqual(r.sounds.map((e:any)=>e.tick),[0,32]);
                    else assert.deepEqual(r.sounds.map((e:any)=>e.tick),[57,68]);
                }
            }
        }
        console.log("PASS authored gate",mode,{entry:entry?.t??null,end:r.end.t,cell:r.end.cell,sounds:r.sounds.map((s:any)=>[s.tick,s.key])});
    }
    assert.deepEqual(errors,[]);
    console.log("PASS Chromium",browser.version(),"15 actual authored gate worlds, passage and live alliance revocation with sound events; no unexpected network or errors");
}finally{await browser.close();}
