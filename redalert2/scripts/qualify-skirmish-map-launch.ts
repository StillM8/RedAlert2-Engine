import assert from "node:assert/strict";
import { chromium } from "playwright";
const build=await Bun.build({entrypoints:[import.meta.dir+"/fixtures/skirmish-map-launch.browser.ts"],target:"browser",
    define:{"import.meta.env.DEV":"false","__RA2_TAURI_BUILD__":"false"}});
if(!build.success)throw Error(build.logs.map(x=>x.message).join("\n"));
const js=await build.outputs.find(o=>o.path.endsWith(".js"))!.text(),origin="http://127.0.0.1:4623";
const b=await chromium.launch({executablePath:process.env.RA2_CHROMIUM || undefined});
try {
    const ctx=await b.newContext({serviceWorkers:"block"}),external:string[]=[],errors:string[]=[];
    await ctx.route("**/*",r=>{const u=new URL(r.request().url());if(u.origin!==origin){external.push(u.href);return r.abort();}
        return u.pathname==="/app.js"?r.fulfill({contentType:"application/javascript",body:js}):r.fulfill({contentType:"text/html",body:'<style>main{position:relative;width:70vw;min-height:80vh}nav{position:fixed;z-index:2;top:1rem;right:1rem;width:25vw}nav button{display:block}</style><main></main><nav></nav><script src="/app.js" type="module"></script>'});});
    await ctx.routeWebSocket("**/*",s=>{external.push(s.url());s.close();});
    const p=await ctx.newPage();p.on("pageerror",e=>{errors.push(String(e));console.error(e);});
    p.setDefaultTimeout(12000);
    try {
    await p.goto(origin);await p.getByRole("button",{name:"GUI:ChooseMap"}).click();
    for(const [label,key] of [["Missing","TXT_MAP_ERROR"],["Unsupported","TS:MapUnsupportedGame"]]) {
        await p.getByText(label+" (2)",{exact:true}).dblclick();
        await p.waitForFunction(key=>(window as any).gate.alerts.includes(key),key);
        assert(await p.getByRole("button",{name:"GUI:UseMap"}).isVisible());
    }
    await p.getByText("Bravo (2)",{exact:true}).dblclick();
    await p.getByRole("button",{name:"GUI:StartGame"}).click();
    await p.waitForFunction(()=>!!(window as any).gate.match);
    const state=await p.evaluate(()=>(window as any).gate),m=state.match;
    assert.equal(m.name,"bravo.map");assert.equal(m.mode,7);assert.equal(m.title,"Bravo (2)");
    assert.equal(m.crc,m.expected);assert(m.tick>=5);assert.equal(m.player,"Player 1");assert.equal(m.ai,1);assert(m.objects>=2);
    assert.deepEqual(state.errors,[]);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
    console.log("PASS local skirmish chooser → missing and unsupported map recovery → real five-tick match",JSON.stringify(state));
    } catch(error) {
        console.error("Gate state:",await p.evaluate(()=>({gate:(window as any).gate,screen:document.body.innerText.slice(-1800)})));
        throw error;
    }
} finally{await b.close();}
